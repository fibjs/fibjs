/*
 * Guards the message / memory-stream hot paths and the chain execution mode.
 *
 * The throughput work made three semantic-sensitive changes covered here:
 *   - Message::clear()/text()/json() reuse an exclusively owned in-memory body
 *     instead of dropping it, so a body must never lose or mix bytes and a
 *     reference the caller still holds must keep its own content;
 *   - MemoryStream::end(data) completes on the caller's stack instead of taking
 *     an async-pool round trip, which must not change what end() leaves behind
 *     (bytes, ended flag, length) nor how many times the events fire;
 *   - MemoryStream::readBuffer()/readInto() take the cached length and read
 *     straight into the result buffer, which must keep the short-read and
 *     end-of-stream behavior of the previous streambuf reads.
 *
 * The chain cases pin js_run(): a JS handler runs on a JS fiber (it can yield),
 * consecutive JS steps of one chain share that fiber, and a synchronously
 * completing native handler between them does not break the loop.
 */
var { describe, it } = require('node:test');
var assert = require('assert');

var mq = require('mq');
var coroutine = require('coroutine');

function bodyText(msg) {
    var b = msg.readAll();
    return b === null ? null : b.toString();
}

// The events below are delivered asynchronously, so wait for them instead of
// assuming a fixed amount of scheduler time.
function waitUntil(fn, timeoutMs) {
    var deadline = Date.now() + (timeoutMs || 2000);

    while (!fn() && Date.now() < deadline)
        coroutine.sleep(1);

    return fn();
}

describe('message body reuse', () => {
    it('clear leaves only the new bytes', () => {
        var m = new mq.Message();
        m.write('AAAA');
        m.clear();
        m.write('BB');
        assert.equal(bodyText(m), 'BB');
    });

    it('does not rewrite a body the caller still holds', () => {
        var m = new mq.Message();
        m.write('first-body');

        // a second reference makes the body shared: clear() must release it
        // rather than empty the stream under the holder
        var kept = m.body;
        m.clear();
        m.write('sec');

        assert.equal(bodyText(m), 'sec');
        kept.rewind();
        assert.equal(kept.readAll().toString(), 'first-body');
    });

    it('releases a body above the reuse cap', () => {
        var m = new mq.Message();
        m.write('x'.repeat(20000));
        m.clear();
        m.write('CC');
        assert.equal(bodyText(m), 'CC');
    });

    it('text() and json() replace the body instead of appending', () => {
        var m = new mq.Message();
        m.write('x');
        m.text('aaa');
        assert.equal(bodyText(m), 'aaa');
        m.text('bb');
        assert.equal(bodyText(m), 'bb');
        m.json({ a: 1 });
        assert.equal(bodyText(m), '{"a":1}');
    });

    it('stays correct across many write/read/clear cycles', () => {
        var m = new mq.Message();
        for (var i = 0; i < 200; i++) {
            // lengths on both sides of the 16 byte small-string edge
            var s = 'line' + i + (i % 7 === 0 ? '-0123456789abcdef' : '');
            m.write(s);
            assert.equal(bodyText(m), s);
            m.clear();
        }
    });
});

describe('memory stream end', () => {
    it('has the bytes, the length and the ended flag when it returns', () => {
        var m = new mq.Message();
        assert.ok(!m.isEnded());
        m.end('abc');
        assert.ok(m.isEnded());
        assert.equal(m.length, 3);
        assert.equal(bodyText(m), 'abc');
    });

    it('honours the string encoding and appends after write()', () => {
        var m = new mq.Message();
        m.write('a');
        m.end('616263', 'hex');
        assert.equal(bodyText(m), 'aabc');
    });

    it('writes buffer data unchanged (a buffer ignores the encoding)', () => {
        var m = new mq.Message();
        m.end(Buffer.from([0, 1, 255, 254, 0]), 'utf8');
        var b = m.readAll();
        assert.deepEqual(Array.from(b), [0, 1, 255, 254, 0]);
    });

    it('delivers finish then close once, after the caller yields', () => {
        var m = new mq.Message();
        m.write('a');

        var stm = m.body;
        var ev = [];
        stm.on('finish', () => ev.push('finish'));
        stm.on('close', () => ev.push('close'));

        m.end('b');

        // _emit() is an asynchronous delivery (JSTrigger::AsyncEmitter), so
        // nothing may have run yet: end() must not wait for the listeners
        assert.deepEqual(ev, []);

        assert.ok(waitUntil(() => ev.length === 2));
        assert.deepEqual(ev, ['finish', 'close']);
    });

    it('end twice appends and fires finish twice, close once', () => {
        var m = new mq.Message();
        m.write('a');

        var stm = m.body;
        var finish = 0;
        var close = 0;
        stm.on('finish', () => finish++);
        stm.on('close', () => close++);

        m.end('b');
        m.end('c');

        assert.equal(bodyText(m), 'abc');
        assert.ok(waitUntil(() => finish === 2 && close === 1));
        assert.equal(finish, 2);
        assert.equal(close, 1);
    });
});

