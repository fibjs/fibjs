// Verification policy, hostname/SNI handling, ALPN and SecureContext option
// matrix added by the TLS remediation plan (Phase 3 / P5.1).
var { describe, it, after } = require('node:test');
var assert = require('assert');

var tls = require('tls');
var http = require('http');
var crypto = require('crypto');
var coroutine = require('coroutine');
var test_util = require('../test_util');
var h = require('./tls_test_helpers');

describe('TLS verification and ALPN matrix', () => {
    after(test_util.cleanup);

    var ca = h.makeCA();
    var serverCert = h.makeLeaf(ca, { cn: 'localhost', dns: ['localhost'], ips: ['127.0.0.1'] });
    var dnsOnlyCert = h.makeLeaf(ca, { cn: 'localhost', dns: ['localhost'] });
    var ipOnlyCert = h.makeLeaf(ca, { cn: 'not-localhost', ips: ['127.0.0.1'] });
    var cnOnlyCert = h.makeLeaf(ca, { cn: 'localhost', noSan: true });
    var clientCert = h.makeLeaf(ca, { cn: 'fibjs test client', dns: ['client.local'] });
    var selfSignedClient = h.makeSelfSigned({ cn: 'self client', dns: ['client.local'] });

    function connect(options, ctxServerOptions, handler) {
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            ...(ctxServerOptions || {}),
        }, handler || function (s) {
            s.end('ok');
        });
        try {
            var client = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                ca: ca.cert,
                ...options,
            });
            var body = client.readAll().toString();
            client.close();
            return body;
        } finally {
            server.stop();
        }
    }

    it('context verification getters reflect the effective policy', () => {
        var serverDefault = tls.createSecureContext(true);
        assert.equal(serverDefault.requestCert, false);
        assert.equal(serverDefault.rejectUnauthorized, false);
        assert.equal(serverDefault.rejectUnverified, true);

        var clientDefault = tls.createSecureContext();
        assert.equal(clientDefault.requestCert, true);
        assert.equal(clientDefault.rejectUnauthorized, true);
        assert.equal(clientDefault.rejectUnverified, true);

        var acceptAll = tls.createSecureContext({ rejectUnauthorized: false });
        assert.equal(acceptAll.requestCert, true);
        assert.equal(acceptAll.rejectUnauthorized, false);
        // getters report the effective OpenSSL callback: accept-all disables
        // the strict verification callback.
        assert.equal(acceptAll.rejectUnverified, false);

        var noRequest = tls.createSecureContext({ requestCert: false, rejectUnauthorized: true });
        assert.equal(noRequest.requestCert, false);
        assert.equal(noRequest.rejectUnauthorized, false);

        var serverAccept = tls.createSecureContext({
            requestCert: true,
            rejectUnauthorized: false,
            rejectUnverified: false,
        }, true);
        assert.equal(serverAccept.requestCert, true);
        assert.equal(serverAccept.rejectUnauthorized, false);
        assert.equal(serverAccept.rejectUnverified, false);

        var roots = tls.createSecureContext({});
        assert.equal(roots.rejectUnauthorized, true);
        assert.equal(roots.requestCert, true);
    });

    it('client rejectUnauthorized:false accepts a self-signed server, default rejects it', () => {
        var self = h.makeSelfSigned({ cn: 'localhost', dns: ['localhost'] });
        var server = h.tlsServer({ key: self.keyPem, cert: self.cert }, function (s) {
            s.end('ok');
        });
        try {
            assert.throws(() => {
                var c = tls.connect({ host: '127.0.0.1', port: server.address().port, servername: 'localhost' });
                c.close();
            });

            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                rejectUnauthorized: false,
            });
            assert.equal(c.readAll().toString(), 'ok');
            assert.equal(c.isSessionReused(), false);
            c.close();
        } finally {
            server.stop();
        }
    });

    it('explicit requestCert/rejectUnauthorized combinations are reflected', () => {
        var serverCert = h.makeLeaf(ca, { cn: 'localhost', dns: ['localhost'], ips: ['127.0.0.1'] });
        var server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            s.end('ok');
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                ca: ca.cert,
                requestCert: true,
                rejectUnauthorized: true,
                rejectUnverified: true,
            });
            assert.equal(c.readAll().toString(), 'ok');
            assert.equal(c.getProtocol(), 'TLSv1.3');
            c.close();
        } finally {
            server.stop();
        }
    });
});

