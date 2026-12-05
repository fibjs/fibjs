// Post-quantum key generation, raw/JWK formats, KEM, signatures and X.509.
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');

const PQC_TYPES = [
    'ml-kem-512', 'ml-kem-768', 'ml-kem-1024',
    'ml-dsa-44', 'ml-dsa-65', 'ml-dsa-87',
    'slh-dsa-sha2-128s', 'slh-dsa-sha2-128f',
    'slh-dsa-sha2-192s', 'slh-dsa-sha2-192f',
    'slh-dsa-sha2-256s', 'slh-dsa-sha2-256f',
    'slh-dsa-shake-128s', 'slh-dsa-shake-128f',
    'slh-dsa-shake-192s', 'slh-dsa-shake-192f',
    'slh-dsa-shake-256s', 'slh-dsa-shake-256f'
];

function signable(type) {
    return type.startsWith('ml-dsa') || type.startsWith('slh-dsa');
}

describe('crypto PQC', () => {
    it('lists the PQC key types', () => {
        const types = crypto.getKeyTypes();
        for (const type of PQC_TYPES)
            assert.ok(types.includes(type), type);
    });

    it('generates every PQC key and round-trips signatures and formats', () => {
        for (const type of PQC_TYPES) {
            const { publicKey, privateKey } = crypto.generateKeyPairSync(type);
            assert.strictEqual(privateKey.asymmetricKeyType, type);
            assert.strictEqual(publicKey.asymmetricKeyType, type);
            assert.deepStrictEqual(privateKey.asymmetricKeyDetails, {});

            const rawPublic = publicKey.export({ format: 'raw-public' });
            const public2 = crypto.createPublicKey({
                key: rawPublic, format: 'raw-public', asymmetricKeyType: type
            });
            assert.strictEqual(public2.asymmetricKeyType, type);

            if (type.startsWith('ml-')) {
                const seed = privateKey.export({ format: 'raw-seed' });
                const private2 = crypto.createPrivateKey({
                    key: seed, format: 'raw-seed', asymmetricKeyType: type
                });
                assert.ok(private2.export({ format: 'raw-seed' }).equals(seed));
            } else {
                const rawPrivate = privateKey.export({ format: 'raw-private' });
                const private2 = crypto.createPrivateKey({
                    key: rawPrivate, format: 'raw-private', asymmetricKeyType: type
                });
                assert.ok(private2.export({ format: 'raw-private' }).equals(rawPrivate));
            }

            const jwk = privateKey.export({ format: 'jwk' });
            assert.strictEqual(jwk.kty, 'AKP');
            assert.ok(jwk.pub && jwk.priv);
            const private3 = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
            assert.strictEqual(private3.asymmetricKeyType, type);

            if (signable(type)) {
                const data = Buffer.from('pqc ' + type);
                const signature = crypto.sign(null, data, privateKey);
                assert.strictEqual(crypto.verify(null, data, publicKey, signature), true);
            }
        }
    });

    it('supports ML-KEM and the classic KEM key types', () => {
        const cases = [
            ['ml-kem-512', {}],
            ['ml-kem-768', {}],
            ['ml-kem-1024', {}],
            ['rsa', { modulusLength: 2048 }],
            ['ec', { namedCurve: 'prime256v1' }],
            ['x25519', {}],
            ['x448', {}]
        ];

        for (const [type, options] of cases) {
            const key = crypto.generateKeyPairSync(type, options);
            const encapsulated = crypto.encapsulateSync(key.publicKey);
            const recovered = crypto.decapsulateSync(key.privateKey, encapsulated.ciphertext);
            assert.ok(encapsulated.sharedKey.equals(recovered), type);
        }
    });

    it('validates raw and KEM inputs', () => {
        assert.throws(() => crypto.createPrivateKey({
            key: Buffer.alloc(32), format: 'raw-seed', asymmetricKeyType: 'ml-kem-768'
        }));
        assert.throws(() => crypto.createPrivateKey({
            key: Buffer.alloc(32), format: 'raw-private', asymmetricKeyType: 'ml-dsa-65'
        }));
        assert.throws(() => crypto.createPublicKey({
            key: Buffer.alloc(32), format: 'raw-seed', asymmetricKeyType: 'ml-dsa-65'
        }));

        const kem = crypto.generateKeyPairSync('ml-kem-768');
        assert.throws(() => crypto.decapsulateSync(kem.publicKey, Buffer.alloc(1088)));
        assert.throws(() => crypto.decapsulateSync(kem.privateKey, Buffer.alloc(10)));
        assert.throws(() => crypto.sign(null, 'x', kem.privateKey));
    });

    it('signs with a context and rejects invalid use', () => {
        const { publicKey, privateKey } = crypto.generateKeyPairSync('ml-dsa-65');
        const data = Buffer.from('context');

        for (const length of [0, 1, 32, 255]) {
            const context = Buffer.alloc(length, 0x41);
            const signature = crypto.sign(null, data, { key: privateKey, context });
            assert.strictEqual(crypto.verify(null, data, { key: publicKey, context }, signature), true);
        }

        const a = crypto.sign(null, data, { key: privateKey, context: Buffer.alloc(1, 1) });
        assert.strictEqual(crypto.verify(null, data, {
            key: publicKey, context: Buffer.alloc(1, 2)
        }, a), false);

        assert.throws(() => crypto.sign(null, data, {
            key: privateKey, context: Buffer.alloc(256)
        }));
        assert.throws(() => crypto.sign('sha256', data, privateKey));
    });

    it('generates PQC certificates and CSRs', () => {
        const { privateKey } = crypto.generateKeyPairSync('ml-dsa-65');
        const now = Date.now();
        const cert = crypto.generateX509CertificateSync({
            subject: [{ name: 'CN', value: 'pqc.example' }],
            publicKey: privateKey,
            serialNumber: 1n,
            notBefore: new Date(now - 1000),
            notAfter: new Date(now + 86400000),
            signature: { key: privateKey }
        });
        assert.strictEqual(cert.publicKey.asymmetricKeyType, 'ml-dsa-65');

        const csr = crypto.createCertificateRequest({
            key: privateKey,
            subject: { CN: 'csr.pqc.example' }
        });
        const issued = crypto.generateX509CertificateSync({
            csr,
            serialNumber: 2n,
            notBefore: new Date(now - 1000),
            notAfter: new Date(now + 86400000),
            signature: { key: privateKey }
        });
        assert.strictEqual(issued.publicKey.asymmetricKeyType, 'ml-dsa-65');

        assert.throws(() => crypto.generateX509CertificateSync({
            subject: [{ name: 'CN', value: 'pqc.example' }],
            publicKey: privateKey,
            serialNumber: 3n,
            notBefore: new Date(now - 1000),
            notAfter: new Date(now + 86400000),
            signature: { digest: 'sha256', key: privateKey }
        }));
    });
});