describe('memory stream read', () => {
    it('short-reads at eof, returns null past it, and can be read twice', () => {
        var m = new mq.Message();
        m.write(Buffer.from([0, 1, 2, 0, 255]));

        var stm = m.body;
        stm.rewind();

        assert.deepEqual(Array.from(stm.read(2)), [0, 1]);
        assert.deepEqual(Array.from(stm.read(99)), [2, 0, 255]);
        assert.equal(stm.read(1), null);

        assert.deepEqual(Array.from(m.readAll()), [0, 1, 2, 0, 255]);
        assert.deepEqual(Array.from(m.readAll()), [0, 1, 2, 0, 255]);
    });

    it('an empty body reads as null, not as an empty buffer', () => {
        var m = new mq.Message();
        assert.equal(m.readAll(), null);
    });
});

describe('handler arguments', () => {
    // JSHandler skips building the parameter array when the message reports
    // none, so a message that does carry parameters must still hand each of
    // them to the handler, in order, right after the request.
    it('passes the message parameters after the request', () => {
        var args = null;
        var rt = new mq.Routing({
            '^/user/(\\w+)/post/(\\d+)$': function (req) {
                args = Array.from(arguments);
            }
        });

        var m = new mq.Message();
        m.value = '/user/tom/post/42';
        mq.invoke(rt, m);

        assert.ok(args);
        assert.equal(args.length, 3);
        assert.equal(args[0], m);
        assert.equal(args[1], 'tom');
        assert.equal(args[2], '42');
    });

    it('passes only the request when there are no parameters', () => {
        var args = null;
        var rt = new mq.Routing({ '^/plain$': function (req) { args = Array.from(arguments); } });

        var m = new mq.Message();
        m.value = '/plain';
        mq.invoke(rt, m);

        assert.ok(args);
        assert.equal(args.length, 1);
        assert.equal(args[0], m);
    });
});

describe('chain execution mode', () => {
    it('runs a JS handler on a JS fiber, not on the caller fiber', () => {
        var caller = coroutine.current();
        var fiber = null;

        mq.invoke(function () {
            fiber = coroutine.current();
            // a JS fiber is schedulable: sleeping would fail anywhere else
            coroutine.sleep(1);
        }, new mq.Message());

        assert.ok(fiber);
        assert.notEqual(fiber, caller);
        assert.notEqual(fiber.id, caller.id);
        assert.ok(fiber.id > 0);
    });

    it('keeps consecutive JS handlers of one chain on the same fiber', () => {
        var fibers = [];

        mq.invoke(new mq.Chain([
            function () {
                fibers.push(coroutine.current());
                coroutine.sleep(1);
            },
            function () {
                fibers.push(coroutine.current());
                coroutine.sleep(1);
            }
        ]), new mq.Message());

        assert.equal(fibers.length, 2);
        assert.equal(fibers[0], fibers[1]);
        assert.equal(fibers[0].id, fibers[1].id);
    });

    it('a synchronously completing native step does not break the JS loop', () => {
        var fibers = [];

        mq.invoke(new mq.Chain([
            function () {
                fibers.push(coroutine.current());
            },
            mq.nullHandler(),
            function () {
                fibers.push(coroutine.current());
            }
        ]), new mq.Message());

        assert.equal(fibers.length, 2);
        assert.equal(fibers[0], fibers[1]);
    });

    it('separate invocations get separate JS fibers', () => {
        var ids = [];

        mq.invoke(function () {
            ids.push(coroutine.current().id);
        }, new mq.Message());
        mq.invoke(function () {
            ids.push(coroutine.current().id);
        }, new mq.Message());

        assert.equal(ids.length, 2);
        assert.notEqual(ids[0], ids[1]);
    });
});
