// TLS PQC certificates and explicit ECDH group selection.
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');
const tls = require('tls');

function makeCert() {
    const key = crypto.generateKeyPairSync('ml-dsa-65');
    const cert = crypto.generateX509CertificateSync({
        subject: [{ name: 'CN', value: 'localhost' }],
        publicKey: key.privateKey,
        serialNumber: 1n,
        notBefore: new Date(Date.now() - 1000),
        notAfter: new Date(Date.now() + 86400000),
        signature: { key: key.privateKey }
    });
    return { key, cert };
}

function roundtrip(serverOptions, clientOptions) {
    const { key, cert } = makeCert();
    const server = tls.createServer({
        key: key.privateKey,
        cert,
        ...serverOptions
    }, conn => {
        conn.write('pqc-tls');
        conn.close();
    });
    server.listen(0, '127.0.0.1');

    const client = tls.connect({
        host: 'localhost',
        port: server.address().port,
        ca: cert,
        ...clientOptions
    });
    const text = client.read();
    client.close();
    server.stop();
    return text && text.toString();
}

describe('tls PQC', () => {
    it('applies ecdhCurve and rejects invalid groups', () => {
        assert.throws(() => tls.createSecureContext({ ecdhCurve: 'not-a-real-group' }));
        assert.strictEqual(roundtrip(
            { ecdhCurve: 'X25519MLKEM768' },
            { ecdhCurve: 'X25519MLKEM768' }
        ), 'pqc-tls');
    });

    it('keeps TLS 1.2 curve selection working', () => {
        const key = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
        const cert = crypto.generateX509CertificateSync({
            subject: [{ name: 'CN', value: 'localhost' }],
            publicKey: key.privateKey,
            serialNumber: 1n,
            notBefore: new Date(Date.now() - 1000),
            notAfter: new Date(Date.now() + 86400000),
            signature: { digest: 'sha256', key: key.privateKey }
        });
        const server = tls.createServer({
            key: key.privateKey, cert,
            minVersion: 'TLSv1.2', maxVersion: 'TLSv1.2',
            ecdhCurve: 'P-256'
        }, conn => {
            conn.write('tls12');
            conn.close();
        });
        server.listen(0, '127.0.0.1');
        const client = tls.connect({
            host: 'localhost', port: server.address().port, ca: cert,
            minVersion: 'TLSv1.2', maxVersion: 'TLSv1.2', ecdhCurve: 'P-256'
        });
        assert.strictEqual((client.read() || '').toString(), 'tls12');
        client.close();
        server.stop();
    });
});