describe('TLS server client-certificate policy', () => {
    after(test_util.cleanup);

    var ca = h.makeCA();
    var serverCert = h.makeLeaf(ca, { cn: 'localhost', dns: ['localhost'], ips: ['127.0.0.1'] });
    var clientCert = h.makeLeaf(ca, { cn: 'client', dns: ['client.local'] });
    var selfClient = h.makeSelfSigned({ cn: 'self client', dns: ['client.local'] });

    function roundtrip(serverOptions, clientOptions, onServer) {
        var handlerCalled = false;
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            ca: ca.cert,
            ...serverOptions,
        }, function (s) {
            handlerCalled = true;
            if (onServer)
                onServer(s);
            s.end('ok');
        });
        try {
            var client = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                ca: ca.cert,
                ...clientOptions,
            });
            var body = client.readAll().toString();
            client.close();
            return { body: body, handlerCalled: handlerCalled };
        } finally {
            server.stop();
        }
    }

    it('server default requestCert:false does not ask for a client certificate', () => {
        var seenCert;
        var res = roundtrip({}, {}, function (s) {
            seenCert = s.getPeerX509Certificate();
        });
        assert.equal(res.body, 'ok');
        assert.equal(res.handlerCalled, true);
        assert.isUndefined(seenCert);
    });

    it('server requestCert:true enforces the configured certificate policy', () => {
        // No client certificate: the server fails the handshake.
        var rejected = 0;
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            requestCert: true,
            rejectUnauthorized: true,
        }, function (s) {
            rejected++;
            s.end('ok');
        });
        try {
            var client;
            assert.throws(() => {
                client = tls.connect({
                    host: '127.0.0.1',
                    port: server.address().port,
                    ca: ca.cert,
                });
                // In TLS 1.3 the client finishes its side before the server's
                // certificate_required alert arrives; reading surfaces it.
                client.read();
            });
            if (client) {
                try { client.close(); } catch (_) { }
            }
            assert.equal(rejected, 0);
        } finally {
            server.stop();
        }

        // A trusted client certificate is accepted and exposed on the server.
        var peerSubject;
        var ok = roundtrip(
            { requestCert: true, rejectUnauthorized: true, rejectUnverified: true },
            { key: clientCert.keyPem, cert: clientCert.chain },
            function (s) {
                var peer = s.getPeerX509Certificate();
                peerSubject = peer && peer.subject;
            });
        assert.equal(ok.body, 'ok');
        assert.ok(peerSubject && peerSubject.indexOf('client') >= 0, 'peer subject: ' + peerSubject);

        // rejectUnauthorized:false asks for but accepts no certificate.
        var accepted = roundtrip({ requestCert: true, rejectUnauthorized: false }, {});
        assert.equal(accepted.body, 'ok');
        assert.equal(accepted.handlerCalled, true);

        // rejectUnverified:false accepts a self-signed client certificate
        // while still requiring that one was presented.
        var selfSubject;
        var selfOk = roundtrip(
            { requestCert: true, rejectUnauthorized: true, rejectUnverified: false },
            { key: selfClient.keyPem, cert: selfClient.cert },
            function (s) {
                var peer = s.getPeerX509Certificate();
                selfSubject = peer && peer.subject;
            });
        assert.equal(selfOk.body, 'ok');
        assert.ok(selfSubject && selfSubject.indexOf('self') >= 0, 'peer subject: ' + selfSubject);
    });

    it('requestCert:false disables request and verification on the client', () => {
        var res = roundtrip({}, { requestCert: false });
        assert.equal(res.body, 'ok');
        // With requestCert:false the client accepts any server certificate even
        // without a matching CA.
        var server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            s.end('ok');
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                requestCert: false,
                ca: h.makeCA().cert,
            });
            assert.equal(c.readAll().toString(), 'ok');
            c.close();
        } finally {
            server.stop();
        }
    });
});

