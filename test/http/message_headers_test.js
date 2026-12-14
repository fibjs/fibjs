// Header validation, collections and cookie behavior.
var {
    describe, it, todo, before, after, beforeEach, afterEach,
    assert, test_util, android, io, os, fs, http, net, zip, coroutine, path,
    tls, crypto, generateFakeMp4, base_port, gzip_body, pk, pk1, ca, crt,
    Step, cookie_data, set_header_for_head_req
} = require('./_helpers');

describe("message headers", () => {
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

    describe("http.OutgoingMessage", () => {
        // `new http.OutgoingMessage()` builds the bare message of the Node base
        // class: the IDL HttpMessage surface without the request/response
        // behavior HttpRequest and HttpResponse add.
        it("builds an empty message with the message defaults", () => {
            const msg = new http.OutgoingMessage();

            assert.ok(msg instanceof http.OutgoingMessage);
            assert.equal(msg.protocol, 'HTTP/1.1');
            assert.equal(msg.keepAlive, true);
            // the message type lives on WebSocketMessage and the Fetch type on
            // HttpResponse; an HttpMessage has none
            assert.equal(msg.type, undefined);
            assert.equal(msg.headers.get('x-a'), null);
            assert.equal(msg.getHeader('x-a'), undefined);
        });

        it("returns itself from the header writers and reads the values back", () => {
            const msg = new http.OutgoingMessage();

            assert.equal(msg.setHeader('X-A', '1'), msg);
            assert.equal(msg.appendHeader('X-A', 2), msg);
            assert.equal(msg.hasHeader('x-a'), true);
            assert.equal(msg.getHeader('x-a'), '1');
            assert.deepEqual(msg.allHeader('x-a'), ['1', '2']);
            assert.deepEqual(msg.getHeaders(), { 'X-A': ['1', '2'] });
        });

        it("carries a body through write and end", () => {
            const msg = new http.OutgoingMessage();

            assert.equal(msg.write('hello'), true);
            assert.equal(msg.end(' world'), msg);
            assert.equal(msg.readAll().toString(), 'hello world');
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

            it("appendHeader/setHeader accept a string, a number or a Date", () => {
                // the single-value parameter is String|Number|Date: a number
                // renders as its decimal form and a Date as its GMT form
                var res = new http.Response();
                res.appendHeader("X-Number", 1);
                res.setHeader("X-Date", new Date(0));

                assert.equal(res.firstHeader("X-Number"), "1");
                assert.equal(res.firstHeader("X-Date"), "Thu, 01 Jan 1970 00:00:00 GMT");
            });

            it("appendHeader/setHeader reject a value of another type", () => {
                // a boolean, an object, null and undefined used to be coerced to
                // their string form by the Variant parameter; they are rejected
                // now, so a typo cannot become a header value
                var res = new http.Response();

                assert.throws(() => res.setHeader("X-Boolean", true),
                    { name: "TypeError", number: 20005 });
                assert.throws(() => res.appendHeader("X-Object", {}),
                    { name: "TypeError", number: 20005 });
                assert.throws(() => res.setHeader("X-Null", null),
                    { name: "TypeError", number: 20005 });
                assert.throws(() => res.appendHeader("X-Undefined", undefined),
                    { name: "TypeError", number: 20005 });

                assert.isFalse(res.hasHeader("X-Boolean"));
                assert.isFalse(res.hasHeader("X-Object"));
                assert.isFalse(res.hasHeader("X-Null"));
                assert.isFalse(res.hasHeader("X-Undefined"));
            });

            it("headers.append/set keep the WebIDL string coercion", () => {
                // the Headers collection is the Fetch object: WebIDL converts
                // every value with String(value), which a typed union cannot
                // express, so the message setters above are the narrow ones
                var headers = new http.Headers();

                headers.append("X-Number", 2);
                headers.append("X-Array", ["a", "b"]);
                headers.append("X-Boolean", false);
                headers.append("X-Null", null);
                headers.append("X-Object", {});
                headers.set("X-Date", new Date(0));

                assert.deepEqual(headers.all("X-Number"), ["2"]);
                assert.deepEqual(headers.all("X-Array"), ["a", "b"]);
                assert.deepEqual(headers.all("X-Boolean"), ["false"]);
                assert.deepEqual(headers.all("X-Null"), ["null"]);
                assert.deepEqual(headers.all("X-Object"), ["[object Object]"]);
                assert.deepEqual(headers.all("X-Date"), ["Thu, 01 Jan 1970 00:00:00 GMT"]);
            });

            it("setHeader enforces the value types on an array too", () => {
                var res = new http.Response();

                res.setHeader("X-Array", ["a", 1, new Date(0)]);
                assert.deepEqual(res.allHeader("X-Array"),
                    ["a", "1", "Thu, 01 Jan 1970 00:00:00 GMT"]);

                assert.throws(() => res.setHeader("X-Array", [{}]),
                    { name: "TypeError", number: 20005 });
                assert.throws(() => res.appendHeader("X-Array", [null]),
                    { name: "TypeError", number: 20005 });
            });

            it("HeaderMap values follow the same rules", () => {
                var res = new http.Response();

                res.setHeader({ "X-Number": 1, "X-Array": ["a", "b"] });
                assert.deepEqual(res.allHeader("X-Number"), ["1"]);
                assert.deepEqual(res.allHeader("X-Array"), ["a", "b"]);

                assert.throws(() => res.setHeader({ "X-Boolean": true }),
                    { name: "TypeError", code: "ERR_INVALID_ARG_TYPE" });
                assert.throws(() => res.setHeader({ "X-Null": null }),
                    { name: "TypeError", code: "ERR_INVALID_ARG_TYPE" });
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
});
