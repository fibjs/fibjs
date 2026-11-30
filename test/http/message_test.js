var {
    describe, it, todo, before, after, beforeEach, afterEach,
    assert, test_util, android, io, os, fs, http, net, zip, coroutine, path,
    tls, crypto, generateFakeMp4, base_port, gzip_body, pk, pk1, ca, crt,
    Step, cookie_data, set_header_for_head_req
} = require('./_helpers');

describe("http", () => {
    after(() => {
        http.timeout = 0;
        http.autoRedirect = true;
        http.enableCookie = true;
    });

    after(test_util.cleanup);

    describe("validateHeaderName / validateHeaderValue", () => {
        var code = (fn) => {
            try {
                fn();
                return 'ok';
            } catch (e) {
                return e.code;
            }
        };

        it("accepts a valid token", () => {
            assert.strictEqual(code(() => http.validateHeaderName('x-a')), 'ok');
            assert.strictEqual(code(() => http.validateHeaderName("!#$%&'*+-.^_`|~")), 'ok');
        });

        it("rejects a name with a separator", () => {
            assert.strictEqual(code(() => http.validateHeaderName('x a')), 'ERR_INVALID_HTTP_TOKEN');
            assert.strictEqual(code(() => http.validateHeaderName('x:y')), 'ERR_INVALID_HTTP_TOKEN');
            assert.strictEqual(code(() => http.validateHeaderName('x\ty')), 'ERR_INVALID_HTTP_TOKEN');
        });

        it("rejects an empty or non-ASCII name", () => {
            assert.strictEqual(code(() => http.validateHeaderName('')), 'ERR_INVALID_HTTP_TOKEN');
            assert.strictEqual(code(() => http.validateHeaderName('中文')), 'ERR_INVALID_HTTP_TOKEN');
        });

        it("rejects a non-string name instead of converting it", () => {
            // "null" and "1" are valid tokens, so converting would let these pass
            assert.strictEqual(code(() => http.validateHeaderName(null)), 'ERR_INVALID_HTTP_TOKEN');
            assert.strictEqual(code(() => http.validateHeaderName(1)), 'ERR_INVALID_HTTP_TOKEN');
            assert.strictEqual(code(() => http.validateHeaderName(undefined)), 'ERR_INVALID_HTTP_TOKEN');
        });

        it("reports the value in the message", () => {
            assert.throws(() => http.validateHeaderName('x a'),
                /Header name must be a valid HTTP token \["x a"\]/);
        });

        it("accepts a printable value, including non-strings", () => {
            assert.strictEqual(code(() => http.validateHeaderValue('a', 'b')), 'ok');
            assert.strictEqual(code(() => http.validateHeaderValue('a', '')), 'ok');
            assert.strictEqual(code(() => http.validateHeaderValue('a', 1)), 'ok');
            assert.strictEqual(code(() => http.validateHeaderValue('a', true)), 'ok');
            assert.strictEqual(code(() => http.validateHeaderValue('a', null)), 'ok');
        });

        it("rejects undefined with its own error code", () => {
            assert.strictEqual(code(() => http.validateHeaderValue('a', undefined)),
                'ERR_HTTP_INVALID_HEADER_VALUE');
        });

        it("rejects CR, LF, NUL and non-latin1", () => {
            assert.strictEqual(code(() => http.validateHeaderValue('a', 'b\r\nc')), 'ERR_INVALID_CHAR');
            assert.strictEqual(code(() => http.validateHeaderValue('a', 'b\nc')), 'ERR_INVALID_CHAR');
            assert.strictEqual(code(() => http.validateHeaderValue('a', 'b\0c')), 'ERR_INVALID_CHAR');
            assert.strictEqual(code(() => http.validateHeaderValue('a', '中文')), 'ERR_INVALID_CHAR');
        });

        it("validates HttpMessage header writing paths", () => {
            // validateHeaderName / validateHeaderValue stay opt-in, but the
            // message writers reject framing hazards so a user value cannot
            // split the response.
            var req = new http.Request();
            assert.throws(() => req.setHeader('bad name', 'v'),
                { name: 'TypeError', code: 'ERR_INVALID_HEADER_NAME' });
            assert.throws(() => req.setHeader('X-Test', 'a\r\nb'),
                { name: 'TypeError', code: 'ERR_INVALID_HEADER_VALUE' });
            assert.throws(() => req.appendHeader('X-Test', ['ok', 'a\nb']),
                { name: 'TypeError', code: 'ERR_INVALID_HEADER_VALUE' });

            // a standalone Headers collection still stores arbitrary keys;
            // the message boundary validates when it is attached
            var headers = new Headers();
            headers.set('a b', 'c');
            assert.strictEqual(headers.get('a b'), 'c');
            assert.throws(() => req.setHeader(headers),
                { name: 'TypeError', code: 'ERR_INVALID_HEADER_NAME' });
        });
    });

    describe("headers", () => {
        var d = new http.Request().headers;

        it("append", () => {
            d.append('b', '200');
            d.append('c', '400');
            d.append('d', '500');
            d.append('c', '600');
            d.append('d', '700');
            d.append('a', '100');
            d.append('a', '300');

            assert.deepEqual(d['a'], ['100', '300']);

            assert.equal(d.has('a'), true);
            assert.equal(d.first('a'), '100');
        });

        it("all", () => {
            var a = d.all('a');
            assert.deepEqual(a, ['100', '300']);

            a = d.all();
            assert.deepEqual(a, {
                "a": [
                    "100",
                    "300"
                ],
                "b": "200",
                "c": [
                    "400",
                    "600"
                ],
                "d": [
                    "500",
                    "700"
                ]
            });
        });

        it("remove", () => {
            d.remove('a');
            assert.isFalse(d.has('a'));
            assert.isNull(d.first('a'));

            assert.isUndefined(d['a']);

            assert.equal(d.first('c'), '400');

            var a = d.all('c');
            assert.deepEqual(a, ['400', '600']);
        });

        it("set", () => {
            d.set('c', '800');

            var a = d.all('c');
            assert.equal(a.length, 1);
            assert.equal(a[0], '800');

            assert.equal(d.first('c'), '800');
        });

        it("append({})", () => {
            d.append({
                d: "900",
                b: "1000",
                f: ["200", "400"]
            });

            d.append("g", ["300", "700"]);

            var a = d.all('d');
            assert.deepEqual(a, ['500', '700', '900']);

            a = d.all('b');
            assert.deepEqual(a, ['200', '1000']);

            a = d.all('f');
            assert.deepEqual(a, ["200", "400"]);

            a = d.all('g');
            assert.deepEqual(a, ["300", "700"]);
        });

        it("append([])", () => {
            d.append([
                ["h", "100"],
                ["i", "200"]
            ]);

            var a = d.get('h');
            assert.deepEqual(a, '100');
            a = d.get('i');
            assert.deepEqual(a, '200');
        });

        it("keys/values", () => {
            assert.deepEqual(Array.from(d.keys()), [
                "b",
                "b",
                "c",
                "d",
                "d",
                "d",
                "f",
                "f",
                "g",
                "g",
                "h",
                "i"
            ]);
            assert.deepEqual(Array.from(d.values()), [
                "200",
                "1000",
                "800",
                "500",
                "700",
                "900",
                "200",
                "400",
                "300",
                "700",
                "100",
                "200"
            ]);
        });

        it("sort({})", () => {
            assert.deepEqual(Array.from(d.keys()), [
                "b",
                "b",
                "c",
                "d",
                "d",
                "d",
                "f",
                "f",
                "g",
                "g",
                "h",
                "i"
            ]);
            d.sort();
            assert.deepEqual(Array.from(d.keys()), [
                "b",
                "b",
                "c",
                "d",
                "d",
                "d",
                "f",
                "f",
                "g",
                "g",
                "h",
                "i"
            ]);
        });

        it("set({})", () => {
            d.set({
                d: "900",
                b: "1000",
                f: ["2000", "4000"]
            });

            d.set("g", ["3000", "7000"]);

            var a = d.all('d');
            assert.deepEqual(a, ['900']);

            a = d.all('b');
            assert.deepEqual(a, ['1000']);

            a = d.all('f');
            assert.deepEqual(a, ["2000", "4000"]);

            a = d.all('g');
            assert.deepEqual(a, ["3000", "7000"]);
        });

        it("set other type", () => {
            d.set('e', 2000);
            var a = d.all('e');
            assert.deepEqual(a, ['2000']);

            d.set('f', 214748364700);
            assert.equal(d['f'], '214748364700');

            d.set('f', 214.123);
            assert.equal(d['f'], '214.123');

            var t = new Date('2012-12-12T12:12:12Z');
            d.set('f', t);

            assert.deepEqual(d['f'], "Wed, 12 Dec 2012 12:12:12 GMT");
            assert.deepEqual(new Date(d['f']), t);
        });

        describe("Headers object passing", () => {
            it("Request.appendHeader with Headers object", () => {
                var req = new http.Request();
                var headers = new http.Headers();
                headers.append("X-Custom", "value1");
                headers.append("X-Custom", "value2");
                headers.append("Content-Type", "application/json");

                req.appendHeader(headers);

                assert.deepEqual(req.allHeader("X-Custom"), ["value1", "value2"]);
                assert.equal(req.firstHeader("Content-Type"), "application/json");
            });

            it("Request.setHeader with Headers object", () => {
                var req = new http.Request();
                req.setHeader("X-Old", "old-value");

                var headers = new http.Headers();
                headers.append("X-New", "new-value");
                headers.append("Content-Type", "text/plain");

                req.setHeader(headers);

                assert.isFalse(req.hasHeader("X-Old"));
                assert.equal(req.firstHeader("X-New"), "new-value");
                assert.equal(req.firstHeader("Content-Type"), "text/plain");
            });

            it("Request.appendHeader with Headers handles Connection header", () => {
                var req = new http.Request();
                req.keepAlive = false;

                var headers = new http.Headers();
                headers.append("Connection", "keep-alive");

                req.appendHeader(headers);

                assert.equal(req.keepAlive, true);
            });

            it("Response.appendHeader with Headers object", () => {
                var res = new http.Response();
                var headers = new http.Headers();
                headers.append("X-Custom", "value1");
                headers.append("X-Custom", "value2");
                headers.append("Content-Type", "application/json");

                res.appendHeader(headers);

                assert.deepEqual(res.allHeader("X-Custom"), ["value1", "value2"]);
                assert.equal(res.firstHeader("Content-Type"), "application/json");
            });

            it("Response.setHeader with Headers object", () => {
                var res = new http.Response();
                res.setHeader("X-Old", "old-value");

                var headers = new http.Headers();
                headers.append("X-New", "new-value");
                headers.append("Content-Type", "text/plain");

                res.setHeader(headers);

                assert.isFalse(res.hasHeader("X-Old"));
                assert.equal(res.firstHeader("X-New"), "new-value");
                assert.equal(res.firstHeader("Content-Type"), "text/plain");
            });

            it("appendHeader/setHeader accept a value that is not a string", () => {
                // the value is declared Variant so that a scalar keeps rendering
                // (the String parameter takes real strings only)
                var res = new http.Response();
                res.appendHeader("X-Number", 1);
                res.setHeader("X-Boolean", true);

                assert.equal(res.firstHeader("X-Number"), "1");
                assert.equal(res.firstHeader("X-Boolean"), "true");
            });

            it("new Response with Headers object in options", () => {
                var headers = new http.Headers();
                headers.append("X-Custom", "custom-value");
                headers.append("Content-Type", "application/json");

                var res = new http.Response("body", {
                    status: 201,
                    headers: headers
                });

                assert.equal(res.statusCode, 201);
                assert.equal(res.firstHeader("X-Custom"), "custom-value");
                assert.equal(res.firstHeader("Content-Type"), "application/json");
            });

            it("new Response with Headers object preserves multiple values", () => {
                var headers = new http.Headers();
                headers.append("Set-Cookie", "a=1");
                headers.append("Set-Cookie", "b=2");
                headers.append("Set-Cookie", "c=3");

                var res = new http.Response("", { headers: headers });

                assert.deepEqual(res.allHeader("Set-Cookie"), ["a=1", "b=2", "c=3"]);
            });
        });

        describe("incoming headers", () => {
            var svr;
            var port;

            before(() => {
                svr = new http.Server(0, (req) => {
                    req.response.json(req.headers);
                });
                svr.start();
                port = svr.socket.localPort;
            });

            after(() => svr.stop());

            it("parsed header names are lowercase", () => {
                var resp = http.getSync(`http://127.0.0.1:${port}/`, {
                    headers: {
                        "X-Custom-Header": "hello",
                        "Authorization": "Bearer token"
                    }
                });
                var hdrs = resp.json();
                assert.equal(hdrs["x-custom-header"], "hello");
                assert.equal(hdrs["authorization"], "Bearer token");
                // original-case keys must not exist
                assert.strictEqual(hdrs["X-Custom-Header"], undefined);
                assert.strictEqual(hdrs["Authorization"], undefined);
            });

            it("set() on incoming headers is also lowercase", () => {
                var svr2 = new http.Server(0, (req) => {
                    // add a header with uppercase key via set()
                    req.headers.set("X-Added-By-Handler", "yes");
                    req.response.json(req.headers);
                });
                svr2.start();
                var port2 = svr2.socket.localPort;

                try {
                    var resp = http.getSync(`http://127.0.0.1:${port2}/`);
                    var hdrs = resp.json();
                    assert.equal(hdrs["x-added-by-handler"], "yes");
                    assert.strictEqual(hdrs["X-Added-By-Handler"], undefined);
                } finally {
                    svr2.stop();
                }
            });

            it("append() on incoming headers is also lowercase", () => {
                var svr3 = new http.Server(0, (req) => {
                    req.headers.append("X-Appended", "val1");
                    req.headers.append("X-Appended", "val2");
                    req.response.json(req.headers);
                });
                svr3.start();
                var port3 = svr3.socket.localPort;

                try {
                    var resp = http.getSync(`http://127.0.0.1:${port3}/`);
                    var hdrs = resp.json();
                    // both appended values should be under lowercase key
                    assert.strictEqual(hdrs["X-Appended"], undefined);
                    assert.ok(hdrs["x-appended"] !== undefined);
                } finally {
                    svr3.stop();
                }
            });

            it("outgoing request headers preserve original case", () => {
                // A newly constructed HttpRequest (not incoming) must NOT lowercase
                var req = new http.Request();
                req.setHeader("X-Outgoing", "value");
                var v = req.firstHeader("X-Outgoing");
                assert.equal(v, "value");
                // key stored with original case
                assert.ok(req.headers.has("X-Outgoing"));
            });
        });
    });

    describe("HttpCollection case behavior", () => {
        it("lookup is case-insensitive, keys preserve original case", () => {
            var d = new http.Request().headers;
            d.append("Content-Type", "application/json");
            d.append("X-Custom", "v1");
            d.append("x-custom", "v2");

            assert.ok(d.has("content-type"));
            assert.ok(d.has("CONTENT-TYPE"));
            assert.ok(d.has("Content-Type"));
            assert.equal(d.first("content-type"), "application/json");
            assert.equal(d.first("CONTENT-TYPE"), "application/json");

            // original case preserved in storage
            assert.deepEqual(Array.from(d.keys()), ["Content-Type", "X-Custom", "x-custom"]);
        });

        it("set() replaces all case-insensitive matches", () => {
            var d = new http.Request().headers;
            d.append("X-Value", "old");
            d.append("x-value", "also-old");

            d.set("X-VALUE", "new");
            assert.deepEqual(d.all("x-value"), ["new"]);
            assert.deepEqual(Array.from(d.keys()), ["X-VALUE"]);
        });

        it("remove() removes all case-insensitive matches", () => {
            var d = new http.Request().headers;
            d.append("Accept", "text/html");
            d.append("accept", "application/json");

            d.remove("ACCEPT");
            assert.isFalse(d.has("accept"));
        });

        it("keys/values iterate in sorted order (byte comparison)", () => {
            var d = new http.Request().headers;
            d.append("Z-Last", "z");
            d.append("A-First", "a");
            d.append("M-Mid", "m");

            assert.deepEqual(Array.from(d.keys()), ["A-First", "M-Mid", "Z-Last"]);
            assert.deepEqual(Array.from(d.values()), ["a", "m", "z"]);
        });
    });

    describe("cookie", () => {
        function build(opt) {
            return new http.Cookie(opt).toString();
        }

        function parse(str) {
            var cookie = new http.Cookie();
            cookie.parse(str);
            return cookie_data(cookie);
        }

        function copyCookie(cookieObj) {
            var c = Object.assign({}, cookieObj);
            if (!c.path) {
                c.path = '/';
            }
            return c;
        }

        var cases = [
            [{
                name: "test",
                value: "value"
            }, "test=value; path=/"],
            [{
                name: "test=",
                value: "value;"
            }, "test%3D=value%3B; path=/"],
            [{
                name: "test",
                value: "value",
                domain: ".baoz.me",
                path: "/"
            }, "test=value; domain=.baoz.me; path=/"],
            [{
                name: "test",
                value: "value",
                path: "/rpc"
            }, "test=value; path=/rpc"],
            [{
                name: "test",
                value: "value",
                secure: true
            }, "test=value; path=/; secure"],
            [{
                name: "test",
                value: "value",
                httpOnly: true
            }, "test=value; path=/; HttpOnly"],
            [{
                name: "test",
                value: "value",
                expires: new Date("2020-12-21T13:31:30Z"),
                path: "/"
            }, "test=value; expires=Mon, 21 Dec 2020 13:31:30 GMT; path=/"],
            [{
                name: "test",
                value: "value",
                domain: ".baoz.me",
                path: "/rpc",
                expires: new Date("2020-12-21T13:31:30Z"),
                secure: true,
                httpOnly: true
            }, "test=value; expires=Mon, 21 Dec 2020 13:31:30 GMT; domain=.baoz.me; path=/rpc; secure; HttpOnly"]
        ];

        it("build", () => {
            for (var i = 0; i < cases.length; i++)
                assert.equal(build(cases[i][0]), cases[i][1]);
        });

        it("parse", () => {
            for (var i = 0; i < cases.length; i++)
                assert.deepEqual(parse(cases[i][1]), copyCookie(cases[i][0]));

            // malformed cookie text -> HttpCookie error (CALL_E_INVALID_DATA, 20011)
            assert.throws(() => {
                new http.Cookie().parse("");
            }, { number: 20011 });

            assert.throws(() => {
                new http.Cookie().parse("aaa");
            }, { number: 20011 });

            assert.throws(() => {
                new http.Cookie().parse("=");
            }, { number: 20011 });

            assert.throws(() => {
                new http.Cookie().parse(";");
            }, { number: 20011 });
        });

        it("parseRaw keeps %XX verbatim (RFC 6265)", () => {
            // parse 会做 URL 解码（与 toString 往返）
            var c = new http.Cookie();
            c.parse("dual-cookie-test.session_token=realToken.payload%3D; Path=/");
            assert.equal(c.name, "dual-cookie-test.session_token");
            assert.equal(c.value, "realToken.payload=");

            // parseRaw 原样保留 %XX（解析远端 Set-Cookie 用）
            var c2 = new http.Cookie();
            c2.parseRaw("dual-cookie-test.session_token=realToken.payload%3D; Path=/");
            assert.equal(c2.name, "dual-cookie-test.session_token");
            assert.equal(c2.value, "realToken.payload%3D");
            assert.equal(c2.path, "/");

            // 属性解析与 parse 一致
            var c3 = new http.Cookie();
            c3.parseRaw("test=value; expires=Mon, 21 Dec 2020 13:31:30 GMT; domain=.baoz.me; path=/rpc; secure; HttpOnly");
            assert.deepEqual(cookie_data(c3), {
                name: "test",
                value: "value",
                expires: new Date("2020-12-21T13:31:30Z"),
                domain: ".baoz.me",
                path: "/rpc",
                secure: true,
                httpOnly: true
            });
        });

        var match_cases = [
            [{
                name: "test",
                value: "value"
            }, "http://www.baoz.me/", true],
            [{
                name: "test",
                value: "value",
                path: '/'
            }, "http://www.baoz.me/", true],
            [{
                name: "test",
                value: "value",
                path: '/path/'
            }, "http://www.baoz.me/path/to", true],
            [{
                name: "test",
                value: "value",
                path: '/path/'
            }, "http://www.baoz.me/path", true],
            [{
                name: "test",
                value: "value",
                path: '/path'
            }, "http://www.baoz.me/path/to", true],
            [{
                name: "test",
                value: "value",
                path: '/path'
            }, "http://www.baoz.me/path", true],
            [{
                name: "test",
                value: "value",
                path: '/path'
            }, "http://www.baoz.me/", false],
            [{
                name: "test",
                value: "value",
                path: '/path'
            }, "http://www.baoz.me/path1", false],
            [{
                name: "test",
                value: "value",
                path: '/path//////'
            }, "http://www.baoz.me/path", true],
            [{
                name: "test",
                value: "value",
                path: '///////'
            }, "http://www.baoz.me/path", true],
            [{
                name: "test",
                value: "value",
                domain: ".baoz.me"
            }, "http://www.baoz.me/", true],
            [{
                name: "test",
                value: "value",
                domain: ".baoz.me"
            }, "http://baoz.me/", true],
            [{
                name: "test",
                value: "value",
                domain: "baoz.me"
            }, "http://www.baoz.me/", true],
            [{
                name: "test",
                value: "value",
                domain: "baoz.me"
            }, "http://baoz.me/", true],
            [{
                name: "test",
                value: "value",
                domain: ".baoz.me"
            }, "http://www.baoz1.me/", false],
            [{
                name: "test",
                value: "value",
                domain: ".....baoz.me"
            }, "http://www.baoz.me/", true],
            [{
                name: "test",
                value: "value",
                domain: "....."
            }, "http://www.baoz.me/", true],
            [{
                name: "test",
                value: "value",
                domain: ".me"
            }, "http://www.baoz.me/", false]
        ];

        it("match", () => {
            for (var i = 0; i < match_cases.length; i++) {
                assert.equal(new http.Cookie(match_cases[i][0]).match(match_cases[i][1]),
                    match_cases[i][2]);
            }
        });
    });

    describe("parse", () => {
        function get_request(u, r) {
            var ms = new io.MemoryStream();
            var bs = new io.BufferedStream(ms);
            bs.EOL = "\r\n";

            bs.writeText(u);
            ms.seek(0, fs.SEEK_SET);

            if (r)
                r.clear();
            else
                r = new http.Request();

            r.readFrom(bs);

            return r;
        }

        function get_response(txt, opts) {
            var ms = new io.MemoryStream();
            var bs = new io.BufferedStream(ms);
            bs.EOL = "\r\n";

            bs.writeText(txt);
            ms.seek(0, fs.SEEK_SET);

            var req = new http.Response();

            opts = opts || {};
            for (var k in opts)
                req[k] = opts[k];

            req.readFrom(bs);
            return req;
        }

        it("bad request", () => {
            var bad_reqs = [
                " GET / HTTP/1.0\r\nkeepalive: close\r\n\r\n",
                "GET ? HTTP/1.0\r\nkeepalive: close\r\n\r\n",
                "GET / \r\nkeepalive: close\r\n\r\n",
                "GET / HTTP/a.0\r\nkeepalive: close\r\n\r\n",
                "GET / HTT/1.0\r\nkeepalive: close\r\n\r\n",
                "GET / HTTP/1.\r\nkeepalive: close\r\n\r\n"
            ];

            function readreq(u) {
                // malformed request text -> HttpMessage error (20011)
                assert.throws(() => {
                    get_request(u);
                }, { number: 20011 });
            }

            bad_reqs.forEach(readreq);
        });

        it("bad response", () => {
            // malformed response text -> HttpMessage error (20011)
            assert.throws(() => {
                get_response("HTTP/1.0\r\n\r\n");
            }, { number: 20011 });

            assert.throws(() => {
                get_response("HTTP/1.0 \r\n\r\n");
            }, { number: 20011 });

            assert.throws(() => {
                get_response("HTTP/1.0,200\r\n\r\n");
            }, { number: 20011 });

            assert.throws(() => {
                get_response("HTTP/1.0 1\r\n\r\n");
            }, { number: 20011 });

            assert.throws(() => {
                get_response("HTTP/1.0 1111\r\n\r\n");
            }, { number: 20011 });

            assert.throws(() => {
                get_response("HTTP/1.0 asd\r\n\r\n");
            }, { number: 20011 });
        });

        it("proxy request", () => {
            var req = get_request("GET http://www.com/index.html HTTP/1.0\r\nkeepalive: close\r\n\r\n");
            assert.equal("http://www.com/index.html", req.address);
            assert.equal("/index.html", req.value);

            var req = get_request("GET http://www.com.index.html HTTP/1.0\r\nkeepalive: close\r\n\r\n");
            assert.equal("http://www.com.index.html", req.address);
            assert.equal("", req.value);
        });

        it("basic format", () => {
            var req = get_request("GET / HTTP/1.0\r\nhead1: 100\r\nhead2: 200\r\nContent-type:test\r\nContent-length:    10\r\n\r\n0123456789");

            assert.equal('100', req.headers['head1']);
            assert.equal('200', req.headers['head2']);
            assert.equal(10, req.length);
            assert.equal('test', req.headers['content-type']);
            assert.equal('0123456789', req.text());

            assert.equal(req.socket.size(), 94);
            req.clear();
            assert.equal(req.stream, null);
            assert.equal(req.socket, null);

            var r = get_response("HTTP/1.0 200\r\n\r\n");
            assert.equal(r.statusCode, 200);
            assert.equal(r.statusMessage, "");
            assert.equal(r.protocol, 'HTTP/1.0');

            var r = get_response("HTTP/1.0 200 ok\r\n\r\n");
            assert.equal(r.statusCode, 200);
            assert.equal(r.statusMessage, "ok");
            assert.equal(r.protocol, 'HTTP/1.0');

            var r = get_response("HTTP/1.0 200 ok\r\n\r\n123456");
            assert.equal(r.statusCode, 200);
            assert.equal(r.statusMessage, "ok");
            assert.equal(r.protocol, 'HTTP/1.0');
            assert.equal('123456', r.text());

            var r = get_response("HTTP/1.1 200 ok\r\n\r\n123456");
            assert.equal(r.statusCode, 200);
            assert.equal(r.statusMessage, "ok");
            assert.equal(r.protocol, 'HTTP/1.1');
            assert.isNull(r.body);

            var r = get_response("HTTP/1.1 200 ok\r\nconnection: close\r\n\r\n123456");
            assert.equal(r.statusCode, 200);
            assert.equal(r.statusMessage, "ok");
            assert.equal(r.protocol, 'HTTP/1.1');
            assert.equal('123456', r.text());
        });

        it("keep-alive", () => {
            var keep_reqs = {
                "GET / HTTP/1.0\r\n\r\n": false,
                "GET / HTTP/1.0\r\nconnection: close\r\n\r\n": false,
                "GET / HTTP/1.0\r\nconnection: keep-alive\r\n\r\n": true,
                "GET / HTTP/1.1\r\n\r\n": true,
                "GET / HTTP/1.1\r\nconnection: close\r\n\r\n": false,
                "GET / HTTP/1.1\r\nconnection: keep-alive\r\n\r\n": true,
            };

            for (var n in keep_reqs) {
                var req = get_request(n);
                assert.equal(keep_reqs[n],
                    req.keepAlive);
            }
        });

        it("request cookie", () => {
            function get_cookie(txt) {
                return get_request(txt).cookies.toJSON();
            }

            var c = get_cookie("GET / HTTP/1.0\r\ncookie: $Version=1; Skin=new;\r\n\r\n");
            assert.deepEqual(c, {
                '$Version': '1',
                'Skin': 'new'
            });

            var c = get_cookie("GET / HTTP/1.0\r\ncookie: $Version=1; Skin=new%20\r\n\r\n");
            assert.deepEqual(c, {
                '$Version': '1',
                'Skin': 'new '
            });

            var c = get_cookie("GET / HTTP/1.0\r\ncookie: $Version=1; Skin=new%20cookie %sdf\r\n\r\n");
            assert.deepEqual(c, {
                '$Version': '1',
                'Skin': 'new cookie %sdf'
            });

            var r = get_request("GET / HTTP/1.0\r\ncookie: $Version=1; Skin=new%20cookie %sdf\r\n\r\n");
            c = r.cookies.toJSON();
            assert.deepEqual(c, {
                '$Version': '1',
                'Skin': 'new cookie %sdf'
            });

            r = get_request("GET / HTTP/1.0\r\ncookie: $Version=1; Skin=new%20cookie %sdf\r\n\r\n", r);
            c = r.cookies.toJSON();
            assert.deepEqual(c, {
                '$Version': '1',
                'Skin': 'new cookie %sdf'
            });

            r = get_request("GET / HTTP/1.0\r\ncookie: $Version=1; Skin=\r\n\r\n", r);
            c = r.cookies.toJSON();
            assert.deepEqual(c, {
                '$Version': '1',
                'Skin': ''
            });
        });

        it("response cookie", () => {
            var cookies = get_response("HTTP/1.1 200 OK\r\nSet-Cookie: test=value\r\nSet-Cookie: test1=value1\r\nConnection: keep-alive\r\nContent-Length: 0\r\n\r\n").cookies;
            assert.equal(cookies.length, 2);

            assert.deepEqual(cookie_data(cookies[0]), {
                name: "test",
                value: "value",
                path: "/"
            });

            assert.deepEqual(cookie_data(cookies[1]), {
                name: "test1",
                value: "value1",
                path: "/"
            });

            var cookies = get_response("HTTP/1.1 200 OK\r\nSet-Cookie: test=\r\nSet-Cookie: test1=\r\nConnection: keep-alive\r\nContent-Length: 0\r\n\r\n").cookies;
            assert.equal(cookies.length, 2);

            assert.deepEqual(cookie_data(cookies[0]), {
                name: "test",
                value: "",
                path: "/"
            });

            assert.deepEqual(cookie_data(cookies[1]), {
                name: "test1",
                value: "",
                path: "/"
            });
        });

        it("query", () => {
            function get_query(txt) {
                return get_request(txt).query.toJSON();
            }

            var c = get_query("GET /test?a=100&b=200 HTTP/1.0\r\n\r\n");
            assert.deepEqual(c, {
                'a': '100',
                'b': '200'
            });

            var c = get_query("GET /test?a&b HTTP/1.0\r\n\r\n");
            assert.deepEqual(c, {
                'a': '',
                'b': ''
            });

            var c = get_query("GET /test?a&&&&&&&&&&&&&&&&&&&&&&&&&b HTTP/1.0\r\n\r\n");
            assert.deepEqual(c, {
                'a': '',
                'b': ''
            });

            var c = get_query("GET /test? HTTP/1.0\r\n\r\n");
            assert.deepEqual(c, {});
        });

        it("form", async () => {
            function get_form(txt) {
                return get_request(txt).form;
            }

            var c = get_form("GET /test HTTP/1.0\r\nContent-type:application/x-www-form-urlencoded\r\nContent-length:11\r\n\r\na=100&b=200");
            assert.deepEqual(c.toJSON(), {
                'a': '100',
                'b': '200'
            });

            var c = get_form("GET /test HTTP/1.0\r\nContent-type:application/x-www-form-urlencoded\r\nContent-length:3\r\n\r\na&b");
            assert.deepEqual(c.toJSON(), {
                'a': '',
                'b': ''
            });

            var c = get_form("GET /test HTTP/1.0\r\nContent-type:application/x-www-form-urlencoded\r\nContent-length:27\r\n\r\na&&&&&&&&&&&&&&&&&&&&&&&&&b");
            assert.deepEqual(c.toJSON(), {
                'a': '',
                'b': ''
            });

            var c = get_form("GET /test HTTP/1.0\r\nContent-type:application/x-www-form-urlencoded\r\nContent-length:15\r\n\r\na=100&b=200+300");
            assert.deepEqual(c.toJSON(), {
                'a': '100',
                'b': '200 300'
            });

            var c = get_form('GET /test HTTP/1.0\r\nContent-type:multipart/form-data;boundary=7d33a816d302b6\r\nContent-length:150\r\n\r\n--7d33a816d302b6\r\nContent-Disposition: form-data;name="a"\r\n\r\n100\r\n--7d33a816d302b6\r\nContent-Disposition: form-data;name="b"\r\n\r\n200\r\n--7d33a816d302b6\r\n');
            assert.deepEqual(c.toJSON(), {
                'a': '100',
                'b': '200'
            });

            var c = get_form('GET /test HTTP/1.0\r\nContent-type:multipart/form-data;boundary=7d33a816d302b6\r\nContent-length:201\r\n\r\n--7d33a816d302b6\r\nContent-Disposition: form-data;name="a"\r\n\r\n100\r\n--7d33a816d302b6\r\nContent-Disposition: form-data;name="b";filename="test"\r\nContent-Transfer-Encoding: base64\r\n\r\n200\r\n--7d33a816d302b6\r\n');
            assert.equal(c['a'], '100');
            // File upload should return a File object
            assert.equal(c['b'] instanceof File, true);
            assert.equal(c['b'].name, 'test');
            // File content should be accessible through standard File API
            assert.equal(await c['b'].text(), '200');

            var c = get_form('GET /test HTTP/1.0\r\nContent-type:multipart/form-data;boundary=7d33a816d302b6\r\nContent-length:82\r\n\r\n--7d33a816d302b6\r\nContent-Disposition: form-data; name="pid"\r\n\r\n--7d33a816d302b6\r\n');
            assert.equal(c['pid'], '');
        });

        it("chunk", () => {
            function chunk(data) {
                return data.length.toString(16) + '\r\n' + data + '\r\n';
            }

            var datas = ['This is the first chunk',
                'This is the second chunk',
                'This is the third chunk',
                'This is the fourth chunk',
                'This is the 5th chunk', ''
            ];

            var rep = get_response('HTTP/1.1 200\r\nConnection: close\r\nTransfer-encoding: chunked\r\n\r\n' + datas.map(chunk).join(''));
            assert.equal(datas.join(''), rep.readAll());
        });

        describe("trailers", () => {
            it("trailers property exists on HttpRequest and HttpResponse", () => {
                var req = new http.Request();
                var resp = new http.Response();

                assert.ok(req.trailers instanceof http.Headers);
                assert.ok(resp.trailers instanceof http.Headers);
            });

            it("addTrailers adds trailer headers", () => {
                var resp = new http.Response();
                resp.addTrailers({ 'Content-MD5': '7Ac236b', 'X-Checksum': 'abc123' });

                assert.equal(resp.trailers.get("Content-MD5"), "7Ac236b");
                assert.equal(resp.trailers.get("X-Checksum"), "abc123");
            });

            it("parse trailers from chunked response", () => {
                function chunk(data) {
                    return data.length.toString(16) + '\r\n' + data + '\r\n';
                }

                var rep = get_response(
                    'HTTP/1.1 200\r\nConnection: close\r\nTransfer-encoding: chunked\r\n\r\n'
                    + chunk('Hello, World!')
                    + '0\r\n'
                    + 'X-Checksum: abc123\r\n'
                    + 'X-Hash: def456\r\n'
                    + '\r\n'
                );

                assert.equal(rep.text(), 'Hello, World!');
                assert.equal(rep.trailers.get("x-checksum"), "abc123");
                assert.equal(rep.trailers.get("x-hash"), "def456");
            });

            it("parse multiple trailers from chunked response", () => {
                function chunk(data) {
                    return data.length.toString(16) + '\r\n' + data + '\r\n';
                }

                var rep = get_response(
                    'HTTP/1.1 200\r\nConnection: close\r\nTransfer-encoding: chunked\r\nTrailer: X-A, X-B, X-C\r\n\r\n'
                    + chunk('data1')
                    + chunk('data2')
                    + '0\r\n'
                    + 'X-A: val-a\r\n'
                    + 'X-B: val-b\r\n'
                    + 'X-C: val-c\r\n'
                    + '\r\n'
                );

                assert.equal(rep.text(), 'data1data2');
                assert.equal(rep.trailers.get("x-a"), "val-a");
                assert.equal(rep.trailers.get("x-b"), "val-b");
                assert.equal(rep.trailers.get("x-c"), "val-c");
            });

            it("no trailers when chunked response has none", () => {
                function chunk(data) {
                    return data.length.toString(16) + '\r\n' + data + '\r\n';
                }

                var rep = get_response(
                    'HTTP/1.1 200\r\nConnection: close\r\nTransfer-encoding: chunked\r\n\r\n'
                    + chunk('Hello')
                    + '0\r\n'
                    + '\r\n'
                );

                assert.equal(rep.text(), 'Hello');
                assert.deepEqual(rep.trailers.toJSON(), {});
            });

            it("non-chunked response has empty trailers", () => {
                var rep = get_response(
                    'HTTP/1.1 200\r\nConnection: close\r\nContent-Length: 5\r\n\r\nHello'
                );

                assert.equal(rep.text(), 'Hello');
                assert.deepEqual(rep.trailers.toJSON(), {});
            });

            it("trailers on request object", () => {
                var req = new http.Request();
                req.addTrailers({ 'X-Request-Checksum': 'req123' });
                assert.equal(req.trailers.get("X-Request-Checksum"), "req123");
            });

            it("trailers cleared on clear()", () => {
                var resp = new http.Response();
                resp.addTrailers({ 'X-Foo': 'bar' });
                assert.equal(resp.trailers.get("X-Foo"), "bar");
                resp.clear();
                assert.deepEqual(resp.trailers.toJSON(), {});
            });
        });


        describe('maxBodySize', () => {
            var data_1024 = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' +
                '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' +
                '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' +
                '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' +
                '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' +
                '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' +
                '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' +
                '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

            function get_data(sz) {
                var data = 'HTTP/1.1 200\r\nConnection: close\r\nContent-Length: ' + sz + '\r\n\r\n';

                assert.equal(data_1024.length, 1024);

                while (sz >= 1024) {
                    data += data_1024;
                    sz -= 1024;
                }

                if (sz > 0)
                    data += data_1024.substr(1, sz);

                return data;
            }

            function get_chunk_data(sz) {
                function chunk(data) {
                    return data.length.toString(16) + '\r\n' + data + '\r\n';
                }

                var data = 'HTTP/1.1 200\r\nConnection: close\r\nTransfer-encoding: chunked\r\n\r\n';

                assert.equal(data_1024.length, 1024);

                while (sz >= 1024) {
                    data += chunk(data_1024);
                    sz -= 1024;
                }

                if (sz > 0)
                    data += chunk(data_1024.substr(1, sz));

                data += chunk("");
                return data;
            }

            it('modify', () => {
                var req = new http.Request();
                assert.equal(req.maxBodySize, 64);
                req.maxBodySize = -1;
                assert.equal(req.maxBodySize, -1);

                var req = new http.Response();
                assert.equal(req.maxBodySize, 64);
                req.maxBodySize = -1;
                assert.equal(req.maxBodySize, -1);
            })

            it('max size', () => {
                var rep = get_response(get_data(1024 * 1024), {
                    maxBodySize: 1
                });
                assert.equal(rep.length, 1024 * 1024);
            })

            it('more then max size', () => {
                // body larger than maxBodySize -> HttpMessage error (20011)
                assert.throws(() => {
                    get_response(get_data(1024 * 1024 + 1), {
                        maxBodySize: 1
                    });
                }, { number: 20013 });
            });

            it("no limit", () => {
                var rep = get_response(get_data(1024 * 1024 + 1), {
                    maxBodySize: -1
                });
                assert.equal(rep.length, 1024 * 1024 + 1);
            });

            describe('chunk', () => {
                it('max size', () => {
                    var rep = get_response(get_chunk_data(1024 * 1024), {
                        maxBodySize: 1
                    });
                    assert.equal(rep.length, 1024 * 1024);
                })

                it('more then max size', () => {
                    assert.throws(() => {
                        get_response(get_chunk_data(1024 * 1024 + 1), {
                            maxBodySize: 1
                        });
                    }, { number: 20013 });
                });

                it("no limit", () => {
                    var rep = get_response(get_chunk_data(1024 * 1024 + 1), {
                        maxBodySize: -1
                    });
                    assert.equal(rep.length, 1024 * 1024 + 1);
                });
            });
        });
    });

    it('text', () => {
        var v = "hello world";

        var req = new http.Request();

        // test setting text content (doesn't force content-type)
        req.text(v);
        assert.equal(req.text(), v);

        // test reading text with text/plain content-type
        req.setHeader('Content-Type', "text/plain");
        assert.equal(req.text(), v);

        // test reading text with text/html content-type
        req.setHeader('Content-Type', "text/html");
        assert.equal(req.text(), v);

        // test reading text with charset
        req.setHeader('Content-Type', "text/plain; charset=utf-8");
        assert.equal(req.text(), v);

        // test reading text with wrong content-type should not throw
        req.setHeader('Content-Type', "application/json");
        assert.equal(req.text(), 'hello world');

        var rep = new http.Response();

        // test setting text content
        rep.text(v);
        assert.equal(rep.text(), v);

        // test reading text
        rep.setHeader('Content-Type', "text/plain");
        assert.equal(rep.text(), v);
    });

    it('json', () => {
        var v = {
            a: 100
        };

        var req = new http.Request();

        // json() without a json content type -> HttpMessage error (20011)
        assert.throws(() => {
            req.json();
        }, { number: 20011 });
        req.setHeader('Content-Type', "application/jso");
        assert.throws(() => {
            req.json();
        }, { number: 20011 });

        req.json(v);
        assert.equal(req.firstHeader('Content-Type'), "application/json");
        assert.deepEqual(req.json(), v);

        req.setHeader('Content-Type', "application/ld-json");
        assert.deepEqual(req.json(), v);

        req.setHeader('Content-Type', "application/json; utf-8");
        assert.equal(req.firstHeader('Content-Type'), "application/json; utf-8");
        assert.deepEqual(req.json(), v);

        var rep = new http.Response();

        assert.throws(() => {
            rep.json();
        }, { number: 20011 });
        req.setHeader('Content-Type', "application/jso");
        assert.throws(() => {
            req.json();
        }, { number: 20011 });

        rep.json(v);
        assert.equal(rep.firstHeader('Content-Type'), "application/json");
        assert.deepEqual(rep.json(), v);

        rep.setHeader('Content-Type', "application/json; utf-8");
        assert.equal(rep.firstHeader('Content-Type'), "application/json; utf-8");
        assert.deepEqual(rep.json(), v);
    });

    it('json with options (status/statusText/headers)', () => {
        var v = {
            a: 100
        };

        var rep = new http.Response();

        // single param: plain JSON body write (compat)
        rep.json(v);
        assert.equal(rep.firstHeader('Content-Type'), "application/json");
        assert.deepEqual(rep.json(), v);

        // with options: status + headers applied, body written
        var rep2 = new http.Response();
        rep2.json(v, {
            status: 201,
            statusText: "Created",
            headers: {
                "X-Custom": "yes"
            }
        });
        assert.equal(rep2.status, 201);
        assert.equal(rep2.statusMessage, "Created");
        assert.equal(rep2.firstHeader('Content-Type'), "application/json");
        assert.equal(rep2.firstHeader('X-Custom'), "yes");
        assert.deepEqual(rep2.json(), v);

        // existing headers are preserved (append semantics)
        var rep3 = new http.Response();
        rep3.setHeader('X-Pre', 'pre');
        rep3.json(v, { status: 202, headers: { "X-Custom": "yes" } });
        assert.equal(rep3.status, 202);
        assert.equal(rep3.firstHeader('X-Pre'), 'pre');
        assert.equal(rep3.firstHeader('X-Custom'), 'yes');
        assert.equal(rep3.firstHeader('Content-Type'), 'application/json');

        // server round-trip: status + headers reach the client
        var logs = [];
        var svr = new http.Server(0, async (req) => {
            if (req.address === '/ok') {
                await req.response.json({ ok: 1 });
            } else {
                await req.response.json({ nf: 1 }, { status: 404, headers: { 'X-Custom': 'yes' } });
            }
        });
        svr.start();
        var port = svr.socket.localPort;

        var r1 = http.getSync(`http://127.0.0.1:${port}/ok`, { headers: { Connection: 'close' } });
        assert.equal(r1.status, 200);
        assert.deepEqual(r1.json(), { ok: 1 });

        var r2 = http.getSync(`http://127.0.0.1:${port}/nf`, { headers: { Connection: 'close' } });
        assert.equal(r2.status, 404);
        assert.equal(r2.headers['X-Custom'], 'yes');
        assert.deepEqual(r2.json(), { nf: 1 });

        svr.stop();
    });

    it('pack', () => {
        var v = {
            a: 100,
            b: true,
            c: "hello",
            d: new Date()
        };

        var req = new http.Request();

        // pack() without an msgpack content type -> HttpMessage error (20011)
        assert.throws(() => {
            req.pack();
        }, { number: 20011 });
        req.setHeader('Content-Type', "application/msg");
        assert.throws(() => {
            req.pack();
        }, { number: 20011 });

        req.pack(v);
        assert.equal(req.firstHeader('Content-Type'), "application/msgpack");
        assert.deepEqual(req.pack(), v);

        req.setHeader('Content-Type', "application/msgpack; utf-8");
        assert.equal(req.firstHeader('Content-Type'), "application/msgpack; utf-8");
        assert.deepEqual(req.pack(), v);

        var rep = new http.Response();

        assert.throws(() => {
            rep.pack();
        }, { number: 20011 });
        req.setHeader('Content-Type', "application/jso");
        assert.throws(() => {
            req.pack();
        }, { number: 20011 });

        rep.pack(v);
        assert.equal(rep.firstHeader('Content-Type'), "application/msgpack");
        assert.deepEqual(rep.pack(), v);

        rep.setHeader('Content-Type', "application/msgpack; utf-8");
        assert.equal(rep.firstHeader('Content-Type'), "application/msgpack; utf-8");
        assert.deepEqual(rep.pack(), v);
    });

    describe("Response constructor", () => {
        it("empty constructor", () => {
            var res = new http.Response();
            assert.equal(res.status, 200);
            assert.equal(res.statusMessage, "");
            assert.isNull(res.body);
        });

        it("string body", () => {
            var res = new http.Response("Hello World");
            assert.equal(res.status, 200);
            assert.equal(res.body.size(), 11);
            assert.equal(res.text(), "Hello World");
            assert.equal(res.firstHeader("Content-Type"), "text/plain;charset=UTF-8");
        });

        it("Buffer body", () => {
            var res = new http.Response(Buffer.from("Binary data"));
            assert.equal(res.status, 200);
            assert.equal(res.body.size(), 11);
            assert.equal(res.text(), "Binary data");
            assert.equal(res.firstHeader("Content-Type"), "application/octet-stream");
        });

        it("Blob body with type", () => {
            var blob = new Blob(["Hello from Blob"], { type: "text/html" });
            var res = new http.Response(blob);
            assert.equal(res.status, 200);
            assert.equal(res.body.size(), 15);
            assert.equal(res.text(), "Hello from Blob");
            assert.equal(res.firstHeader("Content-Type"), "text/html");
        });

        it("Blob body without type", () => {
            var blob = new Blob(["data"]);
            var res = new http.Response(blob);
            assert.equal(res.status, 200);
            assert.equal(res.body.size(), 4);
            assert.equal(res.firstHeader("Content-Type"), "application/octet-stream");
        });

        it("URLSearchParams body", () => {
            var params = new URLSearchParams({ name: "test", value: "123" });
            var res = new http.Response(params);
            assert.equal(res.status, 200);
            assert.equal(res.text(), "name=test&value=123");
            assert.equal(res.firstHeader("Content-Type"), "application/x-www-form-urlencoded");
        });

        it("SeekableStream body", () => {
            var ms = new io.MemoryStream();
            ms.write(Buffer.from("stream data"));
            ms.rewind();
            var res = new http.Response(ms);
            assert.equal(res.status, 200);
            assert.equal(res.body.size(), 11);
            assert.equal(res.text(), "stream data");
        });

        it("null body", () => {
            var res = new http.Response(null);
            assert.equal(res.status, 200);
            assert.isNull(res.body);
        });

        it("undefined body", () => {
            var res = new http.Response(undefined);
            assert.equal(res.status, 200);
            assert.isNull(res.body);
        });

        it("status option", () => {
            var res = new http.Response("Created", { status: 201 });
            assert.equal(res.status, 201);
            assert.equal(res.text(), "Created");
        });

        it("statusText option", () => {
            var res = new http.Response("", { status: 201, statusText: "Created" });
            assert.equal(res.status, 201);
            assert.equal(res.statusMessage, "Created");
        });

        it("headers option as object", () => {
            var res = new http.Response("test", {
                headers: {
                    "X-Custom": "value",
                    "X-Another": "another"
                }
            });
            assert.equal(res.firstHeader("X-Custom"), "value");
            assert.equal(res.firstHeader("X-Another"), "another");
        });

        it("full options", () => {
            var res = new http.Response("Success!", {
                status: 201,
                statusText: "Created",
                headers: {
                    "Content-Type": "text/plain",
                    "X-Custom": "test"
                }
            });
            assert.equal(res.status, 201);
            assert.equal(res.statusMessage, "Created");
            assert.equal(res.firstHeader("Content-Type"), "text/plain");
            assert.equal(res.firstHeader("X-Custom"), "test");
            assert.equal(res.text(), "Success!");
        });

        it("Content-Type from options overrides default", () => {
            var res = new http.Response("Hello", {
                headers: { "Content-Type": "application/custom" }
            });
            assert.equal(res.firstHeader("Content-Type"), "application/custom");
        });

        it("204 No Content", () => {
            var res = new http.Response(null, { status: 204, statusText: "No Content" });
            assert.equal(res.status, 204);
            assert.equal(res.statusMessage, "No Content");
            assert.isNull(res.body);
        });

        it("ok property", () => {
            var res200 = new http.Response("", { status: 200 });
            assert.equal(res200.ok, true);

            var res201 = new http.Response("", { status: 201 });
            assert.equal(res201.ok, true);

            var res299 = new http.Response("", { status: 299 });
            assert.equal(res299.ok, true);

            var res300 = new http.Response("", { status: 300 });
            assert.equal(res300.ok, false);

            var res404 = new http.Response("", { status: 404 });
            assert.equal(res404.ok, false);

            var res500 = new http.Response("", { status: 500 });
            assert.equal(res500.ok, false);
        });
    });

    describe("Response arrayBuffer", () => {
        it("should return empty ArrayBuffer for empty Response", () => {
            var res = new http.Response();
            var buf = res.arrayBuffer();
            assert.ok(buf instanceof ArrayBuffer);
            assert.equal(buf.byteLength, 0);
        });

        it("should return ArrayBuffer with correct content from body", () => {
            var res = new http.Response("Hello, World!");
            var buf = res.arrayBuffer();
            assert.ok(buf instanceof ArrayBuffer);
            assert.equal(buf.byteLength, 13);
            assert.equal(new TextDecoder().decode(buf), "Hello, World!");
        });

        it("should return ArrayBuffer with correct content for UTF-8 text", () => {
            var res = new http.Response();
            res.text("测试中文");
            var buf = res.arrayBuffer();
            assert.ok(buf instanceof ArrayBuffer);
            assert.equal(buf.byteLength, 12); // 4 Chinese characters = 12 bytes in UTF-8
            assert.equal(new TextDecoder().decode(buf), "测试中文");
        });

        it("should return ArrayBuffer with binary data", () => {
            var res = new http.Response();
            res.write(Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe]));
            var buf = res.arrayBuffer();
            assert.ok(buf instanceof ArrayBuffer);
            assert.equal(buf.byteLength, 5);
            var arr = new Uint8Array(buf);
            assert.deepEqual(Array.from(arr), [0x00, 0x01, 0x02, 0xff, 0xfe]);
        });
    });

    describe("Response clone", () => {
        it("should clone basic Response", () => {
            var res = new http.Response("hello world");
            var cloned = res.clone();

            assert.equal(cloned.text(), "hello world");
            assert.equal(cloned.statusCode, 200);
        });

        it("should clone Response with status", () => {
            var res = new http.Response("not found", { status: 404, statusText: "Not Found" });
            var cloned = res.clone();

            assert.equal(cloned.statusCode, 404);
            assert.equal(cloned.statusMessage, "Not Found");
            assert.equal(cloned.text(), "not found");
        });

        it("should clone Response with headers", () => {
            var res = new http.Response("data", {
                headers: {
                    "X-Custom": "value",
                    "Content-Type": "text/plain"
                }
            });
            var cloned = res.clone();

            assert.equal(cloned.firstHeader("X-Custom"), "value");
            assert.equal(cloned.firstHeader("Content-Type"), "text/plain");
        });

        it("original Response should not be affected by clone modification", () => {
            var res = new http.Response("original");
            var cloned = res.clone();

            cloned.statusCode = 500;
            cloned.setHeader("X-New", "new-value");

            assert.equal(res.statusCode, 200);
            assert.equal(res.hasHeader("X-New"), false);
        });

        it("should clone empty body Response", () => {
            var res = new http.Response();
            var cloned = res.clone();

            assert.equal(cloned.statusCode, 200);
        });
    });

    describe("Request init (WHATWG)", () => {
        it("should replace the headers when init.headers is given", () => {
            var src = new http.Request("http://127.0.0.1/", {
                method: "POST", body: "x", headers: { a: "1" }
            });

            var replaced = new http.Request(src, { headers: { b: "2" } });
            assert.strictEqual(replaced.firstHeader("b"), "2");
            assert.strictEqual(replaced.firstHeader("a"), null);

            var emptied = new http.Request(src, { headers: {} });
            assert.strictEqual(emptied.firstHeader("a"), null);
        });

        it("should keep the headers when init has none", () => {
            var src = new http.Request("http://127.0.0.1/", {
                method: "POST", body: "x", headers: { a: "1" }
            });
            var copy = new http.Request(src, { method: "PUT" });

            assert.strictEqual(copy.firstHeader("a"), "1");
            assert.strictEqual(copy.method, "PUT");
        });

        it("should reject a GET request that keeps a body", () => {
            var src = new http.Request("http://127.0.0.1/", { method: "POST", body: "x" });
            assert.throws(() => new http.Request(src, { method: "GET" }),
                (e) => e.name === "TypeError");
        });

        it("should not duplicate the content-type when the body is replaced", () => {
            var src = new http.Request("http://127.0.0.1/", { method: "POST", body: "x" });
            var copy = new http.Request(src, { body: "y" });

            assert.strictEqual(copy.firstHeader("content-type"), "text/plain;charset=UTF-8");
            assert.ok(!Array.isArray(copy.headers["content-type"]));
        });

        it("should treat an undefined init member as absent, like WebIDL", () => {
            var src = new http.Request("http://127.0.0.1/", {
                method: "POST", body: "x", headers: { a: "1" }
            });

            // headers: undefined does not replace the headers of the copied request
            var kept = new http.Request(src, { headers: undefined });
            assert.strictEqual(kept.firstHeader("a"), "1");
            assert.strictEqual(kept.firstHeader("content-type"), "text/plain;charset=UTF-8");

            // body/method: undefined keep the values of the copied request
            var same = new http.Request(src, { body: undefined, method: undefined });
            assert.strictEqual(same.method, "POST");
            assert.strictEqual(same.text(), "x");

            // null is a value, not an absent member: the lenient Headers(null)
            // reading makes it an empty replacement
            var nulled = new http.Request(src, { headers: null });
            assert.strictEqual(nulled.firstHeader("a"), null);
        });
    });

    describe("Request clone", () => {
        it("should clone basic Request", () => {
            var req = new http.Request();
            req.method = "POST";
            req.address = "/api/test";
            req.write("request body");

            var cloned = req.clone();

            assert.equal(cloned.method, "POST");
            assert.equal(cloned.address, "/api/test");
            assert.equal(cloned.text(), "request body");
        });

        it("should clone Request with headers", () => {
            var req = new http.Request();
            req.setHeader("Authorization", "Bearer token123");
            req.setHeader("X-Request-ID", "abc123");

            var cloned = req.clone();

            assert.equal(cloned.firstHeader("Authorization"), "Bearer token123");
            assert.equal(cloned.firstHeader("X-Request-ID"), "abc123");
        });

        it("original Request should not be affected by clone modification", () => {
            var req = new http.Request();
            req.method = "GET";
            req.setHeader("X-Original", "value");

            var cloned = req.clone();

            cloned.method = "PUT";
            cloned.setHeader("X-New", "new-value");

            assert.equal(req.method, "GET");
            assert.equal(req.hasHeader("X-New"), false);
        });

        it("should clone Request with queryString", () => {
            var req = new http.Request();
            req.address = "/api/users";
            req.queryString = "page=1&limit=10";

            var cloned = req.clone();

            assert.equal(cloned.address, "/api/users");
            assert.equal(cloned.queryString, "page=1&limit=10");
        });

        it("should clone Request with protocol", () => {
            var req = new http.Request();
            req.protocol = "HTTP/2.0";

            var cloned = req.clone();

            assert.equal(cloned.protocol, "HTTP/2.0");
        });

        it("should clone Request with multiple headers", () => {
            var req = new http.Request();
            req.appendHeader("Accept", "text/html");
            req.appendHeader("Accept", "application/json");

            var cloned = req.clone();

            var all = cloned.allHeader("Accept");
            assert.equal(all.length, 2);
        });

        it("body streams should be independent after clone", () => {
            var req = new http.Request();
            req.write("original body content");

            var cloned = req.clone();

            // Read from cloned
            assert.equal(cloned.text(), "original body content");

            // Original should still have the body
            assert.equal(req.text(), "original body content");
        });
    });

    describe("Request.url", () => {
        it("should return address with queryString", () => {
            var req = new http.Request();
            req.address = "/api/search";
            req.queryString = "q=hello&page=1";

            assert.equal(req.url, "/api/search?q=hello&page=1");
        });

        it("should return address without queryString", () => {
            var req = new http.Request();
            req.address = "/api/test";

            assert.equal(req.url, "/api/test");
        });

        it("should handle empty queryString", () => {
            var req = new http.Request();
            req.address = "/path";
            req.queryString = "";

            assert.equal(req.url, "/path");
        });
    });

    describe("Request.href", () => {
        it("should build href with host and address", () => {
            var req = new http.Request();
            req.address = "/api/test";
            req.setHeader("Host", "example.com");

            assert.equal(req.href, "http://example.com/api/test");
        });

        it("should build href with host, port and address", () => {
            var req = new http.Request();
            req.address = "/api/test";
            req.setHeader("Host", "example.com:8080");

            assert.equal(req.href, "http://example.com:8080/api/test");
        });

        it("should build href with queryString", () => {
            var req = new http.Request();
            req.address = "/api/search";
            req.queryString = "q=hello&page=1";
            req.setHeader("Host", "example.com");

            assert.equal(req.href, "http://example.com/api/search?q=hello&page=1");
        });

        it("should use X-Forwarded-Proto header for protocol", () => {
            var req = new http.Request();
            req.address = "/secure";
            req.setHeader("Host", "api.example.com");
            req.setHeader("X-Forwarded-Proto", "https");

            assert.equal(req.href, "https://api.example.com/secure");
        });

        it("should default host to localhost", () => {
            var req = new http.Request();
            req.address = "/test";

            assert.equal(req.href, "http://localhost/test");
        });

        it("should handle empty queryString", () => {
            var req = new http.Request();
            req.address = "/path";
            req.queryString = "";
            req.setHeader("Host", "example.com");

            assert.equal(req.href, "http://example.com/path");
        });
    });

    describe("Response clone advanced", () => {
        it("should clone Response with cookies", () => {
            var res = new http.Response();
            res.addCookie(new http.Cookie({
                name: "session",
                value: "abc123"
            }));
            res.addCookie(new http.Cookie({
                name: "token",
                value: "xyz789"
            }));

            var cloned = res.clone();

            assert.equal(cloned.cookies.length, 2);
            assert.equal(cloned.cookies[0].name, "session");
            assert.equal(cloned.cookies[1].name, "token");
        });

        it("should clone Response with protocol", () => {
            var res = new http.Response();
            res.protocol = "HTTP/2.0";

            var cloned = res.clone();

            assert.equal(cloned.protocol, "HTTP/2.0");
        });

        it("should clone Response keepAlive setting", () => {
            var res = new http.Response();
            res.keepAlive = false;

            var cloned = res.clone();

            assert.equal(cloned.keepAlive, false);
        });

        it("should clone Response with multiple headers of same name", () => {
            var res = new http.Response();
            res.appendHeader("Set-Cookie", "a=1");
            res.appendHeader("Set-Cookie", "b=2");

            var cloned = res.clone();

            var all = cloned.allHeader("Set-Cookie");
            assert.equal(all.length, 2);
        });

        it("body streams should be independent after clone", () => {
            var res = new http.Response("response body content");

            var cloned = res.clone();

            // Read from cloned
            assert.equal(cloned.text(), "response body content");

            // Original should still have the body
            assert.equal(res.text(), "response body content");
        });

        it("should clone Response with Buffer body", () => {
            var buf = Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe]);
            var res = new http.Response(buf);

            var cloned = res.clone();

            var clonedBuf = cloned.readAll();
            assert.deepEqual(clonedBuf, buf);
        });

        it("should clone Response with large body", () => {
            var largeData = "x".repeat(100000);
            var res = new http.Response(largeData);

            var cloned = res.clone();

            assert.equal(cloned.text(), largeData);
            assert.equal(res.text(), largeData);
        });
    });

    describe("encode", () => {
        it("request", () => {
            var rep = new http.Request();
            rep.write("0123456789");

            var ms = new io.MemoryStream();

            rep.sendTo(ms);
            ms.rewind();
            assert.equal(ms.read(), 'GET / HTTP/1.1\r\nConnection: keep-alive\r\nContent-Length: 10\r\n\r\n0123456789');
        });

        it("empty body request", () => {
            var rep = new http.Request();

            var ms = new io.MemoryStream();

            rep.sendTo(ms);
            ms.rewind();
            assert.equal(ms.read(), 'GET / HTTP/1.1\r\nConnection: keep-alive\r\n\r\n');
        });

        it("response", () => {
            var ms = new io.MemoryStream();

            var rep = new http.Response();
            rep.write("0123456789");

            rep.sendTo(ms);
            ms.rewind();
            assert.equal(ms.read(), 'HTTP/1.1 200 OK\r\nConnection: keep-alive\r\nContent-Length: 10\r\n\r\n0123456789');
        });

        it("response header only", () => {
            var ms = new io.MemoryStream();

            var rep = new http.Response();
            rep.write("0123456789");

            rep.sendTo(ms, {
                header_only: true
            });
            ms.rewind();
            assert.equal(ms.read(), 'HTTP/1.1 200 OK\r\nConnection: keep-alive\r\nContent-Length: 10\r\n\r\n');
        });

        it("response without content-length", () => {
            var ms = new io.MemoryStream();

            var rep = new http.Response();
            rep.write("0123456789");

            rep.sendTo(ms, {
                header_only: true,
                content_length: false
            });
            ms.rewind();
            assert.equal(ms.read(), 'HTTP/1.1 200 OK\r\nConnection: keep-alive\r\n\r\n');
        });

        it("statusCode", () => {
            var ms = new io.MemoryStream();

            var rep = new http.Response();
            rep.statusCode = 404;

            rep.sendTo(ms);
            ms.rewind();
            assert.equal(ms.read(), 'HTTP/1.1 404 File Not Found\r\nConnection: keep-alive\r\nContent-Length: 0\r\n\r\n');
        });

        it("bug statusCode bug", () => {
            var ms = new io.MemoryStream();
            var r = new http.Response();
            r.statusCode = 5000002;
            r.sendTo(ms);
        });

        it("unknown statusCode", () => {
            var ms = new io.MemoryStream();

            var rep = new http.Response();
            rep.statusCode = 210;

            rep.sendTo(ms);
            ms.rewind();
            assert.equal(ms.read().toString(), 'HTTP/1.1 210 Unknown\r\nConnection: keep-alive\r\nContent-Length: 0\r\n\r\n');
        });

        it("204 and 304 omit Content-Length", () => {
            // RFC 9110 8.6: neither a 204 nor a 304 response carries a
            // Content-Length header.
            [204, 304].forEach((code) => {
                var ms = new io.MemoryStream();
                var rep = new http.Response();
                rep.statusCode = code;
                rep.sendTo(ms);
                ms.rewind();

                var raw = ms.read().toString();
                assert.ok(raw.indexOf('Content-Length') < 0, code + ' must not send Content-Length');
            });

            // A 1xx response is bodyless as well.
            var ms1 = new io.MemoryStream();
            var rep1 = new http.Response();
            rep1.statusCode = 100;
            rep1.sendTo(ms1);
            ms1.rewind();
            assert.ok(ms1.read().toString().indexOf('Content-Length') < 0);
        });

        it("statusMessage", () => {
            var ms = new io.MemoryStream();

            var rep = new http.Response();
            rep.statusMessage = "test message";

            rep.sendTo(ms);
            ms.rewind();
            assert.equal(ms.read(), 'HTTP/1.1 200 test message\r\nConnection: keep-alive\r\nContent-Length: 0\r\n\r\n');
        });

        it("writeHead", () => {
            var ms = new io.MemoryStream();

            var rep = new http.Response();
            rep.writeHead(202, "test message", {
                "test": "test_header"
            });

            rep.sendTo(ms);
            ms.rewind();
            assert.equal(ms.read().toString(), 'HTTP/1.1 202 test message\r\ntest: test_header\r\nConnection: keep-alive\r\nContent-Length: 0\r\n\r\n');
        });

        it("address", () => {
            var rep = new http.Request();
            rep.write("0123456789");
            rep.address = "/docs/";
            rep.value = "/docs/";

            var ms = new io.MemoryStream();

            rep.sendTo(ms);
            ms.rewind();
            assert.equal(ms.read(), 'GET /docs/ HTTP/1.1\r\nConnection: keep-alive\r\nContent-Length: 10\r\n\r\n0123456789');
        });

        it("query", () => {
            var rep = new http.Request();
            rep.write("0123456789");
            rep.address = "/docs";
            rep.value = "/docs";
            rep.queryString = "page=100&style=wap";

            var ms = new io.MemoryStream();

            rep.sendTo(ms);
            ms.rewind();
            assert.equal(ms.read(), 'GET /docs?page=100&style=wap HTTP/1.1\r\nConnection: keep-alive\r\nContent-Length: 10\r\n\r\n0123456789');
        });

        it("response cookies", () => {
            var ms = new io.MemoryStream();

            var rep = new http.Response();
            rep.addCookie(new http.Cookie("test", "value"));
            rep.addCookie(new http.Cookie("test1", "value1"));
            rep.addCookie(new http.Cookie("test2", ""));

            rep.sendTo(ms);
            ms.rewind();
            assert.equal(ms.read().toString(), 'HTTP/1.1 200 OK\r\nSet-Cookie: test=value; path=/\r\nSet-Cookie: test1=value1; path=/\r\nSet-Cookie: test2=; path=/\r\nConnection: keep-alive\r\nContent-Length: 0\r\n\r\n');
        });

        it("BUGFIX: query.all cause memoryUsage count error", () => {
            test_util.gc();

            var no = test_util.countObject('NObject');
            for (var i = 0; i < 100; i++) {
                var query = new http.Request().query;
                query.all();
            }
            test_util.gc();
            var no1 = test_util.countObject('NObject');
            assert.equal(no, no1);
        });
    });

});
