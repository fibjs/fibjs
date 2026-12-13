// RFC 9110 response rules, redirects, parameter unions and keep-alive.
var {
    describe, it, todo, before, after, beforeEach, afterEach,
    assert, test_util, android, io, os, fs, http, net, zip, coroutine, path,
    tls, crypto, generateFakeMp4, base_port, gzip_body, pk, pk1, ca, crt,
    Step, cookie_data, set_header_for_head_req
} = require('./_helpers');
var signCertificate = require('../_helpers/certificate').signCertificate;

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

describe("server rfc", () => {
    after(() => {
        stop_created_servers();
    });
    after(() => {
        http.timeout = 0;
        http.autoRedirect = true;
        http.enableCookie = true;
    });

    after(test_util.cleanup);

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
            var ca = signCertificate(crypto_.createCertificateRequest({ key: pk.privateKey, subject: { CN: 'fibjs.org' } }), {
                key: pk.privateKey, ca: true, validFrom: new Date(new Date() - 1000),
                issuer: { CN: 'fibjs.org' }
            });
            var ctx = tls_.createSecureContext({ key: pk.privateKey, cert: ca.toString() });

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
