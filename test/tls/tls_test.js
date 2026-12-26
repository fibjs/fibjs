var { describe, odescribe, it, after, afterEach } = require('node:test');
var assert = require('assert');

var test_util = require('../test_util');

var android = process.platform === 'android';

var tls = require("tls");
var crypto = require("crypto");
var fs = require('fs');
var io = require('io');
var path = require('path');
var net = require('net');
var coroutine = require('coroutine');
var signCertificate = require('../_helpers/certificate').signCertificate;

var base_port = coroutine.vmid * 10000;

describe('protocol and socket', () => {
    function test_tls(name, pk, pk1) {
        describe(name, () => {
            var ca = signCertificate(crypto.createCertificateRequest({
                key: pk.privateKey,
                subject: {
                    CN: "fibjs.org"
                }
            }), {
                key: pk.privateKey,
                ca: true,
                validFrom: new Date(new Date() - 1000),
                issuer: {
                    CN: "fibjs.org"
                }
            });

            var crt = signCertificate(crypto.createCertificateRequest({
                key: pk1.privateKey,
                subject: {
                    CN: "localhost"
                }
            }), {
                key: pk.privateKey,
                validFrom: new Date(new Date() - 1000),
                issuer: {
                    CN: "fibjs.org"
                }
            });

            var caPemBuffer = Buffer.from(ca.toString());
            var crtPemBuffer = Buffer.from(crt.toString());

            var resolve_cnt = 0;
            function sni_resolver(domain) {
                resolve_cnt++;

                if (domain === "no_cert")
                    return;

                var cert = signCertificate(crypto.createCertificateRequest({
                    key: pk.privateKey,
                    subject: {
                        CN: domain
                    }
                }), {
                    key: pk.privateKey,
                    validFrom: new Date(new Date() - 1000),
                    issuer: {
                        CN: "fibjs.org"
                    }
                });

                return tls.createSecureContext({
                    key: pk.privateKey,
                    cert: cert
                });
            }

            const ctx = tls.createSecureContext({
                ca: ca
            });

            const ctx_svr = tls.createSecureContext({
                key: pk1.privateKey,
                cert: crt
            }, true);

            after(test_util.cleanup);

            describe('createSecureContext', () => {
                it('default', () => {
                    var ctx = tls.createSecureContext();
                    assert.equal(ctx.sessionTimeout, 7200);
                    assert.equal(ctx.requestCert, true);
                    assert.equal(ctx.rejectUnverified, true);
                    assert.equal(ctx.rejectUnauthorized, true);
                    assert.equal(ctx.minVersion, 'TLSv1.2');
                    assert.isUndefined(ctx.maxVersion);
                    assert.isUndefined(ctx.key);

                    var ctx = tls.createSecureContext(true);
                    assert.equal(ctx.requestCert, false);
                    assert.equal(ctx.rejectUnauthorized, false);
                });

                it('constructor forms', () => {
                    const plain = new tls.SecureContext();
                    assert.equal(plain.sessionTimeout, 7200);
                    assert.equal(plain.requestCert, true);
                    assert.equal(plain.rejectUnauthorized, true);
                    assert.equal(plain.minVersion, 'TLSv1.2');
                    assert.ok(plain instanceof tls.SecureContext);

                    const server = new tls.SecureContext(true);
                    assert.equal(server.rejectUnauthorized, false);
                    assert.equal(server.requestCert, false);

                    const versioned = new tls.SecureContext({ minVersion: 'TLSv1.2' }, true);
                    assert.equal(versioned.minVersion, 'TLSv1.2');
                    assert.equal(versioned.rejectUnauthorized, false);

                    // a prepared context is reused as it is, like the factory
                    assert.strictEqual(new tls.SecureContext({ secureContext: plain }), plain);
                });

                it('version', () => {
                    var ctx = tls.createSecureContext({
                        minVersion: "TLSv1.2",
                        maxVersion: "TLSv1.3"
                    });

                    assert.equal(ctx.minVersion, "TLSv1.2");
                    assert.equal(ctx.maxVersion, "TLSv1.3");
                });

                it('cert/key', () => {
                    var ctx = tls.createSecureContext({
                        key: pk1.privateKey,
                        cert: crt
                    });

                    assert.ok(ctx.key.equals(pk1.privateKey));
                });

                it('cert/ca accept Buffer inputs', () => {
                    var ctx = tls.createSecureContext({
                        key: pk1.privateKey,
                        cert: crtPemBuffer,
                        ca: caPemBuffer
                    });

                    assert.ok(ctx.key.equals(pk1.privateKey));
                });

                it('cert accepts Buffer array chain', () => {
                    tls.createSecureContext({
                        key: pk1.privateKey,
                        cert: [crtPemBuffer, caPemBuffer],
                        ca: [caPemBuffer]
                    });
                });

                it('key/cert undefined — ignored, no error thrown', () => {
                    // {key: undefined} must be treated as absent (same as Node.js)
                    var ctx = tls.createSecureContext({
                        key: undefined,
                        cert: undefined,
                        ca: undefined
                    });
                    assert.isUndefined(ctx.key);
                });

                it('key/cert null — ignored, no error thrown', () => {
                    // {key: null} must also be treated as absent
                    var ctx = tls.createSecureContext({
                        key: null,
                        cert: null,
                        ca: null
                    });
                    assert.isUndefined(ctx.key);
                });

                it('invalid PEM material is rejected instead of crashing', () => {
                    // a bad cert used to reach a null X509 and segfault
                    assert.throws(() => tls.createSecureContext({ cert: 'not-a-pem' }),
                        (e) => e.number === 20011 && e.code === 'ERR_TLS_INVALID_CERT'
                            && /valid X509Certificate/.test(e.message));
                    assert.throws(() => tls.createSecureContext({ key: 'not-a-pem' }),
                        (e) => e.number === 20011 && e.code === 'ERR_INVALID_ARG_VALUE'
                            && /Private key not recognized/.test(e.message));
                    assert.throws(() => tls.createSecureContext({ ca: 'not-a-pem' }),
                        (e) => e.number === 20011 && e.code === 'ERR_TLS_INVALID_CERT');
                });

                it('invalid server material is rejected by createServer', () => {
                    const hdlr = (req) => req.response.write('ok');
                    assert.throws(() => tls.createServer({ cert: 'not-a-pem' }, hdlr),
                        (e) => e.number === 20011 && e.code === 'ERR_TLS_INVALID_CERT');
                });

                it('accepts an empty options object and a SecureContext', () => {
                    var byOptions = tls.createServer({}, (req) => req.response.write('ok'));
                    assert.equal(byOptions.constructor.name, 'TLSServer');
                    byOptions.stop();

                    var byContext = tls.createServer(
                        tls.createSecureContext({}), (req) => req.response.write('ok'));
                    assert.equal(byContext.constructor.name, 'TLSServer');
                    byContext.stop();
                });

                it('requestCert/rejectUnauthorized', () => {
                    var ctx = tls.createSecureContext({
                        requestCert: false,
                        rejectUnauthorized: false
                    });

                    assert.equal(ctx.requestCert, false);
                    assert.equal(ctx.rejectUnauthorized, false);

                    var ctx = tls.createSecureContext({
                        requestCert: false,
                        rejectUnauthorized: true
                    });

                    assert.equal(ctx.requestCert, false);
                    assert.equal(ctx.rejectUnauthorized, false);

                    var ctx = tls.createSecureContext({
                        requestCert: true,
                        rejectUnauthorized: false
                    });

                    assert.equal(ctx.requestCert, true);
                    assert.equal(ctx.rejectUnauthorized, false);

                    var ctx = tls.createSecureContext({
                        requestCert: true,
                        rejectUnauthorized: true
                    });

                    assert.equal(ctx.requestCert, true);
                    assert.equal(ctx.rejectUnauthorized, true);
                });

                it('rejectUnverified', () => {
                    var ctx = tls.createSecureContext({
                        rejectUnverified: false
                    });

                    assert.equal(ctx.rejectUnverified, false);
                });

                describe('SNIContext', () => {
                    it('set/get', () => {
                        var ctx = tls.createSecureContext(true);
                        ctx.setSNIContext("test", sni_resolver("test"));
                        ctx.setSNIContext("test1", sni_resolver("test1"));

                        assert.notEqual(ctx.getSNIContext("test"), undefined);
                        assert.notEqual(ctx.getSNIContext("test1"), undefined);
                    });

                    it('callback', () => {
                        var ctx = tls.createSecureContext({
                            "SNICallback": (domain, cb) => cb(null, sni_resolver(domain))
                        }, true);

                        assert.notEqual(ctx.getSNIContext("test", true), undefined);
                        assert.notEqual(ctx.getSNIContext("test1", true), undefined);

                        var n = resolve_cnt;
                        assert.notEqual(ctx.getSNIContext("test", true), undefined);
                        assert.equal(n, resolve_cnt);
                    });

                    it('delete', () => {
                        var ctx = tls.createSecureContext(true);
                        ctx.setSNIContext("test", sni_resolver("test"));
                        ctx.setSNIContext("test1", sni_resolver("test1"));

                        ctx.removeSNIContext("test");

                        assert.equal(ctx.getSNIContext("test"), undefined);
                        assert.notEqual(ctx.getSNIContext("test1"), undefined);
                    });

                    it('throw error in callback', () => {
                        var ctx = tls.createSecureContext({
                            "SNICallback": (domain, cb) => {
                                throw new Error("test");
                            }
                        }, true);

                        assert.throws(() => ctx.getSNIContext("test", true), /test/);
                    });

                    it('callback error', () => {
                        var ctx = tls.createSecureContext({
                            "SNICallback": (domain, cb) => {
                                cb(new Error("test"));
                            }
                        }, true);

                        assert.throws(() => ctx.getSNIContext("test", true), /test/);
                    });

                    it('return nothing in callback', () => {
                        var ctx = tls.createSecureContext({
                            "SNICallback": (domain, cb) => {
                                cb(null, undefined);
                            }
                        }, true);

                        assert.equal(ctx.getSNIContext("test", true), undefined);
                    });

                    it('deleted during resolve', () => {
                        var ctx = tls.createSecureContext({
                            "SNICallback": (domain, cb) => {
                                ctx.removeSNIContext(domain);
                                cb(null, sni_resolver(domain));
                            }
                        }, true);

                        assert.notEqual(ctx.getSNIContext("test", true), undefined);
                        assert.equal(ctx.getSNIContext("test"), undefined);
                    });

                    it('deleted during resolve return nothing', () => {
                        var ctx = tls.createSecureContext({
                            "SNICallback": (domain, cb) => {
                                ctx.removeSNIContext(domain);
                                cb(null, undefined);
                            }
                        }, true);

                        assert.equal(ctx.getSNIContext("test", true), undefined);
                        assert.equal(ctx.getSNIContext("test"), undefined);
                    });

                    it('size', () => {
                        var ctx = tls.createSecureContext({
                            "SNICacheSize": 2
                        }, true);
                        ctx.setSNIContext("test", sni_resolver("test"));
                        ctx.setSNIContext("test1", sni_resolver("test1"));
                        ctx.setSNIContext("test2", sni_resolver("test2"));

                        assert.equal(ctx.getSNIContext("test"), undefined);
                        assert.notEqual(ctx.getSNIContext("test1"), undefined);
                        assert.notEqual(ctx.getSNIContext("test2"), undefined);
                    });

                    it('SNICacheIdleTimeout', () => {
                        var ctx = tls.createSecureContext({
                            "SNICacheIdleTimeout": 1
                        }, true);
                        ctx.setSNIContext("test", sni_resolver("test"));

                        for (var i = 0; i < 10; i++) {
                            assert.notEqual(ctx.getSNIContext("test"), undefined);
                            coroutine.sleep(150);
                        }

                        assert.notEqual(ctx.getSNIContext("test"), undefined);
                    });

                    it('SNICacheTimeout', () => {
                        var ctx = tls.createSecureContext({
                            "SNICacheTimeout": 1
                        }, true);
                        ctx.setSNIContext("test", sni_resolver("test"));

                        for (var i = 0; i < 10; i++) {
                            ctx.getSNIContext("test");
                            coroutine.sleep(150);
                        }

                        assert.equal(ctx.getSNIContext("test"), undefined);
                    });

                    it('memory recycling', () => {
                        var ctx = tls.createSecureContext({
                            "SNICallback": (domain, cb) => cb(null, sni_resolver(domain)),
                            "SNICacheSize": 2
                        }, true);

                        ctx.getSNIContext("test", true);
                        ctx.getSNIContext("test1", true);

                        test_util.gc();
                        const cnt = test_util.countObject("SecureContext");

                        for (var i = 0; i < 10; i++)
                            ctx.getSNIContext("test" + i, true);

                        test_util.gc();
                        const cnt1 = test_util.countObject("SecureContext");
                        assert.equal(cnt, cnt1);
                    });
                });
            });

            it("echo server", () => {
                var svr = new net.TcpServer(9080 + base_port, (s) => {
                    var buf;

                    test_util.push(s);
                    var ss = new tls.TLSSocket(ctx_svr);

                    try {
                        ss.accept(s);

                        buf = ss.read();
                        if (buf.toString() === "double") {
                            ss.write("1234567890");
                            ss.write("1234567890");
                        } else if (buf.toString() === "double sleep") {
                            ss.write("1234567890");
                            coroutine.sleep(10);
                            ss.write("1234567890");
                        } else if (buf.toString() === "no_close") {
                            s.close();
                            return;
                        } else
                            ss.write(buf);

                        ss.close();
                    } catch (e) { }
                });
                svr.start();

                test_util.push(svr.socket);
            });

            it("peer issuerCertificate chain", () => {
                var chain_ctx = tls.createSecureContext({
                    key: pk1.privateKey,
                    cert: crt.toString() + ca.toString()
                }, true);

                var svr = new net.TcpServer(9081 + base_port, (s) => {
                    test_util.push(s);
                    var ss = new tls.TLSSocket(chain_ctx);
                    try {
                        ss.accept(s);
                        ss.write(ss.read());
                        ss.close();
                    } catch (e) { }
                });
                svr.start();
                test_util.push(svr.socket);

                var sock = new net.Socket();
                sock.connect(9081 + base_port, "127.0.0.1");
                test_util.push(sock);

                var ss = new tls.TLSSocket({ ca: ca });
                ss.connect(sock);

                var peer = ss.getPeerX509Certificate();
                assert.equal(peer.subject, crt.subject);
                assert.equal(peer.issuerCertificate.subject, ca.subject);
                assert.strictEqual(peer.issuerCertificate, peer.issuerCertificate);
                assert.equal(peer.issuerCertificate.issuerCertificate, undefined);

                ss.close();
            });

            describe('TLSSocket', () => {
                function connect() {
                    var s1 = new net.Socket();
                    s1.connect(9080 + base_port, "127.0.0.1");
                    test_util.push(s1);

                    var ss = new tls.TLSSocket(ctx);
                    ss.connect(s1);
                    return ss;
                }

                it("echo", () => {
                    for (var i = 0; i < 30; i++) {
                        var ss = connect();
                        ss.write("GET / HTTP/1.0");
                        assert.equal("GET / HTTP/1.0", ss.read());
                    }
                });

                it("async connect with events", () => {
                    var connectEvent = new coroutine.Event();
                    var connected = false;
                    var receivedData = null;

                    var s1 = new net.Socket();
                    s1.connect(9080 + base_port, "127.0.0.1");
                    test_util.push(s1);

                    var ss = new tls.TLSSocket(ctx);
                    ss.on('connect', function () {
                        connected = true;
                        this.write("GET / HTTP/1.0");
                    });
                    ss.on('data', function (data) {
                        receivedData = data.toString();
                        connectEvent.set();
                    });
                    ss.on('error', function (err) {
                        console.log('error:', err);
                        connectEvent.set();
                    });

                    ss.connect(s1);

                    connectEvent.wait();
                    assert.ok(connected);
                    assert.equal(receivedData, "GET / HTTP/1.0");
                    ss.close();
                    ss = null;
                });

                it("on data after connect success", () => {
                    var dataEvent = new coroutine.Event();
                    var receivedData = null;

                    var s1 = new net.Socket();
                    s1.connect(9080 + base_port, "127.0.0.1");
                    test_util.push(s1);

                    var ss = new tls.TLSSocket(ctx);
                    ss.connect(s1);

                    // Register on data after connect success
                    ss.on('data', function (data) {
                        receivedData = data.toString();
                        dataEvent.set();
                    });

                    ss.write("GET / HTTP/1.0");

                    dataEvent.wait();
                    assert.equal(receivedData, "GET / HTTP/1.0");
                    ss.close();
                    ss = null;
                });

                it("handshake failure keeps servername summary", () => {
                    // Plain TCP server answering with non-TLS garbage: the
                    // handshake must fail after a successfully established
                    // TCP connection, so only the TLS level can say why.
                    var raw = net.createServer(function (s) {
                        try {
                            s.write('not a tls server');
                            s.close();
                        } catch (e) { }
                    });
                    raw.listen(0, '127.0.0.1');

                    try {
                        var port = raw.address().port;

                        assert.throws(() => {
                            tls.connect(port, '127.0.0.1');
                        }, (err) => {
                            assert.ok(err instanceof Error);
                            assert.equal(err.args.servername, '127.0.0.1');
                            return true;
                        });
                    } finally {
                        raw.stop();
                    }
                });

                it("async handshake failure reports the sync error shape", (ctx, done) => {
                    // A handshake failure is a CALL_E_EXCEPTION whose description
                    // (name/message) lives in per-thread state. The 'error'
                    // event is emitted from the completing thread, so the
                    // description must travel with the payload; otherwise the
                    // event degenerates into "[0] Success".
                    var replySecond = new coroutine.Event();
                    var connections = 0;
                    var raw = net.createServer(function (s) {
                        connections++;
                        // The listener form returns the socket before the
                        // handshake fails; hold the second reply until its
                        // error listener has been attached (an error emitted
                        // with no listener is an unhandled error, same as
                        // Node).
                        if (connections > 1)
                            replySecond.wait();

                        try {
                            // Drain the ClientHello before closing: closing a
                            // socket with unread data in its receive queue
                            // makes Windows send RST (surfacing as ECONNRESET)
                            // instead of the FIN this TLS parse error needs to
                            // match the blocking form. The record length sits
                            // at bytes 3-4 of the 5-byte TLS record header.
                            var hdr = s.read(5);
                            if (hdr && hdr.length === 5) {
                                var len = (hdr[3] << 8) | hdr[4];
                                if (len > 0)
                                    s.read(len);
                            }
                            s.write('not a tls server');
                            s.close();
                        } catch (e) { }
                    });
                    raw.listen(0, '127.0.0.1');

                    var port = raw.address().port;
                    var syncErr = null;

                    try {
                        tls.connect(port, '127.0.0.1');
                    } catch (e) {
                        syncErr = e;
                    }

                    assert.ok(syncErr instanceof Error);
                    assert.notEqual(syncErr.number, 0);
                    assert.notEqual(syncErr.message, '[0] Success');

                    var ss = tls.connect({ host: '127.0.0.1', port: port }, function () {
                        raw.stop();
                        done(new Error('should not connect'));
                    });

                    ss.on('error', function (err) {
                        raw.stop();
                        done(() => {
                            assert.ok(err instanceof Error);
                            assert.notEqual(err.number, 0);
                            assert.equal(err.number, syncErr.number);
                            assert.equal(err.message, syncErr.message);
                            assert.equal(err.args.servername, '127.0.0.1');
                        });
                    });
                    replySecond.set();
                });

                it("async connect error when handshake fails", () => {
                    test_util.gc();
                    var tlsSocketCount = test_util.countObject('TLSSocket');
                    var errorEvent = new coroutine.Event();
                    var errorReceived = null;

                    // Create a raw TCP connection to a TLS server, then connect TLSSocket
                    // with wrong certificates - this will cause handshake failure
                    var s1 = new net.Socket();
                    s1.connect(9080 + base_port, "127.0.0.1");
                    test_util.push(s1);

                    // Create TLS socket with wrong context (no proper CA)
                    var wrongCtx = tls.createSecureContext({});
                    var ss = new tls.TLSSocket(wrongCtx);
                    ss.on('connect', function () {
                        errorEvent.set();
                    });
                    ss.on('data', function (data) {
                        errorEvent.set();
                    });
                    ss.on('error', function (err) {
                        errorReceived = err;
                        errorEvent.set();
                    });

                    ss.connect(s1);

                    errorEvent.wait();
                    assert.ok(errorReceived !== null);
                    assert.ok(errorReceived instanceof Error);
                    assert.isString(errorReceived.message);

                    // Close the underlying socket to trigger server side error
                    s1.close();

                    // Wait for server side to finish processing
                    coroutine.sleep(100);

                    // Verify TLSSocket is released after error
                    ss = null;
                    errorReceived = null;
                    test_util.gc();
                    assert.equal(tlsSocketCount, test_util.countObject('TLSSocket'));
                });

                it("no leak when on data but no connect", () => {
                    test_util.gc();
                    var tlsSocketCount = test_util.countObject('TLSSocket');

                    var ss = new tls.TLSSocket(ctx);
                    ss.on('data', function (data) { });

                    ss = null;
                    test_util.gc();
                    assert.equal(tlsSocketCount, test_util.countObject('TLSSocket'));
                });

                it("no leak when just create TLSSocket", () => {
                    test_util.gc();
                    var tlsSocketCount = test_util.countObject('TLSSocket');

                    var ss = new tls.TLSSocket(ctx);

                    ss = null;
                    test_util.gc();
                    assert.equal(tlsSocketCount, test_util.countObject('TLSSocket'));
                });

                it("read specific bytes", () => {
                    var ss = connect();
                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET /", ss.read(5));
                });

                it("read left bytes", () => {
                    var ss = connect();
                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET /", ss.read(5));
                    assert.equal(" HTTP/1.0", ss.read());
                });

                it("read specific bytes to end", () => {
                    var ss = connect();
                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read(100));
                });

                it("read multi package", () => {
                    var ss = connect();
                    ss.write("double");
                    assert.equal("123456789012345", ss.read(15));
                    assert.equal("67890", ss.read(15));

                    var ss = connect();
                    ss.write("double sleep");
                    assert.equal("123456789012345", ss.read(15));
                    assert.equal("67890", ss.read(15));
                });

                it("read specific bytes from end", () => {
                    var ss = connect();
                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read(14));
                    assert.equal(null, ss.read(100));
                });

                it("read specific bytes from nonclosed end", () => {
                    var ss = connect();
                    ss.write("no_close");
                    assert.throws(() => ss.read(100), { code: "ERR_SSL_UNEXPECTED_EOF" });
                });

                it("read from end", () => {
                    var ss = connect();
                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read(14));
                    assert.equal(null, ss.read());
                });

                it("read from nonclosed end", () => {
                    var ss = connect();
                    ss.write("no_close");
                    assert.throws(() => ss.read(), { code: "ERR_SSL_UNEXPECTED_EOF" });
                });

                it("write return value validation", () => {
                    var ss = connect();

                    // Test write return value with string (write now returns Boolean)
                    var testData = 'Hello TLS World!';
                    var bytesWritten = ss.write(testData);
                    assert.equal(bytesWritten, true);

                    // Test write return value with Buffer
                    var testBuffer = new Buffer('TLS Buffer Data');
                    bytesWritten = ss.write(testBuffer);
                    assert.equal(bytesWritten, true);

                    // Test write return value with empty string
                    bytesWritten = ss.write('');
                    assert.equal(bytesWritten, true);

                    // The echo server closes its side as soon as it has replied,
                    // so on a slow run the peer can already be gone by the time
                    // the socket is torn down; close() then reports the broken
                    // connection (EPIPE / ECONNRESET).  write() is buffered and
                    // reports success, which is what this case is about.
                    try {
                        ss.close();
                    } catch (e) { }
                });

                it("connect with connectListener", () => {
                    var connectEvent = new coroutine.Event();
                    var connected = false;
                    var connectError = null;

                    var s1 = new net.Socket();
                    s1.connect(9080 + base_port, "127.0.0.1");
                    test_util.push(s1);

                    var ss = new tls.TLSSocket(ctx);
                    ss.on('error', function (err) {
                        connectError = err;
                        connectEvent.set();
                    });
                    ss.connect(s1, function () {
                        connected = true;
                        connectEvent.set();
                    });

                    connectEvent.wait();
                    assert.ok(!connectError, connectError ? connectError.message : '');
                    assert.ok(connected);

                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                    ss.close();
                });

                it("connect with server_name and connectListener", () => {
                    var connectEvent = new coroutine.Event();
                    var connected = false;
                    var connectError = null;

                    var s1 = new net.Socket();
                    s1.connect(9080 + base_port, "127.0.0.1");
                    test_util.push(s1);

                    var ss = new tls.TLSSocket(ctx);
                    ss.on('error', function (err) {
                        connectError = err;
                        connectEvent.set();
                    });
                    ss.connect(s1, "localhost", function () {
                        connected = true;
                        connectEvent.set();
                    });

                    connectEvent.wait();
                    assert.ok(!connectError, connectError ? connectError.message : '');
                    assert.ok(connected);

                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                    ss.close();
                });

                // ...existing code...
            });

            describe('verification', () => {
                function connect() {
                    var s1 = new net.Socket();
                    s1.connect(9080 + base_port, "127.0.0.1");
                    test_util.push(s1);
                    return s1;
                }

                it('root ca', () => {
                    var ss = new tls.TLSSocket();
                    assert.throws(() => {
                        ss.connect(connect());
                    }, { code: 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY' });
                });

                it('custom ca', () => {
                    var ss = new tls.TLSSocket({
                        ca: ca
                    });
                    ss.connect(connect());
                });

                it('verify server name', () => {
                    var ss = new tls.TLSSocket({
                        ca: ca
                    });
                    ss.connect(connect(), "localhost");

                    var ss = new tls.TLSSocket({
                        ca: ca
                    });
                    assert.throws(() => {
                        ss.connect(connect(), "fibjs.org");
                    }, { code: 'HOSTNAME_MISMATCH' });
                });

                it('not request cert', () => {
                    var ss = new tls.TLSSocket({
                        requestCert: false
                    });
                    ss.connect(connect());
                    assert.equal(ss.getPeerX509Certificate().toString(), crt.toString());

                    var ss = new tls.TLSSocket({
                        ca: ca,
                        requestCert: false
                    });
                    ss.connect(connect(), "fibjs.org");
                    assert.equal(ss.getPeerX509Certificate().toString(), crt.toString());
                });

                it('not verify cert', () => {
                    var ss = new tls.TLSSocket({
                        rejectUnverified: false
                    });
                    ss.connect(connect());
                    assert.equal(ss.getPeerX509Certificate().toString(), crt.toString());

                    var ss = new tls.TLSSocket({
                        ca: ca,
                        rejectUnverified: false
                    });
                    ss.connect(connect(), "fibjs.org");
                    assert.equal(ss.getPeerX509Certificate().toString(), crt.toString());
                });
            });

            describe('tls.connect', { skip: android }, () => {
                it('with context', () => {
                    var ss = tls.connect(`ssl://localhost:${9080 + base_port}`, ctx);
                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                });

                it('with options', () => {
                    var ss = tls.connect(`ssl://localhost:${9080 + base_port}`, {
                        ca: ca
                    });
                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                });

                it('with context in options', () => {
                    var ss = tls.connect(`ssl://localhost:${9080 + base_port}`, {
                        secureContext: ctx
                    });
                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                });

                it('default context', () => {
                    assert.throws(() => {
                        tls.connect(`ssl://localhost:${9080 + base_port}`);
                    }, { code: 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY' });
                });

                it('with port, host, options', () => {
                    var ss = tls.connect(9080 + base_port, "localhost", {
                        secureContext: ctx
                    });
                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                });

                it('with options object containing port and host', () => {
                    var ss = tls.connect({
                        port: 9080 + base_port,
                        host: "localhost",
                        secureContext: ctx
                    });
                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                });

                it('convenience form delivers data in flowing mode', () => {
                    var ss = tls.connect(9080 + base_port, "localhost", {
                        secureContext: ctx
                    });
                    test_util.push(ss);

                    var data = null;
                    ss.on('data', (d) => { data = d.toString(); });
                    ss.write("GET / HTTP/1.0");

                    assert.ok(test_util.waitUntil(() => data !== null, 3000),
                        "the flowing 'data' mode must start on a convenience connect");
                    assert.equal(data, "GET / HTTP/1.0");
                    ss.close();
                });

                it('setTimeout/setNoDelay/setKeepAlive chain on the transport', () => {
                    var ss = tls.connect(9080 + base_port, "localhost", {
                        secureContext: ctx
                    });

                    assert.strictEqual(ss.setNoDelay(true), ss);
                    assert.strictEqual(ss.setKeepAlive(true), ss);
                    assert.strictEqual(ss.setTimeout(0), ss);
                    assert.equal(ss.timeout, 0);

                    // the property form forwards to the transport as well
                    ss.timeout = 250;
                    assert.equal(ss.timeout, 250);
                    assert.equal(ss.stream.timeout, 250);

                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                    ss.close();
                });

                it('a timeout set before connect is copied to the transport', () => {
                    var s1 = new net.Socket();
                    s1.connect(9080 + base_port, "localhost");

                    var ss = new tls.TLSSocket(ctx);
                    ss.timeout = 500;
                    ss.connect(s1);

                    assert.equal(ss.timeout, 500);
                    assert.equal(ss.stream.timeout, 500,
                        "the pre-connect timeout must reach the transport socket");

                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                    ss.close();
                });

                it('with url and connectListener', () => {
                    var connectEvent = new coroutine.Event();
                    var connected = false;
                    var connectError = null;

                    var ss = tls.connect(`ssl://localhost:${9080 + base_port}`, ctx, function () {
                        connected = true;
                        connectEvent.set();
                    });
                    ss.on('error', function (err) {
                        connectError = err;
                        connectEvent.set();
                    });

                    connectEvent.wait();
                    assert.ok(!connectError, connectError ? connectError.message : '');
                    assert.ok(connected);

                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                    ss.close();
                });

                it('with url, timeout and connectListener', () => {
                    var connectEvent = new coroutine.Event();
                    var connected = false;
                    var connectError = null;

                    var ss = tls.connect(`ssl://localhost:${9080 + base_port}`, ctx, 0, function () {
                        connected = true;
                        connectEvent.set();
                    });
                    ss.on('error', function (err) {
                        connectError = err;
                        connectEvent.set();
                    });

                    connectEvent.wait();
                    assert.ok(!connectError, connectError ? connectError.message : '');
                    assert.ok(connected);

                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                    ss.close();
                });

                it('with url, options and connectListener', () => {
                    var connectEvent = new coroutine.Event();
                    var connected = false;
                    var connectError = null;

                    var ss = tls.connect(`ssl://localhost:${9080 + base_port}`, {
                        ca: ca
                    }, function () {
                        connected = true;
                        connectEvent.set();
                    });
                    ss.on('error', function (err) {
                        connectError = err;
                        connectEvent.set();
                    });

                    connectEvent.wait();
                    assert.ok(!connectError, connectError ? connectError.message : '');
                    assert.ok(connected);

                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                    ss.close();
                });

                it('with port, host, options and connectListener', () => {
                    var connectEvent = new coroutine.Event();
                    var connected = false;
                    var connectError = null;

                    var ss = tls.connect(9080 + base_port, "localhost", {
                        secureContext: ctx
                    }, function () {
                        connected = true;
                        connectEvent.set();
                    });
                    ss.on('error', function (err) {
                        connectError = err;
                        connectEvent.set();
                    });

                    connectEvent.wait();
                    assert.ok(!connectError, connectError ? connectError.message : '');
                    assert.ok(connected);

                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                    ss.close();
                });

                it('with port, options and connectListener', () => {
                    var connectEvent = new coroutine.Event();
                    var connected = false;
                    var connectError = null;

                    var ss = tls.connect(9080 + base_port, {
                        host: "localhost",
                        secureContext: ctx
                    }, function () {
                        connected = true;
                        connectEvent.set();
                    });
                    ss.on('error', function (err) {
                        connectError = err;
                        connectEvent.set();
                    });

                    connectEvent.wait();
                    assert.ok(!connectError, connectError ? connectError.message : '');
                    assert.ok(connected);

                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                    ss.close();
                });

                it('with options and connectListener', () => {
                    var connectEvent = new coroutine.Event();
                    var connected = false;
                    var connectError = null;

                    var ss = tls.connect({
                        port: 9080 + base_port,
                        host: "localhost",
                        secureContext: ctx
                    }, function () {
                        connected = true;
                        connectEvent.set();
                    });
                    ss.on('error', function (err) {
                        connectError = err;
                        connectEvent.set();
                    });

                    connectEvent.wait();
                    assert.ok(!connectError, connectError ? connectError.message : '');
                    assert.ok(connected);

                    ss.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", ss.read());
                    ss.close();
                });
            });

            it("copyTo", () => {
                var str = "012345678901234567890123456789";

                for (var i = 0; i < 10; i++)
                    str = str + str;

                var svr = new net.TcpServer(9082 + base_port, (s) => {
                    var ss = new tls.TLSSocket(ctx_svr);
                    ss.accept(s);

                    var strm = new io.MemoryStream();
                    strm.write(str);
                    strm.seek(0, io.SEEK_SET);
                    assert.equal(strm.copyTo(ss), str.length);

                    ss.close();
                    s.close();
                });
                test_util.push(svr.socket);
                svr.start();

                function t_conn() {
                    var c1 = new net.Socket();
                    c1.connect(9082 + base_port, "127.0.0.1");

                    var ss = new tls.TLSSocket(ctx);
                    ss.connect(c1);

                    var strm = new io.MemoryStream();
                    assert.equal(ss.copyTo(strm), str.length);

                    ss.close();
                    c1.close();

                    strm.seek(0, io.SEEK_SET);
                    assert.equal(str, strm.readAll().toString());
                }

                for (var i = 0; i < 5; i++) {
                    str = str + str;
                    t_conn();
                }

                str = undefined;
            });

            it("Handler", () => {
                var svr = new net.TcpServer(9083 + base_port, new tls.Handler(ctx_svr, (s) => {
                    var buf;

                    while (buf = s.read())
                        s.write(buf);
                }));
                test_util.push(svr.socket);
                svr.start();

                for (var i = 0; i < 10; i++) {
                    var s1 = new net.Socket();
                    s1.connect(9083 + base_port, "127.0.0.1");

                    var cs = new tls.TLSSocket(ctx);
                    cs.connect(s1);

                    cs.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", cs.read());

                    cs.close();
                    s1.close();
                }
            });

            it("Server", () => {
                var svr = new tls.Server(ctx_svr, 9084 + base_port, (s) => {
                    var buf;

                    while (buf = s.read())
                        s.write(buf);
                });
                test_util.push(svr.socket);
                svr.start();

                for (var i = 0; i < 10; i++) {
                    var s1 = new net.Socket();
                    s1.connect(9084 + base_port, "127.0.0.1");

                    var cs = new tls.TLSSocket(ctx);
                    cs.connect(s1);

                    cs.write("GET / HTTP/1.0");
                    assert.equal("GET / HTTP/1.0", cs.read());

                    cs.close();
                    s1.close();
                }
            });

            // A TLSSocket takes a keepalive with ref() and gives it back on
            // close(); the close path tears down the TLS state machine, which
            // must not leave the JS keepalive behind.
            it("ref() takes a keepalive and close() releases it", () => {
                var liveStreams = () => process.getActiveResourcesInfo()
                    .filter((name) => name === 'TLSSocket').length;
                var before = liveStreams();

                var cs = new tls.TLSSocket(ctx_svr);
                assert.strictEqual(cs.ref(), cs);
                assert.equal(liveStreams(), before + 1);

                cs.close();
                assert.equal(liveStreams(), before);

                cs.close();
                cs.ref();
                assert.equal(liveStreams(), before);
            });

            const ctx_sni = tls.createSecureContext({
                key: pk1.privateKey,
                cert: crt,
                SNICallback: (domain, cb) => cb(null, sni_resolver(domain))
            }, true);

            it("SNI Server", () => {
                var svr = new tls.Server(ctx_sni, 9086 + base_port, (s) => {
                    var buf;

                    while (buf = s.read())
                        s.write(buf);
                });
                test_util.push(svr.socket);
                svr.start();

                var s1 = new net.Socket();
                s1.connect(9086 + base_port, "127.0.0.1");

                var cs = new tls.TLSSocket(ctx);
                cs.connect(s1, "test1");

                var cert = cs.getPeerX509Certificate();
                assert.equal(cert.subject, 'CN=test1');

                cs.close();

                var s2 = new net.Socket();
                s2.connect(9086 + base_port, "127.0.0.1");
                var cs1 = new tls.TLSSocket(ctx);

                assert.throws(() => {
                    cs1.connect(s2, "no_cert");
                }, { code: 'HOSTNAME_MISMATCH' });

                cs1.close();
            });

            // TLSServer inherits TcpServer which inherits EventEmitter
            describe("TLSServer EventEmitter events", () => {
                var svr;

                afterEach(() => {
                    if (svr) {
                        svr.stop();
                        svr = null;
                    }
                });

                it("emits 'listening' after start()", () => {
                    var fired = false;
                    svr = new tls.Server(ctx_svr, 9088 + base_port, (s) => { s.close(); });
                    svr.on('listening', () => { fired = true; });
                    svr.start();
                    test_util.push(svr.socket);
                    test_util.waitUntil(() => fired);
                    assert.strictEqual(fired, true);
                });

                it("emits 'connection' when a client connects", () => {
                    var conns = 0;
                    // the client below aborts right after the handshake, so the
                    // accepted socket can already be gone when it is closed
                    svr = new tls.Server(ctx_svr, 9089 + base_port, (s) => {
                        try { s.close(); } catch (e) { }
                    });
                    svr.on('connection', () => { conns++; });
                    svr.start();
                    test_util.push(svr.socket);

                    var s1 = new net.Socket();
                    s1.connect(9089 + base_port, '127.0.0.1');
                    var cs = new tls.TLSSocket(ctx);
                    try { cs.connect(s1); } catch (e) { }
                    cs.close();
                    s1.close();

                    for (var i = 0; i < 10 && conns < 1; i++)
                        test_util.waitUntil(() => conns >= 1);
                    assert.ok(conns >= 1);
                });

                it("emits 'close' after stop()", () => {
                    var closed = false;
                    svr = new tls.Server(ctx_svr, 9090 + base_port, (s) => { s.close(); });
                    svr.on('close', () => { closed = true; });
                    svr.start();
                    test_util.push(svr.socket);
                    svr.stop();
                    test_util.waitUntil(() => closed);
                    svr = null;
                    assert.strictEqual(closed, true);
                });

                it("onlistening shorthand works", () => {
                    var fired = false;
                    svr = new tls.Server(ctx_svr, 9091 + base_port, (s) => { s.close(); });
                    svr.onlistening = () => { fired = true; };
                    svr.start();
                    test_util.push(svr.socket);
                    test_util.waitUntil(() => fired);
                    assert.strictEqual(fired, true);
                });
            });

            // TLSServer listen() mode — no-port constructor + listen()
            describe("TLSServer listen() mode", () => {
                var svr;

                afterEach(() => {
                    if (svr) {
                        svr.stop();
                        svr = null;
                    }
                });

                it("listen(port) binds and accepts TLS connections", () => {
                    var p = 9092 + base_port;
                    // the client below aborts right after the handshake, so the
                    // accepted socket can already be gone when it is closed
                    svr = new tls.Server(ctx_svr, (s) => {
                        try { s.close(); } catch (e) { }
                    });
                    svr.listen(p);
                    test_util.push(svr.socket);

                    var s1 = new net.Socket();
                    s1.connect(p, '127.0.0.1');
                    var cs = new tls.TLSSocket(ctx);
                    try { cs.connect(s1); } catch (e) { }
                    cs.close();
                    s1.close();
                });

                it("listen() emits 'listening' event", () => {
                    var fired = false;
                    svr = new tls.Server(ctx_svr, (s) => { s.close(); });
                    svr.on('listening', () => { fired = true; });
                    svr.listen(9093 + base_port);
                    test_util.push(svr.socket);
                    test_util.waitUntil(() => fired);
                    assert.strictEqual(fired, true);
                });

                it("double listen() throws", () => {
                    svr = new tls.Server(ctx_svr, (s) => { s.close(); });
                    svr.listen(9094 + base_port);
                    test_util.push(svr.socket);
                    assert.throws(() => { svr.listen(9095 + base_port); }, { code: 'ERR_SERVER_ALREADY_LISTEN' });
                });
            });

            describe("createServer", () => {
                var svr;

                afterEach(() => {
                    if (svr) {
                        svr.stop();
                        svr = null;
                    }
                });

                it("tls.createServer(options, handler) returns TLSServer", () => {
                    svr = tls.createServer({ key: pk1.privateKey, cert: crt }, (s) => {
                        var buf = s.read();
                        s.write(buf);
                        s.close();
                    });
                    svr.listen(9096 + base_port);
                    test_util.push(svr.socket);

                    var ss = tls.connect('ssl://localhost:' + (9096 + base_port), ctx);
                    ss.write('tls-cs');
                    assert.equal(ss.read().toString(), 'tls-cs');
                    ss.close();
                });

                it("tls.createServer(context, handler) returns TLSServer", () => {
                    svr = tls.createServer(ctx_svr, (s) => {
                        var buf = s.read();
                        s.write(buf);
                        s.close();
                    });
                    svr.listen(9097 + base_port);
                    test_util.push(svr.socket);

                    var ss = tls.connect('ssl://localhost:' + (9097 + base_port), ctx);
                    ss.write('tls-ctx');
                    assert.equal(ss.read().toString(), 'tls-ctx');
                    ss.close();
                });
            });

            describe("TLSServer Object options without port", () => {
                var svr;

                afterEach(() => {
                    if (svr) {
                        svr.stop();
                        svr = null;
                    }
                });

                it("new TLSServer({key, cert}, handler) defers — requires listen()", () => {
                    svr = new tls.Server({ key: pk1.privateKey, cert: crt }, (s) => {
                        var buf = s.read();
                        s.write(buf);
                        s.close();
                    });
                    svr.listen(9098 + base_port);
                    test_util.push(svr.socket);

                    var ss = tls.connect('ssl://localhost:' + (9098 + base_port), ctx);
                    ss.write('tls-deferred');
                    assert.equal(ss.read().toString(), 'tls-deferred');
                    ss.close();
                });

                it("new TLSServer({key, cert, port}, handler) binds immediately", () => {
                    svr = new tls.Server({ key: pk1.privateKey, cert: crt, port: 9099 + base_port }, (s) => {
                        var buf = s.read();
                        s.write(buf);
                        s.close();
                    });
                    svr.start();
                    test_util.push(svr.socket);

                    var ss = tls.connect('ssl://localhost:' + (9099 + base_port), ctx);
                    ss.write('tls-immediate');
                    assert.equal(ss.read().toString(), 'tls-immediate');
                    ss.close();
                });
            });

            describe('stream close event', () => {
                it("EOF autoDestroy triggers close", () => {
                    var svr = new net.TcpServer(0, (s) => {
                        var ss = new tls.TLSSocket(ctx_svr);
                        try {
                            ss.accept(s);
                            ss.write('hi');
                            ss.close();
                        } catch (e) { }
                        s.close();
                    });
                    svr.start();
                    var port = svr.socket.localPort;
                    test_util.push(svr.socket);

                    var s1 = new net.Socket();
                    s1.connect(port, '127.0.0.1');
                    var ss = new tls.TLSSocket(ctx);
                    ss.connect(s1);

                    var events = [];
                    var done = new coroutine.Event();
                    ss.on('data', () => { events.push('data'); });
                    ss.on('end', () => { events.push('end'); });
                    ss.on('close', () => { events.push('close'); done.set(); });
                    ss.resume();
                    done.wait();
                    assert.ok(events.indexOf('end') >= 0);
                    assert.ok(events.indexOf('close') >= 0);
                    assert.ok(events.indexOf('end') < events.indexOf('close'));
                    svr.stop();
                });

                it("end() sends close_notify and the peer sees EOF", () => {
                    var peerEof = false;
                    var svr = new net.TcpServer(0, (s) => {
                        var ss = new tls.TLSSocket(ctx_svr);
                        try {
                            ss.accept(s);
                            while (ss.read())
                                ;
                            peerEof = true;
                        } catch (e) { }
                        ss.close();
                        s.close();
                    });
                    svr.start();
                    var port = svr.socket.localPort;
                    test_util.push(svr.socket);

                    var s1 = new net.Socket();
                    s1.connect(port, '127.0.0.1');
                    var ss = new tls.TLSSocket(ctx);
                    ss.connect(s1);
                    test_util.push(ss);

                    var events = [];
                    ss.on('data', () => { events.push('data'); });
                    ss.on('end', () => { events.push('end'); });
                    ss.on('finish', () => { events.push('finish'); });
                    ss.on('close', () => { events.push('close'); });
                    ss.resume();
                    ss.end();

                    assert.ok(test_util.waitUntil(() => peerEof, 3000),
                        "the peer must see the TLS EOF from end()");
                    assert.ok(test_util.waitUntil(() => events.indexOf('close') >= 0, 3000));
                    assert.ok(events.indexOf('finish') >= 0);
                    assert.ok(events.indexOf('finish') < events.indexOf('close'));
                    svr.stop();
                });

                it("end() twice emits finish once and end() after close is a no-op", () => {
                    var svr = new net.TcpServer(0, (s) => {
                        var ss = new tls.TLSSocket(ctx_svr);
                        try {
                            ss.accept(s);
                            while (ss.read())
                                ;
                        } catch (e) { }
                        try { ss.close(); } catch (e) { }
                        try { s.close(); } catch (e) { }
                    });
                    svr.start();
                    var port = svr.socket.localPort;
                    test_util.push(svr.socket);

                    var s1 = new net.Socket();
                    s1.connect(port, '127.0.0.1');
                    var ss = new tls.TLSSocket(ctx);
                    ss.connect(s1);
                    test_util.push(ss);

                    var events = [];
                    ss.on('data', () => { });
                    ss.on('finish', () => { events.push('finish'); });
                    ss.on('close', () => { events.push('close'); });

                    ss.end();
                    ss.end();

                    assert.ok(test_util.waitUntil(() => events.indexOf('close') >= 0, 3000));
                    coroutine.sleep(10);
                    assert.equal(events.filter((e) => e === 'finish').length, 1);
                    assert.equal(events.filter((e) => e === 'close').length, 1);

                    // the session is closed: a later end() must not throw
                    ss.end();
                    ss.end(new Buffer('late'));
                    svr.stop();
                });

                it("destroy() triggers close", () => {
                    var release = new coroutine.Event();
                    var svr = new net.TcpServer(0, (s) => {
                        var ss = new tls.TLSSocket(ctx_svr);
                        try {
                            ss.accept(s);
                            ss.write('hi');
                            // Hold the server side open until the client's
                            // destroy has delivered its close.
                            release.wait();
                            ss.close();
                        } catch (e) { }
                        s.close();
                    });
                    svr.start();
                    var port = svr.socket.localPort;
                    test_util.push(svr.socket);

                    var s1 = new net.Socket();
                    s1.connect(port, '127.0.0.1');
                    var ss = new tls.TLSSocket(ctx);
                    ss.connect(s1);

                    var done = new coroutine.Event();
                    var closed = false;
                    ss.on('close', () => { closed = true; done.set(); });
                    ss.destroy();
                    done.wait();
                    release.set();
                    assert.strictEqual(closed, true);
                    svr.stop();
                });

                it("destroy(err) emits error then close", () => {
                    var release = new coroutine.Event();
                    var svr = new net.TcpServer(0, (s) => {
                        var ss = new tls.TLSSocket(ctx_svr);
                        try {
                            ss.accept(s);
                            ss.write('hi');
                            // Hold the server side open until the client's
                            // destroy has delivered error then close.
                            release.wait();
                            ss.close();
                        } catch (e) { }
                        s.close();
                    });
                    svr.start();
                    var port = svr.socket.localPort;
                    test_util.push(svr.socket);

                    var s1 = new net.Socket();
                    s1.connect(port, '127.0.0.1');
                    var ss = new tls.TLSSocket(ctx);
                    ss.connect(s1);

                    var events = [];
                    var done = new coroutine.Event();
                    ss.on('error', () => { events.push('error'); });
                    ss.on('close', () => { events.push('close'); done.set(); });
                    ss.destroy(new Error('test'));
                    done.wait();
                    release.set();
                    assert.deepStrictEqual(events, ['error', 'close']);
                    svr.stop();
                });
            });

            describe('connect event delivery', () => {
                // The suite does not import `before`: build a fresh server per
                // case, and let test_util cleanup close it.
                function listen() {
                    var svr = new net.TcpServer(0, (s) => {
                        var ss = new tls.TLSSocket(ctx_svr);
                        try {
                            ss.accept(s);
                            while (ss.read())
                                ;
                        } catch (e) { }
                        try { ss.close(); } catch (e) { }
                        try { s.close(); } catch (e) { }
                    });
                    svr.start();
                    test_util.push(svr.socket);
                    return svr;
                }

                it("a blocking connect delivers 'connect' to a listener attached afterwards", () => {
                    var svr = listen();

                    var ss = tls.connect(svr.socket.localPort, 'localhost', {
                        secureContext: ctx
                    });
                    test_util.push(ss);

                    var count = 0;
                    ss.on('connect', () => { count++; });

                    assert.ok(test_util.waitUntil(() => count === 1, 3000),
                        "connect must be delivered for a listener attached after the blocking connect returned");
                    coroutine.sleep(10);
                    assert.equal(count, 1);
                    ss.close();
                    svr.stop();
                });

                it("the listener form fires each listener exactly once", () => {
                    var svr = listen();

                    var first = 0;
                    var second = 0;

                    var ss = tls.connect(svr.socket.localPort, 'localhost', {
                        secureContext: ctx
                    }, () => { first++; });
                    test_util.push(ss);

                    ss.on('connect', () => { second++; });

                    assert.ok(test_util.waitUntil(() => first === 1 && second === 1, 3000));
                    coroutine.sleep(10);
                    assert.equal(first, 1);
                    assert.equal(second, 1);
                    ss.close();
                    svr.stop();
                });

                it("a connect listener added after a data listener still receives 'connect'", () => {
                    var svr = listen();

                    var ss = tls.connect(svr.socket.localPort, 'localhost', {
                        secureContext: ctx
                    });
                    test_util.push(ss);

                    // the reader starts first; the connect listener comes later
                    ss.on('data', () => { });

                    var count = 0;
                    ss.on('connect', () => { count++; });

                    assert.ok(test_util.waitUntil(() => count === 1, 3000));
                    coroutine.sleep(10);
                    assert.equal(count, 1);
                    ss.close();
                    svr.stop();
                });

                it("a closed TLSSocket delivers no late 'connect'", () => {
                    var svr = listen();

                    var ss = tls.connect(svr.socket.localPort, 'localhost', {
                        secureContext: ctx
                    });
                    ss.close();

                    var count = 0;
                    ss.on('connect', () => { count++; });

                    coroutine.sleep(50);
                    assert.equal(count, 0);
                    svr.stop();
                });

                it("a failed handshake emits no 'connect'", () => {
                    // a plain TCP server answering with non-TLS garbage
                    var raw = net.createServer(function (c) {
                        try {
                            c.write('not a tls server');
                            c.close();
                        } catch (e) { }
                    });
                    raw.listen(0, '127.0.0.1');

                    try {
                        var s1 = new net.Socket();
                        s1.connect(raw.address().port, '127.0.0.1');

                        var ss = new tls.TLSSocket(ctx);
                        assert.throws(() => ss.connect(s1));

                        var count = 0;
                        ss.on('connect', () => { count++; });

                        coroutine.sleep(50);
                        assert.equal(count, 0);

                        try { ss.close(); } catch (e) { }
                        try { s1.close(); } catch (e) { }
                    } finally {
                        raw.stop();
                    }
                });

                it("a failed handshake closes the stream", () => {
                    // a plain TCP server answering with non-TLS garbage
                    var raw = net.createServer(function (c) {
                        try {
                            c.write('not a tls server');
                            c.close();
                        } catch (e) { }
                    });
                    raw.listen(0, '127.0.0.1');

                    try {
                        var s1 = new net.Socket();
                        s1.connect(raw.address().port, '127.0.0.1');

                        var ss = new tls.TLSSocket(ctx);

                        var events = [];
                        var settled = false;
                        ss.on('data', () => { });
                        ss.on('error', () => { events.push('error'); });
                        ss.on('close', (hadError) => {
                            events.push('close:' + hadError);
                            settled = true;
                        });

                        // the blocking form reports the failure through the
                        // exception; the stream must still finish
                        assert.throws(() => ss.connect(s1));

                        assert.ok(test_util.waitUntil(() => settled, 3000),
                            'a failed handshake must close the stream');
                        coroutine.sleep(10);
                        assert.deepStrictEqual(events, ['close:true']);

                        try { ss.close(); } catch (e) { }
                        try { s1.close(); } catch (e) { }
                    } finally {
                        raw.stop();
                    }
                });

                it("a failed handshake with no reader still closes", () => {                    var raw = net.createServer(function (c) {
                        try {
                            c.write('not a tls server');
                            c.close();
                        } catch (e) { }
                    });
                    raw.listen(0, '127.0.0.1');

                    try {
                        var s1 = new net.Socket();
                        s1.connect(raw.address().port, '127.0.0.1');

                        var ss = new tls.TLSSocket(ctx);

                        var events = [];
                        var settled = false;
                        // no 'data' listener: there is no reader, so the stream
                        // can only be finished by the connect failure itself
                        ss.on('error', () => { events.push('error'); });
                        ss.on('close', (hadError) => {
                            events.push('close:' + hadError);
                            settled = true;
                        });

                        assert.throws(() => ss.connect(s1));

                        assert.ok(test_util.waitUntil(() => settled, 3000),
                            'a failure with no reader must still close the stream');
                        coroutine.sleep(10);
                        assert.deepStrictEqual(events, ['close:true']);

                        try { ss.close(); } catch (e) { }
                        try { s1.close(); } catch (e) { }
                    } finally {
                        raw.stop();
                    }
                });

                it("an async connect delivers a handshake failure to a late listener", () => {
                    // a plain TCP server answering with non-TLS garbage
                    var raw = net.createServer(function (c) {
                        try {
                            c.write('not a tls server');
                            c.close();
                        } catch (e) { }
                    });
                    raw.listen(0, '127.0.0.1');

                    try {
                        var events = [];
                        var settled = false;

                        // The listener form hands the socket back before the
                        // handshake runs, so a listener attached right after the
                        // call still receives the failure. A kqueue transport
                        // otherwise finishes the handshake inside the call, and
                        // the emit finds no listener (unhandled exception).
                        var ss = tls.connect(raw.address().port, '127.0.0.1', {
                            secureContext: ctx
                        }, function () { });
                        test_util.push(ss);

                        ss.on('error', () => { events.push('error'); });
                        ss.on('close', (hadError) => {
                            events.push('close:' + hadError);
                            settled = true;
                        });

                        assert.ok(test_util.waitUntil(() => settled, 3000),
                            'a late listener must still receive the handshake failure');
                        coroutine.sleep(10);
                        assert.deepStrictEqual(events, ['error', 'close:true']);

                        try { ss.close(); } catch (e) { }
                    } finally {
                        raw.stop();
                    }
                });
            });

            describe('stream concurrency', () => {
                // The half-close runs on the machine thread (SSL_shutdown under
                // m_write_lock, then the transport FIN) while the reader's
                // SSL_read runs on the pool thread: these cases exercise the
                // flags both of them write.
                function listenClose() {
                    var svr = new net.TcpServer(0, (s) => {
                        var ss = new tls.TLSSocket(ctx_svr);
                        try {
                            ss.accept(s);
                        } catch (e) { }
                        try { ss.close(); } catch (e) { }
                        try { s.close(); } catch (e) { }
                    });
                    svr.start();
                    test_util.push(svr.socket);
                    return svr;
                }

                it("end(data) after the peer's close_notify writes nothing", () => {
                    var svr = listenClose();

                    var ss = tls.connect(svr.socket.localPort, 'localhost', {
                        secureContext: ctx
                    });
                    test_util.push(ss);

                    var events = [];
                    var ended = false;
                    var closed = false;
                    ss.on('data', () => { });
                    ss.on('end', () => { ended = true; });
                    ss.on('finish', () => { events.push('finish'); });
                    ss.on('close', () => { events.push('close'); closed = true; });
                    ss.on('error', (e) => { events.push('error:' + e.code); });

                    assert.ok(test_util.waitUntil(() => ended, 5000),
                        "the peer's close_notify must end the read side");

                    // the EOF already finished the write side: this payload must
                    // not be written into the shut down session
                    ss.end(new Buffer('late'));

                    assert.ok(test_util.waitUntil(() => closed, 5000));
                    coroutine.sleep(20);

                    assert.equal(events.filter((e) => e === 'finish').length, 1,
                        'finish must stay one-shot: ' + JSON.stringify(events));
                    assert.equal(events.filter((e) => e === 'close').length, 1,
                        'close must be delivered once: ' + JSON.stringify(events));
                    assert.equal(events.filter((e) => e.indexOf('error') === 0).length, 0,
                        'end() must not touch a shut down session: ' + JSON.stringify(events));

                    svr.stop();
                });

                it("end() and close() from two fibers settle once", () => {
                    var svr = new net.TcpServer(0, (s) => {
                        var ss = new tls.TLSSocket(ctx_svr);
                        try {
                            ss.accept(s);
                            while (ss.read())
                                ;
                        } catch (e) { }
                        try { ss.close(); } catch (e) { }
                        try { s.close(); } catch (e) { }
                    });
                    svr.start();
                    test_util.push(svr.socket);

                    for (var i = 0; i < 10; i++) {
                        var ss = tls.connect(svr.socket.localPort, 'localhost', {
                            secureContext: ctx
                        });
                        test_util.push(ss);

                        var finish = 0;
                        var close = 0;
                        var settled = false;
                        ss.on('data', () => { });
                        // the close may cancel the pending read: an error settles
                        // the call just like close does
                        ss.on('error', () => { settled = true; });
                        ss.on('finish', () => { finish++; });
                        ss.on('close', () => { close++; settled = true; });

                        coroutine.start(() => {
                            try { ss.close(); } catch (e) { }
                        });
                        try { ss.end(); } catch (e) { }

                        assert.ok(test_util.waitUntil(() => settled, 5000),
                            'round ' + i + ': end()/close() never settled');

                        coroutine.sleep(5);
                        assert.equal(finish <= 1, true, 'round ' + i + ': finish must stay one-shot');
                        assert.equal(close <= 1, true, 'round ' + i + ': close must be delivered at most once');
                    }

                    svr.stop();
                });
            });

            if (name === 'sm2') {
                describe('rfc 8998', () => {
                    it("negotiates TLS 1.3", () => {
                        var svr = tls.createServer(ctx_svr, (s) => {
                            s.write('sm2-ok');
                            s.close();
                        });
                        svr.listen(9100 + base_port);
                        test_util.push(svr.socket);

                        var ss = tls.connect(`ssl://localhost:${9100 + base_port}`, ctx);
                        assert.equal(ss.getProtocol(), 'TLSv1.3');
                        assert.equal(ss.read().toString(), 'sm2-ok');
                        ss.close();
                        svr.stop();
                    });

                    it("does not negotiate TLS 1.2", () => {
                        var svr = tls.createServer(ctx_svr, (s) => s.close());
                        svr.listen(9101 + base_port);
                        test_util.push(svr.socket);

                        var ctx12 = tls.createSecureContext({
                            ca: ca,
                            minVersion: 'TLSv1.2',
                            maxVersion: 'TLSv1.2'
                        });

                        // RFC 8998 only defines TLS 1.3 SM4 suites; the
                        // handshake must fail instead of falling back to the
                        // old GmSSL TLS 1.2 dialect.
                        assert.throws(() => {
                            tls.connect(`ssl://localhost:${9101 + base_port}`, ctx12);
                        });
                        svr.stop();
                    });

                    it("mutual tls with an sm2 client certificate", () => {
                        var cliKey = crypto.generateKeyPair('sm2');
                        var cliCrt = signCertificate(crypto.createCertificateRequest({
                            key: cliKey.privateKey,
                            subject: { CN: 'client.example' }
                        }), {
                            key: pk.privateKey,
                            validFrom: new Date(new Date() - 1000),
                            issuer: { CN: 'fibjs.org' }
                        });

                        var mtlsServer = tls.createSecureContext({
                            key: pk1.privateKey,
                            cert: crt,
                            ca: ca,
                            requestCert: true,
                            rejectUnauthorized: true
                        }, true);

                        var mtlsClient = tls.createSecureContext({
                            key: cliKey.privateKey,
                            cert: cliCrt,
                            ca: ca
                        });

                        var svr = tls.createServer(mtlsServer, (s) => {
                            s.write(String(s.getPeerX509Certificate().subject));
                            s.close();
                        });
                        svr.listen(9102 + base_port);
                        test_util.push(svr.socket);

                        var ss = tls.connect(`ssl://localhost:${9102 + base_port}`, mtlsClient);
                        assert.equal(ss.getProtocol(), 'TLSv1.3');
                        assert.equal(ss.getPeerX509Certificate().subject, 'CN=localhost');
                        assert.equal(ss.read().toString(), 'CN=client.example');
                        ss.close();
                        svr.stop();
                    });
                });
            }
        });
    }

    test_tls("rsa", crypto.generateKeyPair('rsa', {
        modulusLength: 2048
    }), crypto.generateKeyPair('rsa', {
        modulusLength: 2048
    }));

    test_tls("ec", crypto.generateKeyPair('ec', {
        namedCurve: 'secp256r1'
    }), crypto.generateKeyPair('ec', {
        namedCurve: 'secp256r1'
    }));

    test_tls("sm2", crypto.generateKeyPair('sm2'), crypto.generateKeyPair('sm2'));
});
