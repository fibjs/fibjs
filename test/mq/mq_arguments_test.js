// Parameter-union, pipe, body-reuse, memory-stream and handler-argument
// cases moved out of mq_test.js to keep the file under the line budget.
var { describe, it, xit, after } = require('node:test');
var assert = require('assert');

var test_util = require('../test_util');

var mq = require('mq');
var http = require('http');
var net = require('net');
var io = require('io');
var os = require('os');
var util = require('util');
var coroutine = require('coroutine');

var m = new mq.Message();
var htm = new http.Request();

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
var v = new Buffer('abcd');

var p2r_tests = {
    "/": {
        "/": [
            "/"
        ],
        "/route": null
    },
    "/test": {
        "/test": [
            "/test"
        ],
        "/route": null,
        "/test/route": null,
        "/test/": [
            "/test/"
        ]
    },
    "/test/": {
        "/test": [
            "/test"
        ],
        "/test/": [
            "/test/"
        ],
        "/test//": null
    },
    "/:test": {
        "/route": [
            "/route",
            "route"
        ],
        "/another": [
            "/another",
            "another"
        ],
        "/something/else": null,
        "/route.json": [
            "/route.json",
            "route.json"
        ],
        "/something%2Felse": [
            "/something%2Felse",
            "something/else"
        ],
        "/something%2Felse%2Fmore": [
            "/something%2Felse%2Fmore",
            "something/else/more"
        ],
        "/;,:@&=+$-_.!~*()": [
            "/;,:@&=+$-_.!~*()",
            ";,:@&=+$-_.!~*()"
        ]
    },
    "/:test?": {
        "/route": [
            "/route",
            "route"
        ],
        "/route/nested": null,
        "/": [
            "/"
        ],
        "//": null
    },
    "/:test?/bar": {
        "/foo/bar": [
            "/foo/bar",
            "foo"
        ]
    },
    "/:test?-bar": {
        "/-bar": [
            "/-bar"
        ],
        "/foo-bar": [
            "/foo-bar",
            "foo"
        ]
    },
    "/:test+": {
        "/": null,
        "/route": [
            "/route",
            "route"
        ],
        "/some/basic/route": [
            "/some/basic/route",
            "some/basic/route"
        ],
        "//": null
    },
    "/:test(\\d+)+": {
        "/abc/456/789": null,
        "/123/456/789": [
            "/123/456/789",
            "123/456/789"
        ]
    },
    "/route.:ext(json|xml)+": {
        "/route": null,
        "/route.json": [
            "/route.json",
            "json"
        ],
        "/route.xml.json": [
            "/route.xml.json",
            "xml.json"
        ],
        "/route.html": null
    },
    "/:test*": {
        "/": [
            "/"
        ],
        "//": null,
        "/route": [
            "/route",
            "route"
        ],
        "/some/basic/route": [
            "/some/basic/route",
            "some/basic/route"
        ]
    },
    "/route.:ext([a-z]+)*": {
        "/route": [
            "/route"
        ],
        "/route.json": [
            "/route.json",
            "json"
        ],
        "/route.json.xml": [
            "/route.json.xml",
            "json.xml"
        ],
        "/route.123": null
    },
    "/:test(\\d+)": {
        "/123": [
            "/123",
            "123"
        ],
        "/abc": null,
        "/123/abc": null
    },
    "/:test(.*)": {
        "/anything/goes/here": [
            "/anything/goes/here",
            "anything/goes/here"
        ],
        "/;,:@&=/+$-_.!/~*()": [
            "/;,:@&=/+$-_.!/~*()",
            ";,:@&=/+$-_.!/~*()"
        ]
    },
    "/:route([a-z]+)": {
        "/abcde": [
            "/abcde",
            "abcde"
        ],
        "/12345": null
    },
    "/:route(this|that)": {
        "/this": [
            "/this",
            "this"
        ],
        "/that": [
            "/that",
            "that"
        ],
        "/foo": null
    },
    "/:path(abc|xyz)*": {
        "/abc": [
            "/abc",
            "abc"
        ],
        "/abc/abc": [
            "/abc/abc",
            "abc/abc"
        ],
        "/xyz/xyz": [
            "/xyz/xyz",
            "xyz/xyz"
        ],
        "/abc/xyz": [
            "/abc/xyz",
            "abc/xyz"
        ],
        "/abc/xyz/abc/xyz": [
            "/abc/xyz/abc/xyz",
            "abc/xyz/abc/xyz"
        ],
        "/xyzxyz": null
    },
    "test": {
        "test": [
            "test"
        ],
        "/test": null
    },
    ":test": {
        "route": [
            "route",
            "route"
        ],
        "/route": null,
        "route/": [
            "route/",
            "route"
        ]
    },
    ":test?": {
        "route": [
            "route",
            "route"
        ],
        "/route": null,
        "": [
            ""
        ],
        "route/foobar": null
    },
    "/test.json": {
        "/test.json": [
            "/test.json"
        ],
        "/route.json": null
    },
    "/:test.json": {
        "/.json": null,
        "/test.json": [
            "/test.json",
            "test"
        ],
        "/route.json": [
            "/route.json",
            "route"
        ],
        "/route.json.json": [
            "/route.json.json",
            "route.json"
        ]
    },
    "/test.:format": {
        "/test.html": [
            "/test.html",
            "html"
        ],
        "/test.hbs.html": null
    },
    "/test.:format.:format": {
        "/test.html": null,
        "/test.hbs.html": [
            "/test.hbs.html",
            "hbs",
            "html"
        ]
    },
    "/test.:format+": {
        "/test.html": [
            "/test.html",
            "html"
        ],
        "/test.hbs.html": [
            "/test.hbs.html",
            "hbs.html"
        ]
    },
    "/test.:format.": {
        "/test.html.": [
            "/test.html.",
            "html"
        ],
        "/test.hbs.html": null
    },
    "/:test.:format": {
        "/route.html": [
            "/route.html",
            "route",
            "html"
        ],
        "/route": null,
        "/route.html.json": [
            "/route.html.json",
            "route.html",
            "json"
        ]
    },
    "/:test.:format?": {
        "/route": [
            "/route",
            "route"
        ],
        "/route.json": [
            "/route.json",
            "route",
            "json"
        ],
        "/route.json.html": [
            "/route.json.html",
            "route.json",
            "html"
        ]
    },
    "/(\\d+)": {
        "/123": [
            "/123",
            "123"
        ],
        "/abc": null,
        "/123/abc": null
    },
    "/(\\d+)?": {
        "/": [
            "/"
        ],
        "/123": [
            "/123",
            "123"
        ]
    },
    "/(.*)": {
        "/": [
            "/"
        ],
        "/route": [
            "/route",
            "route"
        ],
        "/route/nested": [
            "/route/nested",
            "route/nested"
        ]
    },
    "/test(.*)": {
        "/test": [
            "/test"
        ],
        "/test/": [
            "/test/",
            "/"
        ],
        "/test/route": [
            "/test/route",
            "/route",
        ],
        "/test/route/nested": [
            "/test/route/nested",
            "/route/nested"
        ]
    },
    "/route\\(\\\\(\\d+\\\\)\\)": {
        "/route(\\123\\)": [
            "/route(\\123\\)",
            "123\\"
        ]
    },
    "/\\(testing\\)": {
        "/testing": null,
        "/(testing)": [
            "/(testing)"
        ]
    },
    "/.+\\*?=^!:${}\\[\\]|": {
        "/.+*?=^!:${}[]|": [
            "/.+*?=^!:${}[]|"
        ]
    },
    "/*": {
        "": null,
        "/": [
            "/"
        ],
        "/foo/bar": [
            "/foo/bar",
            "foo/bar"
        ]
    },
    "/foo/*": {
        "": null,
        "/test": null,
        "/foo": null,
        "/foo/": [
            "/foo/"
        ],
        "/foo/bar": [
            "/foo/bar",
            "bar"
        ]
    },
    "/:foo/*": {
        "": null,
        "/test": null,
        "/foo": null,
        "/foo/": [
            "/foo/",
            "foo"
        ],
        "/foo/bar": [
            "/foo/bar",
            "foo",
            "bar"
        ]
    },
    "/(apple-)?icon-:res(\\d+).png": {
        "/icon-240.png": [
            "/icon-240.png",
            "240"
        ],
        "/apple-icon-240.png": [
            "/apple-icon-240.png",
            "apple-",
            "240"
        ]
    },
    "/:foo/:bar": {
        "/match/route": [
            "/match/route",
            "match",
            "route"
        ]
    },
    "/:remote([\\w.-]+)/:user([\\w-]+)": {
        "/endpoint/user": [
            "/endpoint/user",
            "endpoint",
            "user"
        ],
        "/endpoint/user-name": [
            "/endpoint/user-name",
            "endpoint",
            "user-name"
        ],
        "/foo.bar/user-name": [
            "/foo.bar/user-name",
            "foo.bar",
            "user-name"
        ]
    },
    "/:foo\\?": {
        "/route?": [
            "/route?",
            "route"
        ]
    },
    "/:foo+baz": {
        "/foobaz": [
            "/foobaz",
            "foo"
        ],
        "/foo/barbaz": [
            "/foo/barbaz",
            "foo/bar"
        ],
        "/baz": null
    },
    "/:pre?baz": {
        "/foobaz": [
            "/foobaz",
            "foo"
        ],
        "/baz": [
            "/baz"
        ]
    },
    "/:foo\\(:bar?\\)": {
        "/hello(world)": [
            "/hello(world)",
            "hello",
            "world"
        ],
        "/hello()": [
            "/hello()",
            "hello"
        ]
    },
    "/:postType(video|audio|text)(\\+.+)?": {
        "/video": [
            "/video",
            "video"
        ],
        "/video+test": [
            "/video+test",
            "video",
            "+test"
        ],
        "/video+": null
    },
    "/:foo": {
        "/café": [
            "/café",
            "café"
        ]
    }
};

