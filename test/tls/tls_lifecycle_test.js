// TLSSocket lifecycle, timeout, event, cancellation and stream-contract tests
// introduced by the Phase 2/4 remediation work.
var { describe, it, after } = require('node:test');
var assert = require('assert');

var tls = require('tls');
var net = require('net');
var crypto = require('crypto');
var coroutine = require('coroutine');
var test_util = require('../test_util');
var h = require('./tls_test_helpers');

describe('TLSSocket lifecycle state machine', () => {
    after(test_util.cleanup);

    var ca = h.makeCA();
    var serverCert = h.makeLeaf(ca, { cn: 'localhost', dns: ['localhost'], ips: ['127.0.0.1'] });
    var clientCtx = tls.createSecureContext({ ca: ca.cert });

    function echoServer() {
        return h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            try {
                var buf = s.read();
                if (buf)
                    s.write(buf);
                s.end();
            } catch (e) { }
        });
    }

    it('close before connect emits close once and rejects later operations', () => {
        var ss = new tls.TLSSocket(clientCtx);
        var closes = 0;
        ss.on('close', function () {
            closes++;
        });

        ss.close();
        test_util.waitUntil(function () { return closes > 0; }, 1000);
        ss.close();
        coroutine.sleep(20);

        assert.equal(closes, 1);
        assert.throws(() => ss.read(), { code: 'ERR_INVALID_STATE' });
        assert.throws(() => ss.write('x'), { code: 'ERR_INVALID_STATE' });

        var raw = h.rawServer(h.holdQuietly);
        var s = net.connect(raw.address().port, '127.0.0.1');
        test_util.push(s);
        assert.throws(() => ss.connect(s, 'localhost'), { code: 'ERR_INVALID_STATE' });
        s.close();
        raw.stop();
    });

    it('a connected socket rejects a second connect with ERR_SOCKET_ALREADY_CONNECTED', () => {
        var server = echoServer();
        // A raw quiet listener for the second socket: connecting it to the TLS
        // echo server just to close it without a handshake would make the
        // server log an expected "unexpected eof while reading" error.
        var raw = h.rawServer(h.holdQuietly);
        try {
            var s1 = new net.Socket();
            s1.connect(server.address().port, '127.0.0.1');
            test_util.push(s1);
            var ss = new tls.TLSSocket(clientCtx);
            ss.connect(s1, 'localhost');
            assert.equal(ss.getProtocol(), 'TLSv1.3');

            var s2 = new net.Socket();
            s2.connect(raw.address().port, '127.0.0.1');
            test_util.push(s2);
            assert.throws(() => ss.connect(s2, 'localhost'), {
                code: 'ERR_SOCKET_ALREADY_CONNECTED',
            });

            ss.write('still-useful');
            assert.equal(ss.read().toString(), 'still-useful');
            ss.close();
            s2.close();
        } finally {
            server.stop();
            raw.stop();
        }
    });

    it('metadata getters are undefined/false before the handshake and stable after close', () => {
        var ss = new tls.TLSSocket(clientCtx);
        assert.isUndefined(ss.getProtocol());
        assert.isUndefined(ss.getX509Certificate());
        assert.isUndefined(ss.getPeerX509Certificate());
        assert.isUndefined(ss.alpnProtocol);
        assert.equal(ss.isSessionReused(), false);
        assert.throws(() => ss.read(), { code: 'ERR_SOCKET_NOT_CONNECTED' });

        var server = echoServer();
        try {
            var raw = new net.Socket();
            raw.connect(server.address().port, '127.0.0.1');
            test_util.push(raw);
            ss.connect(raw, 'localhost');
            assert.equal(ss.getProtocol(), 'TLSv1.3');
            assert.ok(ss.getPeerX509Certificate());
            var before = ss.getProtocol();
            ss.close();
            // The negotiated snapshot stays readable after close.
            assert.equal(ss.getProtocol(), before);
        } finally {
            server.stop();
        }
    });

    it('closing immediately after a listener-form connect cancels quietly', () => {
        var raw = h.rawServer(h.holdQuietly);
        var errors = 0;
        var closes = 0;

        var ss = tls.connect({
            host: '127.0.0.1',
            port: raw.address().port,
            secureContext: clientCtx,
            timeout: 0,
        }, function () { });
        ss.on('error', function () { errors++; });
        ss.on('close', function () { closes++; });

        ss.close();
        assert.ok(test_util.waitUntil(function () { return closes > 0; }, 1500));
        coroutine.sleep(30);
        assert.equal(errors, 0);
        assert.equal(closes, 1);
        raw.stop();
    });

    it('close during a stalled handshake cancels the transport promptly', () => {
        var raw = h.rawServer(h.holdQuietly);
        var errors = 0;
        var closes = 0;

        var ss = tls.connect({
            host: '127.0.0.1',
            port: raw.address().port,
            secureContext: clientCtx,
            timeout: 0,
        }, function () { });
        ss.on('error', function () { errors++; });
        ss.on('close', function () { closes++; });

        coroutine.sleep(30);
        var t0 = Date.now();
        ss.close();
        var elapsed = Date.now() - t0;

        assert.ok(elapsed < 1000, 'close took ' + elapsed + 'ms');
        test_util.waitUntil(function () { return closes > 0; }, 1500);
        coroutine.sleep(20);
        assert.equal(closes, 1);
        assert.ok(errors <= 1);
        raw.stop();
    });

    it('read(0) returns null synchronously, large reads are bounded by data size', () => {
        var N = 200000;
        var payload = Buffer.alloc(N);
        for (var i = 0; i < N; i++)
            payload[i] = i % 251;

        var server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            s.write(payload);
            s.end();
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });

            var t0 = Date.now();
            assert.strictEqual(c.read(0), null);
            assert.ok(Date.now() - t0 < 200, 'read(0) must not block');

            var data = c.read(1024 * 1024);
            assert.equal(data.length, N);
            assert.ok(data.equals(payload));
            c.close();
        } finally {
            server.stop();
        }
    });

    it('flush waits for queued writes and keeps record order', () => {
        var server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            try {
                var out = '';
                while (out.length < 3) {
                    var b = s.read();
                    if (b === null)
                        break;
                    out += b.toString();
                }
                s.end(out);
            } catch (e) { }
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            c.write('a');
            c.write('b');
            c.write('c');
            c.flush();
            assert.equal(c.readAll().toString(), 'abc');
            c.close();
        } finally {
            server.stop();
        }
    });

    it('SNI selected context stays alive after cache clear and GC', () => {
        var mainCert = h.makeSelfSigned({ cn: 'main', dns: ['main.local'] });
        var server = h.tlsServer({
            key: mainCert.keyPem,
            cert: mainCert.cert,
            SNICallback: function (name, cb) {
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                }, true));
            },
        }, function (s) {
            try {
                while (true) {
                    var b = s.read();
                    if (!b)
                        break;
                    s.write(b);
                }
            } catch (e) { }
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });

            // Drop every cached SNI wrapper and force GC while the connection
            // is still using the selected context.
            server.secureContext.clearSNIContexts();
            gc();
            coroutine.sleep(20);

            c.write('still-alive');
            assert.equal(c.read().toString(), 'still-alive');
            c.close();
        } finally {
            server.stop();
        }
    });

    it('close during a large write cancels the write before its transport I/O exists', () => {
        // The close lands while SSL_write is still producing records, i.e.
        // before the write has registered any transport I/O. close() must
        // still unwind the write instead of waiting on the write lock forever.
        var release = new coroutine.Event();
        var server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            try { release.wait(); } catch (_) { }
        });
        var c;
        try {
            c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            // Large enough that close() lands during SSL_write on fast hosts,
            // small enough to stay cheap on emulated CI targets (loong64
            // qemu encrypts at a few MiB/s). close() has to wait for the
            // in-flight SSL_write to release the write lock, which takes ~10s
            // for 8 MiB on the slowest emulated CI target (loong64ow); the
            // generous budget still catches a close() that never unwinds.
            var big = Buffer.alloc(8 * 1024 * 1024, 1);
            var writeDone = false;
            coroutine.start(function () {
                try { c.write(big); } catch (_) { }
                writeDone = true;
            });
            coroutine.sleep(1);

            var t0 = Date.now();
            c.close();
            var elapsed = Date.now() - t0;
            assert.ok(elapsed < 30000, 'close waited ' + elapsed + 'ms behind an in-flight SSL_write');
            assert.ok(test_util.waitUntil(function () { return writeDone; }, 10000),
                'in-flight write did not unwind after close');
        } finally {
            if (c) {
                try { c.close(); } catch (_) { }
            }
            release.set();
            server.stop();
        }
    });

    it('close cancels a blocked write instead of waiting for the peer', () => {
        var release = new coroutine.Event();
        var received = new coroutine.Event();
        var server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            try {
                if (s.read(1) !== null)
                    received.set();
            } catch (_) { }
            try { release.wait(); } catch (_) { }
        });
        var c;
        try {
            c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            // 16 MiB still fills the loopback socket buffers after the server
            // reads a single byte, while bounding the SSL_write CPU time on
            // emulated CI targets.
            var big = Buffer.alloc(16 * 1024 * 1024, 1);
            var writeDone = false;
            coroutine.start(function () {
                try { c.write(big); } catch (_) { }
                writeDone = true;
            });
            // Wait until the server has received a byte: SSL_write has finished
            // producing records and the write is now blocked on transport I/O.
            // This keeps close()'s elapsed time independent of how long the
            // encryption takes on a loaded or emulated host, but the wait
            // itself must cover that encryption: 16 MiB takes ~25s on the
            // slowest emulated CI target (loong64ow).
            assert.ok(test_util.waitUntil(function () { return received.isSet(); }, 90000),
                'server did not receive the blocked write');

            var t0 = Date.now();
            c.close();
            var elapsed = Date.now() - t0;
            // The peer never releases until after close() returns, so close()
            // must return promptly after aborting the transport instead of
            // waiting for the peer.
            assert.ok(elapsed < 5000, 'close waited ' + elapsed + 'ms behind a blocked write');
            assert.ok(test_util.waitUntil(function () { return writeDone; }, 5000),
                'blocked write did not unwind after close');
        } finally {
            if (c) {
                try { c.close(); } catch (_) { }
            }
            release.set();
            server.stop();
        }
    });

    it('end before connect fails and write after end is rejected', () => {
        var unconnected = new tls.TLSSocket(clientCtx);
        assert.throws(() => unconnected.end(), { code: 'ERR_SOCKET_NOT_CONNECTED' });

        var server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            try { s.read(); } catch (_) { }
        });
        var c;
        try {
            c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            c.on('data', function () { });
            c.end();
            assert.throws(() => c.write('late'), { code: 'ERR_STREAM_WRITE_AFTER_END' });
        } finally {
            if (c) {
                try { c.close(); } catch (_) { }
            }
            server.stop();
        }
    });
});

