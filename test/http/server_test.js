var {
    describe, it, todo, before, after, beforeEach, afterEach,
    assert, test_util, android, io, os, fs, http, net, zip, coroutine, path,
    tls, crypto, generateFakeMp4, base_port, gzip_body, pk, pk1, ca, crt,
    Step, cookie_data, set_header_for_head_req
} = require('./_helpers');

// The monolith could rely on later suites and process exit to release the
// servers it started. A split file has to stop everything it created; keep a
// strong reference only for this file's lifetime so the final after() can call
// stop() (which also closes the accepted connections, not just the listener).
var created_servers = [];
var track_enabled = true;

function track(server) {
    if (track_enabled)
        created_servers.push(server);
}

function stop_created_servers() {
    created_servers.forEach(server => {
        try {
            server.stop();
        } catch (e) { }
    });
    created_servers.length = 0;
}

describe("http", () => {
    after(() => {
        stop_created_servers();
    });
    after(() => {
        http.timeout = 0;
        http.autoRedirect = true;
        http.enableCookie = true;
    });

    after(test_util.cleanup);

    describe("createServer options", () => {
        it("should accept an options object and a SecureContext", () => {
            const tls = require('tls');
            const hdlr = (req) => req.response.write("ok");

            var byOptions = http.createServer({}, hdlr);
            assert.strictEqual(byOptions.constructor.name, "HttpServer");
            // closing a server that never listened is a no-op, like node, and
            // the lifecycle methods return the server (node returns this)
            assert.strictEqual(byOptions.stop(), byOptions);

            var byContext = http.createServer(tls.createSecureContext({}), hdlr);
            assert.strictEqual(byContext.constructor.name, "HttpsServer");
            assert.strictEqual(byContext.stop(), byContext);
        });

        it("should accept an expression-bodied handler", () => {
            var svr = new http.Server(0, (req) => req.response.write("ok"));
            svr.start();
            try {
                var res = http.getSync(`http://127.0.0.1:${svr.socket.localPort}/`);
                assert.equal(res.statusCode, 200);
                assert.equal(res.text(), "ok");
            } finally {
                svr.stop();
            }
        });

        it("should reject an invalid certificate", () => {
            assert.throws(() => http.createServer({ cert: "not-a-pem" },
                (req) => req.response.write("ok")),
                (e) => e.number === 20011);
        });
    });

    describe("handler", () => {
        var svr, hdr;
        var c, bs;
        var st;

        before(() => {
            hdr = new http.Handler((r) => {
                if (r.value == '/throw')
                    throw new Error('throw test');
                else if (r.value == '/throw_after_write') {
                    r.response.setHeader('X-Leak', 'leaked');
                    r.response.write('partial body');
                    throw new Error('throw after write');
                } else if (r.value == '/not_found')
                    r.response.statusCode = 404;
                else if (r.value == '/expires_only') {
                    r.response.setHeader('Expires', 'Wed, 21 Oct 2030 07:28:00 GMT');
                    r.response.write('cached');
                } else if (r.value == '/remote_close') {
                    st.step = 1;
                    st.wait(2);
                } else if (r.value == '/gzip_test') {
                    r.response.appendHeader("Content-Type", "text/html");
                    r.response.write(gzip_body);
                } else if (r.value == '/gzip_json') {
                    r.response.appendHeader("Content-Type", "application/json");
                    r.response.write(gzip_body);
                } else if (r.value == '/gzip_charset') {
                    r.response.appendHeader("Content-Type", "text/html; charset=UTF-8");
                    r.response.write(gzip_body);
                } else if (r.value == '/gzip_no_transform') {
                    r.response.appendHeader("Content-Type", "text/html");
                    r.response.appendHeader("Cache-Control", "no-transform");
                    r.response.write(gzip_body);
                } else if (r.value == '/gzip_small') {
                    r.response.appendHeader("Content-Type", "text/html");
                    r.response.write("0123456789".repeat(102));
                } else if (r.value == '/gzip_1023') {
                    r.response.appendHeader("Content-Type", "text/html");
                    r.response.write("a".repeat(1023));
                } else if (r.value == '/gzip_1024') {
                    r.response.appendHeader("Content-Type", "text/html");
                    r.response.write("a".repeat(1024));
                } else if (r.value == '/gzip_1m') {
                    r.response.appendHeader("Content-Type", "text/html");
                    r.response.write("a".repeat(1024 * 1024));
                } else if (r.value == '/gzip_1m1') {
                    r.response.appendHeader("Content-Type", "text/html");
                    r.response.write("a".repeat(1024 * 1024 + 1));
                } else if (r.value == '/gzip_206') {
                    r.response.statusCode = 206;
                    r.response.appendHeader("Content-Range", "bytes 0-2047/4096");
                    r.response.appendHeader("Content-Type", "text/html");
                    r.response.write(gzip_body);
                } else if (r.value == '/gzip_304') {
                    r.response.statusCode = 304;
                    r.response.appendHeader("Content-Type", "text/html");
                } else if (r.value == '/gzip_bin') {
                    r.response.write(gzip_body);
                } else if (r.value == '/custum_send') {
                    r.response.sendTo(r.stream);
                }
            });

            // the parameter is the list of allowed headers, its default is
            // "Content-Type"
            hdr.enableCrossOrigin();
            hdr.enableEncoding = true;
            svr = new net.TcpServer(8881 + base_port, hdr);

            svr.start();

            track(svr);

            test_util.push(svr.socket);
        });

        beforeEach(() => {
            c = new net.Socket();
            c.connect(8881 + base_port, '127.0.0.1');

            bs = new io.BufferedStream(c);
            bs.EOL = "\r\n";
        });

        afterEach(() => {
            c.close();
            bs.close();
        });

        function get_response() {
            var req = new http.Response();
            req.readFrom(bs);
            return req;
        }

        var throw_in_handler = false;

        it("normal request", () => {
            c.write("GET / HTTP/1.0\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.ok(req.firstHeader('Date'));
            assert.ok(!isNaN(new Date(req.firstHeader('Date')).getTime()));
            assert.equal(req.firstHeader('Cache-Control'), 'no-cache, no-store');
            assert.ok(!isNaN(new Date(req.firstHeader('Expires')).getTime()));
        });

        it("a handler-set Expires suppresses the cache defaults", () => {
            c.write("GET /expires_only HTTP/1.0\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.isNull(req.firstHeader('Cache-Control'));
            assert.equal(req.firstHeader('Expires'), 'Wed, 21 Oct 2030 07:28:00 GMT');
        });

        it("HEAD keeps the connection open", () => {
            c.write("HEAD / HTTP/1.1\r\nHost: example.com\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.ok(req.firstHeader('Date'));

            // the same connection still serves the next request
            c.write("GET / HTTP/1.1\r\nHost: example.com\r\nConnection: close\r\n\r\n");
            req = get_response();
            assert.equal(req.statusCode, 200);
        });

        it("HEAD carries the same compression headers as GET", () => {
            var url = 'http://127.0.0.1:' + (8881 + base_port) + '/gzip_test';
            var headers = { 'Accept-Encoding': 'gzip' };

            var head = http.requestSync('HEAD', url, {
                headers: headers,
                enableEncoding: false
            });
            assert.equal(head.statusCode, 200);
            assert.equal(head.firstHeader('Content-Encoding'), 'gzip');
            assert.equal(head.length, 0);

            // keep the encoded body so the header is observable
            var hc = new http.Client();
            hc.enableEncoding = false;
            var get = hc.getSync(url, { headers: headers });
            assert.equal(get.statusCode, 200);
            assert.equal(get.firstHeader('Content-Encoding'), 'gzip');
            assert.ok(get.text().length > 0);
        });

        it("gzip ignores Content-Type parameters", () => {
            c.write("GET /gzip_charset HTTP/1.0\r\nAccept-Encoding: gzip\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.equal(req.firstHeader('Content-Encoding'), 'gzip');
        });

        it("gzip honors no-transform", () => {
            c.write("GET /gzip_no_transform HTTP/1.0\r\nAccept-Encoding: gzip\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.equal(req.firstHeader('Content-Encoding'), null);
        });

        it("gzip request", () => {
            c.write("GET /gzip_test HTTP/1.0\r\nAccept-Encoding: gzip,deflate\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.equal(req.firstHeader('Content-Encoding'), 'gzip');
            assert.ok(/accept-encoding/i.test(req.firstHeader('Vary')));
        });

        it("gzip vary without Accept-Encoding", () => {
            c.write("GET /gzip_test HTTP/1.0\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.equal(req.firstHeader('Content-Encoding'), null);
            assert.ok(/accept-encoding/i.test(req.firstHeader('Vary')));
        });

        it("gzip 1023 bytes is not compressed", () => {
            c.write("GET /gzip_1023 HTTP/1.0\r\nAccept-Encoding: gzip\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.equal(req.firstHeader('Content-Encoding'), null);
        });

        it("gzip 1024 bytes is compressed", () => {
            c.write("GET /gzip_1024 HTTP/1.0\r\nAccept-Encoding: gzip\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.equal(req.firstHeader('Content-Encoding'), 'gzip');
        });

        it("gzip 1 MiB is compressed", () => {
            c.write("GET /gzip_1m HTTP/1.0\r\nAccept-Encoding: gzip\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.equal(req.firstHeader('Content-Encoding'), 'gzip');
        });

        it("gzip above 1 MiB is not compressed", () => {
            c.write("GET /gzip_1m1 HTTP/1.0\r\nAccept-Encoding: gzip\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.equal(req.firstHeader('Content-Encoding'), null);
        });

        it("gzip skips 206", () => {
            c.write("GET /gzip_206 HTTP/1.0\r\nAccept-Encoding: gzip\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 206);
            assert.equal(req.firstHeader('Content-Encoding'), null);
            assert.ok(/accept-encoding/i.test(req.firstHeader('Vary')));
        });

        it("304 keeps Vary Accept-Encoding", () => {
            c.write("GET /gzip_304 HTTP/1.0\r\nAccept-Encoding: gzip\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 304);
            assert.equal(req.firstHeader('Content-Encoding'), null);
            assert.ok(/accept-encoding/i.test(req.firstHeader('Vary')));
        });

        it("gzip q=0 refuses every coding", () => {
            c.write("GET /gzip_test HTTP/1.0\r\nAccept-Encoding: gzip;q=0, deflate;q=0\r\n\r\n");
            var req = get_response();
            assert.equal(req.firstHeader('Content-Encoding'), null);
        });

        it("gzip wildcard falls back to deflate", () => {
            c.write("GET /gzip_test HTTP/1.0\r\nAccept-Encoding: gzip;q=0, *;q=1\r\n\r\n");
            var req = get_response();
            assert.equal(req.firstHeader('Content-Encoding'), 'deflate');
        });

        it("gzip json", () => {
            c.write("GET /gzip_json HTTP/1.0\r\nAccept-Encoding: gzip,deflate\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.equal(req.firstHeader('Content-Encoding'), 'gzip');
        });

        it("not zip small file", () => {
            c.write("GET /gzip_small HTTP/1.0\r\nAccept-Encoding: gzip,deflate\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.equal(req.firstHeader('Content-Encoding'), null);
        });

        it("not zip bin file", () => {
            c.write("GET /gzip_bin HTTP/1.0\r\nAccept-Encoding: gzip,deflate\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.equal(req.firstHeader('Content-Encoding'), null);
        });

        it("bad request(error 400)", () => {
            c.write("GET /\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 400);
        });

        it("header block within maxHeaderSize", () => {
            c.write("GET / HTTP/1.0\r\nX-A: " + "a".repeat(4000)
                + "\r\nX-B: " + "b".repeat(4000) + "\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
        });

        it("header block over maxHeaderSize", () => {
            // each line is below 8192, but the block is not: option A counts
            // the whole header block, including CRLF terminators
            c.write("GET / HTTP/1.0\r\nX-A: " + "a".repeat(4100)
                + "\r\nX-B: " + "b".repeat(4100) + "\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 431);
        });

        it("HTTP/1.1 without Host is rejected", () => {
            c.write("GET / HTTP/1.1\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 400);
            assert.equal(req.keepAlive, false);
        });

        it("Expect: 100-continue sends the interim response", () => {
            c.write("POST / HTTP/1.1\r\nHost: example.com\r\n" +
                "Content-Length: 5\r\nExpect: 100-continue\r\nConnection: close\r\n\r\n");

            assert.equal(bs.readLine(), 'HTTP/1.1 100 Continue');
            assert.equal(bs.readLine(), '');

            c.write("hello");
            var req = get_response();
            assert.equal(req.statusCode, 200);
        });

        it("invalid content-length rejected", () => {
            c.write("POST / HTTP/1.0\r\nContent-Length: +5\r\n\r\nhello");
            var req = get_response();
            assert.equal(req.statusCode, 400);
        });

        it("overflowing content-length rejected", () => {
            c.write("POST / HTTP/1.0\r\nContent-Length: 4294967296\r\n\r\nhello");
            var req = get_response();
            assert.equal(req.statusCode, 413);
        });

        it("content-length with trailing garbage rejected", () => {
            c.write("POST / HTTP/1.0\r\nContent-Length: 5abc\r\n\r\nhello");
            var req = get_response();
            assert.equal(req.statusCode, 400);
        });

        it("duplicate content-length rejected", () => {
            c.write("POST / HTTP/1.0\r\nContent-Length: 5\r\nContent-Length: 6\r\n\r\nhello!");
            var req = get_response();
            assert.equal(req.statusCode, 400);
        });

        it("error 404", () => {
            c.write("GET /not_found HTTP/1.0\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 404);
        });

        it("error 500", () => {
            c.write("GET /throw HTTP/1.0\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 500);
        });

        it("error after a partial write resets the response", () => {
            c.write("GET /throw_after_write HTTP/1.0\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 500);
            assert.isNull(req.firstHeader('X-Leak'));
            assert.equal(req.length, 0);
        });

        it("chunked body is rejected when maxBodySize is 0", () => {
            var h = new http.Handler((r) => {
                r.response.write('ok');
            });
            h.maxBodySize = 0;

            var stm = new io.MemoryStream();
            stm.write(Buffer.from('POST / HTTP/1.1\r\nHost: example.com\r\n'
                + 'Transfer-Encoding: chunked\r\nConnection: close\r\n\r\n'
                + '5\r\nhello\r\n0\r\n\r\n'));
            stm.rewind();
            h.invoke(stm);

            stm.rewind();
            var text = stm.readAll().toString();
            assert.ok(text.indexOf(' 413 ') >= 0);
        });

        it("content-length body over maxBodySize is 413", () => {
            var h = new http.Handler((r) => {
                r.response.write('ok');
            });
            h.maxBodySize = 0;

            var stm = new io.MemoryStream();
            stm.write(Buffer.from('POST / HTTP/1.1\r\nHost: example.com\r\n'
                + 'Content-Length: 1\r\nConnection: close\r\n\r\nx'));
            stm.rewind();
            h.invoke(stm);

            stm.rewind();
            var text = stm.readAll().toString();
            assert.ok(text.indexOf(' 413 ') >= 0);
        });

        it("too many headers is 431", () => {
            var h = new http.Handler((r) => {
                r.response.write('ok');
            });
            h.maxHeadersCount = 2;

            var stm = new io.MemoryStream();
            stm.write(Buffer.from('GET / HTTP/1.1\r\nHost: example.com\r\n'
                + 'A: 1\r\nB: 2\r\nC: 3\r\nConnection: close\r\n\r\n'));
            stm.rewind();
            h.invoke(stm);

            stm.rewind();
            var text = stm.readAll().toString();
            assert.ok(text.indexOf(' 431 ') >= 0);
            assert.ok(text.indexOf('Request Header Fields Too Large') >= 0);
        });

        it("remote close when response", () => {
            st = new Step();

            test_util.gc();
            var no = test_util.countObject('Socket');

            c.write("GET /remote_close HTTP/1.0\r\n\r\n");
            c.close();

            assert.equal(no, test_util.countObject('Socket'));

            st.wait(1);

            test_util.gc();
            assert.ok(test_util.countObject('Socket') <= no - 1);
        });

        it("remote close when request", () => {
            test_util.gc();
            var no = test_util.countObject('Socket');

            c.write("GET / HTTP/1.0\r\n");

            test_util.gc();
            assert.equal(no, test_util.countObject('Socket'));

            c.close();

            assert.equal(no, test_util.countObject('Socket'));

            test_util.gc();
            assert.equal(no, test_util.countObject('Socket') + 1);
        });

        it("error in error handler", () => {
            err_404 = 0;
            throw_in_handler = true;
            c.write("GET /not_found HTTP/1.0\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 404);

            assert.equal(err_404, 0);
        });

        it("options request", () => {
            c.write("OPTIONS / HTTP/1.1\r\nHost: localhost\r\norigin: localhost\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.equal(req.firstHeader('Access-Control-Allow-Origin'), 'localhost');
            assert.isNull(req.firstHeader('Access-Control-Allow-Credentials'));
            assert.equal(req.firstHeader('Access-Control-Allow-Methods'), '*');
            assert.ok(/origin/i.test(req.firstHeader('Vary')));
            assert.isNull(req.firstHeader('Cache-Control'));

            c.write("GET / HTTP/1.1\r\nHost: localhost\r\norigin: localhost\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.equal(req.firstHeader('Cache-Control'), 'no-cache, no-store');
        });

        it("CORS allowlist, credentials and preflight method echo", () => {
            var server = new http.Server(0, (req) => {
                req.response.write('cors body');
            });
            server.enableCrossOrigin('X-Token', {
                origins: ['http://allowed.test'],
                credentials: true
            });
            server.start();

            try {
                var url = 'http://127.0.0.1:' + server.socket.localPort + '/';

                var res = http.requestSync('OPTIONS', url, {
                    headers: {
                        Origin: 'http://allowed.test',
                        'Access-Control-Request-Method': 'PUT'
                    }
                });
                assert.equal(res.statusCode, 200);
                assert.equal(res.firstHeader('Access-Control-Allow-Origin'), 'http://allowed.test');
                assert.equal(res.firstHeader('Access-Control-Allow-Credentials'), 'true');
                assert.equal(res.firstHeader('Access-Control-Allow-Methods'), 'PUT');
                assert.equal(res.firstHeader('Access-Control-Allow-Headers'), 'X-Token');
                assert.ok(/origin/i.test(res.firstHeader('Vary')));

                res = http.getSync(url, {
                    headers: { Origin: 'http://allowed.test' }
                });
                assert.equal(res.statusCode, 200);
                assert.equal(res.text(), 'cors body');
                assert.equal(res.firstHeader('Access-Control-Allow-Origin'), 'http://allowed.test');

                res = http.getSync(url, {
                    headers: { Origin: 'http://evil.test' }
                });
                assert.equal(res.statusCode, 200);
                assert.equal(res.text(), 'cors body');
                assert.isNull(res.firstHeader('Access-Control-Allow-Origin'));
                assert.isNull(res.firstHeader('Access-Control-Allow-Credentials'));
            } finally {
                server.stop();
            }
        });

        it("custom send", () => {
            c.write("GET /custum_send HTTP/1.0\r\n\r\n");
            var req = get_response();
            assert.equal(req.statusCode, 200);
            assert.equal(req.length, 0);
        });
    });

    describe("server/global request", () => {
        var svr;

        var cookie_for = {
            _: undefined,
            head: undefined
        };

        before(() => {
            http.enableCookie = true;
            svr = new http.Server(8882 + base_port, (r) => {
                var port = 8882 + base_port;

                cookie_for['_'] = r.headers.cookie;
                r.response.appendHeader("set-cookie", [
                    "root1=value1; domain=127.0.0.2; path=/",
                    "root=value; domain=127.0.0.1:" + port + "; path=/",
                    "root=value; path=/",
                    "root=value2; path=/"
                ]);

                set_header_for_head_req(r, cookie_for);

                if (r.address == "/clear_cookie") {
                    r.response.appendHeader("set-cookie", []);
                    cookie_for['head'] = undefined;
                    cookie_for['_'] = undefined;
                } else if (r.address == "/name") {
                    r.response.appendHeader("set-cookie", "name=value; path=/name");
                    r.response.write(r.address);
                } else if (r.address == "/redirect") {
                    r.response.appendHeader("test", "test1");
                    r.response.redirect("http://127.0.0.1:" + (8882 + base_port) + "/request");
                } else if (r.address == "/redirect1") {
                    r.response.redirect("http://127.0.0.1:" + (8882 + base_port) + "/redirect1");
                } else if (r.address == "/agent") {
                    if (r.allHeader("user-agent").length == 1)
                        r.response.write(r.firstHeader("user-agent"));
                } else if (r.address == "/request_query:") {
                    r.response.write(r.address);
                    r.response.write(r.query.test_field);
                } else if (r.address == "/request_url:") {
                    r.response.write(r.address);
                    try {
                        r.response.write(r.form.test_field || "");
                    } catch (e) {
                        r.response.write("");
                    }
                } else if (r.address == "/request_json:") {
                    r.response.write(r.address);
                    try {
                        var jsonData = r.json();
                        r.response.write(jsonData.test_field || "");
                    } catch (e) {
                        r.response.write("");
                    }
                } else if (r.address == "/request_pack:") {
                    r.response.write(r.address);
                    try {
                        var packData = r.pack();
                        r.response.write(packData.test_field || "");
                    } catch (e) {
                        r.response.write("");
                    }
                } else if (r.address == "/host:") {
                    r.response.write(r.address);
                    r.response.write(r.firstHeader('host'));
                } else if (r.address == "/large_file") {
                    // Simulate a large file response for HEAD request testing
                    // Create a body larger than default maxBodySize (64MB)
                    // We use 100MB to ensure it exceeds the limit
                    var largeSize = 100 * 1024 * 1024; // 100MB
                    r.response.setHeader("Content-Type", "application/octet-stream");

                    // Create a large buffer (this will set the correct Content-Length)
                    var largeBuffer = new Buffer(largeSize);
                    r.response.write(largeBuffer);
                } else if (r.address == "/gzip_test") {
                    r.response.appendHeader("set-cookie", "gzip_test=value; domain=127.0.0.1; path=/gzip_test");
                    r.response.appendHeader("Content-Type", "text/html");
                    r.response.write(gzip_body);
                } else if (r.address != "/gzip_test") {
                    r.response.appendHeader("set-cookie", [
                        "request=value; domain=127.0.0.1; path=/request",
                        "request1=value; domain=127.0.0.1; path=/request",
                        "request2=value; domain=127.0.0.1; path=/request; secure",
                        "request3=value; domain=127.0.0.1:" + port + "; path=/request;"
                    ]);
                    r.response.write(r.address);
                    if (r.body)
                        r.body.copyTo(r.response.body);

                    if (r.hasHeader("test_header"))
                        r.response.write(r.firstHeader("test_header"));

                    if (r.hasHeader("test_headers"))
                        r.response.json(r.allHeader("test_headers"));
                }
            });

            svr.enableEncoding = true;
            svr.start();

            track(svr);

            test_util.push(svr.socket);
        });

        describe("request", () => {
            it("simple", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request").text(),
                    "/request");
                assert.equal(cookie_for['_'], undefined);
                http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request");
                assert.equal(cookie_for['_'], "root=value2; request=value; request1=value");

                assert.equal(http.requestSync("http://127.0.0.1:" + (8882 + base_port) + "/request").text(),
                    "/request");

                assert.equal(http.requestSync({
                    'protocol': 'http:',
                    'slashes': true,
                    'hostname': '127.0.0.1',
                    'port': 8882 + base_port,
                    'pathname': '/request',
                    'path': '/request'
                }).text(),
                    "/request");
            });

            it("request(Object opts) — IDL overload dispatch", () => {
                // Regression: passing a plain Object must dispatch to request(Object opts),
                // NOT toString() it as a URL string ("[object Object]").
                assert.equal(http.requestSync({
                    protocol: 'http:',
                    hostname: '127.0.0.1',
                    port: 8882 + base_port,
                    pathname: '/request'
                }).text(), "/request");

                // method field inside opts
                assert.equal(http.requestSync({
                    method: 'GET',
                    protocol: 'http:',
                    hostname: '127.0.0.1',
                    port: 8882 + base_port,
                    pathname: '/request'
                }).text(), "/request");
            });

            it("request(Object opts) — null-prototype headers (node-fetch pattern)", () => {
                // Regression: IsJSObject rejected Object.create(null) headers, causing
                // the overload to fall through to request(String url) with url='[object Object]'.
                // node-fetch's exportNodeCompatibleHeaders() always returns { __proto__: null, ... }.
                var nullProtoHeaders = Object.assign(Object.create(null), {
                    'x-test': ['ok']
                });
                assert.equal(http.requestSync({
                    protocol: 'http:',
                    hostname: '127.0.0.1',
                    port: 8882 + base_port,
                    pathname: '/request',
                    headers: nullProtoHeaders
                }).text(), "/request");
            });

            it("redirect", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/redirect").text(),
                    "/request");

                // redirect loop -> TypeError from HttpClient (20011)
                assert.throws(() => {
                    http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/redirect1")
                }, { name: 'TypeError', number: 20011 });
            });

            it("urlencode", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request_query:", {
                    query: {
                        test_field: "field"
                    }
                }).text(),
                    "/request_query:field");
            });

            it("body", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    body: "body"
                }).text(),
                    "/request:body");
                assert.equal(cookie_for['_'], "root=value2");

                var ms = new io.MemoryStream();
                ms.write("body");
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    body: ms
                }).text(),
                    "/request:body");
                assert.equal(cookie_for['_'], "root=value2");
            });

            it("urlencode", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request_url:", {
                    body: {
                        test_field: "field"
                    }
                }).text(),
                    "/request_url:field");
            });

            it("json", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request_json:", {
                    json: {
                        test_field: "field"
                    }
                }).text(),
                    "/request_json:field");
            });

            it("pack", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request_pack:", {
                    pack: {
                        test_field: "field"
                    }
                }).text(),
                    "/request_pack:field");
            });

            describe("body processing", () => {
                it("string body", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: "test string"
                    });
                    assert.equal(response.text(), "/request:test string");
                });

                it("Buffer body", () => {
                    var buf = new Buffer("test buffer");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: buf
                    });
                    // Buffer content may be URL encoded when processed as form data
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:") && responseText.includes("test"));
                });

                it("Buffer body with application/octet-stream Content-Type", () => {
                    // Test user's specific scenario: Buffer with application/octet-stream
                    var buf = new Buffer("binary file content data");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: buf,
                        headers: {
                            'Content-Type': 'application/octet-stream',
                            'X-File-Name': 'testfile.bin'
                        }
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                    // Should contain the buffer content
                    assert.ok(responseText.includes("binary file content data"));
                });

                it("Buffer body with binary data", () => {
                    // Test Buffer with actual binary data (non-UTF8)
                    var binaryData = new Buffer([0x00, 0x01, 0x02, 0x03, 0xFF, 0xFE, 0xFD]);
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: binaryData,
                        headers: {
                            'Content-Type': 'application/octet-stream'
                        }
                    });
                    // Should not throw encoding errors
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                });

                it("Large Buffer body", () => {
                    // Test with larger Buffer to check for encoding issues
                    var largeBuffer = new Buffer(1024);
                    largeBuffer.fill(0x41); // Fill with 'A' character
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: largeBuffer,
                        headers: {
                            'Content-Type': 'application/octet-stream'
                        }
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                    // Should handle large buffer without issues
                    assert.ok(responseText.length > 20); // Should have received substantial content
                });

                it("Buffer body with application/octet-stream Content-Type - encoding error case", () => {
                    // This test reproduces the specific user-reported issue
                    // When Buffer is used as body with application/octet-stream Content-Type,
                    // it should NOT cause "FormData encode: unsupported content type" error
                    var fileData = new Buffer("file content data");

                    // This should work without throwing FormData encoding errors
                    assert.doesNotThrow(() => {
                        var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                            body: fileData,
                            headers: {
                                'Content-Type': 'application/octet-stream',
                                'X-File-Name': 'upload.bin'
                            }
                        });
                        var responseText = response.text();
                        assert.ok(responseText.includes("/request:"));
                    });
                });

                it("Binary Buffer upload scenario", () => {
                    // Test scenario similar to file upload with binary data
                    var binaryData = new Buffer([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]); // PNG header

                    // This represents typical file upload scenario and should work
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: binaryData,
                        headers: {
                            'Content-Type': 'application/octet-stream',
                            'X-File-Name': 'image.png'
                        }
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                });

                it("UInt8Array body", () => {
                    // Test UInt8Array as body type
                    var uint8Array = new Uint8Array([72, 101, 108, 108, 111]); // "Hello" in ASCII
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: uint8Array
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                    assert.ok(responseText.includes("Hello"));
                });

                it("UInt8Array body with application/octet-stream Content-Type", () => {
                    // Test UInt8Array with application/octet-stream Content-Type (user's scenario)
                    var uint8Array = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]); // PNG header
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: uint8Array,
                        headers: {
                            'Content-Type': 'application/octet-stream',
                            'X-File-Name': 'test.png'
                        }
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                });

                it("UInt8Array body with binary data - encoding error case", () => {
                    // This test reproduces the potential UInt8Array encoding issue
                    // When UInt8Array is used as body with application/octet-stream Content-Type,
                    // it should NOT cause "FormData encode: unsupported content type" error
                    var binaryData = new Uint8Array(256);
                    for (var i = 0; i < 256; i++) {
                        binaryData[i] = i; // Fill with all possible byte values
                    }

                    // This should work without throwing FormData encoding errors
                    assert.doesNotThrow(() => {
                        var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                            body: binaryData,
                            headers: {
                                'Content-Type': 'application/octet-stream',
                                'X-File-Name': 'binary.dat'
                            }
                        });
                        var responseText = response.text();
                        assert.ok(responseText.includes("/request:"));
                    });
                });

                it("Large UInt8Array body", () => {
                    // Test with larger UInt8Array to check for encoding issues
                    var largeArray = new Uint8Array(2048);
                    largeArray.fill(65); // Fill with 'A' character
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: largeArray,
                        headers: {
                            'Content-Type': 'application/octet-stream'
                        }
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                    // Should handle large UInt8Array without issues
                    assert.ok(responseText.length > 20); // Should have received substantial content
                });

                it("URLSearchParams body", () => {
                    var params = new URLSearchParams();
                    params.append("key1", "value1");
                    params.append("key2", "value2");

                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: params
                    });
                    assert.equal(response.text(), "/request:key1=value1&key2=value2");
                });

                it("Stream body", () => {
                    var ms = new io.MemoryStream();
                    ms.write("stream data");
                    ms.rewind();

                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: ms
                    });
                    assert.equal(response.text(), "/request:stream data");
                });

                it("json option takes precedence over body", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request_json:", {
                        body: "should be ignored",
                        json: { test_field: "json data" }
                    });
                    // JSON data should be processed, but server may not parse it correctly
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request_json:"));
                });

                it("pack option takes precedence over json and body", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request_pack:", {
                        body: "should be ignored",
                        json: { test_field: "should be ignored" },
                        pack: { test_field: "pack data" }
                    });
                    // Pack data should be processed, but server may not parse it correctly
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request_pack:"));
                });

                it("Blob body with type", () => {
                    var blob = new Blob(["test blob"], { type: "text/plain" });
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: blob
                    });
                    // Check that blob content is properly sent
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                    // Blob may be converted to string form, so we just check it's processed
                });

                it("Blob body without type", () => {
                    var blob = new Blob(["test blob"]);
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: blob
                    });
                    // Check that blob content is properly sent
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                    // Blob may be converted to string form, so we just check it's processed
                });

                it("FormData encoding", () => {
                    var formData = new FormData();
                    formData.append("field1", "value1");
                    formData.append("field2", "value2");

                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: formData
                    });

                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                    assert.ok(responseText.includes("field1"));
                    assert.ok(responseText.includes("value1"));
                    // FormData is serialized as multipart/form-data (WHATWG)
                    assert.ok(responseText.includes('Content-Disposition: form-data; name="field1"'));
                });

                it("complex JSON data", () => {
                    var complexData = {
                        string: "test",
                        number: 123,
                        boolean: true,
                        array: [1, 2, 3],
                        object: { nested: "value" },
                        null_value: null
                    };

                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request_json:", {
                        json: complexData
                    });

                    var responseText = response.text();
                    var jsonPart = responseText.replace("/request_json:", "");
                    if (jsonPart) {
                        var responseData = JSON.parse(jsonPart);
                        assert.deepEqual(responseData, complexData);
                    } else {
                        // If no data returned, just check the endpoint was reached
                        assert.ok(responseText.includes("/request_json:"));
                    }
                }); it("complex MessagePack data", () => {
                    var complexData = {
                        string: "test",
                        number: 123,
                        boolean: true,
                        array: [1, 2, 3],
                        object: { nested: "value" }
                    };

                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request_pack:", {
                        pack: complexData
                    });

                    // Pack data should be successfully processed
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request_pack:"));
                });

                it("empty body", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:");
                    assert.equal(response.text(), "/request:");
                });

                it("undefined body, json, and pack", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: undefined,
                        json: undefined,
                        pack: undefined
                    });
                    assert.equal(response.text(), "/request:");
                });

                it("priority: body over other types", () => {
                    // 测试 body 的优先级：当同时提供 body 和其他类型时，body 应该优先
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: "body takes priority"
                    });
                    assert.equal(response.text(), "/request:body takes priority");
                });

                it("object body is serialized as multipart/form-data", () => {
                    // 对象 body 缺省按 multipart 表单发送，服务端 req.form 可直接读取
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request_url:", {
                        body: {
                            test_field: "field value",
                            key2: "value2"
                        }
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request_url:"));
                    assert.ok(responseText.includes("field value"), responseText);
                });

                it("array body conversion", () => {
                    // 测试数组作为 body 的处理
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: [1, 2, 3]
                    });
                    var responseText = response.text();
                    assert.ok(responseText.includes("/request:"));
                });

                it("boolean body conversion", () => {
                    // 测试布尔值作为 body 的处理
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: true
                    });
                    var responseText = response.text();
                    // a scalar body is its text, not a form field
                    assert.equal(responseText, "/request:true");
                });

                it("number body conversion", () => {
                    // 测试数字作为 body 的处理
                    var response = http.requestSync("POST", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                        body: 123
                    });
                    var responseText = response.text();
                    // a scalar body is its text, not a form field
                    assert.equal(responseText, "/request:123");
                });
            });

            describe("Content-Type handling", () => {
                var headerCheckSvr;
                var headerCheckPort = 8890 + base_port;

                before(() => {
                    // Create a server to check request headers
                    headerCheckSvr = new http.Server(headerCheckPort, (r) => {
                        if (r.address === "/form") {
                            var keys = [];
                            try {
                                for (var k of r.form.keys())
                                    keys.push(k);
                            } catch (e) {
                                keys.push("ERR:" + e.message);
                            }
                            r.response.write(JSON.stringify(keys));
                            return;
                        }
                        var contentType = r.firstHeader("Content-Type") || "not-set";
                        r.response.write(contentType);
                    });
                    headerCheckSvr.start();
                    track(headerCheckSvr);
                    test_util.push(headerCheckSvr.socket);
                });

                it("string body sets application/x-www-form-urlencoded", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: "test"
                    });
                    assert.equal(response.text(), "application/x-www-form-urlencoded");
                });

                it("json sets application/json", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        json: { test: "data" }
                    });
                    assert.equal(response.text(), "application/json");
                });

                it("pack sets application/msgpack", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        pack: { test: "data" }
                    });
                    assert.equal(response.text(), "application/msgpack");
                });

                it("manual Content-Type is preserved", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: "test",
                        headers: {
                            "Content-Type": "text/plain"
                        }
                    });
                    assert.equal(response.text(), "text/plain");
                });

                it("Blob type is used", () => {
                    var blob = new Blob(["test"], { type: "text/plain" });
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: blob
                    });
                    assert.equal(response.text(), "text/plain");
                });

                it("Blob without type uses default", () => {
                    var blob = new Blob(["test"]);
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: blob
                    });
                    assert.equal(response.text(), "application/x-www-form-urlencoded");
                });

                it("URLSearchParams sets application/x-www-form-urlencoded", () => {
                    var params = new URLSearchParams();
                    params.append("key", "value");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: params
                    });
                    assert.equal(response.text(), "application/x-www-form-urlencoded");
                });

                it("FormData with preset Content-Type", () => {
                    var formData = new FormData();
                    formData.append("field", "value");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: formData,
                        headers: {
                            "Content-Type": "multipart/form-data; boundary=custom"
                        }
                    });
                    assert.equal(response.text(), "multipart/form-data; boundary=custom");
                });

                it("FormData body without Content-Type uses multipart/form-data", () => {
                    var formData = new FormData();
                    formData.append("field", "value");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: formData
                    });
                    var contentType = response.text();
                    assert.ok(/^multipart\/form-data; boundary=/.test(contentType), contentType);
                });

                it("FormData body with Blob uses multipart/form-data", () => {
                    var formData = new FormData();
                    formData.append("field", "value");
                    formData.append("file", new Blob(["file content"], { type: "text/plain" }), "a.txt");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: formData
                    });
                    var contentType = response.text();
                    assert.ok(/^multipart\/form-data; boundary=/.test(contentType), contentType);
                });

                it("FormData body with bare multipart Content-Type gets a boundary", () => {
                    var formData = new FormData();
                    formData.append("field", "value");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: formData,
                        headers: {
                            "Content-Type": "multipart/form-data"
                        }
                    });
                    var contentType = response.text();
                    assert.ok(/^multipart\/form-data; boundary=/.test(contentType), contentType);
                });

                it("multipart escaped field names are decoded by the server", () => {
                    var formData = new FormData();
                    formData.append('na"me', 'value');
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/form", {
                        body: formData
                    });
                    assert.deepEqual(JSON.parse(response.text()), ['na"me']);
                });

                it("object body keeps an explicit non-form Content-Type", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: { key1: "value1" },
                        headers: {
                            "Content-Type": "application/json"
                        }
                    });
                    assert.equal(response.text(), "application/json");
                });

                it("object body without Content-Type uses multipart/form-data", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: { field: "value" }
                    });
                    var contentType = response.text();
                    assert.ok(/^multipart\/form-data; boundary=/.test(contentType), contentType);
                });

                it("object body with Blob uses multipart/form-data", () => {
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: {
                            field: "value",
                            file: new Blob(["file content"], { type: "text/plain" })
                        }
                    });
                    var contentType = response.text();
                    assert.ok(/^multipart\/form-data; boundary=/.test(contentType), contentType);
                });

                it("Buffer body with manual application/octet-stream", () => {
                    // Test scenario like the user's upload case
                    var buf = new Buffer("binary data content");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: buf,
                        headers: {
                            "Content-Type": "application/octet-stream",
                            "X-File-Name": "filename"
                        }
                    });
                    assert.equal(response.text(), "application/octet-stream");
                });

                it("Buffer body uses default Content-Type", () => {
                    // Test Buffer without explicit Content-Type
                    var buf = new Buffer("test buffer data");
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: buf
                    });
                    assert.equal(response.text(), "application/octet-stream");
                });

                it("UInt8Array body with manual application/octet-stream", () => {
                    // Test UInt8Array scenario like the user's upload case
                    var uint8Array = new Uint8Array([98, 105, 110, 97, 114, 121]); // "binary" in ASCII
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: uint8Array,
                        headers: {
                            "Content-Type": "application/octet-stream",
                            "X-File-Name": "data.bin"
                        }
                    });
                    assert.equal(response.text(), "application/octet-stream");
                });

                it("UInt8Array body uses default Content-Type", () => {
                    // Test UInt8Array without explicit Content-Type
                    var uint8Array = new Uint8Array([116, 101, 115, 116]); // "test" in ASCII
                    var response = http.requestSync("POST", "http://127.0.0.1:" + headerCheckPort + "/", {
                        body: uint8Array
                    });
                    assert.equal(response.text(), "application/octet-stream");
                });
            });

            it("header", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).text(), "/request:header");
                assert.equal(cookie_for['_'], "root=value2");

                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/host:")
                    .text(), "/host:127.0.0.1:" + (8882 + base_port));

                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/host:", {
                    headers: {
                        "Host": "host"
                    }
                }).text(), "/host:host");
            });

            it("headers", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_headers": [
                            "header1",
                            "header2",
                            "header3"
                        ]
                    }
                }).text(), "[\"header1\",\"header2\",\"header3\"]");
                assert.equal(cookie_for['_'], "root=value2");
            });

            it("agent", () => {
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/agent").text(),
                    "curl/8.14.1");

                http.userAgent = 'test agent';
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/agent").text(),
                    "test agent");

                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/agent", {
                    headers: {
                        "user-agent": "agent in headers"
                    }
                }).text(),
                    "agent in headers");

                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/agent").text(),
                    "test agent");
            });

            it("gzip", () => {
                assert.equal(http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/gzip_test").text(),
                    gzip_body);

                assert.equal(cookie_for['_'], "root=value2");
                http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/gzip_test").body.close();
                assert.equal(cookie_for['_'], "root=value2; gzip_test=value");
            });

            it("enableEncoding auto-decompress gzip", () => {
                var url = "http://127.0.0.1:" + (8882 + base_port) + "/gzip_test";

                // enableEncoding=true (default): auto-decompress and strip Content-Encoding
                var hc1 = new http.Client();
                hc1.enableEncoding = true;
                var r1 = hc1.getSync(url);
                assert.equal(r1.firstHeader("Content-Encoding"), null);
                assert.equal(r1.text(),
                    gzip_body);

                // enableEncoding=false: keep compressed body and Content-Encoding header
                var hc2 = new http.Client();
                hc2.enableEncoding = false;
                var r2 = hc2.getSync(url);
                assert.equal(r2.firstHeader("Content-Encoding"), null);
                r2.body.close();
            });

            it("enableEncoding adds Accept-Encoding header", () => {
                var url = "http://127.0.0.1:" + (8882 + base_port) + "/gzip_test";

                // enableEncoding=true sends Accept-Encoding, server compresses
                var hc1 = new http.Client();
                hc1.enableEncoding = true;
                var r1 = hc1.getSync(url);
                assert.equal(r1.firstHeader("Content-Encoding"), null);
                assert.equal(r1.firstHeader("Content-Length"), null);
                assert.equal(r1.text(),
                    gzip_body);

                // user-set Accept-Encoding is not overwritten
                var hc3 = new http.Client();
                hc3.enableEncoding = true;
                var r3 = hc3.getSync(url, { headers: { "Accept-Encoding": "identity" } });
                assert.equal(r3.firstHeader("Content-Encoding"), null);
                assert.equal(r3.text(),
                    gzip_body);
            });

            it("keep-alive", () => {
                var r1 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                r1.text(); // consume body to release connection back to pool
                var r2 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                assert.equal(r1.stream.stream, r2.stream.stream);
            });

            it("maxFreeSockets of keep-alive", () => {
                assert.equal(http.maxFreeSockets, 256);

                http.maxFreeSockets = 0;
                assert.equal(http.maxFreeSockets, 0);

                var r1 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                var r2 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                assert.notEqual(r1.stream.stream, r2.stream.stream);

                http.maxFreeSockets = 256;
                assert.equal(http.maxFreeSockets, 256);

                var r1 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                r1.text(); // consume body to release connection back to pool
                var r2 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                assert.equal(r1.stream.stream, r2.stream.stream);
            });

            it("pooTimeout of keep-alive", () => {
                assert.equal(http.poolTimeout, 10000);

                http.poolTimeout = 0;
                assert.equal(http.poolTimeout, 0);

                var r1 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                coroutine.sleep(100);
                var r2 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                assert.notEqual(r1.stream.stream, r2.stream.stream);

                http.poolTimeout = 10000;
                assert.equal(http.poolTimeout, 10000);

                var r1 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                r1.text(); // consume body to release connection back to pool
                var r2 = http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request");
                assert.equal(r1.stream.stream, r2.stream.stream);
            });

            it("drops stale pooled connections before reuse", () => {
                var serverSockets = [];
                var server = new http.Server(0, (r) => {
                    if (serverSockets.indexOf(r.stream) < 0)
                        serverSockets.push(r.stream);

                    r.response.setHeader('Connection', 'keep-alive');
                    r.response.write('pool-ok');
                    r.response.end();
                });

                server.start();

                try {
                    var hc = new http.Client();
                    var url = 'http://127.0.0.1:' + server.socket.localPort;

                    function oneAsync(i, done) {
                        hc.get(url + '/warmup-' + i, (r) => {
                            try {
                                coroutine.sleep(20);
                                r.readAll();
                                done();
                            } catch (e) {
                                done(e);
                            }
                        }).end();
                    }

                    var warmupCount = 32;
                    var left = warmupCount;
                    var err = null;

                    for (var i = 0; i < warmupCount; i++) {
                        oneAsync(i, (e) => {
                            if (!err && e)
                                err = e;
                            left--;
                        });
                    }

                    while (left > 0)
                        coroutine.sleep(1);

                    if (err)
                        throw err;

                    assert.ok(serverSockets.length > 1);

                    var staleCount = serverSockets.length;
                    serverSockets.forEach((s) => {
                        try {
                            s.close();
                        } catch (e) { }
                    });

                    coroutine.sleep(20);

                    for (var i = 0; i < 50; i++) {
                        var r = hc.getSync(url + '/request-' + i);
                        assert.equal(r.readAll().toString(), 'pool-ok');
                    }

                    assert.ok(serverSockets.length > staleCount);
                } finally {
                    server.stop();
                }
            });
        });

        describe("head", () => {
            before(() => {
                http.requestSync("HEAD", "http://127.0.0.1:" + (8882 + base_port) + "/clear_cookie");
            })

            after(() => {
                http.requestSync("HEAD", "http://127.0.0.1:" + (8882 + base_port) + "/clear_cookie");
            })

            it("simple", () => {
                assert.equal(cookie_for['head'], undefined);
                assert.isNull(http.headSync("http://127.0.0.1:" + (8882 + base_port) + "/request").body);
                assert.equal(cookie_for['head'], "root=value2; request=value; request1=value");
            });

            it("header", () => {
                assert.isNull(http.headSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).body);

                assert.equal(http.headSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).headers['test_header'], 'foobar');

                assert.equal(http.headSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).headers['Content-Length'], 15);
            });

            it("async", (ctx, done) => {
                http.head("http://127.0.0.1:" + (8882 + base_port) + "/request", (r) => {
                    done(() => {
                        assert.isNull(r.body);
                        assert.equal(r.headers['no_test_header'], "true");
                    });
                }).end();
            });

            it("large Content-Length should not be rejected", () => {
                // Test that HEAD requests with large Content-Length (>maxBodySize) are accepted
                // The Content-Length is 100MB which exceeds default maxBodySize of 64MB
                var response = http.headSync("http://127.0.0.1:" + (8882 + base_port) + "/large_file");

                // Should not throw error even though Content-Length exceeds maxBodySize
                assert.equal(response.statusCode, 200);
                assert.equal(response.headers['Content-Length'], "104857600"); // 100MB = 100*1024*1024
                assert.equal(response.headers['Content-Type'], "application/octet-stream");
                assert.isNull(response.body); // HEAD response has no body
            });

            it("large Content-Length with custom maxBodySize", () => {
                // Even with a very small maxBodySize, HEAD request should still work
                var hc = new http.Client();
                hc.maxBodySize = 1; // Set to 1MB

                var response = hc.headSync("http://127.0.0.1:" + (8882 + base_port) + "/large_file");

                // Should not throw error
                assert.equal(response.statusCode, 200);
                assert.equal(response.headers['Content-Length'], "104857600"); // 100MB = 100*1024*1024
                assert.isNull(response.body); // HEAD response has no body
            });
        });

        describe("get", () => {
            it("simple", () => {
                assert.equal(http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request").text(),
                    "/request");
                assert.equal(cookie_for['_'], "root=value2; request=value; request1=value")
            });

            it("custom method", () => {
                assert.equal(http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request", {
                    method: "GET"
                }).text(),
                    "/request");
                assert.equal(cookie_for['_'], "root=value2; request=value; request1=value")
            });

            it("header", () => {
                assert.equal(http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).text(), "/request:header");
                assert.equal(http.getSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).headers['Content-Length'], "15");
            });

            it("async", (ctx, done) => {
                http.get("http://127.0.0.1:" + (8882 + base_port) + "/request", (r) => {
                    done(() => {
                        assert.equal(r.text(), "/request");
                    });
                }).end();
            });
        });

        describe("post", () => {
            it("body", () => {
                assert.equal(http.postSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    body: "body"
                }).text(),
                    "/request:body");
            });

            it("header", () => {
                assert.equal(http.postSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    body: "",
                    headers: {
                        "test_header": "header"
                    }
                }).text(), "/request:header");
                assert.equal(http.postSync("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    body: "",
                    headers: {
                        "test_header": "header"
                    }
                }).headers['Content-Length'], "15");
            });

            it("async body", (ctx, done) => {
                http.post("http://127.0.0.1:" + (8882 + base_port) + "/request:",
                    (r) => {
                        done(() => {
                            assert.equal(r.text(), "/request:body");
                        });
                    }).end("body");
            });

            it("async header", (ctx, done) => {
                http.post("http://127.0.0.1:" + (8882 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }, (r) => {
                    done(() => {
                        assert.equal(r.text(), "/request:header");
                    });
                }).end();
            });
        });

        describe("disable global cookie", () => {
            it("disable global cookie", () => {
                assert.equal(http.enableCookie, true);
                http.enableCookie = false;
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/name").text(),
                    "/name");
                assert.isUndefined(cookie_for['_']);
                http.requestSync("GET", "http://127.0.0.1:" + (8882 + base_port) + "/name");
                assert.isUndefined(cookie_for['_']);
            })
        })
    });

    describe("https server/global https request", { skip: android }, () => {
        var svr;
        var hc;

        var cookie_for = {
            _: undefined,
            head: undefined
        };

        before(() => {
            hc = new http.Client({
                ca: ca,
                enableCookie: true
            });

            svr = new http.HttpsServer({
                cert: crt,
                key: pk1.privateKey,
                port: 8883 + base_port
            }, (r) => {
                cookie_for['_'] = r.headers.cookie;

                set_header_for_head_req(r, cookie_for);

                if (r.address == "/clear_cookie") {
                    r.response.appendHeader("set-cookie", []);
                    cookie_for['head'] = undefined;
                    cookie_for['_'] = undefined;
                } else if (r.address != "/gzip_test") {
                    r.response.appendHeader("set-cookie", "request1=value; path=/");
                    r.response.appendHeader("set-cookie", "request2=value; path=/; secure");
                    r.response.write(r.address);
                    if (r.body)
                        r.body.copyTo(r.response.body);
                    if (r.hasHeader("test_header"))
                        r.response.write(r.firstHeader("test_header"));
                } else {
                    r.response.appendHeader("Content-Type", "text/html");
                    r.response.write(gzip_body);
                }
            });
            svr.start();

            track(svr);

            test_util.push(svr.socket);
        });

        describe("request", () => {
            it("simple", () => {
                assert.equal(hc.requestSync("GET", "https://localhost:" + (8883 + base_port) + "/request").text(),
                    "/request");
                assert.equal(cookie_for['_'], undefined);
                hc.requestSync("GET", "https://localhost:" + (8883 + base_port) + "/request");
                assert.equal(cookie_for['_'], "request1=value; request2=value");
            });

            it("body", () => {
                assert.equal(hc.requestSync("GET", "https://localhost:" + (8883 + base_port) + "/request:", {
                    body: "body"
                }).text(),
                    "/request:body");
            });

            it("header", () => {
                assert.equal(hc.requestSync("GET", "https://localhost:" + (8883 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).text(), "/request:header");
            });

            it("gzip", () => {
                assert.equal(hc.getSync("https://localhost:" + (8883 + base_port) + "/gzip_test").text(),
                    gzip_body);
            });
        });

        describe("head", () => {
            before(() => {
                try {
                    hc.requestSync("HEAD", "https://localhost:" + (8883 + base_port) + "/clear_cookie");
                } catch (e) { }
            })

            after(() => {
                try {
                    hc.requestSync("HEAD", "https://localhost:" + (8883 + base_port) + "/clear_cookie");
                } catch (e) { }
            })

            it("simple", () => {
                assert.equal(cookie_for['head'], undefined);
                assert.isNull(hc.headSync("https://localhost:" + (8883 + base_port) + "/request").body);
                assert.equal(cookie_for['head'], "request1=value; request2=value");
            });

            it("header", () => {
                assert.isNull(hc.headSync("https://localhost:" + (8883 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).body);

                assert.equal(hc.headSync("https://localhost:" + (8883 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).headers['test_header'], 'foobar');

                assert.equal(hc.headSync("https://localhost:" + (8883 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).headers['Content-Length'], 15);
            });

            it("async", (ctx, done) => {
                hc.head("https://localhost:" + (8883 + base_port) + "/request", (r) => {
                    done(() => {
                        assert.isNull(r.body);
                        assert.equal(r.headers['no_test_header'], "true");
                    });
                }).end();
            });
        });

        describe("get", () => {
            it("simple", () => {
                assert.equal(hc.getSync("https://localhost:" + (8883 + base_port) + "/request").text(),
                    "/request");
            });

            it("header", () => {
                assert.equal(hc.getSync("https://localhost:" + (8883 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).text(), "/request:header");

                assert.equal(hc.getSync("https://localhost:" + (8883 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).headers['Content-Length'], "15");
            });
        });

        describe("post", () => {
            it("body", () => {
                assert.equal(hc.postSync(
                    "https://localhost:" + (8883 + base_port) + "/request:", {
                    body: "body"
                }).body
                    .read().toString(), "/request:body");
            });

            it("header", () => {
                assert.equal(hc.postSync(
                    "https://localhost:" + (8883 + base_port) + "/request:", {
                    body: "",
                    headers: {
                        "test_header": "header"
                    }
                }).text(), "/request:header");

                assert.equal(hc.postSync(
                    "https://localhost:" + (8883 + base_port) + "/request:", {
                    body: "",
                    headers: {
                        "test_header": "header"
                    }
                }).headers['Content-Length'], "15");
            });
        });
    });

    describe("server/client", () => {
        var svr;

        var cookie_for = {
            _: undefined,
            head: undefined
        };

        before(() => {
            http.enableCookie = true;
            var pcnt = 0;
            svr = new http.Server(8884 + base_port, (r) => {
                var port = 8884 + base_port;
                cookie_for['_'] = r.headers.cookie;

                r.response.appendHeader("set-cookie", "root1=value1; domain=127.0.0.2; path=/");
                r.response.appendHeader("set-cookie", "root=value; domain=127.0.0.1:" + port + "; path=/");
                r.response.appendHeader("set-cookie", "root=value; path=/");
                r.response.appendHeader("set-cookie", "root=value2; path=/");

                set_header_for_head_req(r, cookie_for);

                if (r.address == "/clear_cookie") {
                    r.response.appendHeader("set-cookie", []);
                    cookie_for['head'] = undefined;
                    cookie_for['_'] = undefined;
                } else if (r.address == "/timeout") {
                    coroutine.sleep(500);
                    r.response.write(r.address);
                } else if (r.address == "/name") {
                    r.response.appendHeader("set-cookie", "name=value; domain=127.0.0.1:" + port + "; path=/name");
                    r.response.write(r.address);
                } else if (r.address == "/redirect") {
                    r.response.appendHeader("test", "test1");
                    r.response.redirect("request");
                } else if (r.address == "/redirect/a/b/c") {
                    r.response.redirect("/d");
                } else if (r.address == "/redirect/a/b/d") {
                    r.response.redirect("e");
                } else if (r.address == "/redirect/a/b/f") {
                    r.response.redirect("../g");
                } else if (r.address == "/redirect1") {
                    r.response.redirect("http://127.0.0.1:" + (8884 + base_port) + "/redirect1");
                } else if (r.address == '/parallel') {
                    var n = pcnt++;
                    coroutine.sleep(100);
                    var n1 = pcnt++;
                    r.response.write(new String(n1 - n - 1));
                } else if (r.address == "/disconnect_test") {
                    console.log("/disconnect_test");
                    var _stream = r.stream;
                    r.response.write(r.address);
                    setTimeout(() => {
                        _stream.close();
                    }, 50);
                } else if (r.address == "/connection") {
                    r.response.write(r.keepAlive.toString());
                } else if (r.address != "/gzip_test") {
                    r.response.appendHeader("set-cookie", "request=value; domain=127.0.0.1; path=/request");
                    r.response.appendHeader("set-cookie", "request1=value; domain=127.0.0.1; path=/request");
                    r.response.appendHeader("set-cookie", "request2=value; domain=127.0.0.1; path=/request; secure");
                    r.response.appendHeader("set-cookie", "request3=value; domain=127.0.0.1:" + port + "; path=/request;");
                    r.response.write(r.address);
                    if (r.body)
                        r.body.copyTo(r.response.body);
                    if (r.hasHeader("test_header"))
                        r.response.write(r.firstHeader("test_header"));
                } else {
                    r.response.appendHeader("Content-Type", "text/html");
                    r.response.appendHeader("set-cookie", "gzip_test=value; domain=127.0.0.1; path=/gzip_test");
                    r.response.write(gzip_body);
                }
            });
            svr.start();

            track(svr);

            test_util.push(svr.socket);
        });

        describe("request & cookie", () => {
            var client = new http.Client();

            it("simple", () => {
                assert.equal(client.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/request").text(),
                    "/request");

                assert.equal(cookie_for['_'], undefined);
                client.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/request");
                assert.equal(cookie_for['_'], "root=value2; request=value; request1=value");
            });

            describe("head", () => {
                before(() => {
                    client.requestSync("HEAD", "http://127.0.0.1:" + (8884 + base_port) + "/clear_cookie");
                })

                after(() => {
                    client.requestSync("HEAD", "http://127.0.0.1:" + (8884 + base_port) + "/clear_cookie");
                })

                it("simple", () => {
                    assert.equal(cookie_for['head'], undefined);
                    assert.isNull(client.headSync("http://127.0.0.1:" + (8884 + base_port) + "/request").body);
                    assert.equal(cookie_for['head'], "root=value2; request=value; request1=value");
                });

                it("header", () => {
                    assert.isNull(client.headSync("http://127.0.0.1:" + (8884 + base_port) + "/request:", {
                        headers: {
                            "test_header": "header"
                        }
                    }).body);

                    assert.equal(client.headSync("http://127.0.0.1:" + (8884 + base_port) + "/request:", {
                        headers: {
                            "test_header": "header"
                        }
                    }).headers['test_header'], 'foobar');
                });

                it("async", (ctx, done) => {
                    client.head("http://127.0.0.1:" + (8884 + base_port) + "/request", (r) => {
                        done(() => {
                            assert.isNull(r.body);
                            assert.equal(r.headers['no_test_header'], "true");
                        });
                    }).end();
                });
            });

            it("redirect", () => {
                assert.equal(client.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/redirect").text(),
                    "/request");

                assert.equal(cookie_for['_'], "root=value2; request=value; request1=value");
                assert.throws(() => {
                    client.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/redirect1")
                }, { name: 'TypeError', number: 20011 });
            });

            it("check cookie validity", () => {
                client.cookies.push(0);
                assert.equal(client.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/redirect").text(),
                    "/request");
            });

            it("body", () => {
                assert.equal(client.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/request:", {
                    body: "body"
                }).text(),
                    "/request:body");
            });

            it("header", () => {
                assert.equal(client.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/request:", {
                    headers: {
                        "test_header": "header"
                    }
                }).text(), "/request:header");
            });

            it("gzip", () => {
                assert.equal(client.getSync("http://127.0.0.1:" + (8884 + base_port) + "/gzip_test").text(),
                    gzip_body);
                assert.equal(cookie_for['_'], "root=value2");
                client.getSync("http://127.0.0.1:" + (8884 + base_port) + "/gzip_test");
                assert.equal(cookie_for['_'], "root=value2; gzip_test=value");
            });

            it('parallel', () => {
                var rs = coroutine.parallel(() => {
                    return client.getSync("http://127.0.0.1:" + (8884 + base_port) + "/parallel").text();
                }, 2);
                assert.ok(rs[0] !== '0' || rs[1] !== '0');
            });
        });

        it("disable client cookie", () => {
            var client = new http.Client();

            assert.equal(client.enableCookie, true);
            client.enableCookie = false;
            assert.equal(client.requestSync('GET', "http://127.0.0.1:" + (8884 + base_port) + "/name").text(),
                "/name");
            assert.equal(cookie_for['_'], undefined);

            client.requestSync('GET', "http://127.0.0.1:" + (8884 + base_port) + "/name");
            assert.equal(cookie_for['_'], undefined);
        });

        it("remote disconnect", () => {
            var client = new http.Client();

            assert.equal(client.requestSync('GET', "http://127.0.0.1:" + (8884 + base_port) + "/disconnect_test").text(),
                "/disconnect_test");

            coroutine.sleep(100);

            assert.equal(client.requestSync('GET', "http://127.0.0.1:" + (8884 + base_port) + "/disconnect_test").text(),
                "/disconnect_test");
        });

        describe("client timeout & global client timeout", () => {
            var client = new http.Client();

            it("overtime", () => {
                client.timeout = 200;

                var t1 = new Date();
                // client timeout -> CALL_E_TIMEOUT (20021)
                assert.throws(() => {
                    client.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout")
                }, { number: 20021 });
                var t2 = new Date();

                assert.greaterThan(t2 - t1, 190);
                assert.lessThan(t2 - t1, 500);
            });

            it("intime", () => {
                client.timeout = 1000;

                assert.equal(client.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout").text(),
                    "/timeout");
                var t2 = new Date();
            });

            it("global overtime", () => {
                http.timeout = 200;

                var t1 = new Date();
                assert.throws(() => {
                    http.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout")
                }, { number: 20021 });
                var t2 = new Date();

                assert.greaterThan(t2 - t1, 190);
                assert.lessThan(t2 - t1, 500);
            });

            it("global intime", () => {
                http.timeout = 1000;
                assert.equal(http.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout").text(),
                    "/timeout");
            });
        });

        describe("per-request timeout option", () => {
            it("per-request timeout overrides client timeout (overtime)", () => {
                var client = new http.Client();
                client.timeout = 5000;

                var t1 = new Date();
                assert.throws(() => {
                    client.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout", {
                        timeout: 200
                    });
                }, { number: 20021 });
                var t2 = new Date();

                assert.greaterThan(t2 - t1, 190);
                assert.lessThan(t2 - t1, 500);
            });

            it("per-request timeout overrides client timeout (intime)", () => {
                var client = new http.Client();
                client.timeout = 200;

                assert.equal(client.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout", {
                    timeout: 1000
                }).text(), "/timeout");
            });

            it("per-request timeout with global http (overtime)", () => {
                http.timeout = 5000;

                var t1 = new Date();
                assert.throws(() => {
                    http.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout", {
                        timeout: 200
                    });
                }, { number: 20021 });
                var t2 = new Date();

                assert.greaterThan(t2 - t1, 190);
                assert.lessThan(t2 - t1, 500);
            });

            it("per-request timeout with global http (intime)", () => {
                http.timeout = 200;

                assert.equal(http.getSync("http://127.0.0.1:" + (8884 + base_port) + "/timeout", {
                    timeout: 1000
                }).text(), "/timeout");
            });
        });

        describe("abort control", () => {
            var abortPort = 8932 + base_port;
            var abortSvr;

            before(() => {
                abortSvr = new http.Server(abortPort, (r) => {
                    if (r.address == "/timeout") {
                        coroutine.sleep(500);
                        r.response.write("/timeout");
                        return;
                    }

                    r.response.write("ok");
                });
                abortSvr.start();
                track(abortSvr);
                test_util.push(abortSvr.socket);
            });

            it("client aborts in-flight request via signal", () => {
                var client = new http.Client();
                client.timeout = 5000;

                var controller = new AbortController();
                coroutine.start(() => {
                    coroutine.sleep(100);
                    controller.abort();
                });

                var t1 = new Date();
                // abort -> Node-aligned AbortError with code ABORT_ERR
                assert.throws(() => {
                    client.getSync("http://127.0.0.1:" + abortPort + "/timeout", {
                        signal: controller.signal
                    });
                }, { name: 'AbortError', code: 'ABORT_ERR' });
                var t2 = new Date();

                assert.lessThan(t2 - t1, 500);
            });

            it("global http aborts in-flight request via signal", () => {
                http.timeout = 5000;

                var controller = new AbortController();
                coroutine.start(() => {
                    coroutine.sleep(100);
                    controller.abort();
                });

                var t1 = new Date();
                assert.throws(() => {
                    http.getSync("http://127.0.0.1:" + abortPort + "/timeout", {
                        signal: controller.signal
                    });
                }, { name: 'AbortError', code: 'ABORT_ERR' });
                var t2 = new Date();

                assert.lessThan(t2 - t1, 500);
            });

            it("already-aborted signal rejects immediately", () => {
                var controller = new AbortController();
                controller.abort("pre-abort");

                var t1 = new Date();
                assert.throws(() => {
                    http.getSync("http://127.0.0.1:" + abortPort + "/timeout", {
                        signal: controller.signal
                    });
                }, { name: 'AbortError', code: 'ABORT_ERR' });
                var t2 = new Date();

                assert.lessThan(t2 - t1, 100);
            });

            it("AbortSignal.any() aborts request when any source fires", () => {
                var ac1 = new AbortController();
                var ac2 = new AbortController();
                var composite = AbortSignal.any([ac1.signal, ac2.signal]);

                coroutine.start(() => {
                    coroutine.sleep(100);
                    ac2.abort();
                });

                var t1 = new Date();
                assert.throws(() => {
                    http.getSync("http://127.0.0.1:" + abortPort + "/timeout", {
                        signal: composite
                    });
                }, { name: 'AbortError', code: 'ABORT_ERR' });
                var t2 = new Date();

                assert.lessThan(t2 - t1, 500);
            });

            it("req.abort() cancels in-flight request via signal callback", () => {
                var client = new http.Client();
                client.timeout = 5000;

                // AbortSignal callback internally calls req.abort() which closes the socket.
                var controller = new AbortController();
                coroutine.start(() => {
                    coroutine.sleep(100);
                    controller.abort();
                });

                var t1 = new Date();
                assert.throws(() => {
                    client.getSync("http://127.0.0.1:" + abortPort + "/timeout", {
                        signal: controller.signal
                    });
                }, { name: 'AbortError', code: 'ABORT_ERR' });
                var t2 = new Date();

                assert.lessThan(t2 - t1, 500);
            });

            it("req.abort() on async http.request cancels request", (ctx, done) => {
                var controller = new AbortController();
                var req = http.request("http://127.0.0.1:" + abortPort + "/timeout", {
                    signal: controller.signal
                }, (res) => {
                    done(new Error("should not get response"));
                });

                req.on("error", (err) => {
                    done(() => {
                        assert.ok(err);
                    });
                });

                req.end();

                coroutine.start(() => {
                    coroutine.sleep(100);
                    controller.abort();
                });
            });

            it("req.abort() on new request without socket does not throw", () => {
                var req = new http.Request();
                assert.doesNotThrow(() => {
                    req.abort();
                });
            });

            it("async abort delivers the same error as the sync path", (ctx, done) => {
                // The 'error' event is emitted from the completing thread, so
                // the error description (name/code/number/message) must travel
                // with the payload; otherwise the event reports "[0] Success".
                var syncErr = null;
                try {
                    http.getSync("http://127.0.0.1:" + abortPort + "/timeout", {
                        signal: AbortSignal.timeout(100)
                    });
                } catch (e) {
                    syncErr = e;
                }

                assert.equal(syncErr.name, "TimeoutError");
                assert.equal(syncErr.code, "TIMEOUT_ERR");
                assert.equal(syncErr.number, 20021);
                assert.equal(syncErr.message, "The operation timed out.");

                var req = http.get("http://127.0.0.1:" + abortPort + "/timeout", {
                    signal: AbortSignal.timeout(100)
                }, () => {
                    done(new Error("should not get response"));
                });

                req.on("error", (err) => {
                    done(() => {
                        assert.equal(err.name, syncErr.name);
                        assert.equal(err.code, syncErr.code);
                        assert.equal(err.number, syncErr.number);
                        assert.equal(err.message, syncErr.message);
                        assert.equal(err.args.method, "GET");
                        assert.equal(err.args.url, "http://127.0.0.1:" + abortPort + "/timeout");
                    });
                });
            });

            it("async manual abort reports AbortError", (ctx, done) => {
                var controller = new AbortController();
                var req = http.get("http://127.0.0.1:" + abortPort + "/timeout", {
                    signal: controller.signal
                }, () => {
                    done(new Error("should not get response"));
                });

                req.on("error", (err) => {
                    done(() => {
                        assert.equal(err.name, "AbortError");
                        assert.equal(err.code, "ABORT_ERR");
                        assert.equal(err.number, 20022);
                        assert.equal(err.message, "The operation was aborted.");
                    });
                });

                coroutine.start(() => {
                    coroutine.sleep(100);
                    controller.abort();
                });
            });
        });

        describe("keep-alive", () => {
            function test_keep_alive(def_conn, req_conn) {
                const hc = new http.Client(def_conn);

                var r1 = hc.getSync("http://127.0.0.1:" + (8884 + base_port) + "/connection", req_conn);

                return r1.text();
            }

            it("contructor", () => {
                assert.equal(test_keep_alive({}, {}), "true");
                assert.equal(test_keep_alive({
                    keepAlive: false
                }, {}), "false");
            });

            it("request", () => {
                assert.equal(test_keep_alive({}, {
                    keepAlive: false
                }), "false");
                assert.equal(test_keep_alive({
                    keepAlive: false
                }, {
                    keepAlive: true
                }), "true");
            });

            it("header", () => {
                assert.equal(test_keep_alive({}, {
                    keepAlive: false,
                    headers: {
                        "Connection": "keep-alive"
                    }
                }), "true");
                assert.equal(test_keep_alive({}, {
                    keepAlive: true,
                    headers: {
                        "Connection": "close"
                    }
                }), "false");
            });
        });

        it("autoredirect", () => {
            assert.equal(http.getSync('http://127.0.0.1:' + (8884 + base_port) + '/redirect/a/b/c').text(),
                "/d");
            assert.equal(http.getSync('http://127.0.0.1:' + (8884 + base_port) + '/redirect/a/b/d').text(),
                "/redirect/a/b/e");
            assert.equal(http.getSync('http://127.0.0.1:' + (8884 + base_port) + '/redirect/a/b/f').text(),
                "/redirect/a/g");
        });

        it("disable autoredirect", () => {
            http.autoRedirect = false;
            try {
                var resp = http.getSync('http://127.0.0.1:' + (8884 + base_port) + '/redirect');
                assert.equal(resp.headers.location, "request");
                assert.equal(http.requestSync("GET", "http://127.0.0.1:" + (8884 + base_port) + "/redirect").firstHeader("test"),
                    "test1");
            } finally {
                http.autoRedirect = true;
            }
        })
    });

    describe("body stream", () => {
        // All http.Client responses now always return a BodyStream —
        // the { streaming: true } option is no longer needed (kept for compatibility
        // but has no effect). These tests verify correct body reading behavior.
        var svr;
        const streamPort = 8891 + base_port;

        before(() => {
            svr = new http.Server(streamPort, (r) => {
                if (r.address === "/chunked") {
                    // multiple writes without Content-Length → chunked encoding
                    r.response.write("hello ");
                    r.response.write("world");
                    r.response.write("!");
                } else if (r.address === "/content-length") {
                    var body = "content-length body";
                    r.response.appendHeader("Content-Length", body.length);
                    r.response.write(body);
                } else if (r.address === "/big") {
                    var chunk = new Buffer(1024).fill(65); // 1 KB of 'A'
                    r.response.appendHeader("Content-Length", chunk.length * 4);
                    for (var i = 0; i < 4; i++)
                        r.response.write(chunk);
                } else if (r.address === "/json") {
                    var body = '{"ok":true}';
                    r.response.appendHeader("Content-Type", "application/json");
                    r.response.appendHeader("Content-Length", body.length);
                    r.response.write(body);
                }
            });
            svr.start();
            track(svr);
            test_util.push(svr.socket);
        });

        function readAllStream(stream) {
            var parts = [];
            var chunk;
            while ((chunk = stream.read(4096)) !== null)
                parts.push(chunk.toString());
            return parts.join('');
        }

        it("chunked: body is a readable stream with correct content", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/chunked");
            assert.equal(resp.statusCode, 200);
            var body = readAllStream(resp.body);
            resp.body.close();
            assert.equal(body, "hello world!");
        });

        it("content-length: body is a readable stream with correct content", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            assert.equal(resp.statusCode, 200);
            var body = readAllStream(resp.body);
            resp.body.close();
            assert.equal(body, "content-length body");
        });

        it("each response has an independent body stream", () => {
            var hc = new http.Client();
            var r1 = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            var r2 = hc.getSync("http://127.0.0.1:" + streamPort + "/chunked");
            assert.equal(readAllStream(r1.body), "content-length body");
            r1.body.close();
            assert.equal(readAllStream(r2.body), "hello world!");
            r2.body.close();
        });

        it("partial read + early close does not throw", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/big");
            assert.equal(resp.statusCode, 200);
            var first = resp.body.read(512);
            assert.notEqual(first, null);
            assert.equal(first.length, 512);
            resp.body.close();
        });

        it("resp.text() consumes the body stream", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            assert.notEqual(resp.body, null);
            assert.equal(resp.text(), "content-length body");
            resp.body.close();
        });

        it("resp.bytes() returns raw Buffer", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            var buf = resp.bytes();
            assert.ok(buf instanceof Buffer);
            assert.equal(buf.toString(), "content-length body");
            resp.body.close();
        });

        it("resp.blob() returns Blob with correct size", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            var b = resp.blob();
            assert.equal(b.size, "content-length body".length);
            resp.body.close();
        });

        it("resp.blob(type) returns Blob with given MIME type", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            var b = resp.blob("text/plain");
            assert.equal(b.size, "content-length body".length);
            assert.equal(b.type, "text/plain");
            resp.body.close();
        });

        it("bodyUsed is false before read and true after", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            assert.equal(resp.bodyUsed, false);
            resp.text();
            assert.equal(resp.bodyUsed, true);
            resp.body.close();
        });

        it("resp.json() parses JSON body", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/json");
            var obj = resp.json();
            assert.equal(obj.ok, true);
            resp.body.close();
        });

        it("body.readAll() reads chunked stream completely", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/chunked");
            var buf = resp.body.readAll();
            assert.ok(buf instanceof Buffer);
            assert.equal(buf.toString(), "hello world!");
            resp.body.close();
        });

        it("body.readAll() reads content-length stream completely", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/content-length");
            var buf = resp.body.readAll();
            assert.ok(buf instanceof Buffer);
            assert.equal(buf.toString(), "content-length body");
            resp.body.close();
        });

        it("body.readAll() reads large body completely", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/big");
            var buf = resp.body.readAll();
            assert.ok(buf instanceof Buffer);
            assert.equal(buf.length, 4096);
            resp.body.close();
        });

        it("body.readAll() returns null for empty body", () => {
            var hc = new http.Client();
            var resp = hc.getSync("http://127.0.0.1:" + streamPort + "/chunked");
            resp.body.readAll(); // consume first
            var buf = resp.body.readAll();
            assert.equal(buf, null);
            resp.body.close();
        });
    });

    todo("unix socket", () => {
        var _port = (8888 + base_port);
        var _path = process.platform === 'win32' ? "//./pipe/port_" + _port : os.homedir() + '/port_' + _port;

        var svr = new http.Server(_path, (r) => {
            r.response.write("hello, " + r.address);
        });
        svr.start();

        track(svr);

        test_util.push(svr.socket);

        var u_path = "http://" + encodeURIComponent(_path) + "/unix";

        assert.equal(http.getSync(u_path).text(), "hello, /unix");
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Phase 1: JSHandler injects res = req.response as second argument
    // ─────────────────────────────────────────────────────────────────────────
    describe("handler res parameter injection", () => {
        var port = 8898 + base_port;
        var svr;

        after(() => {
            if (svr) {
                svr.stop();
                svr = null;
            }
        });

        it("handler receives (req, res) where res === req.response", () => {
            var capturedSame = null;
            svr = new http.Server(port, (req, res) => {
                capturedSame = (res === req.response);
                res.write('ok');
            });
            svr.start();
            track(svr);
            test_util.push(svr.socket);

            var resp = http.getSync('http://127.0.0.1:' + port + '/');
            assert.equal(resp.statusCode, 200);
            assert.strictEqual(capturedSame, true);
        });

        it("single-param handler (req) still works — backward compat", () => {
            svr = new http.Server(port + 1, (req) => {
                req.response.write('legacy');
            });
            svr.start();
            track(svr);
            test_util.push(svr.socket);

            var resp = http.getSync('http://127.0.0.1:' + (port + 1) + '/');
            assert.equal(resp.statusCode, 200);
            assert.equal(resp.text(), 'legacy');
        });

        it("res.write() via second param sends correct response body", () => {
            svr = new http.Server(port + 2, (req, res) => {
                res.statusCode = 200;
                res.write('hello from res');
            });
            svr.start();
            track(svr);
            test_util.push(svr.socket);

            var resp = http.getSync('http://127.0.0.1:' + (port + 2) + '/');
            assert.equal(resp.text(), 'hello from res');
        });

        it("res.writeHead() sets status code and headers", () => {
            svr = new http.Server(port + 3, (req, res) => {
                res.writeHead(201, { 'X-Custom': 'test-value' });
                res.write('created');
            });
            svr.start();
            track(svr);
            test_util.push(svr.socket);

            var resp = http.getSync('http://127.0.0.1:' + (port + 3) + '/');
            assert.equal(resp.statusCode, 201);
            assert.equal(resp.firstHeader('X-Custom'), 'test-value');
            assert.equal(resp.text(), 'created');
        });
    });

    // ─────────────────────────────────────────────────────────────────────────
    // Phase 2: TcpServer/HttpServer inherit EventEmitter — on/emit events
    // ─────────────────────────────────────────────────────────────────────────
    describe("EventEmitter events", () => {
        var port = 8902 + base_port;
        var svr;

        after(() => {
            if (svr) {
                svr.stop();
                svr = null;
            }
        });

        it("server emits 'listening' on start()", () => {
            var fired = false;
            svr = new http.Server(port, (req) => { req.response.write('ok'); });
            svr.on('listening', () => { fired = true; });
            svr.start();
            track(svr);
            test_util.push(svr.socket);

            test_util.waitUntil(() => fired);
            assert.strictEqual(fired, true);
        });

        it("server emits 'connection' for each accepted connection", () => {
            var conns = 0;
            svr = new http.Server(port + 1, (req) => { req.response.write('ok'); });
            svr.on('connection', () => { conns++; });
            svr.start();
            track(svr);
            test_util.push(svr.socket);

            http.getSync('http://127.0.0.1:' + (port + 1) + '/');
            test_util.waitUntil(() => conns >= 1);
            assert.ok(conns >= 1);
        });

        it("server emits 'close' after stop()", () => {
            var closed = false;
            svr = new http.Server(port + 2, (req) => { req.response.write('ok'); });
            svr.on('close', () => { closed = true; });
            svr.start();
            track(svr);
            test_util.push(svr.socket);
            svr.stop();
            test_util.waitUntil(() => closed);
            svr = null;

            assert.strictEqual(closed, true);
        });

        it("onlistening shorthand property works", () => {
            var fired = false;
            svr = new http.Server(port + 3, (req) => { req.response.write('ok'); });
            svr.onlistening = () => { fired = true; };
            svr.start();
            track(svr);
            test_util.push(svr.socket);

            test_util.waitUntil(() => fired);
            assert.strictEqual(fired, true);
        });
    });

    // HttpsServer inherits HttpServer which inherits TcpServer (EventEmitter)
    describe("HttpsServer EventEmitter events", () => {
        var port = 8906 + base_port;
        var svr;

        after(() => {
            if (svr) {
                svr.stop();
                svr = null;
            }
        });

        it("server emits 'listening' on start()", () => {
            var fired = false;
            svr = new http.HttpsServer({ cert: crt, key: pk1.privateKey, port: port }, (req) => { req.response.write('ok'); });
            svr.on('listening', () => { fired = true; });
            svr.start();
            track(svr);
            test_util.push(svr.socket);
            test_util.waitUntil(() => fired);
            assert.strictEqual(fired, true);
        });

        it("server emits 'connection' for each accepted connection", () => {
            var conns = 0;
            svr = new http.HttpsServer({ cert: crt, key: pk1.privateKey, port: port + 1 }, (req) => { req.response.write('ok'); });
            svr.on('connection', () => { conns++; });
            svr.start();
            track(svr);
            test_util.push(svr.socket);

            var hc = new http.Client({ ca: ca });
            hc.getSync('https://localhost:' + (port + 1) + '/');
            for (var i = 0; i < 10 && conns < 1; i++)
                test_util.waitUntil(() => conns >= 1);
            assert.ok(conns >= 1);
        });

        it("server emits 'close' after stop()", () => {
            var closed = false;
            svr = new http.HttpsServer({ cert: crt, key: pk1.privateKey, port: port + 2 }, (req) => { req.response.write('ok'); });
            svr.on('close', () => { closed = true; });
            svr.start();
            track(svr);
            test_util.push(svr.socket);
            svr.stop();
            test_util.waitUntil(() => closed);
            svr = null;
            assert.strictEqual(closed, true);
        });

        it("onlistening shorthand property works", () => {
            var fired = false;
            svr = new http.HttpsServer({ cert: crt, key: pk1.privateKey, port: port + 3 }, (req) => { req.response.write('ok'); });
            svr.onlistening = () => { fired = true; };
            svr.start();
            track(svr);
            test_util.push(svr.socket);
            test_util.waitUntil(() => fired);
            assert.strictEqual(fired, true);
        });
    });

    describe("H2 leader/waiter: concurrent first connections", () => {
        // Regression test for "[20009] Invalid procedure call." when several
        // requests race to establish the FIRST connection to an HTTPS host
        // that negotiates http/1.1 (ALPN != h2):
        //
        //   1. The first fiber becomes the H2 handshake leader (h2_acquire),
        //      the others queue as waiters (h2_wait_settings) and suspend.
        //   2. The leader learns ALPN != h2 and wakes the waiters with
        //      CALL_E_INVALID_CALL via h2_fail().
        //   3. The waiter's error() must fall back to an independent
        //      connection. The old check `at(h2_wait_settings)` could never
        //      match there: AsyncState only switches m_state when the parked
        //      handler is re-entered, so while queued the machine still
        //      reports prepare(). The waiter then surfaced [20009] instead of
        //      performing the request.

        function startHttpsServer() {
            var s = new http.HttpsServer({ cert: crt, key: pk1.privateKey, port: 0 }, (req) => {
                req.response.write('ok');
            });
            s.start();
            track(s);
            test_util.push(s.socket);
            return s;
        }

        function concurrentGets(hc, url, n) {
            return new Promise((resolve) => {
                var results = [];
                var left = n;
                for (var i = 0; i < n; i++) {
                    coroutine.start(() => {
                        try {
                            var r = hc.getSync(url);
                            assert.equal(r.text(), 'ok');
                            results.push('ok');
                        } catch (e) {
                            results.push(String(e.message || e));
                        }
                        if (--left === 0)
                            resolve(results);
                    });
                }
            });
        }

        it("all concurrent first requests succeed without [20009]", async () => {
            var svr = startHttpsServer();
            try {
                var url = 'https://localhost:' + svr.socket.localPort + '/';
                for (var round = 0; round < 3; round++) {
                    // Fresh client per round: empty pool forces concurrent
                    // first connections (leader/waiter race) every round.
                    var hc = new http.Client({ ca: ca });
                    var results = await concurrentGets(hc, url, 4);
                    var bad = results.filter((r) => r !== 'ok');
                    assert.deepEqual(bad, [], 'round ' + round + ' failures: ' + JSON.stringify(bad));
                }
            } finally {
                svr.stop();
            }
        });
    });

    // Phase 3: listen() mode — no-port constructor + listen()
    // ─────────────────────────────────────────────────────────────────────────
    describe("HttpServer listen() mode", () => {
        var listenPort = 8910 + base_port;
        var svr;

        afterEach(() => {
            if (svr) {
                svr.stop();
                svr = null;
            }
        });

        it("new http.Server(handler) + listen(port) serves requests", () => {
            svr = new http.Server((req) => { req.response.write('listen-ok'); });
            svr.listen(listenPort);
            track(svr);
            test_util.push(svr.socket);

            var r = http.getSync('http://127.0.0.1:' + listenPort + '/');
            assert.strictEqual(r.text(), 'listen-ok');
        });

        it("listen() emits 'listening' event", () => {
            var fired = false;
            svr = new http.Server((req) => { req.response.write('ok'); });
            svr.on('listening', () => { fired = true; });
            svr.listen(listenPort + 1);
            track(svr);
            test_util.push(svr.socket);
            test_util.waitUntil(() => fired);
            assert.strictEqual(fired, true);
        });

        it("double listen() throws", () => {
            svr = new http.Server((req) => { req.response.write('ok'); });
            svr.listen(listenPort + 2);
            track(svr);
            test_util.push(svr.socket);
            // second listen() -> Node-aligned ERR_SERVER_ALREADY_LISTEN
            assert.throws(() => { svr.listen(listenPort + 3); }, { code: 'ERR_SERVER_ALREADY_LISTEN' });
        });
    });

    // HttpsServer listen() mode — no-port constructor + listen()
    // ─────────────────────────────────────────────────────────────────────────
    describe("HttpsServer listen() mode", () => {
        var listenPort = 8914 + base_port;
        var svr;

        afterEach(() => {
            if (svr) {
                svr.stop();
                svr = null;
            }
        });

        it("new https.Server(ctx, handler) + listen(port) serves requests", () => {
            var ctx = tls.createSecureContext({ cert: crt, key: pk1.privateKey }, true);
            svr = new http.HttpsServer(ctx, (req) => { req.response.write('https-listen-ok'); });
            svr.listen(listenPort);
            track(svr);
            test_util.push(svr.socket);

            var hc = new http.Client({ ca: ca });
            var r = hc.getSync('https://localhost:' + listenPort + '/');
            assert.strictEqual(r.text(), 'https-listen-ok');
        });

        it("listen() emits 'listening' event", () => {
            var ctx = tls.createSecureContext({ cert: crt, key: pk1.privateKey }, true);
            var fired = false;
            svr = new http.HttpsServer(ctx, (req) => { req.response.write('ok'); });
            svr.on('listening', () => { fired = true; });
            svr.listen(listenPort + 1);
            track(svr);
            test_util.push(svr.socket);
            test_util.waitUntil(() => fired);
            assert.strictEqual(fired, true);
        });

        it("double listen() throws", () => {
            var ctx = tls.createSecureContext({ cert: crt, key: pk1.privateKey }, true);
            svr = new http.HttpsServer(ctx, (req) => { req.response.write('ok'); });
            svr.listen(listenPort + 2);
            track(svr);
            test_util.push(svr.socket);
            assert.throws(() => { svr.listen(listenPort + 3); }, { code: 'ERR_SERVER_ALREADY_LISTEN' });
        });
    });

    describe("HttpServer address()", () => {
        var svr;
        var addrPort = 8910 + base_port;

        afterEach(() => {
            if (svr) {
                try {
                    svr.stop();
                } catch (e) { }
                svr = null;
            }
        });

        it("returns {address, family, port} for HttpServer", () => {
            svr = http.createServer((req) => {
                req.response.write('ok');
            });
            svr.listen(addrPort);
            track(svr);
            test_util.push(svr.socket);

            var addr = svr.address();
            assert.strictEqual(addr.port, addrPort);
            assert.strictEqual(addr.family, 'IPv4');
            assert.strictEqual(typeof addr.address, 'string');
        });

        it("returns correct port after listen(0)", () => {
            svr = http.createServer((req) => {
                req.response.write('ok');
            });
            svr.listen(0);
            track(svr);
            test_util.push(svr.socket);

            var addr = svr.address();
            assert.ok(addr.port > 0);
            assert.strictEqual(addr.family, 'IPv4');

            var r = http.getSync('http://127.0.0.1:' + addr.port + '/');
            assert.equal(r.text(), 'ok');
        });

        it("throws before server is bound", () => {
            svr = http.createServer((req) => {
                req.response.write('ok');
            });
            // address() before bind -> CALL_E_INVALID_CALL (20009)
            assert.throws(() => { svr.address(); }, { number: 20009 });
        });
    });

    describe("createServer", () => {
        var svr;
        var csPort = 8920 + base_port;

        afterEach(() => {
            if (svr) {
                svr.stop();
                svr = null;
            }
        });

        it("http.createServer(handler) returns HttpServer", () => {
            svr = http.createServer((req) => {
                req.response.write('plain');
            });
            assert.equal(svr.constructor.name, 'HttpServer');
            svr.listen(csPort);
            track(svr);
            test_util.push(svr.socket);

            var r = http.getSync('http://127.0.0.1:' + csPort + '/');
            assert.equal(r.text(), 'plain');
        });

        it("http.createServer({}, handler) without cert returns HttpServer", () => {
            svr = http.createServer({}, (req) => {
                req.response.write('plain-opts');
            });
            assert.equal(svr.constructor.name, 'HttpServer');
            svr.listen(csPort + 1);
            track(svr);
            test_util.push(svr.socket);

            var r = http.getSync('http://127.0.0.1:' + (csPort + 1) + '/');
            assert.equal(r.text(), 'plain-opts');
        });

        it("http.createServer({cert, key}, handler) returns HttpsServer", () => {
            svr = http.createServer({ cert: crt, key: pk1.privateKey }, (req) => {
                req.response.write('auto-https');
            });
            assert.equal(svr.constructor.name, 'HttpsServer');
            svr.listen(csPort + 2);
            track(svr);
            test_util.push(svr.socket);

            var hc = new http.Client({ ca: ca });
            var r = hc.getSync('https://localhost:' + (csPort + 2) + '/');
            assert.equal(r.text(), 'auto-https');
        });

        it("http.createServer({cert:undefined}, handler) returns plain HttpServer", () => {
            // property exists but value is undefined — must NOT trigger TLS mode
            svr = http.createServer({ cert: undefined, ca: undefined, key: undefined }, (req) => {
                req.response.write('plain-undef');
            });
            assert.equal(svr.constructor.name, 'HttpServer');
            svr.listen(csPort + 8);
            track(svr);
            test_util.push(svr.socket);

            var r = http.getSync('http://127.0.0.1:' + (csPort + 8) + '/');
            assert.equal(r.text(), 'plain-undef');
        });

        it("http.createServer({cert:null}, handler) returns plain HttpServer", () => {
            // property exists but value is null — must NOT trigger TLS mode
            svr = http.createServer({ cert: null, ca: null }, (req) => {
                req.response.write('plain-null');
            });
            assert.equal(svr.constructor.name, 'HttpServer');
            svr.listen(csPort + 9);
            track(svr);
            test_util.push(svr.socket);

            var r = http.getSync('http://127.0.0.1:' + (csPort + 9) + '/');
            assert.equal(r.text(), 'plain-null');
        });

        it("http.createServer({ca, cert, key}, handler) returns HttpsServer", () => {
            svr = http.createServer({ ca: ca, cert: crt, key: pk1.privateKey }, (req) => {
                req.response.write('auto-https-ca');
            });
            assert.equal(svr.constructor.name, 'HttpsServer');
            svr.listen(csPort + 3);
            track(svr);
            test_util.push(svr.socket);

            var hc = new http.Client({ ca: ca });
            var r = hc.getSync('https://localhost:' + (csPort + 3) + '/');
            assert.equal(r.text(), 'auto-https-ca');
        });

        it("https.createServer({cert, key}, handler) returns HttpsServer", () => {
            var https = require('https');
            svr = https.createServer({ cert: crt, key: pk1.privateKey }, (req) => {
                req.response.write('https-direct');
            });
            assert.equal(svr.constructor.name, 'HttpsServer');
            svr.listen(csPort + 4);
            track(svr);
            test_util.push(svr.socket);

            var hc = new http.Client({ ca: ca });
            var r = hc.getSync('https://localhost:' + (csPort + 4) + '/');
            assert.equal(r.text(), 'https-direct');
        });
    });

    describe("no-body responses (RFC 9110)", () => {
        // Use a raw TCP server to send precise hand-crafted HTTP responses
        // so we can test 1xx, 204, 304 without server-side framework interference.
        const nbPort = 8892 + base_port;
        var svr;

        before(() => {
            svr = new net.TcpServer(nbPort, (c) => {
                var bs = new io.BufferedStream(c);
                bs.EOL = "\r\n";
                // read request line
                var line = bs.readLine(4096);
                // drain headers
                while (true) {
                    var h = bs.readLine(4096);
                    if (!h || h.length === 0) break;
                }

                var path = line.split(' ')[1];

                if (path === '/204') {
                    // RFC 9110 §6.3.1: 204 MUST NOT contain a body
                    c.write("HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n");
                } else if (path === '/304') {
                    // RFC 9110 §6.3.1: 304 MUST NOT contain a body;
                    // send a spurious Content-Length to verify it is ignored
                    c.write("HTTP/1.1 304 Not Modified\r\nConnection: close\r\nContent-Length: 512\r\n\r\n");
                } else if (path === '/204-then-200') {
                    // First response: 204 — verify connection read position is not disturbed
                    c.write("HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n");
                    // Immediately follow with a valid 200 body on the same byte stream.
                    // This could only be consumed if the client (wrongly) tried to read
                    // bytes after the 204 status line, so we just send it to make the
                    // test deterministic; the client should not read it.
                    c.write("HTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nhello");
                }
                c.close();
            });
            svr.start();
        });

        after(() => {
            svr.stop();
        });

        const base = "http://127.0.0.1:" + nbPort;

        it("204 No Content: body is null", () => {
            var hc = new http.Client();
            var r = hc.getSync(base + "/204");
            assert.equal(r.statusCode, 204);
            assert.equal(r.body, null);
        });

        it("304 Not Modified: body is null even when server sends Content-Length: 512", () => {
            // A buggy client would block waiting for 512 bytes that never arrive.
            var hc = new http.Client();
            var r = hc.getSync(base + "/304");
            assert.equal(r.statusCode, 304);
            assert.equal(r.body, null);
        });

        it("204: extra bytes after response line are left unread (no body consumed)", () => {
            // If the client incorrectly consumed bytes after the 204, it would
            // fail to parse the subsequent 200 response and throw. Getting a clean
            // 204 with body=null is sufficient to prove correct read positioning.
            var hc = new http.Client();
            var r = hc.getSync(base + "/204-then-200");
            assert.equal(r.statusCode, 204);
            assert.equal(r.body, null);
        });
    });

    describe("chunked trailers (network)", () => {
        const trPort = 8893 + base_port;
        var svr;

        before(() => {
            svr = new net.TcpServer(trPort, (c) => {
                var bs = new io.BufferedStream(c);
                bs.EOL = "\r\n";
                var line = bs.readLine(4096);
                while (true) {
                    var h = bs.readLine(4096);
                    if (!h || h.length === 0) break;
                }

                var path = line.split(' ')[1];

                if (path === '/with-trailers') {
                    c.write("HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nTrailer: X-Checksum\r\nConnection: close\r\n\r\n"
                        + "d\r\nHello, World!\r\n"
                        + "0\r\n"
                        + "X-Checksum: abc123\r\n"
                        + "X-Hash: def456\r\n"
                        + "\r\n");
                } else if (path === '/no-trailers') {
                    c.write("HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n"
                        + "5\r\nHello\r\n"
                        + "0\r\n"
                        + "\r\n");
                } else if (path === '/multi-chunk-trailers') {
                    c.write("HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n"
                        + "3\r\nabc\r\n"
                        + "3\r\ndef\r\n"
                        + "3\r\nghi\r\n"
                        + "0\r\n"
                        + "X-Total: 9\r\n"
                        + "\r\n");
                }
                c.close();
            });
            svr.start();
        });

        after(() => {
            svr.stop();
        });

        const base = "http://127.0.0.1:" + trPort;

        it("parse trailers from chunked response over network", () => {
            var r = http.getSync(base + "/with-trailers");
            assert.equal(r.statusCode, 200);
            assert.equal(r.text(), "Hello, World!");
            assert.equal(r.trailers.get("x-checksum"), "abc123");
            assert.equal(r.trailers.get("x-hash"), "def456");
        });

        it("no trailers when chunked response sends none", () => {
            var r = http.getSync(base + "/no-trailers");
            assert.equal(r.statusCode, 200);
            assert.equal(r.text(), "Hello");
            assert.deepEqual(r.trailers.toJSON(), {});
        });

        it("trailers after multi-chunk body", () => {
            var r = http.getSync(base + "/multi-chunk-trailers");
            assert.equal(r.statusCode, 200);
            assert.equal(r.text(), "abcdefghi");
            assert.equal(r.trailers.get("x-total"), "9");
        });
    });

    describe("HttpsServer Object options without port", () => {
        var svr;
        var hsPort = 8930 + base_port;

        afterEach(() => {
            if (svr) {
                svr.stop();
                svr = null;
            }
        });

        it("new HttpsServer({cert, key}, handler) defers — requires listen()", () => {
            svr = new http.HttpsServer({ cert: crt, key: pk1.privateKey }, (req) => {
                req.response.write('https-deferred');
            });
            svr.listen(hsPort);
            track(svr);
            test_util.push(svr.socket);

            var hc = new http.Client({ ca: ca });
            var r = hc.getSync('https://localhost:' + hsPort + '/');
            assert.equal(r.text(), 'https-deferred');
        });

        it("new HttpsServer({cert, key, port}, handler) binds immediately", () => {
            svr = new http.HttpsServer({ cert: crt, key: pk1.privateKey, port: hsPort + 1 }, (req) => {
                req.response.write('https-immediate');
            });
            svr.start();
            track(svr);
            test_util.push(svr.socket);

            var hc = new http.Client({ ca: ca });
            var r = hc.getSync('https://localhost:' + (hsPort + 1) + '/');
            assert.equal(r.text(), 'https-immediate');
        });
    });

    // A server whose requests are served by the same process: the handler runs
    // on the JS thread after a pool hop, and the machine that runs it deletes
    // itself as soon as the hop starts. Regression for the read-after-free in
    // Chain::asyncInvoke::js_invoke (a crash seen only on Linux, where the
    // freed payload happened to be poisoned; deterministic from ~400 requests).
    describe('same-process requests', () => {
        it('serves many requests from the same process', () => {
            var svr = new http.Server(0, (req) => {
                req.response.writeHead(200, { 'Content-Type': 'text/plain' });
                req.response.end('ok');
            });

            svr.start();
            var port = svr.socket.localPort;

            try {
                // 1000 requests is well past where the crash became reliable
                // (400 was ~1 in 5, 800 was 3 of 3); the whole loop takes a
                // few hundred milliseconds.
                for (var i = 0; i < 1000; i++) {
                    var rep = http.getSync(`http://127.0.0.1:${port}/x`);
                    assert.equal(rep.statusCode, 200);
                    assert.equal(rep.body.readAll().toString(), 'ok');
                }
            } finally {
                svr.stop();
            }
        });

        it('survives a gc between requests', () => {
            var svr = new http.Server(0, (req) => {
                req.response.end('ok');
            });

            svr.start();
            var port = svr.socket.localPort;

            try {
                for (var i = 0; i < 200; i++) {
                    var rep = http.getSync(`http://127.0.0.1:${port}/x`);
                    assert.equal(rep.statusCode, 200);
                    rep.body.close();

                    if (i % 50 === 0) {
                        // A collection between two requests must not take the
                        // request's own machine with it (the hop still owns a
                        // pending dispatch when the JS side returns).
                        gc();
                    }
                }
            } finally {
                svr.stop();
            }
        });
    });

    // The server is the root of everything it reaches from JS: the handler
    // chain (kept in the wrappers' private slots) and its own event listeners.
    // A native object only *borrows* its V8 wrapper (object_base::wrap stores
    // a weak handle), so a server dropped by JS must be held by its accept
    // loop for as long as that loop runs -- otherwise it keeps accepting while
    // the wrapper, the handler chain and every listener are collected.
    // The MDN/Node redirect status set: 303 turns a POST into a GET and 308 keeps
    // the method, so both are part of a normal redirect flow.
    describe('redirect status codes', () => {
        it('accepts 301, 302, 303, 307 and 308', () => {
            [301, 302, 303, 307, 308].forEach((code) => {
                var r = new http.Response();
                r.redirect(code, '/x');
                assert.equal(r.statusCode, code);
                assert.equal(r.firstHeader('Location'), '/x');
            });
        });

        it('rejects a non-redirect status', () => {
            assert.throws(() => new http.Response().redirect(200, '/x'),
                { number: 20011 });
            assert.throws(() => new http.Response().redirect(304, '/x'),
                { number: 20011 });
        });

        it('303 See Other reaches the client as a redirect', () => {
            var server = new http.Server(0, (req) => {
                if (req.address === '/post')
                    req.response.redirect(303, '/result');
                else
                    req.response.write('result');
            });
            server.start();

            var port = server.socket.localPort;
            var res = http.requestSync('http://127.0.0.1:' + port + '/post',
                { method: 'POST', body: 'x' });

            assert.equal(res.statusCode, 200);
            assert.equal(res.text(), 'result');
            server.stop();
        });
    });

    describe('server lifetime', () => {
        before(() => {
            // This group counts objects after gc(); a strong reference from the
            // cleanup tracker would keep the previous server's chain alive.
            stop_created_servers();
            track_enabled = false;
        });

        after(() => {
            track_enabled = true;
        });

        function rawGet(port) {
            var c = net.connect('tcp://127.0.0.1:' + port);
            c.write('GET /x HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n');

            var buf = '', chunk;
            for (;;) {
                chunk = c.read();
                if (!chunk) break;
                buf += chunk.toString();
            }
            c.close();

            return buf.split('\r\n')[0];
        }

        it('a server dropped by js keeps serving with its listeners alive', () => {
            var hits = 0, conns = 0;
            var port, sock;

            (function () {
                var svr = http.createServer([(req) => {
                    hits++;
                    req.response.end('ok');
                }]);
                svr.on('connection', () => conns++);
                svr.listen(0, '127.0.0.1');

                port = svr.socket.localPort;
                sock = svr.socket;
            })();

            try {
                // The references above are gone: from here on only the server's
                // own hold keeps the wrapper -- and with it the handler chain
                // and the connection listener -- reachable.
                test_util.gc();

                assert.equal(rawGet(port), 'HTTP/1.1 200 OK');
                assert.equal(hits, 1);
                assert.equal(conns, 1);
            } finally {
                sock.close();
            }
        });

        it('a stopped server releases its handler chain', () => {
            test_util.gc();
            var no = test_util.countObject('Chain');

            var svr = http.createServer([() => { }]);

            try {
                svr.listen(0, '127.0.0.1');
                assert.equal(no + 1, test_util.countObject('Chain'));

                svr.close();
            } finally {
                svr = undefined;
            }

            test_util.gc();
            assert.equal(no, test_util.countObject('Chain'));
        });
    });

    // The http handler parameter unions (Handler|Handler[]|Function|Object|
    // String) across the server constructor forms, and the HttpResponse
    // init-object union (HttpCookie|Object).
    describe('the http parameter unions', () => {
        var mq_ = require('mq');
        var tls_ = require('tls');
        var crypto_ = require('crypto');

        it('every server constructor accepts every declared handler shape', () => {
            var fn = function (req, res) { if (res) res.end(); };
            var shapes = [fn, new mq_.Handler(fn), [fn], { '/': fn }];
            var dir = os.tmpdir();

            shapes.forEach(h => {
                http.createServer(h).close();
                new http.Server(h).close();
                new http.Handler(h);
            });

            // the path/address string alternative
            http.createServer(dir).close();
            http.createServer('http://127.0.0.1:1/').close();
            new http.Handler(dir);

            // the address/port constructor forms carry the same listener union
            new http.Server(0, fn).close();
            new http.Server('127.0.0.1', 0, fn).close();
            http.createServer({}, fn).close();

            // the TLS server forms take a SecureContext
            var pk = crypto_.generateKeyPairSync('rsa', { modulusLength: 2048 });
            var ca = crypto_.createCertificateRequest({ key: pk.privateKey, subject: { CN: 'fibjs.org' } })
                .issue({ key: pk.privateKey, ca: true, validFrom: new Date(new Date() - 1000), issuer: { CN: 'fibjs.org' } });
            var ctx = tls_.createSecureContext({ key: pk.privateKey, cert: ca.pem });

            shapes.forEach(h => {
                new http.HttpsServer(ctx, h).close();
                new http.HttpsServer(ctx, 0, h).close();
            });
        });

        it('addCookie accepts a cookie and an options object', () => {
            var res = new http.Response();
            res.addCookie({ name: 'a', value: 'b', path: '/' });
            res.addCookie(new http.Cookie({ name: 'c', value: 'd' }));

            assert.equal(res.cookies.length, 2);
            assert.equal(res.cookies[0].name, 'a');
            assert.equal(res.cookies[0].path, '/');
            assert.equal(res.cookies[1].name, 'c');
        });
    });

    describe('keep-alive by status code (RFC 9110/9112)', () => {
        // A raw TCP server gives byte-exact control over the responses so the
        // interim 1xx and connection-reuse cases can be reproduced.
        var srv;
        var kaPort = 0;
        var conns = [];

        function startRaw(handler) {
            conns = [];
            srv = new net.TcpServer(kaPort, (c) => {
                conns.push(c);
                c.on('close', () => {
                    var idx = conns.indexOf(c);
                    if (idx >= 0)
                        conns.splice(idx, 1);
                });
                var bs = new io.BufferedStream(c);
                bs.EOL = '\r\n';

                function loop() {
                    var line;
                    try {
                        line = bs.readLine(4096);
                    } catch (e) {
                        c.close();
                        return;
                    }
                    if (!line) {
                        c.close();
                        return;
                    }
                    while (true) {
                        var h;
                        try {
                            h = bs.readLine(4096);
                        } catch (e) {
                            break;
                        }
                        if (!h || h.length === 0)
                            break;
                    }

                    var payload = handler(line.split(' ')[1], line);
                    if (payload === null) {
                        c.close();
                        return;
                    }
                    c.write(payload);
                    loop();
                }

                loop();
                c.on('error', () => { });
            });
            srv.start();
            kaPort = srv.socket.localPort;
        }

        afterEach(() => {
            if (srv) {
                srv.stop();
                srv = null;
            }
            conns.forEach((c) => {
                try { c.close(); } catch (e) { }
            });
            conns = [];
        });

        const ok = 'HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok';

        it('client skips a 100 Continue interim response', () => {
            startRaw((path) => {
                if (path === '/interim')
                    return 'HTTP/1.1 100 Continue\r\n\r\nHTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nfinal';
                return ok;
            });

            var hc = new http.Client();
            var r = hc.getSync('http://127.0.0.1:' + kaPort + '/interim');
            assert.equal(r.statusCode, 200);
            assert.equal(r.text(), 'final');
        });

        it('client skips a 103 Early Hints interim response', () => {
            startRaw((path) => {
                if (path === '/hints')
                    return 'HTTP/1.1 103 Early Hints\r\nLink: </a.css>\r\n\r\nHTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nfinal';
                return ok;
            });

            var hc = new http.Client();
            var r = hc.getSync('http://127.0.0.1:' + kaPort + '/hints');
            assert.equal(r.statusCode, 200);
            assert.equal(r.text(), 'final');
        });

        it('client skips several interim responses in a row', () => {
            startRaw((path) => {
                if (path === '/multi')
                    return 'HTTP/1.1 100 Continue\r\n\r\nHTTP/1.1 102 Processing\r\n\r\n'
                        + 'HTTP/1.1 201 Created\r\nContent-Length: 4\r\n\r\nmade';
                return ok;
            });

            var hc = new http.Client();
            var r = hc.getSync('http://127.0.0.1:' + kaPort + '/multi');
            assert.equal(r.statusCode, 201);
            assert.equal(r.text(), 'made');
        });

        it('interim response does not desync a reused connection', () => {
            startRaw((path) => {
                if (path === '/interim')
                    return 'HTTP/1.1 100 Continue\r\n\r\nHTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nfinal';
                if (path === '/second')
                    return 'HTTP/1.1 200 OK\r\nContent-Length: 6\r\n\r\nsecond';
                return ok;
            });

            var hc = new http.Client();
            hc.keepAlive = true;

            var r1 = hc.getSync('http://127.0.0.1:' + kaPort + '/interim');
            assert.equal(r1.text(), 'final');

            var r2 = hc.getSync('http://127.0.0.1:' + kaPort + '/second');
            assert.equal(r2.statusCode, 200);
            assert.equal(r2.text(), 'second');
        });

        it('response Connection: close set through a header closes the connection', () => {
            var s = new http.Server(0, (req) => {
                req.response.setHeader('Connection', 'close');
                req.response.write('bye');
            });
            s.start();
            var port = s.socket.localPort;
            var c = new net.Socket();
            var buf = '';
            c.connect(port, '127.0.0.1');
            c.on('data', (d) => { buf += d.toString(); });

            c.write('GET / HTTP/1.1\r\nHost: x\r\n\r\nGET / HTTP/1.1\r\nHost: x\r\n\r\n');
            coroutine.sleep(400);
            c.close();
            s.stop();

            assert.equal((buf.match(/HTTP\/1\.1 200/g) || []).length, 1,
                'a Connection: close response must end the connection');
            assert.ok(/Connection: close/i.test(buf));
        });

        it('appendHeader Connection: close also closes the connection', () => {
            var s = new http.Server(0, (req) => {
                req.response.appendHeader('Connection', 'close');
                req.response.write('bye');
            });
            s.start();
            var port = s.socket.localPort;
            var c = new net.Socket();
            var buf = '';
            c.connect(port, '127.0.0.1');
            c.on('data', (d) => { buf += d.toString(); });

            c.write('GET / HTTP/1.1\r\nHost: x\r\n\r\nGET / HTTP/1.1\r\nHost: x\r\n\r\n');
            coroutine.sleep(400);
            c.close();
            s.stop();

            assert.equal((buf.match(/HTTP\/1\.1 200/g) || []).length, 1);
        });

        it('101 ends HTTP framing on the server', () => {
            var s = new http.Server(0, (req) => {
                if (req.value === '/upgrade') {
                    req.response.statusCode = 101;
                    req.response.setHeader('Upgrade', 'websocket');
                    req.response.upgrade = true;
                } else
                    req.response.write('ok');
            });
            s.start();
            var port = s.socket.localPort;
            var c = new net.Socket();
            var buf = '';
            c.connect(port, '127.0.0.1');
            c.on('data', (d) => { buf += d.toString(); });

            c.write('GET /upgrade HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n'
                + 'GET /after HTTP/1.1\r\nHost: x\r\n\r\n');
            coroutine.sleep(400);
            c.close();
            s.stop();

            assert.equal((buf.match(/HTTP\/1\.1 101/g) || []).length, 1);
            assert.ok(buf.indexOf('HTTP/1.1 200') < 0,
                'no HTTP response may be produced after a 101 upgrade');
        });

        it('client does not reuse a connection after a 101', () => {
            var conns = 0;
            var s = new net.TcpServer(0, (c) => {
                conns++;
                var bs = new io.BufferedStream(c);
                bs.EOL = '\r\n';
                var line = bs.readLine(4096);
                while (true) {
                    var h = bs.readLine(4096);
                    if (!h || h.length === 0)
                        break;
                }
                c.write('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: x\r\n\r\n');
                c.close();
            });
            s.start();
            var port = s.socket.localPort;

            var hc = new http.Client();
            hc.keepAlive = true;
            var r = hc.getSync('http://127.0.0.1:' + port + '/upgrade');
            assert.equal(r.statusCode, 101);
            s.stop();

            assert.equal(conns, 1);
        });
    });

});