var p2r_sub_tests = {
    "/test|/hello": {
        "/": null,
        "/test/hello": [
            "/hello"
        ]
    },
    "/test|/": {
        "/": null,
        "/test/": [
            "/"
        ],
        "/test": [
            ""
        ]
    }
};

var p2r_host_tests = {
    "test.com": {
        "test.com": ["test.com"],
        "test.com:80": ["test.com:80"],
        "www.test.com": null,
        "test1.com": null
    },
    "*.test.com": {
        "test.com": null,
        "www.test.com": ["www.test.com", "www"],
        "sub.www.test.com": null,
        "test1.com": null
    },
    "w*.test.com": {
        "test.com": null,
        "web.test.com": ["web.test.com", "eb"],
        "web.test.com:8080": ["web.test.com:8080", "eb"],
        "test1.com": null
    },
    "www.*.test.com": {
        "test.com": null,
        "www.api.test.com": ["www.api.test.com", "api"],
        "test1.com": null
    }
};

var n;

function hdlr1(v) {
    n = n | 1;
}

function hdlr2(v) {
    n = n | 2;
}

function hdlr3(v) {
    n = n | 4;
}



// The mq handler parameter unions (Handler|Handler[]|Function|Object|String)
// in every call form, plus the routing captures and the async union
// discipline under repeat/concurrent calls.
describe('the mq parameter unions', () => {
    var mq_ = require('mq');
    var http_ = require('http');
    var test_util_ = require('../test_util');

    function callbackForm(invoke) {
        var got;
        invoke(function (err, res) {
            got = { err: err, res: res };
        });
        assert.ok(test_util_.waitUntil(function () { return got !== undefined; }),
            'the callback form did not complete');
        return got;
    }

    function asyncForm(promise) {
        var got;
        promise.then(function (res) {
            got = { res: res };
        }, function (err) {
            got = { err: err };
        });
        assert.ok(test_util_.waitUntil(function () { return got !== undefined; }),
            'the async form did not complete');
        return got;
    }

    it('mq.invoke accepts a handler in the primary and callback forms', () => {
        var seen = [];
        var msg = new mq_.Message();
        msg.value = 'primary';

        mq_.invoke(function (v) { seen.push(v.value); }, msg);
        assert.deepEqual(seen, ['primary']);

        var r = callbackForm(cb => mq_.invoke(function (v) { seen.push(v.value); }, msg, cb));
        assert.isNull(r.err);
        assert.deepEqual(seen, ['primary', 'primary']);
    });

    it('mq.invokeSync/invokeAsync accept every handler shape', () => {
        var shapes = [
            function (v) { return undefined; },
            new mq_.Handler(function (v) { return undefined; }),
            [function (v) { return undefined; }],
            { 'a': function (v) { return undefined; } }
        ];

        shapes.forEach((hdlr, i) => {
            var msg = new mq_.Message();
            msg.value = i === shapes.length - 1 ? 'a' : 'v';

            mq_.invokeSync(hdlr, msg);
            assert.isUndefined(asyncForm(mq_.invokeAsync(hdlr, msg)).err, 'shape ' + i);

            var r = callbackForm(cb => mq_.invoke(hdlr, msg, cb));
            assert.isNull(r.err, 'shape ' + i);
        });
    });

    it('mq.invoke rejects a value no handler alternative accepts', () => {
        var msg = new mq_.Message();
        assert.throws(() => mq_.invokeSync(123, msg));
        assert.throws(() => mq_.invoke(123, msg));
    });

    it('Chain.append accepts the handler, the array and the function', () => {
        var set = function (v) { v.value = 'set'; };
        var chain = new mq_.Chain([set]);

        chain.append(set);
        chain.append([set]);
        chain.append(new mq_.Handler(set));

        var msg = new mq_.Message();
        msg.value = 'before';
        mq_.invoke(chain, msg);
        assert.equal(msg.value, 'set');
    });

    it('a routing template hands its captures to the handler before res', () => {
        var captures = null;
        var params = null;
        var routing = new mq_.Routing();

        routing.get('/x/:id/:name', function (req, id, name, res) {
            captures = [id, name, typeof res];
            params = req.params;
            res.write('id=' + id + ',name=' + name);
        });
        routing.get('/plain', function (req, res) {
            res.write('plain:' + typeof res);
        });

        var svr = http_.createServer(routing);
        svr.listen(0);
        test_util_.push(svr.socket);

        try {
            var port = svr.address().port;
            var got;

            http_.get('http://127.0.0.1:' + port + '/x/42/a%20b', function (r) {
                got = { status: r.statusCode, body: r.readAll().toString() };
            });
            assert.ok(test_util_.waitUntil(function () { return got !== undefined; }));
            assert.equal(got.status, 200);
            assert.equal(got.body, 'id=42,name=a b');
            assert.deepEqual(captures, ['42', 'a b', 'object']);
            assert.equal(params.length, 2);
            assert.equal(params[0], '42');
            assert.equal(params[1], 'a b');

            // a route without captures still receives the response
            got = undefined;
            http_.get('http://127.0.0.1:' + port + '/plain', function (r) {
                got = { status: r.statusCode, body: r.readAll().toString() };
            });
            assert.ok(test_util_.waitUntil(function () { return got !== undefined; }));
            assert.equal(got.body, 'plain:object');
        } finally {
            svr.close();
        }
    });

    it('keeps each call\'s payload on its own call (repeat)', () => {
        for (var i = 0; i < 200; i++) {
            var msg = new mq_.Message();
            msg.value = 'r' + i;

            var seen = null;
            var fn = function (v) { seen = v.value; };
            var map = {};
            map[msg.value] = fn;

            var hdlr = i % 4 === 0 ? fn
                : i % 4 === 1 ? new mq_.Handler(fn)
                    : i % 4 === 2 ? [fn]
                        : map;

            if (i % 2)
                mq_.invokeSync(hdlr, msg);
            else
                mq_.invoke(hdlr, msg);

            assert.equal(seen, 'r' + i, 'iteration ' + i + ' kept its own payload');
        }
    });

    it('keeps concurrent async calls isolated', () => {
        var N = 32;
        var seen = {};
        var pending = 0;
        var settled = 0;

        for (var i = 0; i < N; i++) {
            (function (i) {
                var msg = new mq_.Message();
                msg.value = 'c' + i;
                pending++;

                mq_.invokeAsync(function (v) { seen[v.value] = true; }, msg).then(function () {
                    settled++;
                }, function () {
                    settled++;
                });
            })(i);
        }

        assert.ok(test_util_.waitUntil(function () { return settled === pending; }, 3000),
            'every concurrent invoke completed');
        assert.equal(Object.keys(seen).length, N, 'each concurrent call saw its own message');
    });

    it('roots handler wrappers across the async phase', () => {
        var N = 32;
        var seen = {};
        var pending = 0;
        var settled = 0;

        for (var i = 0; i < N; i++) {
            (function (i) {
                var msg = new mq_.Message();
                msg.value = 'g' + i;
                var fn = function (v) { seen[v.value] = true; };
                var map = {};
                map[msg.value] = fn;

                // cover the function, array (Chain), map (Routing) and class
                // handler forms: each one is converted to a native Handler in
                // the sync phase and must keep its wrapper alive across the
                // async phase.
                var hdlr = i % 4 === 0 ? fn
                    : i % 4 === 1 ? [fn]
                        : i % 4 === 2 ? map
                            : new mq_.Handler(fn);

                pending++;
                mq_.invokeAsync(hdlr, msg).then(function () {
                    settled++;
                }, function () {
                    settled++;
                });
            })(i);
        }

        // A handler's JS function lives in a private slot of its weak wrapper
        // (object_base::wrap). Force a full GC while the calls are pending: an
        // unrooted wrapper is collected here and its handler dispatches nothing
        // when the continuation resumes.
        // Use gc(), not v8.takeSnapshot(): a heap snapshot of the whole
        // full-suite isolate costs hundreds of megabytes of transient graph
        // objects on memory-constrained runners.
        gc();

        assert.ok(test_util_.waitUntil(function () { return settled === pending; }, 3000),
            'every concurrent invoke completed');
        assert.equal(Object.keys(seen).length, N, 'every handler ran after the forced GC');
    });

    it('releases a handler wrapper once it is no longer referenced', () => {
        var coroutine_ = require('coroutine');
        var ref;

        (function () {
            var capture;
            var fn = function (v) { return capture.self; };

            (function () {
                var handler = new mq_.Handler(fn);
                capture = { self: handler };
                ref = new WeakRef(handler);
                handler = null;
            })();
        })();

        // leave the job that created the WeakRef, then force a full GC
        coroutine_.sleep(1);
        gc();
        coroutine_.sleep(1);

        assert.strictEqual(ref.deref(), undefined,
            'a handler wrapper must be collectable after JS drops it');
    });
});

