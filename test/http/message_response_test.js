// Response/Request constructors, cloning and URL forms.
var {
    describe, it, todo, before, after, beforeEach, afterEach,
    assert, test_util, android, io, os, fs, http, net, zip, coroutine, path,
    tls, crypto, generateFakeMp4, base_port, gzip_body, pk, pk1, ca, crt,
    Step, cookie_data, set_header_for_head_req
} = require('./_helpers');

describe("message response", () => {
    after(() => {
        http.timeout = 0;
        http.autoRedirect = true;
        http.enableCookie = true;
    });

    after(test_util.cleanup);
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