describe('TLS hostname, IP and SNI selection', () => {
    after(test_util.cleanup);

    var ca = h.makeCA();
    var serverCert = h.makeLeaf(ca, { cn: 'localhost', dns: ['localhost'], ips: ['127.0.0.1'] });
    var dnsOnly = h.makeLeaf(ca, { cn: 'localhost', dns: ['localhost'] });
    var ipOnly = h.makeLeaf(ca, { cn: 'not-localhost', ips: ['127.0.0.1'] });
    var cnOnly = h.makeLeaf(ca, { cn: 'localhost', noSan: true });
    var clientCert = h.makeLeaf(ca, { cn: 'client', dns: ['client.local'] });

    function withServer(cert, clientOptions, handler) {
        var server = h.tlsServer({ key: cert.keyPem, cert: cert.chain }, handler || function (s) {
            s.end('ok');
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                ca: ca.cert,
                ...clientOptions,
            });
            var body = c.readAll().toString();
            c.close();
            return body;
        } finally {
            server.stop();
        }
    }

    function parallelEcho(server, count) {
        var results = [];
        var errors = [];
        var done = 0;
        for (var i = 0; i < count; i++) {
            coroutine.start(function () {
                try {
                    var c = tls.connect({
                        host: '127.0.0.1',
                        port: server.address().port,
                        servername: 'localhost',
                        ca: ca.cert,
                    });
                    var body = c.readAll().toString();
                    var subject = c.getPeerX509Certificate().subject;
                    c.close();
                    results.push(subject + ':' + body);
                } catch (e) {
                    errors.push(e.message || String(e));
                }
                done++;
            });
        }
        assert.ok(test_util.waitUntil(function () { return done === count; }, 3000));
        assert.equal(errors.length, 0);
        return results;
    }

    it('IP literals verify the IP SAN and skip SNI', () => {
        assert.equal(withServer(serverCert, {}), 'ok');
        assert.equal(withServer(serverCert, { servername: '' }), 'ok');
        assert.equal(withServer(ipOnly, {}), 'ok');

        assert.throws(() => {
            withServer(dnsOnly, {});
        }, (err) => {
            assert.equal(err.code, 'IP_ADDRESS_MISMATCH');
            return true;
        });
    });

    it('DNS names and CN fallback are checked', () => {
        assert.equal(withServer(dnsOnly, { servername: 'localhost' }), 'ok');
        assert.equal(withServer(cnOnly, { servername: 'localhost' }), 'ok');

        assert.throws(() => {
            withServer(serverCert, { servername: 'wrong.example' });
        }, { code: 'HOSTNAME_MISMATCH' });

        // Empty servername turns hostname checking off while the chain is
        // still verified against the CA.
        assert.equal(withServer(dnsOnly, { servername: '' }), 'ok');

        // A DNS servername overriding the IP host is sent as SNI and verified
        // as DNS.
        assert.equal(withServer(dnsOnly, { servername: 'localhost' }), 'ok');

        // Compatibility: the legacy CN fallback is also accepted when a SAN is
        // present but does not match.
        var mixedSan = h.makeLeaf(ca, { cn: 'localhost', dns: ['other.example'] });
        assert.equal(withServer(mixedSan, { servername: 'localhost' }), 'ok');

        // An explicit IP servername is verified against IP SANs.
        assert.equal(withServer(serverCert, { servername: '127.0.0.1' }), 'ok');
    });

    it('servername option drives SNI and can be observed by the server callback', () => {
        var seen = [];
        var callbackArgs = null;
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICallback: function (name, cb) {
                seen.push(name);
                if (!callbackArgs)
                    callbackArgs = [arguments.length, typeof cb];
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                }, true));
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            assert.equal(c.readAll().toString(), 'ok');
            c.close();
            assert.deepEqual(seen, ['localhost']);
            assert.deepEqual(callbackArgs, [2, 'function']);
        } finally {
            server.stop();
        }

        var seenEmpty = [];
        var server2 = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICallback: function (name, cb) {
                seenEmpty.push(name);
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                }, true));
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            var c2 = tls.connect({
                host: '127.0.0.1',
                port: server2.address().port,
                servername: '',
                ca: ca.cert,
            });
            assert.equal(c2.readAll().toString(), 'ok');
            c2.close();
            assert.deepEqual(seenEmpty, []);
        } finally {
            server2.stop();
        }
    });

    it('rejects an expired server certificate', () => {
        var expired = h.makeLeaf(ca, {
            cn: 'localhost',
            dns: ['localhost'],
            ips: ['127.0.0.1'],
            notBefore: new Date(Date.now() - 2 * 86400000),
            notAfter: new Date(Date.now() - 86400000),
        });
        assert.throws(() => {
            withServer(expired, { servername: 'localhost' });
        }, { code: 'CERT_HAS_EXPIRED' });
    });

    it('IPv6 literals verify the IP SAN', () => {
        var cert6 = h.makeLeaf(ca, { cn: '::1', ips: ['::1'] });
        var server = tls.createServer({ key: cert6.keyPem, cert: cert6.chain }, function (s) {
            s.end('ok');
        });
        try {
            server.listen(0, '::1');
        } catch (e) {
            // IPv6 loopback unavailable on this host.
            return;
        }
        test_util.push(server.socket);
        try {
            var c = tls.connect({
                host: '::1',
                port: server.address().port,
                ca: ca.cert,
            });
            assert.equal(c.readAll().toString(), 'ok');
            c.close();
        } finally {
            server.stop();
        }
    });

    it('SNICache:false disables retention', () => {
        var calls = 0;
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICache: false,
            SNICallback: function (name, cb) {
                calls++;
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                }, true));
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            for (var i = 0; i < 2; i++) {
                var c = tls.connect({
                    host: '127.0.0.1',
                    port: server.address().port,
                    servername: 'localhost',
                    ca: ca.cert,
                });
                assert.equal(c.readAll().toString(), 'ok');
                c.close();
            }
            assert.equal(calls, 2);

            var disabled = tls.createSecureContext({
                key: serverCert.keyPem,
                cert: serverCert.chain,
                SNICache: false,
            }, true);
            disabled.setSNIContext('static.local', tls.createSecureContext({
                key: serverCert.keyPem,
                cert: serverCert.chain,
            }, true));
            assert.isUndefined(disabled.getSNIContext('static.local'));

            var zero = tls.createSecureContext({
                key: serverCert.keyPem,
                cert: serverCert.chain,
                SNICacheSize: 0,
            }, true);
            zero.setSNIContext('static.local', tls.createSecureContext({
                key: serverCert.keyPem,
                cert: serverCert.chain,
            }, true));
            assert.isUndefined(zero.getSNIContext('static.local'));
        } finally {
            server.stop();
        }
    });

    it('SNICallback may resolve asynchronously and respects the default cache', () => {
        var calls = 0;
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICallback: function (name, cb) {
                calls++;
                setTimeout(function () {
                    cb(null, tls.createSecureContext({
                        key: serverCert.keyPem,
                        cert: serverCert.chain,
                    }, true));
                }, 20);
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            for (var i = 0; i < 2; i++) {
                var c = tls.connect({
                    host: '127.0.0.1',
                    port: server.address().port,
                    servername: 'localhost',
                    ca: ca.cert,
                });
                assert.equal(c.readAll().toString(), 'ok');
                c.close();
            }
            assert.equal(calls, 1);
        } finally {
            server.stop();
        }
    });

    it('SNICallback error fails the handshake instead of falling back', () => {
        var mainCert = h.makeSelfSigned({ cn: 'main', dns: ['main.local'] });
        var handled = 0;
        var server = h.tlsServer({
            key: mainCert.keyPem,
            cert: mainCert.cert,
            SNICallback: function (name, cb) {
                cb(new Error('missing certificate for ' + name));
            },
        }, function (s) {
            handled++;
            s.end('ok');
        });
        try {
            assert.throws(function () {
                var c = tls.connect({
                    host: '127.0.0.1',
                    port: server.address().port,
                    servername: 'localhost',
                    rejectUnverified: false,
                });
                c.close();
            });
            assert.equal(handled, 0);
        } finally {
            server.stop();
        }
    });

    it('SNICallback returning undefined keeps the default context and is not cached', () => {
        var mainCert = h.makeLeaf(ca, { cn: 'main', dns: ['localhost'] });
        var calls = 0;
        var server = h.tlsServer({
            key: mainCert.keyPem,
            cert: mainCert.cert,
            SNICallback: function (name, cb) {
                calls++;
                if (calls === 1)
                    cb(null, undefined);
                else
                    cb(null, tls.createSecureContext({
                        key: serverCert.keyPem,
                        cert: serverCert.chain,
                    }, true));
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            assert.equal(c.getPeerX509Certificate().subject, 'CN=main');
            assert.equal(c.readAll().toString(), 'ok');
            c.close();

            // The undefined result was not cached; the next handshake asks
            // the callback again and adopts its context.
            var c2 = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            assert.equal(c2.getPeerX509Certificate().subject, 'CN=localhost');
            assert.equal(c2.readAll().toString(), 'ok');
            c2.close();
            assert.equal(calls, 2);
        } finally {
            server.stop();
        }
    });

    it('SNICallback that never calls back is bounded by handshakeTimeout', () => {
        var mainCert = h.makeSelfSigned({ cn: 'main', dns: ['main.local'] });
        var handled = 0;
        var server = h.tlsServer({
            key: mainCert.keyPem,
            cert: mainCert.cert,
            handshakeTimeout: 100,
            SNICallback: function (name, cb) {
                // Deliberately never calls cb; the handshake must time out.
            },
        }, function (s) {
            handled++;
            s.end('ok');
        });
        try {
            var started = Date.now();
            assert.throws(function () {
                var c = tls.connect({
                    host: '127.0.0.1',
                    port: server.address().port,
                    servername: 'localhost',
                    rejectUnverified: false,
                });
                c.close();
            });
            assert.ok(Date.now() - started < 2000);
            assert.equal(handled, 0);
        } finally {
            server.stop();
        }
    });

    it('SNICallback errors and synchronous throws are not cached', () => {
        var calls = 0;
        var handled = 0;
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICallback: function (name, cb) {
                calls++;
                if (calls === 1)
                    throw new Error('first SNI failure');
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                }, true));
            },
        }, function (s) {
            handled++;
            s.end('ok');
        });
        try {
            assert.throws(function () {
                var c = tls.connect({
                    host: '127.0.0.1',
                    port: server.address().port,
                    servername: 'localhost',
                    ca: ca.cert,
                });
                c.close();
            });
            assert.equal(calls, 1);
            assert.equal(handled, 0);

            var c2 = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            assert.equal(c2.getPeerX509Certificate().subject, 'CN=localhost');
            assert.equal(c2.readAll().toString(), 'ok');
            c2.close();
            assert.equal(calls, 2);
            assert.equal(handled, 1);
        } finally {
            server.stop();
        }
    });

    it('SNICallback asynchronous and invalid-context errors fail the handshake', () => {
        var handled = 0;
        var asyncServer = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICallback: function (name, cb) {
                setTimeout(function () {
                    cb(new Error('async SNI failure'));
                }, 10);
            },
        }, function (s) {
            handled++;
            s.end('ok');
        });
        try {
            assert.throws(function () {
                var c = tls.connect({
                    host: '127.0.0.1',
                    port: asyncServer.address().port,
                    servername: 'localhost',
                    ca: ca.cert,
                });
                c.close();
            });
            assert.equal(handled, 0);
        } finally {
            asyncServer.stop();
        }

        var invalidServer = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICallback: function (name, cb) {
                cb(null, {});
            },
        }, function (s) {
            handled++;
            s.end('ok');
        });
        try {
            assert.throws(function () {
                var c = tls.connect({
                    host: '127.0.0.1',
                    port: invalidServer.address().port,
                    servername: 'localhost',
                    ca: ca.cert,
                });
                c.close();
            });
            assert.equal(handled, 0);
        } finally {
            invalidServer.stop();
        }
    });

    it('SNICallback only uses the first callback invocation', () => {
        var firstCert = h.makeLeaf(ca, { cn: 'first.local', dns: ['first.local'] });
        var secondCert = h.makeLeaf(ca, { cn: 'second.local', dns: ['second.local'] });
        var firstCtx = tls.createSecureContext({ key: firstCert.keyPem, cert: firstCert.chain }, true);
        var secondCtx = tls.createSecureContext({ key: secondCert.keyPem, cert: secondCert.chain }, true);
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICallback: function (name, cb) {
                cb(null, firstCtx);
                cb(null, secondCtx);
                cb(new Error('late error'));
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'first.local',
                ca: ca.cert,
            });
            assert.equal(c.getPeerX509Certificate().subject, 'CN=first.local');
            assert.equal(c.readAll().toString(), 'ok');
            c.close();
        } finally {
            server.stop();
        }
    });

    it('SNICallback static table entries take precedence over the callback', () => {
        var staticCert = h.makeLeaf(ca, { cn: 'static.local', dns: ['static.local'] });
        var staticCtx = tls.createSecureContext({ key: staticCert.keyPem, cert: staticCert.chain }, true);
        var calls = 0;
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICallback: function (name, cb) {
                calls++;
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                }, true));
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            server.secureContext.setSNIContext('static.local', staticCtx);
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'static.local',
                ca: ca.cert,
            });
            assert.equal(c.getPeerX509Certificate().subject, 'CN=static.local');
            assert.equal(c.readAll().toString(), 'ok');
            c.close();
            assert.equal(calls, 0);
        } finally {
            server.stop();
        }
    });

    it('SNICallback cache entries can be cleared and removed', () => {
        var calls = 0;
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICallback: function (name, cb) {
                calls++;
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                }, true));
            },
        }, function (s) {
            s.end('ok');
        });
        function oneConnect() {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            assert.equal(c.getPeerX509Certificate().subject, 'CN=localhost');
            assert.equal(c.readAll().toString(), 'ok');
            c.close();
        }
        try {
            oneConnect();
            oneConnect();
            assert.equal(calls, 1);

            server.secureContext.clearSNIContexts();
            oneConnect();
            assert.equal(calls, 2);

            server.secureContext.removeSNIContext('localhost');
            oneConnect();
            assert.equal(calls, 3);
        } finally {
            server.stop();
        }
    });

    it('SNICacheSize:0 resolves on every handshake', () => {
        var calls = 0;
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICacheSize: 0,
            SNICallback: function (name, cb) {
                calls++;
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                }, true));
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            for (var i = 0; i < 2; i++) {
                var c = tls.connect({
                    host: '127.0.0.1',
                    port: server.address().port,
                    servername: 'localhost',
                    ca: ca.cert,
                });
                assert.equal(c.readAll().toString(), 'ok');
                c.close();
            }
            assert.equal(calls, 2);
        } finally {
            server.stop();
        }
    });

    it('SNICallback caches different server names independently', () => {
        var certA = h.makeLeaf(ca, { cn: 'a.local', dns: ['a.local'] });
        var certB = h.makeLeaf(ca, { cn: 'b.local', dns: ['b.local'] });
        var ctxA = tls.createSecureContext({ key: certA.keyPem, cert: certA.chain }, true);
        var ctxB = tls.createSecureContext({ key: certB.keyPem, cert: certB.chain }, true);
        var calls = [];
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICallback: function (name, cb) {
                calls.push(name);
                cb(null, name === 'a.local' ? ctxA : name === 'b.local' ? ctxB : undefined);
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            for (var i = 0; i < 2; i++) {
                ['a.local', 'b.local'].forEach(function (name) {
                    var c = tls.connect({
                        host: '127.0.0.1',
                        port: server.address().port,
                        servername: name,
                        ca: ca.cert,
                    });
                    assert.equal(c.getPeerX509Certificate().subject, 'CN=' + name);
                    assert.equal(c.readAll().toString(), 'ok');
                    c.close();
                });
            }
            assert.deepEqual(calls, ['a.local', 'b.local']);
        } finally {
            server.stop();
        }
    });

    it('SNICallback concurrent cache misses share one resolution', () => {
        var calls = 0;
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICallback: function (name, cb) {
                calls++;
                setTimeout(function () {
                    cb(null, tls.createSecureContext({
                        key: serverCert.keyPem,
                        cert: serverCert.chain,
                    }, true));
                }, 30);
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            var results = parallelEcho(server, 2);
            assert.deepEqual(results.sort(), ['CN=localhost:ok', 'CN=localhost:ok']);
            assert.equal(calls, 1);
        } finally {
            server.stop();
        }
    });

    it('SNICache:false resolves each concurrent handshake', () => {
        var calls = 0;
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICache: false,
            SNICallback: function (name, cb) {
                calls++;
                setTimeout(function () {
                    cb(null, tls.createSecureContext({
                        key: serverCert.keyPem,
                        cert: serverCert.chain,
                    }, true));
                }, 30);
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            var results = parallelEcho(server, 2);
            assert.equal(results.length, 2);
            assert.equal(calls, 2);
        } finally {
            server.stop();
        }
    });

    it('SNICallback late callback after timeout does not affect later handshakes', () => {
        var calls = 0;
        var mainCert = h.makeLeaf(ca, { cn: 'main', dns: ['localhost'] });
        var server = h.tlsServer({
            key: mainCert.keyPem,
            cert: mainCert.cert,
            handshakeTimeout: 100,
            SNICallback: function (name, cb) {
                calls++;
                if (calls === 1) {
                    setTimeout(function () {
                        cb(null, tls.createSecureContext({
                            key: serverCert.keyPem,
                            cert: serverCert.chain,
                        }, true));
                    }, 300);
                } else {
                    cb(null, tls.createSecureContext({
                        key: serverCert.keyPem,
                        cert: serverCert.chain,
                    }, true));
                }
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            assert.throws(function () {
                var c = tls.connect({
                    host: '127.0.0.1',
                    port: server.address().port,
                    servername: 'localhost',
                    ca: ca.cert,
                });
                c.close();
            });
            coroutine.sleep(350);

            var c2 = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            assert.equal(c2.getPeerX509Certificate().subject, 'CN=localhost');
            assert.equal(c2.readAll().toString(), 'ok');
            c2.close();
            assert.equal(calls, 2);
        } finally {
            server.stop();
        }
    });

    it('close during a pending SNICallback cancels the handshake', () => {
        var callbackSeen = false;
        var handled = 0;
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            handshakeTimeout: 5000,
            SNICallback: function (name, cb) {
                callbackSeen = true;
                setTimeout(function () {
                    cb(null, tls.createSecureContext({
                        key: serverCert.keyPem,
                        cert: serverCert.chain,
                    }, true));
                }, 300);
            },
        }, function (s) {
            handled++;
            s.end('ok');
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            }, function () { });
            c.on('error', function () { });
            assert.ok(test_util.waitUntil(function () { return callbackSeen; }, 2000));
            var started = Date.now();
            c.close();
            assert.ok(Date.now() - started < 1000);
            coroutine.sleep(50);
            assert.equal(handled, 0);
        } finally {
            server.stop();
        }
    });

    it('getSNIContext auto_resolve honors SNICache:false', () => {
        var calls = 0;
        var ctx = tls.createSecureContext({
            SNICache: false,
            SNICallback: function (name, cb) {
                calls++;
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                }, true));
            },
        }, true);
        assert.equal(ctx.getSNIContext('a.local', true).cert.subject, 'CN=localhost');
        assert.equal(ctx.getSNIContext('a.local', true).cert.subject, 'CN=localhost');
        assert.equal(calls, 2);
        assert.isUndefined(ctx.getSNIContext('a.local', false));
    });

    it('SNI selected context verify policy is applied to the connection', () => {
        var mainCert = h.makeSelfSigned({ cn: 'main', dns: ['main.local'] });
        var callbackCalls = [];
        var server = h.tlsServer({
            key: mainCert.keyPem,
            cert: mainCert.cert,
            SNICallback: function (name, cb) {
                callbackCalls.push(name);
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                    ca: ca.cert,
                    requestCert: true,
                    rejectUnauthorized: true,
                    rejectUnverified: true,
                }, true));
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            // The SNI context requires a client certificate; the main context
            // (requestCert false) would have accepted the same connection.
            var rejectedClient;
            assert.throws(() => {
                rejectedClient = tls.connect({
                    host: '127.0.0.1',
                    port: server.address().port,
                    servername: 'localhost',
                    ca: ca.cert,
                });
                rejectedClient.read();
            });
            if (rejectedClient) {
                try { rejectedClient.close(); } catch (_) { }
            }

            var ok = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
                key: clientCert.keyPem,
                cert: clientCert.chain,
            });
            assert.equal(ok.readAll().toString(), 'ok');
            ok.close();
            assert.ok(callbackCalls.length >= 1);
        } finally {
            server.stop();
        }
    });

    it('SNI selected context replaces the protocol version bounds', () => {
        var mainCert = h.makeSelfSigned({ cn: 'main', dns: ['main.local'] });

        // Main allows TLS 1.3; the SNI context caps it at TLS 1.2.
        var server = h.tlsServer({
            key: mainCert.keyPem,
            cert: mainCert.cert,
            minVersion: 'TLSv1.2',
            maxVersion: 'TLSv1.3',
            SNICallback: function (name, cb) {
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                    minVersion: 'TLSv1.2',
                    maxVersion: 'TLSv1.2',
                }, true));
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            assert.equal(c.getProtocol(), 'TLSv1.2');
            assert.equal(c.readAll().toString(), 'ok');
            c.close();
        } finally {
            server.stop();
        }

        // Main is capped at TLS 1.2; the SNI context requires and allows TLS 1.3.
        var server2 = h.tlsServer({
            key: mainCert.keyPem,
            cert: mainCert.cert,
            minVersion: 'TLSv1.2',
            maxVersion: 'TLSv1.2',
            SNICallback: function (name, cb) {
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                    minVersion: 'TLSv1.3',
                    maxVersion: 'TLSv1.3',
                }, true));
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            var c2 = tls.connect({
                host: '127.0.0.1',
                port: server2.address().port,
                servername: 'localhost',
                ca: ca.cert,
                minVersion: 'TLSv1.3',
                maxVersion: 'TLSv1.3',
            });
            assert.equal(c2.getProtocol(), 'TLSv1.3');
            assert.equal(c2.readAll().toString(), 'ok');
            c2.close();
        } finally {
            server2.stop();
        }
    });

    it('SNI selected context replaces options and ECDH groups', () => {
        var mainCert = h.makeSelfSigned({ cn: 'main', dns: ['main.local'] });

        // Main treats unexpected EOF as clean; the SNI context keeps strict EOF.
        var serverErr = null;
        var done = false;
        var server = h.tlsServer({
            key: mainCert.keyPem,
            cert: mainCert.cert,
            allowUnexpectedEOF: true,
            SNICallback: function (name, cb) {
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                }, true));
            },
        }, function (s) {
            try {
                s.read();
                s.write('ready');
                s.read();
            } catch (e) {
                serverErr = e;
            }
            done = true;
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
            });
            c.write('x');
            assert.equal(c.read().toString(), 'ready');
            var raw = c.stream;
            raw.close();
            assert.ok(test_util.waitUntil(function () { return done; }, 2000));
            assert.ok(serverErr, 'SNI strict EOF should fail');
            assert.equal(serverErr.code, 'ERR_SSL_UNEXPECTED_EOF');
            try { c.close(); } catch (_) { }
        } finally {
            server.stop();
        }

        // Main has the default X25519-capable groups; the SNI context only
        // allows P-256 and the client only offers X25519.
        var server2 = h.tlsServer({
            key: mainCert.keyPem,
            cert: mainCert.cert,
            SNICallback: function (name, cb) {
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                    ecdhCurve: 'P-256',
                }, true));
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            assert.throws(() => {
                tls.connect({
                    host: '127.0.0.1',
                    port: server2.address().port,
                    servername: 'localhost',
                    secureContext: tls.createSecureContext({
                        ca: ca.cert,
                        ecdhCurve: 'X25519',
                    }),
                });
            });
        } finally {
            server2.stop();
        }
    });

    it('SNI sessions are isolated by context and still resume for a stable context', () => {
        var mainCert = h.makeSelfSigned({ cn: 'main', dns: ['main.local'] });
        var calls = 0;
        var server = h.tlsServer({
            key: mainCert.keyPem,
            cert: mainCert.cert,
            SNICache: false,
            SNICallback: function (name, cb) {
                calls++;
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                }, true));
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            var ctx = tls.createSecureContext({ ca: ca.cert });
            var c1 = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                secureContext: ctx,
            });
            assert.equal(c1.isSessionReused(), false);
            assert.equal(c1.readAll().toString(), 'ok');
            c1.close();

            var c2 = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                secureContext: ctx,
            });
            assert.equal(c2.isSessionReused(), false);
            assert.equal(c2.readAll().toString(), 'ok');
            c2.close();
            assert.equal(calls, 2);
        } finally {
            server.stop();
        }

        var stable = tls.createSecureContext({
            key: serverCert.keyPem,
            cert: serverCert.chain,
        }, true);
        var server2 = h.tlsServer({
            key: mainCert.keyPem,
            cert: mainCert.cert,
            SNICallback: function (name, cb) { cb(null, stable); },
        }, function (s) {
            s.end('ok');
        });
        try {
            var ctx2 = tls.createSecureContext({ ca: ca.cert });
            var s1 = tls.connect({
                host: '127.0.0.1',
                port: server2.address().port,
                servername: 'localhost',
                secureContext: ctx2,
            });
            assert.equal(s1.isSessionReused(), false);
            s1.readAll();
            s1.close();
            var s2 = tls.connect({
                host: '127.0.0.1',
                port: server2.address().port,
                servername: 'localhost',
                secureContext: ctx2,
            });
            assert.equal(s2.isSessionReused(), true);
            s2.readAll();
            s2.close();
        } finally {
            server2.stop();
        }
    });

    it('HttpClient servername overrides the URL host for SNI and verification', () => {
        var server = h.tlsServer({
            key: dnsOnly.keyPem,
            cert: dnsOnly.chain,
        }, function (s) {
            s.write('HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok');
            s.end();
        });
        var client;
        try {
            client = new http.Client({ ca: ca.cert, servername: 'localhost' });
            var resp = client.getSync('https://127.0.0.1:' + server.address().port + '/');
            assert.equal(resp.body.readAll().toString(), 'ok');
        } finally {
            if (client) {
                try { client.destroy(); } catch (_) { }
            }
            server.stop();
        }
    });

    it('SNICallback is honored by HTTPS servers built from TlsOptions', () => {
        var certA = h.makeLeaf(ca, { cn: 'a.local', dns: ['a.local'] });
        var ctxA = tls.createSecureContext({ key: certA.keyPem, cert: certA.chain }, true);
        var calls = [];
        var server = http.createServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            SNICallback: function (name, cb) {
                calls.push(name);
                cb(null, name === 'a.local' ? ctxA : undefined);
            },
        }, function (req) {
            req.response.write('https-sni');
        });
        server.listen(0, '127.0.0.1');
        test_util.push(server.socket);
        var client;
        try {
            client = new http.Client({ ca: ca.cert, servername: 'a.local' });
            var res = client.getSync('https://127.0.0.1:' + server.address().port + '/');
            assert.equal(res.text(), 'https-sni');
            assert.deepEqual(calls, ['a.local']);
        } finally {
            if (client) {
                try { client.destroy(); } catch (_) { }
            }
            server.stop();
        }
    });
});

