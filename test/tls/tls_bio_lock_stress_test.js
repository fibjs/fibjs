// TLSSocket lock/BIO concurrency stress: bidirectional read/write with
// interleaved records, abrupt transport close and failed handshakes across
// 50 rounds must stay ordered, deadlock-free and crash-free.
var { describe, it, after } = require('node:test');
var assert = require('assert');
var test_util = require('../test_util');

var tls = require('tls');
var net = require('net');
var crypto = require('crypto');
var coroutine = require('coroutine');
var signCertificate = require('../_helpers/certificate').signCertificate;

describe('TLS lock and BIO stress', () => {
    var pk = crypto.generateKeyPair('rsa', { modulusLength: 2048 });
    var pk1 = crypto.generateKeyPair('rsa', { modulusLength: 2048 });

    var ca = signCertificate(crypto.createCertificateRequest({
        key: pk.privateKey,
        subject: { CN: 'fibjs.org' }
    }), {
        key: pk.privateKey,
        ca: true,
        validFrom: new Date(new Date() - 1000),
        issuer: { CN: 'fibjs.org' }
    });

    var crt = signCertificate(crypto.createCertificateRequest({
        key: pk1.privateKey,
        subject: { CN: 'localhost' }
    }), {
        key: pk.privateKey,
        validFrom: new Date(new Date() - 1000),
        issuer: { CN: 'fibjs.org' }
    });

    var ctx_svr = tls.createSecureContext({
        key: pk1.privateKey,
        cert: crt
    }, true);
    var ctx_cli = tls.createSecureContext({ ca: ca });

    var svr;

    after(() => {
        if (svr) {
            try { svr.stop(); } catch (_) { }
            svr = null;
        }
        test_util.cleanup();
    });

    function start_echo_server() {
        svr = new tls.Server(ctx_svr, (s) => {
            try {
                while (true) {
                    var buf = s.read();
                    if (buf === null)
                        break;
                    if (buf.length > 0)
                        s.write(buf);
                }
            } catch (_) { }
            try { s.close(); } catch (_) { }
        });
        svr.listen(0);
        test_util.push(svr.socket);
        return svr.socket.localPort;
    }

    it('bidirectional concurrent read/write keeps record order across 50 rounds', () => {
        var port = start_echo_server();
        var url = 'ssl://localhost:' + port;

        for (var round = 0; round < 50; round++) {
            var cs = tls.connect(url, ctx_cli);
            var parts = [];
            var total = 0;
            for (var j = 0; j < 8; j++) {
                var part = '[r' + round + 'c' + j + ']' + 'abcdefghij'.repeat(200);
                parts.push(part);
                total += part.length;
            }
            var expected = parts.join('');
            var received = '';
            var readErr = null;
            var writeErr = null;

            try {
                var writer = coroutine.start(() => {
                    try {
                        for (var k = 0; k < parts.length; k++) {
                            cs.write(parts[k]);
                            coroutine.sleep(0);
                        }
                    } catch (e) {
                        writeErr = e;
                    }
                });
                var reader = coroutine.start(() => {
                    try {
                        while (received.length < total) {
                            var buf = cs.read();
                            if (buf === null || buf.length === 0)
                                break;
                            received += buf.toString();
                        }
                    } catch (e) {
                        readErr = e;
                    }
                });
                writer.join();
                reader.join();

                assert.ok(!writeErr, 'round ' + round + ': write error '
                    + (writeErr && (writeErr.message || String(writeErr))));
                assert.ok(!readErr, 'round ' + round + ': read error '
                    + (readErr && (readErr.message || String(readErr))));
                assert.equal(received.length, total, 'round ' + round);
                assert.equal(received, expected, 'round ' + round);
            } finally {
                try { cs.close(); } catch (_) { }
            }
        }
    });

    it('abrupt transport close and failed handshakes stay stable across 50 rounds', () => {
        var port = start_echo_server();
        var url = 'ssl://localhost:' + port;

        for (var round = 0; round < 50; round++) {
            if (round % 2 === 0) {
                var raw = new net.Socket();
                raw.connect(port, '127.0.0.1');
                var cs = new tls.TLSSocket(ctx_cli);
                try {
                    cs.connect(raw, 'localhost');
                    cs.write('abrupt-' + round);
                    // Drop the raw transport without a TLS close_notify.
                    raw.close();
                } catch (_) { }
                try { cs.close(); } catch (_) { }
            } else {
                // Missing trust anchor: handshake must fail cleanly and not
                // corrupt the server/lock state for the next connection.
                var failed = false;
                try {
                    var bad = tls.connect(url, tls.createSecureContext({}));
                    try { bad.close(); } catch (_) { }
                } catch (_) {
                    failed = true;
                }
                assert.ok(failed, 'round ' + round + ': bad handshake unexpectedly succeeded');
            }
        }

        // The server must still accept a normal connection after the failures.
        var ok = tls.connect(url, ctx_cli);
        try {
            ok.write('final');
            var buf = ok.read();
            assert.ok(buf !== null && buf.toString() === 'final');
        } finally {
            try { ok.close(); } catch (_) { }
        }
    });
});