describe("Message.pipe destination (union call forms)", () => {
    it("pipe copies the body into the destination and returns it", () => {
        var src = new io.MemoryStream();
        src.write(Buffer.from('body'));
        src.rewind();

        var msg = new mq.Message();
        msg.body = src;

        var dst = new io.MemoryStream();
        assert.strictEqual(msg.pipe(dst), dst);

        require('coroutine').sleep(20);
        dst.rewind();
        assert.strictEqual(dst.readAll().toString(), 'body');
    });

    it("pipe accepts a node:stream destination", () => {
        var stream = require('stream');
        var src = new io.MemoryStream();
        src.write(Buffer.from('body'));
        src.rewind();

        var msg = new mq.Message();
        msg.body = src;

        var dst = new stream.PassThrough();
        var chunks = [];
        dst.on('data', (data) => chunks.push(data.toString()));

        assert.strictEqual(msg.pipe(dst), dst);

        require('coroutine').sleep(20);
        assert.strictEqual(chunks.join(''), 'body');
    });

    it("pipe rejects a non-stream destination", () => {
        var msg = new mq.Message();

        assert.throws(() => msg.pipe('not-a-stream'), { name: 'TypeError' });
        assert.throws(() => msg.pipe(), { name: 'TypeError' });
    });
});

// Message / MemoryStream hot-path semantics and the chain execution mode,
// merged from the former message_stream_perf_test.js. These cases guard the
// semantics behind the throughput work, not benchmark numbers:
//   - Message::clear()/text()/json() may reuse an exclusively owned body, but
//     must never lose or mix bytes or rewrite a body the caller still holds;
//   - MemoryStream::end() completes on the caller's stack, so bytes, ended
//     flag, length and event counts are unchanged;
//   - readBuffer()/readInto() keep the short-read and EOF behavior;
//   - js_run() keeps a chain of JS handlers on one schedulable JS fiber.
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
            var s = 'line' + i + (i % 7 === 0 ? '-0123456789abcdef' : '');
            m.write(s);
            assert.equal(bodyText(m), s);
            m.clear();
        }
    });
});

