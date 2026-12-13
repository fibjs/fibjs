// HttpServer lifecycle, handlers, events and options.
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

describe("server basic", () => {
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
});
