var { describe, it, before, after } = require('node:test');
var assert = require('assert');

var http2 = require('http2');
var coroutine = require('coroutine');
var helpers = require('./_http2_helpers');

var connectOpts = helpers.connectOpts;
var waitUntil = helpers.waitUntil;

describe('http2 flow control', () => {
    var svr;
    var port;
    var baseUrl;

    before(() => {
        var ctx = helpers.makeServerContext();
        svr = new http2.Server(ctx, 0, function () { });
        svr.on('session', function (session) {
            session.on('error', function () { });
            session.on('stream', function (stream, headers) {
                stream.on('error', function () { });
                try {
                    var path = headers[':path'] || '';
                    if (path.indexOf('/bytes/') === 0) {
                        var n = parseInt(path.split('/')[2], 10) || 0;
                        stream.respond({ ':status': 200 });
                        var block = Buffer.alloc(Math.min(n, 65536), 0x42);
                        while (n > 0) {
                            var m = Math.min(n, block.length);
                            stream.write(m === block.length ? block : block.slice(0, m));
                            n -= m;
                        }
                        stream.end();
                    } else if (path === '/events') {
                        stream.respond({ ':status': 200 });
                        stream.end('abcdef');
                    } else if (path === '/unread') {
                        stream.respond({ ':status': 200 });
                        stream.end('ok');
                    } else if (path === '/big-ignore') {
                        stream.respond({ ':status': 200 });
                        stream.write(Buffer.alloc(800 * 1024, 0x43));
                        stream.end();
                    } else if (path === '/warm') {
                        stream.respond({ ':status': 200 });
                        stream.end('warm');
                    } else {
                        stream.respond({ ':status': 200 });
                        stream.end('ok');
                    }
                } catch (e) {
                    try { stream.destroy(e); } catch (_) { }
                }
            });
        });
        svr.start();
        port = svr.address().port;
        baseUrl = 'https://localhost:' + port;
    });

    after(() => {
        if (svr) {
            svr.stop();
            svr = null;
        }
    });

    it('completes exact read(n) larger than the 1MiB stream window', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var size = 2 * 1024 * 1024;
        var stream = session.request({ ':method': 'GET', ':path': '/bytes/' + size });
        var body = stream.read(size);
        assert.ok(body);
        assert.strictEqual(body.length, size);
        assert.strictEqual(body[0], 0x42);
        assert.strictEqual(body[size - 1], 0x42);
        assert.strictEqual(stream.read(1), null);
        session.close();
    });

    it('returns a short exact read at EOF and keeps subsequent reads null', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var size = 1024 * 1024;
        var stream = session.request({ ':method': 'GET', ':path': '/bytes/' + size });
        var body = stream.read(size + 1);
        assert.ok(body);
        assert.strictEqual(body.length, size);
        assert.strictEqual(stream.read(1), null);
        session.close();
    });

    it('does not deadlock exact reads above the 10MiB session gate', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var size = 11 * 1024 * 1024;
        var stream = session.request({ ':method': 'GET', ':path': '/bytes/' + size });
        var got = 0;
        var rounds = 0;
        while (got < size) {
            var chunk = stream.read(size - got);
            if (!chunk)
                break;
            got += chunk.length;
            assert.ok(chunk.length > 0);
            if (++rounds > 64)
                assert.fail('exact read loop did not terminate');
        }
        assert.strictEqual(got, size);
        assert.strictEqual(stream.read(1), null);
        session.close();
    });

    it('read(0) and readBuffer(0) return null without consuming body', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var stream = session.request({ ':method': 'GET', ':path': '/events' });
        assert.strictEqual(stream.read(0), null);
        assert.strictEqual(stream.readBuffer(0), null);
        var body = stream.readAll();
        assert.strictEqual(body.toString(), 'abcdef');
        session.close();
    });

    it('releases session inbound budget for unread request bodies', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var size = 900 * 1024;
        var payload = Buffer.alloc(size, 0x41);
        // 14 * 900KiB > 10MiB session gate; the server never reads the body.
        for (var i = 0; i < 14; i++) {
            var stream = session.request({ ':method': 'POST', ':path': '/unread' });
            stream.end(payload);
            var body = stream.readAll();
            assert.strictEqual(body.toString(), 'ok');
        }
        session.close();
    });

    it('releases session inbound budget for unread closed responses', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var held = [];
        // 14 * 800KiB responses > 10MiB; keep the closed streams referenced so
        // the queue is not freed by GC while testing budget accounting.
        for (var i = 0; i < 14; i++) {
            var stream = session.request({ ':method': 'GET', ':path': '/big-ignore' });
            var first = stream.read(1);
            assert.ok(first && first.length === 1);
            held.push(stream);
        }
        var probe = session.request({ ':method': 'GET', ':path': '/events' });
        assert.strictEqual(probe.readAll().toString(), 'abcdef');
        held.length = 0;
        session.close();
    });

    it('unread streams beyond the session budget do not stall unrelated streams', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var unread = [];
        for (var i = 0; i < 11; i++)
            unread.push(session.request({ ':method': 'GET', ':path': '/bytes/1048576' }));

        // Let the unread streams fill the inbound queues before issuing an
        // unrelated request on the same session.
        coroutine.sleep(50);

        var done = false;
        var result = null;
        var failure = null;
        coroutine.start(function () {
            try {
                var probe = session.request({ ':method': 'GET', ':path': '/warm' });
                var body = probe.readAll();
                result = body ? body.toString() : null;
            } catch (e) {
                failure = e;
            }
            done = true;
        });

        // The probe can wait behind the session reading ~11 MiB of unread
        // DATA through TLS; emulated CI targets need a much larger budget
        // than the local run (loong64ow qemu takes ~10-15s).
        assert.ok(waitUntil(function () { return done; }, 60000),
            'probe stream stalled behind unread streams');
        assert.ifError(failure);
        assert.strictEqual(result, 'warm');

        session.destroy();
        session.close();
    });

    it('enforces session memory budget on unread streams', () => {
        var session = http2.connect(baseUrl, connectOpts);
        var streams = [];
        // 24 unread 1 MiB streams are enough to exceed the 10 MiB session
        // budget; keeping the count small bounds the TLS work on emulated CI
        // targets while still requiring multiple streams to be reset.
        var streamCount = 24;
        var minReset = 8;
        for (var i = 0; i < streamCount; i++)
            streams.push(session.request({ ':method': 'GET', ':path': '/bytes/1048576' }));
        // Filling the 10 MiB session budget (and the resets that follow it)
        // moves ~10 MiB+ through TLS before enough streams are reset; the
        // slowest emulated CI target (loong64ow under qemu) needs ~17-25s.
        assert.ok(waitUntil(function () {
            var reset = 0;
            for (var j = 0; j < streams.length; j++)
                if (streams[j].destroyed)
                    reset++;
            return reset >= minReset;
        }, 90000), 'unread streams were not bounded/reset by session memory budget');
        var destroyed = 0, closed = 0;
        for (var k = 0; k < streams.length; k++) {
            if (streams[k].destroyed)
                destroyed++;
            if (streams[k].closed)
                closed++;
        }
        assert.ok(destroyed >= minReset,
            'too few streams reset: destroyed=' + destroyed + ' closed=' + closed);
        var probe = session.request({ ':method': 'GET', ':path': '/warm' });
        assert.strictEqual(probe.readAll().toString(), 'warm');
        session.destroy();
        session.close();
    });
});
