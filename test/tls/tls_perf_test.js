// TLS performance/regression checks: shared root store context creation,
// bounded session reuse, default context reuse and payload throughput.
// Thresholds are intentionally generous so slow CI hosts do not flake.
var { describe, it, after } = require('node:test');
var assert = require('assert');

var tls = require('tls');
var net = require('net');
var coroutine = require('coroutine');
var test_util = require('../test_util');
var h = require('./tls_test_helpers');

describe('TLS performance and session reuse', () => {
    after(test_util.cleanup);

    var ca = h.makeCA();
    var serverCert = h.makeLeaf(ca, { cn: 'localhost', dns: ['localhost'], ips: ['127.0.0.1'] });

    it('context creation reuses the default root store and completes quickly', () => {
        var t0 = Date.now();
        var contexts = [];
        for (var i = 0; i < 200; i++)
            contexts.push(tls.createSecureContext({}));
        var elapsed = Date.now() - t0;

        assert.equal(contexts.length, 200);
        assert.ok(contexts[0].ca, 'the shared default root CA bundle must be visible');
        assert.ok(elapsed < 10000, '200 context creations took ' + elapsed + 'ms');
    });

    it('tls.connect with no TLS options uses the process default context', () => {
        var raw = h.rawServer(h.holdQuietly);
        var ss = tls.connect({
            host: '127.0.0.1',
            port: raw.address().port,
            timeout: 0,
        }, function () { });
        try {
            assert.strictEqual(ss.secureContext, tls.secureContext);
        } finally {
            try { ss.close(); } catch (_) { }
            raw.stop();
        }

        // A TLS-policy option must create a separate context instead of
        // mutating the shared default.
        var raw2 = h.rawServer(h.holdQuietly);
        var ss2 = tls.connect({
            host: '127.0.0.1',
            port: raw2.address().port,
            timeout: 0,
            rejectUnauthorized: false,
        }, function () { });
        try {
            assert.notStrictEqual(ss2.secureContext, tls.secureContext);
        } finally {
            try { ss2.close(); } catch (_) { }
            raw2.stop();
        }
    });

    it('TLS 1.3 and 1.2 sessions are reused per target/policy and isolated by key', () => {
        var server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            s.end('ok');
        });
        try {
            function once(ctx, options) {
                var c = tls.connect({
                    host: '127.0.0.1',
                    port: server.address().port,
                    servername: 'localhost',
                    secureContext: ctx,
                    ...(options || {}),
                });
                var body = c.readAll().toString();
                var res = {
                    body: body,
                    reused: c.isSessionReused(),
                    protocol: c.getProtocol(),
                };
                c.close();
                return res;
            }

            var ctx13 = tls.createSecureContext({ ca: ca.cert });
            var r1 = once(ctx13);
            var r2 = once(ctx13);
            var r3 = once(ctx13);
            assert.equal(r1.body, 'ok');
            assert.equal(r1.reused, false);
            assert.equal(r2.reused, true);
            assert.equal(r3.reused, true);
            assert.equal(r2.protocol, 'TLSv1.3');

            var ctx12 = tls.createSecureContext({ ca: ca.cert, maxVersion: 'TLSv1.2' });
            assert.equal(once(ctx12).reused, false);
            var s12 = once(ctx12);
            assert.equal(s12.reused, true);
            assert.equal(s12.protocol, 'TLSv1.2');

            // Different servername is a different cache key.
            var emptySn = once(ctx13, { servername: '' });
            assert.equal(emptySn.body, 'ok');
            assert.equal(emptySn.reused, false);

            // A lenient policy cache must never be used by a strict context.
            var lenient = tls.createSecureContext({ ca: ca.cert, rejectUnauthorized: false });
            assert.equal(once(lenient).reused, false);
            assert.equal(once(lenient).reused, true);
            var strict = tls.createSecureContext({ ca: ca.cert });
            assert.equal(once(strict).reused, false);
        } finally {
            server.stop();
        }
    });

    it('sequential handshakes and a 1 MiB echo complete within budget', () => {
        var ctx = tls.createSecureContext({ ca: ca.cert });

        var server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            try {
                while (true) {
                    var b = s.read();
                    if (!b)
                        break;
                    s.write(b);
                }
            } catch (e) { }
            try { s.end(); } catch (e) { }
        });
        try {
            var t0 = Date.now();
            for (var i = 0; i < 40; i++) {
                var c = tls.connect({
                    host: '127.0.0.1',
                    port: server.address().port,
                    servername: 'localhost',
                    secureContext: ctx,
                });
                assert.equal(c.getProtocol(), 'TLSv1.3');
                c.write('ping-' + i);
                assert.equal(c.read().toString(), 'ping-' + i);
                c.close();
            }
            var handshakeElapsed = Date.now() - t0;
            assert.ok(handshakeElapsed < 15000, '40 handshakes took ' + handshakeElapsed + 'ms');
        } finally {
            server.stop();
        }

        var N = 1024 * 1024;
        var payload = Buffer.alloc(N);
        for (var j = 0; j < N; j++)
            payload[j] = j % 251;

        // Read the whole payload before writing it back. A synchronous
        // write() larger than the socket buffers blocks until the peer drains
        // it; if the peer echoed each chunk while the client was still blocked
        // in write(), the peer's own write() would block on the client's full
        // receive buffer and both sides would wait forever. Hosts with small
        // TCP buffers (windows-latest) hit that well below 1 MiB.
        var echoServer = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            try {
                var b = s.read(N);
                if (b)
                    s.write(b);
            } catch (e) { }
            try { s.end(); } catch (e) { }
        });
        try {
            var big = tls.connect({
                host: '127.0.0.1',
                port: echoServer.address().port,
                servername: 'localhost',
                secureContext: ctx,
            });
            var t1 = Date.now();
            big.write(payload);
            var echoed = big.read(N);
            var elapsed = Date.now() - t1;
            assert.equal(echoed.length, N);
            assert.ok(echoed.equals(payload), '1 MiB echo must match exactly');
            // The slowest emulated CI target (loong64ow under qemu) takes
            // ~4-5s for the 1 MiB round trip; the budget only guards against
            // pathological regressions, not the emulation slowdown.
            assert.ok(elapsed < 20000, '1 MiB echo took ' + elapsed + 'ms');
            big.close();
        } finally {
            echoServer.stop();
        }
    });

    it('concurrent clients share one SecureContext/root store safely', () => {
        var server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            try {
                var b = s.read();
                if (b)
                    s.write(b);
                s.end();
            } catch (e) { }
        });
        try {
            var ctx = tls.createSecureContext({ ca: ca.cert });
            var errors = [];
            var workers = [];
            var N = 16;

            for (var i = 0; i < N; i++) {
                workers.push(coroutine.start(function (idx) {
                    try {
                        var c = tls.connect({
                            host: '127.0.0.1',
                            port: server.address().port,
                            servername: 'localhost',
                            secureContext: ctx,
                        });
                        var msg = 'worker-' + idx;
                        c.write(msg);
                        var got = c.read();
                        c.close();
                        if (!got || got.toString() !== msg)
                            errors.push('worker ' + idx + ' got ' + (got && got.toString()));
                    } catch (e) {
                        errors.push('worker ' + idx + ': ' + e.message);
                    }
                }, i));
            }

            workers.forEach(function (w) { w.join(); });
            assert.deepEqual(errors, []);
        } finally {
            server.stop();
        }
    });
});
