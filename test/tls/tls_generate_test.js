var { describe, it } = require('node:test');
var assert = require('assert');

var tls = require('tls');
var crypto = require('crypto');

function makeCA() {
    var keys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    var ca = crypto.generateX509CertificateSync({
        subject: [{ name: 'CN', value: 'Test TLS CA' }],
        publicKey: keys.publicKey,
        serialNumber: 1n,
        notBefore: new Date(new Date() - 1000),
        notAfter: new Date(Date.now() + 86400000),
        signature: { digest: 'sha256', key: keys.privateKey },
        extensions: [
            { type: 'basicConstraints', critical: true, ca: true },
            { type: 'keyUsage', critical: true, usages: ['keyCertSign', 'crlSign'] },
            { type: 'subjectKeyIdentifier', value: 'auto' },
        ],
    });
    return { keys, ca };
}

describe('generateX509Certificate TLS', () => {
    it('uses a generated CA and CSR-issued leaf to complete a handshake', () => {
        var { keys: caKeys, ca } = makeCA();
        var leafKeys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
        var req = crypto.createCertificateRequest({
            key: leafKeys.privateKey,
            subject: { CN: 'localhost' },
        });
        var leaf = crypto.generateX509CertificateSync({
            csr: req,
            extensions: [
                { type: 'basicConstraints', critical: true, ca: false },
                { type: 'keyUsage', critical: true, usages: ['digitalSignature', 'keyEncipherment'] },
                { type: 'extendedKeyUsage', usages: ['serverAuth'] },
                { type: 'subjectAltName', names: [
                    { type: 'dns', value: 'localhost' },
                    { type: 'ip', value: '127.0.0.1' },
                ] },
                { type: 'subjectKeyIdentifier', value: 'auto' },
                { type: 'authorityKeyIdentifier', value: 'auto' },
            ],
            serialNumber: 2n,
            notBefore: new Date(new Date() - 1000),
            notAfter: new Date(Date.now() + 86400000),
            signature: { digest: 'sha256', key: caKeys.privateKey },
            issuer: ca,
        });

        var server = tls.createServer({
            key: leafKeys.privateKey.export({ type: 'pkcs8', format: 'pem' }),
            cert: [leaf.toString(), ca.toString()],
        }, (socket) => {
            socket.end('ok');
        });

        server.listen(0, '127.0.0.1');

        try {
            var client = tls.connect({
                host: '127.0.0.1',
                port: server.address().port,
                servername: 'localhost',
                ca: ca.toString(),
            });

            var body = client.readAll().toString();
            client.close();

            assert.equal(body, 'ok');
        } finally {
            server.stop();
        }
    });
});