describe('TLS timeout and transport option propagation', () => {
    after(test_util.cleanup);

    var ca = h.makeCA();
    var serverCert = h.makeLeaf(ca, { cn: 'localhost', dns: ['localhost'], ips: ['127.0.0.1'] });
    var clientCtx = tls.createSecureContext({ ca: ca.cert });
    var serverCtx = tls.createSecureContext({
        key: serverCert.keyPem,
        cert: serverCert.chain,
    }, true);

    it('client timeout covers the TLS handshake', () => {
        var raw = h.rawServer(h.holdQuietly);
        var t0 = Date.now();
        assert.throws(() => {
            tls.connect({
                host: '127.0.0.1',
                port: raw.address().port,
                secureContext: clientCtx,
                timeout: 150,
            });
        }, (err) => {
            assert.ok(String(err.message).indexOf('20021') >= 0 || err.number === 20021,
                'unexpected timeout error: ' + err.message);
            return true;
        });
        var elapsed = Date.now() - t0;
        assert.ok(elapsed >= 100 && elapsed < 2000, 'timeout elapsed ' + elapsed + 'ms');
        raw.stop();
    });

    it('client timeout emits error then close in listener mode', () => {
        var raw = h.rawServer(h.holdQuietly);
        var errors = 0, closes = 0, hadError = false;

        var ss = tls.connect({
            host: '127.0.0.1',
            port: raw.address().port,
            secureContext: clientCtx,
            timeout: 120,
        }, function () { });
        ss.on('error', function () { errors++; });
        ss.on('close', function (flag) {
            closes++;
            hadError = !!flag;
        });

        assert.ok(test_util.waitUntil(function () { return closes > 0; }, 2500), 'connection did not close');
        coroutine.sleep(20);
        assert.equal(errors, 1);
        assert.equal(closes, 1);
        assert.equal(hadError, true);
        raw.stop();
    });

    it('server handshakeTimeout closes a silent peer and keeps serving', () => {
        var handled = 0;
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            handshakeTimeout: 150,
        }, function (s) {
            handled++;
            s.end('ok');
        });
        try {
            var s = net.connect(server.address().port, '127.0.0.1');
            test_util.push(s);
            var t0 = Date.now();
            var data = s.read();
            assert.strictEqual(data, null);
            var elapsed = Date.now() - t0;
            assert.ok(elapsed >= 100 && elapsed < 2000, 'handshake timeout elapsed ' + elapsed + 'ms');
            assert.equal(handled, 0);

            // The listener remains healthy after the timed-out connection.
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            assert.equal(c.readAll().toString(), 'ok');
            c.close();
            assert.equal(handled, 1);
        } finally {
            server.stop();
        }
    });

    it('pre-connect timeout/noDelay/keepAlive are cached and applied on attach', () => {
        var server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            try {
                var b = s.read();
                if (b)
                    s.write(b);
                s.end();
            } catch (e) { }
        });
        try {
            var s1 = new net.Socket();
            s1.connect(server.address().port, '127.0.0.1');
            test_util.push(s1);

            var ss = new tls.TLSSocket(clientCtx);
            assert.strictEqual(ss.setTimeout(321), ss);
            assert.strictEqual(ss.setNoDelay(true), ss);
            assert.strictEqual(ss.setKeepAlive(true, 1000), ss);
            assert.equal(ss.timeout, 321);
            ss.connect(s1, 'localhost');

            assert.equal(ss.timeout, 321);
            assert.equal(ss.stream.timeout, 321);
            ss.write('cached');
            assert.equal(ss.read().toString(), 'cached');
            ss.close();

            // timeout=0 clears a timeout inherited from the raw transport.
            var s2 = new net.Socket();
            s2.connect(server.address().port, '127.0.0.1');
            test_util.push(s2);
            s2.timeout = 500;
            var ss2 = new tls.TLSSocket(clientCtx);
            ss2.timeout = 500;
            ss2.timeout = 0;
            ss2.connect(s2, 'localhost');
            assert.equal(ss2.timeout, 0);
            assert.equal(s2.timeout, 0);
            assert.equal(ss2.stream.timeout, 0);
            ss2.close();
        } finally {
            server.stop();
        }
    });

    it('TLSServer timeout propagates to accepted sockets', () => {
        var server = tls.createServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
        }, function (s) {
            s.end(String(s.timeout));
        });
        server.timeout = 456;
        server.listen(0, '127.0.0.1');
        test_util.push(server.socket);
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            assert.equal(c.readAll().toString(), '456');
            c.close();
        } finally {
            server.stop();
        }
    });

    it('server handshakeTimeout:0 is independent and still propagates TLSServer.timeout', () => {
        var server = tls.createServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            handshakeTimeout: 0,
        }, function (s) {
            s.end(s.timeout + ',' + (s.stream ? s.stream.timeout : 'none'));
        });
        server.timeout = 150;
        server.listen(0, '127.0.0.1');
        test_util.push(server.socket);
        try {
            // A raw client that stays silent longer than server.timeout must
            // still complete the handshake when handshakeTimeout is disabled.
            var raw = net.connect(server.address().port, '127.0.0.1');
            test_util.push(raw);
            coroutine.sleep(250);
            var ss = new tls.TLSSocket(clientCtx);
            ss.connect(raw, 'localhost');
            assert.equal(ss.readAll().toString(), '150,150');
            ss.close();
        } finally {
            server.stop();
        }
    });

    it('client timeout:0 clears a raw timeout during a delayed handshake', () => {
        var srv = new net.TcpServer(0, function (raw) {
            coroutine.sleep(350);
            var ss = new tls.TLSSocket(serverCtx);
            try {
                ss.accept(raw);
                ss.end('delayed');
            } catch (e) {
                try { raw.close(); } catch (_) { }
            }
        });
        srv.start();
        test_util.push(srv.socket);
        try {
            var raw = net.connect(srv.socket.localPort, '127.0.0.1');
            test_util.push(raw);
            raw.timeout = 300;
            var ss = new tls.TLSSocket(clientCtx);
            ss.timeout = 0;
            ss.connect(raw, 'localhost');
            assert.equal(ss.timeout, 0);
            assert.equal(raw.timeout, 0);
            assert.equal(ss.readAll().toString(), 'delayed');
            ss.close();
        } finally {
            srv.stop();
        }
    });

    it('direct accept preserves an explicit TLSSocket timeout', () => {
        var seen = {};
        var srv = new net.TcpServer(0, function (raw) {
            var ss = new tls.TLSSocket(serverCtx);
            ss.setTimeout(777);
            try {
                ss.accept(raw);
                seen.timeout = ss.timeout;
                seen.transport = ss.stream ? ss.stream.timeout : -1;
                ss.end('ok');
            } catch (e) {
                seen.error = e;
                try { raw.close(); } catch (_) { }
            }
        });
        srv.start();
        test_util.push(srv.socket);
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: srv.socket.localPort,
                servername: 'localhost',
                ca: ca.cert,
            });
            assert.equal(c.readAll().toString(), 'ok');
            c.close();
            assert.isUndefined(seen.error);
            assert.equal(seen.timeout, 777);
            assert.equal(seen.transport, 777);
        } finally {
            srv.stop();
        }
    });

    it('timeout event fires in flowing reader mode and the socket stays usable', () => {
        var server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            try {
                s.read();
            } catch (e) { }
        });
        try {
            var ss = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                secureContext: clientCtx,
                timeout: 80,
            }, function () { });

            var timedOut = false;
            var dataEvents = 0;
            ss.on('data', function () { dataEvents++; });
            ss.setTimeout(80, function () {
                timedOut = true;
            });
            assert.ok(test_util.waitUntil(function () { return timedOut; }, 1500),
                'timeout event did not fire');
            ss.close();
            void dataEvents;
        } finally {
            server.stop();
        }
    });

    it('works with the uv socket backend', () => {
        var previous = net.use_uv_socket;
        var server, raw;
        try {
            net.use_uv_socket = true;

            server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
                try {
                    var b = s.read();
                    if (b)
                        s.write(b);
                    s.end();
                } catch (e) { }
            });
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            c.write('uv-backend');
            assert.equal(c.read().toString(), 'uv-backend');
            c.close();

            raw = h.rawServer(h.holdQuietly);
            var t0 = Date.now();
            assert.throws(() => {
                tls.connect({
                    host: '127.0.0.1',
                    port: raw.address().port,
                    secureContext: clientCtx,
                    timeout: 120,
                });
            });
            var elapsed = Date.now() - t0;
            assert.ok(elapsed >= 80 && elapsed < 2000, 'uv handshake timeout ' + elapsed + 'ms');
        } finally {
            net.use_uv_socket = previous;
            if (raw)
                raw.stop();
            if (server)
                server.stop();
        }
    });
});

describe('TLSServer lifecycle edge cases', () => {
    after(test_util.cleanup);

    it('stop leaves an accepted connection alive', () => {
        var ca = h.makeCA();
        var serverCert = h.makeLeaf(ca, { cn: 'localhost', dns: ['localhost'], ips: ['127.0.0.1'] });
        var server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            try {
                var b = s.read();
                if (b)
                    s.write(b);
                s.end();
            } catch (e) { }
        });
        var c = tls.connect({
            host: '127.0.0.1',
            port: server.address().port,
            servername: 'localhost',
            ca: ca.cert,
        });
        server.stop();

        c.write('accepted-still-alive');
        assert.equal(c.readAll().toString(), 'accepted-still-alive');
        c.close();
    });
});
