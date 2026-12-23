// Error handling, strict EOF/close_notify policy and failure cleanup tests.
var { describe, it, after } = require('node:test');
var assert = require('assert');

var tls = require('tls');
var net = require('net');
var coroutine = require('coroutine');
var test_util = require('../test_util');
var h = require('./tls_test_helpers');

describe('TLS unexpected EOF policy', () => {
    after(test_util.cleanup);

    var ca = h.makeCA();
    var serverCert = h.makeLeaf(ca, { cn: 'localhost', dns: ['localhost'], ips: ['127.0.0.1'] });

    function abruptCloseServer() {
        var serverCtx = tls.createSecureContext({
            key: serverCert.keyPem,
            cert: serverCert.chain,
        }, true);
        return h.abruptServer(serverCtx, function (ss, raw) {
            // Close the TCP transport without sending close_notify.
            raw.close();
        });
    }

    it('client default treats EOF without close_notify as ERR_SSL_UNEXPECTED_EOF', () => {
        var rawPort;
        var server = abruptCloseServer();
        rawPort = server.address().port;
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: rawPort,
                servername: 'localhost',
                ca: ca.cert,
            });
            c.write('no_close');
            assert.throws(() => c.read(), { code: 'ERR_SSL_UNEXPECTED_EOF' });

            var c2 = tls.connect({
                host: '127.0.0.1',
                port: rawPort,
                servername: 'localhost',
                ca: ca.cert,
            });
            c2.write('no_close');
            assert.throws(() => c2.read(100), { code: 'ERR_SSL_UNEXPECTED_EOF' });
        } finally {
            server.stop();
        }
    });

    it('client allowUnexpectedEOF:true accepts the truncated close as clean EOF', () => {
        var server = abruptCloseServer();
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
                allowUnexpectedEOF: true,
            });
            c.write('no_close');
            assert.strictEqual(c.read(), null);
            c.close();

            var c2 = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
                allowUnexpectedEOF: true,
            });
            c2.write('no_close');
            assert.strictEqual(c2.read(100), null);
            c2.close();
        } finally {
            server.stop();
        }
    });

    it('server allowUnexpectedEOF controls abrupt transport EOF handling', () => {
        function run(allow) {
            var serverCtx = tls.createSecureContext({
                key: serverCert.keyPem,
                cert: serverCert.chain,
                allowUnexpectedEOF: allow,
            }, true);
            var firstSeen = false;
            var outcome = null;
            var server = h.tlsServer(serverCtx, function (s) {
                try {
                    var first = s.read();
                    assert.equal(first.toString(), 'hello');
                    firstSeen = true;
                    try {
                        outcome = { value: s.read(), error: null };
                    } catch (e) {
                        outcome = { value: null, error: e.code };
                    }
                } catch (e) {
                    outcome = { value: null, error: e.code };
                }
            });
            try {
                var raw = new net.Socket();
                raw.connect(server.address().port, '127.0.0.1');
                test_util.push(raw);
                var c = new tls.TLSSocket(tls.createSecureContext({ ca: ca.cert }));
                c.connect(raw, 'localhost');
                c.write('hello');
                assert.ok(test_util.waitUntil(function () { return firstSeen; }, 1000));
                raw.close();
                assert.ok(test_util.waitUntil(function () { return outcome !== null; }, 1500));
                try { c.close(); } catch (_) { }
                return outcome;
            } finally {
                server.stop();
            }
        }

        assert.deepEqual(run(false), { value: null, error: 'ERR_SSL_UNEXPECTED_EOF' });
        assert.deepEqual(run(true), { value: null, error: null });
    });
});

describe('TLS error and event delivery', () => {
    after(test_util.cleanup);

    var ca = h.makeCA();
    var serverCert = h.makeLeaf(ca, { cn: 'localhost', dns: ['localhost'], ips: ['127.0.0.1'] });
    var clientCtx = tls.createSecureContext({ ca: ca.cert });

    it('handshake EOF before any record reports ERR_SSL_UNEXPECTED_EOF with servername', () => {
        var raw = h.rawServer(function (s) {
            try {
                // Drain the ClientHello before closing: closing a socket with
                // unread data in its receive queue makes Windows send RST
                // (surfacing as ECONNRESET) instead of the FIN this handshake
                // EOF case is about. The record length sits at bytes 3-4 of
                // the 5-byte TLS record header.
                var hdr = s.read(5);
                if (hdr && hdr.length === 5) {
                    var len = (hdr[3] << 8) | hdr[4];
                    if (len > 0)
                        s.read(len);
                }
            } catch (_) { }
            s.close();
        });
        try {
            assert.throws(() => {
                tls.connect({
                    host: '127.0.0.1',
                    port: raw.address().port,
                    servername: 'localhost',
                    ca: ca.cert,
                });
            }, (err) => {
                assert.equal(err.code, 'ERR_SSL_UNEXPECTED_EOF');
                assert.equal(err.args.servername, 'localhost');
                return true;
            });
        } finally {
            raw.stop();
        }
    });

    it('garbage handshake emits one error then one close(hadError)', () => {
        var raw = h.rawServer(function (s) {
            try {
                s.write('not a tls server');
                s.close();
            } catch (e) { }
        });
        var errors = 0, closes = 0, hadError = false, connected = 0;
        var ss = tls.connect({
            host: '127.0.0.1',
            port: raw.address().port,
            secureContext: clientCtx,
        }, function () { connected++; });
        ss.on('error', function () { errors++; });
        ss.on('close', function (flag) {
            closes++;
            hadError = !!flag;
        });

        assert.ok(test_util.waitUntil(function () { return closes > 0; }, 2000),
            'failed handshake did not emit close');
        coroutine.sleep(30);
        assert.equal(errors, 1);
        assert.equal(closes, 1);
        assert.equal(connected, 0);
        assert.equal(hadError, true);
        raw.stop();
    });

    it('TLSHandler cleans up a failed handshake and keeps serving valid clients', () => {
        var handled = 0;
        var handler = new tls.Handler(tls.createSecureContext({
            key: serverCert.keyPem,
            cert: serverCert.chain,
        }, true), function (conn) {
            handled++;
            conn.end('ok');
        });
        var server = new net.TcpServer(0, handler);
        server.start();
        test_util.push(server.socket);
        try {
            var bad = net.connect(server.address().port, '127.0.0.1');
            test_util.push(bad);
            bad.write('this is not a TLS client');
            try { bad.close(); } catch (_) { }
            coroutine.sleep(50);
            assert.equal(handled, 0);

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

    it('invalid connect URLs report invalid arguments', () => {
        assert.throws(() => {
            tls.connect('ssl://127.0.0.1');
        }, { code: 'ERR_INVALID_ARG_VALUE' });
    });
});