describe('concurrent body consume', () => {
    it('a streaming body accepts exactly one consumer across 50 rounds', () => {
        var srv = new net.Server(0, (conn) => {
            conn.write('hello ');
            coroutine.sleep(5);
            conn.write('world');
            conn.close();
        });
        srv.start();
        try {
            var port = srv.address().port;
            for (var round = 0; round < 50; round++) {
                var sock = new net.Socket();
                sock.connect(port, '127.0.0.1');
                var bs = new io.BufferedStream(sock);
                var msg = new mq.Message();
                msg.body = bs;

                assert.equal(msg.bodyUsed, false);
                var results = coroutine.parallel([0, 1], () => {
                    try {
                        return { value: msg.text() };
                    } catch (e) {
                        return { error: e };
                    }
                });

                var values = results.filter((r) => r.value !== undefined);
                var errors = results.filter((r) => r.error !== undefined);
                assert.equal(values.length, 1, 'round ' + round);
                assert.equal(values[0].value, 'hello world');
                assert.equal(errors.length, 1, 'round ' + round);
                assert.equal(errors[0].error.name, 'TypeError');
                assert.equal(errors[0].error.code, 'ERR_INVALID_STATE');
                assert.ok(String(errors[0].error.message).indexOf('body has already been consumed') >= 0);
                assert.equal(msg.bodyUsed, true);
                sock.close();
                bs.close();
            }
        } finally {
            srv.stop();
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

