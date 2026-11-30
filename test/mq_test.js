var { describe, it, xit, after } = require('node:test');
var assert = require('assert');

var test_util = require('./test_util');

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

describe("mq", () => {
    it("create Message", () => {
        var m = new mq.Message();
    });

    describe("Message arrayBuffer", () => {
        it("should return empty ArrayBuffer for empty message", () => {
            var m = new mq.Message();
            var buf = m.arrayBuffer();
            assert.ok(buf instanceof ArrayBuffer);
            assert.equal(buf.byteLength, 0);
        });

        it("should return ArrayBuffer with correct content after text()", () => {
            var m = new mq.Message();
            m.text("Hello, World!");
            var buf = m.arrayBuffer();
            assert.ok(buf instanceof ArrayBuffer);
            assert.equal(buf.byteLength, 13);
            assert.equal(new TextDecoder().decode(buf), "Hello, World!");
        });

        it("should return ArrayBuffer with correct content for UTF-8 text", () => {
            var m = new mq.Message();
            m.text("测试中文");
            var buf = m.arrayBuffer();
            assert.ok(buf instanceof ArrayBuffer);
            assert.equal(buf.byteLength, 12); // 4 Chinese characters = 12 bytes in UTF-8
            assert.equal(new TextDecoder().decode(buf), "测试中文");
        });

        it("should return ArrayBuffer with correct content after write()", () => {
            var m = new mq.Message();
            m.write(Buffer.from([0x48, 0x65, 0x6c, 0x6c, 0x6f])); // "Hello"
            var buf = m.arrayBuffer();
            assert.ok(buf instanceof ArrayBuffer);
            assert.equal(buf.byteLength, 5);
            var arr = new Uint8Array(buf);
            assert.deepEqual(Array.from(arr), [0x48, 0x65, 0x6c, 0x6c, 0x6f]);
        });

        it("should return ArrayBuffer with binary data", () => {
            var m = new mq.Message();
            m.write(Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe]));
            var buf = m.arrayBuffer();
            assert.ok(buf instanceof ArrayBuffer);
            assert.equal(buf.byteLength, 5);
            var arr = new Uint8Array(buf);
            assert.deepEqual(Array.from(arr), [0x00, 0x01, 0x02, 0xff, 0xfe]);
        });
    });

    it("Message clone should throw for base Message", () => {
        var m = new mq.Message();
        m.write("test data");
        assert.throws(() => {
            m.clone();
        }, (err) => { console.log('PROBE@mq#630 ' + JSON.stringify({ name: err && err.name, code: err && err.code, number: err && err.number, errno: err && err.errno, syscall: err && err.syscall, message: String(err && err.message).slice(0, 90) })); return true; });
    });

    describe("Message setEncoding", () => {
        function message_with(text) {
            var msg = new mq.Message();
            var ms = new io.MemoryStream();
            ms.write(text);
            ms.rewind();
            msg.body = ms;

            return msg;
        }

        it("returns the message and hands the encoding to the body", () => {
            var msg = message_with("hello");

            // returns the message, the way node returns its readable
            assert.equal(msg.setEncoding("utf8"), msg);

            // the body is what decodes: reading it hands back a string from then on
            assert.equal(msg.read(), "hello");
            assert.equal(msg.read(), null);
        });

        it("reads a Buffer without setEncoding", () => {
            var data = message_with("hello").read();

            assert.equal(Buffer.isBuffer(data), true);
            assert.equal(data.toString(), "hello");
        });
    });

    after(test_util.cleanup);

    describe("function handler", () => {
        var n = 0;

        function fun3(v) {
            n = n | 4;
        }

        function fun2(v) {
            n = n | 2;
            return new mq.Handler(fun3);
        }

        function fun1(v) {
            n = n | 1;
            return fun2;
        }

        var jv = new mq.Handler(fun1);

        it("ignores a returned function", () => {
            n = 0;
            assert.equal(jv.invoke(v), null);
            assert.equal(1, n);
        });

        it("ignores a returned Handler", () => {
            n = 0;
            mq.invoke(new mq.Handler(fun2), v);
            assert.equal(2, n);
        });

        it("ignores Chain/Routing/string returns", () => {
            n = 0;
            var values = [
                [() => { n = n | 8; }],
                { '/x': () => { n = n | 16; } },
                '/__fibjs_no_such_handler__'
            ];

            values.forEach((ret) => {
                mq.invoke((v) => {
                    n++;
                    return ret;
                }, v);
            });

            assert.equal(3, n);
        });

        it("mq.invoke only calls the outer function", () => {
            n = 0;
            mq.invoke(jv, v);
            assert.equal(1, n);
        });

        it("ignores a raw async return", () => {
            n = 0;
            mq.invoke(async (v) => {
                n = n | 1;
                return () => { n = n | 2; };
            }, v);
            assert.equal(1, n);
        });

        it("ignores a callback-style return", () => {
            n = 0;
            mq.invoke(util.sync((v, done) => {
                n = n | 1;
                done(null, () => { n = n | 2; });
            }), v);
            assert.equal(1, n);
        });

        it("returning nullHandler does not stop a Chain", () => {
            n = 0;
            mq.invoke(new mq.Chain([
                (v) => { n = n | 1; return mq.nullHandler(); },
                (v) => { n = n | 2; }
            ]), v);
            assert.equal(3, n);
        });
    });

    describe("chain handler", () => {
        it("chain invoke", () => {
            var chain = new mq.Chain([hdlr1, hdlr2, hdlr3]);

            n = 0;
            chain.invoke(v);
            assert.equal(7, n);
        });

        it("create by Handler", () => {
            var chain = new mq.Handler([hdlr1, hdlr2, hdlr3]);

            n = 0;
            chain.invoke(v);
            assert.equal(7, n);
        });

        it("isRouting", () => {
            var chain = new mq.Chain([hdlr1, hdlr2, hdlr3]);
            assert.isFalse(chain.isRouting());

            var chain1 = new mq.Chain([hdlr1, {
                hdlr2,
                hdlr3
            }]);
            assert.isTrue(chain1.isRouting());
        });

        it("run js in same fiber", () => {
            var f;
            var chain = new mq.Handler([() => {
                f = coroutine.current();
            }, () => {
                assert.equal(f, coroutine.current());
            }]);

            chain.invoke(v);
        });

        it("run chain in different fiber", () => {
            var f;
            var chain = new mq.Handler([() => {
                f = coroutine.current();
            }, new mq.Handler([() => {
                assert.notEqual(f, coroutine.current());
            }])]);

            chain.invoke(v);
        });

        xit("params", () => {
            function chain_params(v, p1, p2) {
                assert.equal(v.value, '');
                assert.equal(v.params.length, 2);
                assert.equal(v.params[0], "123");
                assert.equal(v.params[1], "b1234");
                assert.equal(p1, "123");
                assert.equal(p2, "b1234");
            }

            var chain1 = new mq.Chain([chain_params, chain_params, chain_params]);

            var m = new mq.Message();
            m.value = '';
            m.params[0] = '123';
            m.params[1] = 'b1234';
            mq.invoke(chain1, m);
        });

        xit("Message", () => {
            var handler = new mq.Chain([
                (v) => {
                    v.params[0] = {};
                },
                (v) => {
                    assert.isObject(v.params[0]);
                }
            ]);

            var req = new mq.Message();
            req.params.push("aaasssssssssssssss");
            mq.invoke(handler, req);
        });

        it("end chain", () => {
            var n = 0;
            var handler = new mq.Chain([
                (v) => {
                    n = 1;
                },
                (v) => {
                    v.end();
                },
                (v) => {
                    n = 3;
                }
            ]);

            var req = new mq.Message();
            mq.invoke(handler, req);
            assert.equal(1, n);

            var handler1 = new mq.Chain([
                (v) => {
                    n = 2;
                },
                (v) => {
                    v.response.end();
                },
                (v) => {
                    n = 4;
                }
            ]);

            var req = new http.Request();
            mq.invoke(handler1, req);
            assert.equal(2, n);
        });

        it("memory leak", () => {
            var svr = new net.TcpServer(8888, () => { });
            test_util.push(svr.socket);

            test_util.gc();
            var no1 = test_util.countObject('Chain');

            svr.handler = new mq.Chain([(v) => { }, (v) => { }]);

            test_util.gc();
            assert.equal(no1 + 1, test_util.countObject('Chain'));

            svr.handler = (v) => { };
            svr = undefined;

            test_util.gc();
            assert.equal(no1, test_util.countObject('Chain'));
        });
    });

    describe("routing handler", () => {
        function params(v, p1, p2) {
            assert.equal(v.value, '123.a456.html');
            assert.equal(v.params.length, 2);
            assert.equal(v.params[0], "123");
            assert.equal(v.params[1], "a456");
            assert.equal(p1, "123");
            assert.equal(p2, "a456");
            n = 'param: ' + p1 + ',' + p2;
        }

        function params0(v) {
            assert.equal(v.value, 'params0/999.html');
            assert.equal(v.params.length, 0);
            n = 'param0';
        }

        function params1(v, p1) {
            assert.equal(v.value, '789');
            assert.equal(v.params.length, 1);
            assert.equal(v.params[0], "789");
            assert.equal(p1, "789");
            n = 'param1: ' + p1;
        }

        function params2(v, p1, p2) {
            assert.equal(v.value, '');
            assert.equal(v.params.length, 2);
            assert.equal(v.params[0], "123");
            assert.equal(v.params[1], "b456");
            assert.equal(p1, "123");
            assert.equal(p2, "b456");
            n = 'param2: ' + p1 + ',' + p2;
        }

        function params3(v, p1, p2) {
            assert.equal(v.value, '123.b456c789.html');
            assert.equal(v.params.length, 2);
            assert.equal(v.params[0], "123");
            assert.equal(v.params[1], "b456c789");
            assert.equal(p1, "123");
            assert.equal(p2, "b456c789");
            n = 'param3: ' + p1 + ',' + p2;
        }

        var r = new mq.Routing({
            '^a$': hdlr1,
            '^c$': hdlr3,
            '^b$': hdlr2,
            '^params/(([0-9]+)\.(([a-z])?[0-9]+)\.html)$': params,
            '^params0/[0-9]+\.html$': params0,
            '^params1/([0-9]+)\.html$': params1,
            '^params2/([0-9]+)\.(([a-z])?[0-9]+)\.html$': params2,
            '^params3/(([0-9]+)\.(([a-z])?[0-9]+([a-z]([0-9]+)))\.html)$': params3
        });

        it("isRouting", () => {
            assert.isTrue(r.isRouting());
        });

        it("simple path", () => {
            n = 0;

            var m = new mq.Message();
            m.value = 'a';
            mq.invoke(r, m);
            assert.equal(1, n);

            n = 0;
            var m = new mq.Message();
            m.value = 'b';
            mq.invoke(r, m);
            assert.equal(2, n);

            n = 0;
            var m = new mq.Message();
            m.value = 'c';
            mq.invoke(r, m);
            assert.equal(4, n);
        });

        it("regex path", () => {
            var m = new mq.Message();
            m.value = 'params/123.a456.html';
            mq.invoke(r, m);
            assert.equal("param: 123,a456", n);

            var m = new mq.Message();
            m.value = 'params0/999.html';
            mq.invoke(r, m);
            assert.equal("param0", n);

            var m = new mq.Message();
            m.value = 'params1/789.html';
            mq.invoke(r, m);
            assert.equal("param1: 789", n);

            var m = new mq.Message();
            m.value = 'params2/123.b456.html';
            mq.invoke(r, m);
            assert.equal("param2: 123,b456", n);

            var m = new mq.Message();
            m.value = 'params3/123.b456c789.html';
            mq.invoke(r, m);
            assert.equal("param3: 123,b456c789", n);
        });

        it("error path", () => {
            n = 0;
            var m = new mq.Message();
            m.value = 'd';
            assert.throws(() => {
                mq.invoke(r, m);
            }, (err) => { console.log('PROBE@mq#950 ' + JSON.stringify({ name: err && err.name, code: err && err.code, number: err && err.number, errno: err && err.errno, syscall: err && err.syscall, message: String(err && err.message).slice(0, 90) })); return true; });
        });

        it("path to value", () => {
            var r = new mq.Routing({
                "^/api/a$": (v) => { },
                "^/api/a(/.*)$": (v) => { }
            });

            var m = new mq.Message();
            m.value = '/api/a';
            mq.invoke(r, m);
            assert.equal('/api/a', m.value);

            var m = new mq.Message();
            m.value = '/api/a/test';
            mq.invoke(r, m);
            assert.equal('/test', m.value);
        });

        it("get/post method", () => {
            var val = 0;
            var r = new mq.Routing();

            r.get({
                "^/a$": (v) => {
                    val = 1
                }
            });

            r.post("^/a$", (v) => {
                val = 2;
            })

            r.all("^/b$", (v) => {
                val = 3;
            })

            htm.method = "GET";
            htm.value = "/a";
            mq.invoke(r, htm);
            assert.equal(val, 1);

            htm.method = "POST";
            htm.value = "/a";
            mq.invoke(r, htm);
            assert.equal(val, 2);

            htm.method = "ANY_METHOD";
            htm.value = "/b";
            mq.invoke(r, htm);
            assert.equal(val, 3);
        });

        describe("path to regexp", () => {
            function test_route(p, v) {
                var r = null;
                var rt = new mq.Routing();
                rt.append(p, function () {
                    r = Array.prototype.slice.call(arguments);
                    r[0] = v;
                });

                rt.append("^.*$", () => { });

                var m = new mq.Message();
                m.value = v;

                mq.invoke(rt, m);
                return r;
            }

            function test_one(k) {
                it(k, () => {
                    var cases = p2r_tests[k];
                    for (u in cases)
                        assert.deepEqual(test_route(k, u), cases[u]);
                });
            }

            for (k in p2r_tests)
                test_one(k);

            function test_sub_route(p, p1, v) {
                var r = null;
                var rt = new mq.Routing();
                var sub_routing = {};

                sub_routing[p1] = function (req) {
                    r = Array.prototype.slice.call(arguments);
                    r[0] = req.value;
                };

                sub_routing["^.*$"] = () => { };

                rt.append(p, sub_routing);
                rt.append("^.*$", () => { });

                var m = new mq.Message();
                m.value = v;

                mq.invoke(rt, m);
                return r;
            }

            function test_one_sub(k) {
                it(k, () => {
                    var ks = k.split('|');
                    var cases = p2r_sub_tests[k];
                    for (u in cases)
                        assert.deepEqual(test_sub_route(ks[0], ks[1], u), cases[u]);
                });
            }

            for (k in p2r_sub_tests)
                test_one_sub(k);

            function test_host_route(p, v) {
                var r = null;
                var rt = new mq.Routing();
                rt.append("host", p, function (v1) {
                    r = Array.prototype.slice.call(arguments);
                    r[0] = v;
                    assert.equal(v1.value, '/test');
                    // strip trailing res (HttpResponse injected by JSHandler)
                    if (r.length > 0 && r[r.length - 1] instanceof http.Response)
                        r.pop();
                });

                rt.append("^.*$", () => { });

                var m = new http.Request();
                m.value = '/test';
                m.appendHeader('host', v);

                mq.invoke(rt, m);
                return r;
            }

            function test_one_host(k) {
                it("host: " + k, () => {
                    var cases = p2r_host_tests[k];
                    for (u in cases)
                        assert.deepEqual(test_host_route(k, u), cases[u]);
                });
            }

            for (k in p2r_host_tests)
                test_one_host(k);

            it("named params keep positional semantics", () => {
                var params;
                var rt = new mq.Routing({ "/users/:userId/posts/:slug": function (req) {
                    params = req.params;
                }});
                var m = new mq.Message();

                m.value = '/users/123/posts/hello%20world';
                mq.invoke(rt, m);

                assert.equal(params.length, 2);
                assert.equal(params[0], '123');
                assert.equal(params[1], 'hello world');
                assert.equal(params.userId, '123');
                assert.equal(params.slug, 'hello world');
            });

            it("named params edge cases", () => {
                var lastParams;
                var rt = new mq.Routing({
                    "/users/:userId/posts/:slug": function (req) {
                        lastParams = req.params;
                    }
                });

                var m = new mq.Message();
                m.value = '/users/123/posts/hello%20world';
                mq.invoke(rt, m);
                assert.equal(lastParams.length, 2);
                assert.equal(lastParams[0], '123');
                assert.equal(lastParams[1], 'hello world');
                assert.equal(lastParams.userId, '123');
                assert.equal(lastParams.slug, 'hello world');

                m = new mq.Message();
                m.value = '/users/456/posts/world';
                mq.invoke(rt, m);
                assert.equal(lastParams.length, 2);
                assert.equal(lastParams[0], '456');
                assert.equal(lastParams[1], 'world');
                assert.equal(lastParams.userId, '456');
                assert.equal(lastParams.slug, 'world');

                var duplicateParams;
                var duplicateRt = new mq.Routing({
                    "/:id/:id": function (req) {
                        duplicateParams = req.params;
                    }
                });

                m = new mq.Message();
                m.value = '/alpha/beta';
                mq.invoke(duplicateRt, m);
                assert.equal(duplicateParams.length, 2);
                assert.equal(duplicateParams[0], 'alpha');
                assert.equal(duplicateParams[1], 'beta');
                assert.equal(duplicateParams.id, 'alpha');

                var literalColonParams;
                var literalColonRt = new mq.Routing({
                    "/v1/:name/:version": function (req) {
                        literalColonParams = req.params;
                    }
                });

                m = new mq.Message();
                m.value = '/v1/alpha/1.2.3';
                mq.invoke(literalColonRt, m);
                assert.equal(literalColonParams.name, 'alpha');
                assert.equal(literalColonParams.version, '1.2.3');

                var nestedParams;
                var nestedRt = new mq.Routing({
                    "/projects/:projectId/settings/:section": function (req) {
                        nestedParams = req.params;
                    }
                });

                m = new mq.Message();
                m.value = '/projects/alpha/settings/profile';
                mq.invoke(nestedRt, m);
                assert.equal(nestedParams.projectId, 'alpha');
                assert.equal(nestedParams.section, 'profile');
                assert.equal(nestedParams[0], 'alpha');
                assert.equal(nestedParams[1], 'profile');
            });

            // Verify res is appended after route params when message is HttpRequest
            describe("HttpRequest route args include res", () => {
                it("no capture groups: handler receives (req, res)", () => {
                    var args;
                    var rt = new mq.Routing({ "^/foo$": function () {
                        args = Array.prototype.slice.call(arguments);
                    }});
                    var m = new http.Request();
                    m.value = '/foo';
                    mq.invoke(rt, m);
                    assert.equal(args.length, 2);
                    assert.ok(args[0] instanceof http.Request);
                    assert.ok(args[1] instanceof http.Response);
                });

                it("one capture group: handler receives (req, p1, res)", () => {
                    var args;
                    var rt = new mq.Routing({ "^/api/(.+)$": function () {
                        args = Array.prototype.slice.call(arguments);
                    }});
                    var m = new http.Request();
                    m.value = '/api/users';
                    mq.invoke(rt, m);
                    assert.equal(args.length, 3);
                    assert.ok(args[0] instanceof http.Request);
                    assert.equal(args[1], 'users');
                    assert.ok(args[2] instanceof http.Response);
                });

                it("two capture groups: handler receives (req, p1, p2, res)", () => {
                    var args;
                    var rt = new mq.Routing({ "^/api/([^/]+)/([^/]+)$": function () {
                        args = Array.prototype.slice.call(arguments);
                    }});
                    var m = new http.Request();
                    m.value = '/api/users/123';
                    mq.invoke(rt, m);
                    assert.equal(args.length, 4);
                    assert.ok(args[0] instanceof http.Request);
                    assert.equal(args[1], 'users');
                    assert.equal(args[2], '123');
                    assert.ok(args[3] instanceof http.Response);
                });

                it("mq.Message has no res injected", () => {
                    var args;
                    var rt = new mq.Routing({ "^/api/(.+)$": function () {
                        args = Array.prototype.slice.call(arguments);
                    }});
                    var m = new mq.Message();
                    m.value = '/api/hello';
                    mq.invoke(rt, m);
                    assert.equal(args.length, 2);
                    assert.ok(args[0] instanceof mq.Message);
                    assert.equal(args[1], 'hello');
                });
            });
        });

        describe("order", () => {
            it("map append", () => {
                var r = new mq.Routing({
                    "^/api/a(/.*)$": (v) => { },
                    "^/api/(.*)$": (v) => { }
                });

                var m = new mq.Message();
                m.value = '/api/a/';
                mq.invoke(r, m);
                assert.equal('/', m.value);
            });

            it("append", () => {
                var r = new mq.Routing();

                r.append("^/api/a(/.*)$", (v) => { });
                r.append("^/api/(.*)$", (v) => { });

                var m = new mq.Message();
                m.value = '/api/a/';
                mq.invoke(r, m);
                assert.equal('/', m.value);
            });

            it("append route", () => {
                var r1 = new mq.Routing({
                    "^/api/a(/.*)$": (v) => { },
                    "^/api/(.*)$": (v) => { }
                });

                var r = new mq.Routing();
                r.append(r1);

                var m = new mq.Message();
                m.value = '/api/a/';
                mq.invoke(r, m);
                assert.equal('/', m.value);
            });
        });

        it("memory leak", () => {
            test_util.gc();

            var svr = new net.TcpServer(8890, () => { });
            test_util.push(svr.socket);

            test_util.gc();
            var no1 = test_util.countObject('Routing');

            svr.handler = new mq.Routing({
                "^/api/a$": (v) => { },
                "^/api/a(/.*)$": (v) => { }
            });

            test_util.gc();
            assert.equal(no1 + 1, test_util.countObject('Routing'));

            svr.handler = (v) => { };
            svr = undefined;

            test_util.gc();
            assert.equal(no1, test_util.countObject('Routing'));
        });

        it("memory leak 1", () => {
            var no1 = test_util.countObject('Chain');
            var no2 = test_util.countObject('Routing');
            (() => {
                var hdlr = new mq.Chain([
                    () => {
                        void hdlr;
                    },
                    new mq.Routing({
                        'a': () => {
                            void hdlr;
                        }
                    })
                ]);

                assert.equal(no1 + 1, test_util.countObject('Chain'));
                assert.equal(no2 + 1, test_util.countObject('Routing'));
            })();

            test_util.gc();
            assert.equal(no1, test_util.countObject('Chain'));
            assert.equal(no2, test_util.countObject('Routing'));
        });

        it("memory leak 2", () => {
            var c;
            var closed = false;
            // The server, its Chain and the Event stay reachable until the
            // final assertion. Relying on the stopped server's internal
            // references made the count depend on when GC happened to collect
            // the timer closure.
            var svr;

            test_util.gc();

            var no1 = test_util.countObject('Chain');
            var no2 = test_util.countObject('Routing');
            var no3 = test_util.countObject('Event');

            (() => {
                var data = new coroutine.Event();
                svr = new http.Server(8892, new mq.Chain([
                    () => {
                        void hdlr;
                    },
                    new mq.Routing({
                        'a': (r) => {
                            r.response.write(data);
                            void hdlr;
                        }
                    })
                ]));

                assert.equal(no1 + 1, test_util.countObject('Chain'));
                assert.equal(no2 + 1, test_util.countObject('Routing'));
                assert.equal(no3 + 1, test_util.countObject('Event'));

                svr.start();

                setTimeout(() => {
                    c = net.connect('tcp://127.0.0.1:8892');
                    svr.stop();
                    closed = true;
                }, 10);
            })();

            assert.equal(closed, false);
            assert.equal(no1 + 1, test_util.countObject('Chain'));
            assert.equal(no2 + 1, test_util.countObject('Routing'));
            assert.equal(no3 + 1, test_util.countObject('Event'));

            test_util.gc();
            assert.equal(closed, true);
            assert.equal(no1 + 1, test_util.countObject('Chain'));
            assert.equal(no2 + 1, test_util.countObject('Routing'));
            assert.equal(no3 + 1, test_util.countObject('Event'));

            c.close();

            svr = undefined;

            test_util.gc();
            assert.equal(no1, test_util.countObject('Chain'));
            assert.equal(no2, test_util.countObject('Routing'));
            assert.equal(no3, test_util.countObject('Event'));
        });
    });

    it("sync(func)", () => {
        var n = 100;

        mq.invoke(util.sync((v, done) => {
            function delayend() {
                assert.equal(n, 100);
                n = 200;
                done();
            }
            setTimeout(delayend, 10);
        }), m);
        assert.equal(n, 200);

        n = 300;
        mq.invoke(util.sync((v, done) => {
            assert.equal(n, 300);
            n = 400;
            done();
        }), m);
        assert.equal(n, 400);
    });

    it("sync(func) with params", () => {
        var n;
        var r = new mq.Routing({
            '/:a/:b': util.sync(function (req, a, b, done) {
                n = a + b;
                done();
            })
        });

        var msg = new mq.Message();
        msg.value = '/123/456';
        mq.invoke(r, msg);
        assert.equal(n, '123456');
    });

    describe("async function", () => {
        it("async function handler", () => {
            var n = 100;

            var msg = new mq.Message();
            msg.value = '/123/456';

            mq.invoke(async (v) => {
                n = 200;
                await coroutine.sleepAsync(10);
                n = 300;
            }, msg);

            assert.equal(n, 300);
        });

        it("async function handler in chain", () => {
            var n = 100;

            var msg = new mq.Message();
            msg.value = '/123/456';

            mq.invoke([
                async (v) => {
                    n = 200;
                    await coroutine.sleepAsync(10);
                    n = 300;
                }
            ], msg);

            assert.equal(n, 300);
        });

        it("async function handler in routing", () => {
            var n = 100;

            var msg = new mq.Message();
            msg.value = '/123/456';

            mq.invoke({
                '/:a/:b': async (req, a, b) => {
                    n = 200;
                    await coroutine.sleepAsync(10);
                    n = a + b;
                }
            }, msg);

            assert.equal(n, '123456');
        });
    });
});

// The mq handler parameter unions (Handler|Handler[]|Function|Object|String)
// in every call form, plus the routing captures and the async union
// discipline under repeat/concurrent calls.
describe('the mq parameter unions', () => {
    var mq_ = require('mq');
    var http_ = require('http');
    var test_util_ = require('./test_util');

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