describe('TLS ALPN', () => {
    after(test_util.cleanup);

    var ca = h.makeCA();
    var serverCert = h.makeLeaf(ca, { cn: 'localhost', dns: ['localhost'], ips: ['127.0.0.1'] });

    it('client and server negotiate a common protocol and expose it', () => {
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            alpnProtocols: ['h2', 'http/1.1'],
        }, function (s) {
            s.end('ok');
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                ca: ca.cert,
                alpnProtocols: ['http/1.1'],
            });
            assert.equal(c.alpnProtocol, 'http/1.1');
            assert.equal(c.readAll().toString(), 'ok');
            c.close();
        } finally {
            server.stop();
        }
    });

    it('server without configured ALPN ignores the client list', () => {
        var server = h.tlsServer({ key: serverCert.keyPem, cert: serverCert.chain }, function (s) {
            s.end('ok');
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                ca: ca.cert,
                alpnProtocols: ['h2'],
            });
            assert.equal(c.alpnProtocol, undefined);
            assert.equal(c.readAll().toString(), 'ok');
            c.close();
        } finally {
            server.stop();
        }
    });

    it('no overlap fails with no_application_protocol', () => {
        var handled = 0;
        var server = h.tlsServer({
            key: serverCert.keyPem,
            cert: serverCert.chain,
            alpnProtocols: ['h2'],
        }, function (s) {
            handled++;
            s.end('ok');
        });
        try {
            assert.throws(() => {
                var c = tls.connect({
                    host: '127.0.0.1',
                    port: server.address().port,
                    ca: ca.cert,
                    alpnProtocols: ['http/1.1'],
                });
                c.close();
            }, (err) => {
                assert.ok(err.message.indexOf('no application protocol') >= 0
                    || (err.code && String(err.code).indexOf('NO_APPLICATION_PROTOCOL') >= 0),
                'unexpected error: ' + err.message);
                return true;
            });
            assert.equal(handled, 0);
        } finally {
            server.stop();
        }
    });

    it('SNI selected context supplies its own ALPN list', () => {
        var mainCert = h.makeSelfSigned({ cn: 'main', dns: ['main.local'] });
        var server = h.tlsServer({
            key: mainCert.keyPem,
            cert: mainCert.cert,
            alpnProtocols: ['h2'],
            SNICallback: function (name, cb) {
                cb(null, tls.createSecureContext({
                    key: serverCert.keyPem,
                    cert: serverCert.chain,
                    alpnProtocols: ['http/1.1'],
                }, true));
            },
        }, function (s) {
            s.end('ok');
        });
        try {
            var c = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.cert,
                alpnProtocols: ['h2', 'http/1.1'],
            });
            // The SNI context only allows http/1.1; selecting h2 would prove
            // the old main context's ALPN callback was still in use.
            assert.equal(c.alpnProtocol, 'http/1.1');
            assert.equal(c.readAll().toString(), 'ok');
            c.close();
        } finally {
            server.stop();
        }
    });

    it('rejects invalid ALPN protocol lengths', () => {
        assert.throws(() => {
            tls.createSecureContext({ alpnProtocols: [''] });
        }, { code: 'ERR_OUT_OF_RANGE' });
        assert.throws(() => {
            tls.createSecureContext({ alpnProtocols: ['x'.repeat(256)] });
        }, { code: 'ERR_OUT_OF_RANGE' });
        assert.throws(() => {
            var many = [];
            for (var i = 0; i < 300; i++)
                many.push('x'.repeat(255));
            tls.createSecureContext({ alpnProtocols: many });
        }, { code: 'ERR_OUT_OF_RANGE' });
    });
});

