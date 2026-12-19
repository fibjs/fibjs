// Request/response parsing, trailers and max body size.
var {
    describe, it, todo, before, after, beforeEach, afterEach,
    assert, test_util, android, io, os, fs, http, net, zip, coroutine, path,
    tls, crypto, generateFakeMp4, base_port, gzip_body, pk, pk1, ca, crt,
    Step, cookie_data, set_header_for_head_req
} = require('./_helpers');

describe("message parsing", () => {
    after(() => {
        http.timeout = 0;
        http.autoRedirect = true;
        http.enableCookie = true;
    });

    after(test_util.cleanup);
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

    describe("async parse/clear handoff", () => {
        it("stays stable across 50 parse/clear/reuse rounds", () => {
            var srv = new net.Server(0, (conn) => {
                try {
                    conn.write("HTTP/1.1 200 OK\r\nContent-Length: 5\r\n");
                    coroutine.sleep(3);
                    conn.write("\r\nhello");
                } catch (e) { }
            });
            srv.start();
            try {
                var port = srv.address().port;
                for (var round = 0; round < 50; round++) {
                    var sock = new net.Socket();
                    sock.connect(port, '127.0.0.1');
                    var bs = new io.BufferedStream(sock);
                    bs.EOL = "\r\n";
                    var resp = new http.Response();

                    var results = coroutine.parallel([0, 1], (n) => {
                        if (n === 0) {
                            try {
                                resp.readFrom(bs);
                                return { value: resp.text() };
                            } catch (e) {
                                return { error: e };
                            }
                        }
                        coroutine.sleep(1);
                        resp.clear();
                        return { cleared: true };
                    });

                    assert.ok(results[1].cleared, 'round ' + round);
                    resp.clear();
                    sock.close();
                    bs.close();

                    // The message object remains reusable after the concurrent clear.
                    sock = new net.Socket();
                    sock.connect(port, '127.0.0.1');
                    bs = new io.BufferedStream(sock);
                    bs.EOL = "\r\n";
                    resp.clear();
                    resp.readFrom(bs);
                    assert.equal(resp.text(), "hello", 'round ' + round);
                    sock.close();
                    bs.close();
                }
            } finally {
                srv.stop();
            }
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
});
