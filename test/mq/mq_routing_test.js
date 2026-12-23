// Routing and async handler cases moved out of mq_test.js to keep the
// file under the line budget.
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


describe("routing", () => {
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

            // The timer callback connects, stops the server and only then
            // sets closed. test_util.gc() bounds its loop by wall-clock time:
            // on slow emulated CI a single gc() call can consume the whole
            // budget before the callback fiber finishes, leaving closed
            // false. Wait for the callback, then force GC for the counts.
            assert.ok(waitUntil(() => closed, 10000), "server stop did not complete");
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

    describe("concurrent config snapshot", () => {
        it("invoke snapshots routes while appending concurrently", () => {
            var rt = new mq.Routing({
                "^/ok$": (req) => {
                    req.response.end("ok");
                }
            });
            var svr = new http.Server(0, rt);
            svr.start();
            var port = svr.address().port;

            var stop = false;
            var errors = [];
            var requests = 0;
            var fiber = coroutine.start(() => {
                var client = new http.Client();
                try {
                    while (!stop) {
                        try {
                            var res = client.getSync("http://127.0.0.1:" + port + "/ok");
                            var text = res.text();
                            if (res.statusCode !== 200 || text !== "ok")
                                errors.push("unexpected response: " + res.statusCode + " " + text);
                            requests++;
                        } catch (e) {
                            errors.push(e);
                        }
                    }
                } finally {
                    client.destroy();
                }
            });

            try {
                // 100 append rounds while the request fiber keeps matching
                // routes on a server worker thread.
                for (var i = 0; i < 100; i++) {
                    rt.append("^/route" + i + "$", (req) => {
                        req.response.end("route");
                    });
                    coroutine.sleep(1);
                }
            } finally {
                stop = true;
                fiber.join();
                svr.stop();
            }

            assert.equal(errors.length, 0, errors[0] && errors[0].message);
            assert.isTrue(requests >= 10, "expected at least 10 requests, got " + requests);
        });
    });
});
