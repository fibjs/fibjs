// Shared fixtures for the focused TLS remediation suites. Keeps certificate
// creation fast (EC P-256) and lets each test request the SAN/CN layout it
// needs while signing everything from one throwaway test CA.
var crypto = require('crypto');
var tls = require('tls');
var net = require('net');
var test_util = require('../test_util');

var serial = 1000n;

function nextSerial() {
    return serial++;
}

function makeKeyPair() {
    return crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
}

function baseExtensions() {
    return [
        { type: 'basicConstraints', critical: true, ca: false },
        { type: 'keyUsage', critical: true, usages: ['digitalSignature', 'keyEncipherment'] },
        { type: 'extendedKeyUsage', usages: ['serverAuth', 'clientAuth'] },
        { type: 'subjectKeyIdentifier', value: 'auto' },
        { type: 'authorityKeyIdentifier', value: 'auto' },
    ];
}

function makeCA() {
    var keys = makeKeyPair();
    var cert = crypto.generateX509CertificateSync({
        subject: [{ name: 'CN', value: 'fibjs test CA' }],
        publicKey: keys.publicKey,
        serialNumber: nextSerial(),
        notBefore: new Date(Date.now() - 1000),
        notAfter: new Date(Date.now() + 7 * 86400000),
        signature: { digest: 'sha256', key: keys.privateKey },
        extensions: [
            { type: 'basicConstraints', critical: true, ca: true },
            { type: 'keyUsage', critical: true, usages: ['keyCertSign', 'crlSign'] },
            { type: 'subjectKeyIdentifier', value: 'auto' },
        ],
    });
    return { key: keys.privateKey, publicKey: keys.publicKey, certUtil: cert, cert: cert.toString() };
}

function makeLeaf(ca, options) {
    options = options || {};
    var keys = options.keys || makeKeyPair();
    var cn = options.cn || 'localhost';
    var req = crypto.createCertificateRequest({
        key: keys.privateKey,
        subject: { CN: cn },
    });

    var extensions = baseExtensions();
    var names = [];
    (options.dns || []).forEach(function (d) {
        names.push({ type: 'dns', value: d });
    });
    (options.ips || []).forEach(function (ip) {
        names.push({ type: 'ip', value: ip });
    });
    if (options.noSan !== true && names.length > 0)
        extensions.push({ type: 'subjectAltName', names: names });
    if (options.subjectAltName) {
        // Explicit extension output for malformed/non-standard SAN checks.
        extensions.push({ type: 'subjectAltName', names: options.subjectAltName });
    }

    var cert = crypto.generateX509CertificateSync({
        csr: req,
        extensions: extensions,
        serialNumber: nextSerial(),
        notBefore: options.notBefore || new Date(Date.now() - 1000),
        notAfter: options.notAfter || new Date(Date.now() + 86400000),
        signature: { digest: 'sha256', key: ca ? ca.key : keys.privateKey },
        issuer: ca ? ca.certUtil : undefined,
    });

    return {
        key: keys.privateKey,
        publicKey: keys.publicKey,
        certUtil: cert,
        cert: cert.toString(),
        keyPem: keys.privateKey.export({ type: 'pkcs8', format: 'pem' }),
        chain: ca ? cert.toString() + '\n' + ca.cert : cert.toString(),
    };
}

function makeSelfSigned(options) {
    return makeLeaf(null, options);
}

function tlsServer(options, handler) {
    var server = tls.createServer(options, handler);
    server.listen(0, '127.0.0.1');
    test_util.push(server.socket);
    return server;
}

function rawServer(handler) {
    var server = new net.TcpServer(0, function (s) {
        test_util.push(s);
        handler(s);
    });
    server.start();
    test_util.push(server.socket);
    return server;
}

// Hold a raw accepted connection open without reading or writing anything:
// used for handshake timeout and cancellation tests.
function holdQuietly(s) {
    try {
        while (true) {
            var b = s.read();
            if (!b)
                break;
            // discard bytes, keep the connection open
        }
    } catch (e) { }
}

// Raw server that performs the server side of a TLS handshake with accept()
// and closes the underlying transport abruptly after reading one message.
function abruptServer(ctx, onMessage) {
    return rawServer(function (s) {
        var ss = new tls.TLSSocket(ctx);
        try {
            ss.accept(s);
            var data = ss.read();
            onMessage(ss, s, data);
        } catch (e) {
            try { s.close(); } catch (_) { }
        }
    });
}

module.exports = {
    makeKeyPair: makeKeyPair,
    makeCA: makeCA,
    makeLeaf: makeLeaf,
    makeSelfSigned: makeSelfSigned,
    tlsServer: tlsServer,
    rawServer: rawServer,
    holdQuietly: holdQuietly,
    abruptServer: abruptServer,
};
