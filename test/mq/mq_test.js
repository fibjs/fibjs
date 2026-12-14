var { describe, it, after } = require('node:test');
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

describe("basic", () => {
    it("create Message", () => {
        var m = new mq.Message();
    });

    describe("message type placement", () => {
        // Message.type used to be an Integer (TEXT/BINARY) inherited by every
        // message, and HttpResponse overrode it with the Fetch string. The
        // member now lives on its real owners: WebSocketMessage carries the
        // frame type and HttpResponse the Fetch response type, so a plain
        // Message, an HttpRequest and an HttpMessage have no type.
        it("a plain Message has no type or TEXT/BINARY constants", () => {
            var m = new mq.Message();

            assert.equal(m.type, undefined);
            assert.equal(mq.Message.TEXT, undefined);
            assert.equal(mq.Message.BINARY, undefined);
        });

        it("WebSocketMessage owns the frame type", () => {
            assert.equal(WebSocket.TEXT, 1);
            assert.equal(WebSocket.BINARY, 2);

            var text = new WebSocket.Message(WebSocket.TEXT);
            text.write('hello');
            assert.equal(text.type, 1);
            assert.equal(typeof text.data, 'string');

            var binary = new WebSocket.Message();
            binary.write(Buffer.from('hello'));
            assert.equal(binary.type, WebSocket.BINARY);
            assert.ok(Buffer.isBuffer(binary.data));
        });

        it("only the response carries the Fetch type", () => {
            assert.equal(new http.Request().type, undefined);
            assert.equal(new http.Response().type, 'basic');
            assert.equal(http.Response.error().type, 'error');
        });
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

});