describe('SecureContext option validation', () => {
    after(test_util.cleanup);

    it('rejects invalid protocol combinations and sessionTimeout', () => {
        assert.throws(() => {
            tls.createSecureContext({ secureProtocol: 'TLSv1.2_method', minVersion: 'TLSv1.2' });
        }, (err) => {
            assert.equal(err.code, 'ERR_TLS_INVALID_PROTOCOL');
            assert.ok(err.message.indexOf('TLSv1.2_method') >= 0);
            return true;
        });

        assert.throws(() => {
            tls.createSecureContext({ minVersion: 'TLSv1.3', maxVersion: 'TLSv1.2' });
        }, { code: 'ERR_TLS_INVALID_PROTOCOL' });

        assert.throws(() => {
            tls.createSecureContext({ maxVersion: 'TLSv1.1' });
        }, { code: 'ERR_TLS_INVALID_PROTOCOL' });

        assert.throws(() => {
            tls.createSecureContext({ secureProtocol: 'not-a-method' });
        }, { code: 'ERR_TLS_INVALID_PROTOCOL' });

        assert.throws(() => {
            tls.createSecureContext({ sessionTimeout: -1 });
        }, { code: 'ERR_INVALID_ARG_VALUE' });

        assert.throws(() => {
            tls.createSecureContext({ handshakeTimeout: -1 }, true);
        }, { code: 'ERR_INVALID_ARG_VALUE' });

        assert.equal(tls.createSecureContext({ sessionTimeout: 0 }).sessionTimeout, 0);
        assert.equal(tls.createSecureContext({ sessionTimeout: 123 }).sessionTimeout, 123);
    });

    it('validates ecdhCurve and SM2 interactions', () => {
        var good = tls.createSecureContext({ ecdhCurve: 'X25519:P-256' });
        assert.ok(good);

        assert.throws(() => {
            tls.createSecureContext({ ecdhCurve: 'not-a-curve' });
        }, { code: 'ERR_INVALID_ARG_VALUE' });

        // SM2 requires TLS 1.3 when a maximum version is given.
        var sm2Keys = crypto.generateKeyPair('sm2');
        var sm2CA = crypto.generateX509CertificateSync({
            subject: [{ name: 'CN', value: 'sm2 test' }],
            publicKey: sm2Keys.publicKey,
            serialNumber: 5000n,
            notBefore: new Date(Date.now() - 1000),
            notAfter: new Date(Date.now() + 86400000),
            signature: { digest: 'sm3', key: sm2Keys.privateKey },
        });
        assert.ok(sm2CA);

        assert.throws(() => {
            tls.createSecureContext({
                key: sm2Keys.privateKey,
                cert: sm2CA.toString(),
                maxVersion: 'TLSv1.2',
            }, true);
        }, { code: 'ERR_TLS_INVALID_PROTOCOL' });

        var merged = tls.createSecureContext({
            key: sm2Keys.privateKey,
            cert: sm2CA.toString(),
            ecdhCurve: 'X25519:P-256',
        }, true);
        assert.equal(merged.minVersion, 'TLSv1.3');
    });

    it('validates certificate and context inputs', () => {
        assert.throws(() => {
            new tls.TLSSocket({ key: 'not a key', cert: 'not a cert' });
        }, { code: 'ERR_TLS_INVALID_CERT' });

        assert.throws(() => {
            tls.createSecureContext({ cert: 'not-a-pem' });
        }, { code: 'ERR_TLS_INVALID_CERT' });

        assert.throws(() => {
            tls.createSecureContext({ key: 'not-a-pem' });
        }, { code: 'ERR_INVALID_ARG_VALUE' });

        var ctx = tls.createSecureContext();
        assert.ok(ctx);
        assert.throws(() => {
            tls.createServer({ key: 'not a key', cert: 'not a cert' }, function () { });
        }, { code: 'ERR_TLS_INVALID_CERT' });
    });
});
