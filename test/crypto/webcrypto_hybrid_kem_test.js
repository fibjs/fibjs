// WebCrypto PQ/T hybrid KEMs: MLKEM768-P256, MLKEM768-X25519, MLKEM1024-P384.
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');

const subtle = crypto.subtle;

const CASES = [
    { name: 'MLKEM768-P256', publicLength: 1249, ciphertextLength: 1153 },
    { name: 'MLKEM768-X25519', publicLength: 1216, ciphertextLength: 1120 },
    { name: 'MLKEM1024-P384', publicLength: 1665, ciphertextLength: 1665 }
];

describe('webcrypto hybrid KEM', () => {
    it('generates, encapsulates and decapsulates every hybrid algorithm', async () => {
        for (const test of CASES) {
            const pair = await subtle.generateKey({ name: test.name }, true,
                ['encapsulateBits', 'encapsulateKey', 'decapsulateBits', 'decapsulateKey']);

            assert.strictEqual(pair.privateKey.type, 'private');
            assert.strictEqual(pair.publicKey.type, 'public');
            assert.strictEqual(pair.privateKey.algorithm.name, test.name);
            assert.deepStrictEqual(pair.privateKey.usages, ['decapsulateKey', 'decapsulateBits']);
            assert.deepStrictEqual(pair.publicKey.usages, ['encapsulateKey', 'encapsulateBits']);

            const publicRaw = await subtle.exportKey('raw-public', pair.publicKey);
            assert.strictEqual(publicRaw.byteLength, test.publicLength);

            const bits = await subtle.encapsulateBits({ name: test.name }, pair.publicKey);
            assert.strictEqual(bits.sharedKey.byteLength, 32);
            assert.strictEqual(bits.ciphertext.byteLength, test.ciphertextLength);

            const recovered = await subtle.decapsulateBits({ name: test.name }, pair.privateKey, bits.ciphertext);
            assert.ok(Buffer.from(recovered).equals(Buffer.from(bits.sharedKey)));

            const key = await subtle.encapsulateKey({ name: test.name }, pair.publicKey,
                { name: 'HMAC', hash: 'SHA-256' }, true, ['sign', 'verify']);
            const key2 = await subtle.decapsulateKey({ name: test.name }, pair.privateKey, key.ciphertext,
                { name: 'HMAC', hash: 'SHA-256' }, true, ['sign', 'verify']);
            const data = Buffer.from('hybrid ' + test.name);
            const signature = await subtle.sign({ name: 'HMAC' }, key.sharedKey, data);
            assert.strictEqual(await subtle.verify({ name: 'HMAC' }, key2, signature, data), true);
        }
    });

    it('round-trips raw-public, raw-seed and JWK', async () => {
        for (const test of CASES) {
            const pair = await subtle.generateKey({ name: test.name }, true,
                ['encapsulateBits', 'decapsulateBits']);

            const rawPublic = await subtle.exportKey('raw-public', pair.publicKey);
            const seed = await subtle.exportKey('raw-seed', pair.privateKey);
            const jwk = await subtle.exportKey('jwk', pair.privateKey);

            assert.strictEqual(seed.byteLength, 32);
            assert.strictEqual(jwk.kty, 'AKP');
            assert.strictEqual(jwk.alg, test.name);
            assert.strictEqual(jwk.pub, Buffer.from(rawPublic).toString('base64url'));
            assert.strictEqual(jwk.priv, Buffer.from(seed).toString('base64url'));
            assert.deepStrictEqual(jwk.key_ops, ['decapsulateBits']);
            assert.strictEqual(jwk.ext, true);

            const importedPublic = await subtle.importKey('raw-public', rawPublic, { name: test.name }, true,
                ['encapsulateBits']);
            const importedPrivate = await subtle.importKey('raw-seed', seed, { name: test.name }, true,
                ['decapsulateBits']);
            const importedJwk = await subtle.importKey('jwk', jwk, { name: test.name }, true,
                ['decapsulateBits']);

            for (const privateKey of [importedPrivate, importedJwk]) {
                const bits = await subtle.encapsulateBits({ name: test.name }, importedPublic);
                const recovered = await subtle.decapsulateBits({ name: test.name }, privateKey, bits.ciphertext);
                assert.ok(Buffer.from(recovered).equals(Buffer.from(bits.sharedKey)));
            }
        }
    });

    it('derives public keys and reports support', async () => {
        for (const test of CASES) {
            const pair = await subtle.generateKey({ name: test.name }, true,
                ['encapsulateBits', 'decapsulateBits']);
            const publicKey = await subtle.getPublicKey(pair.privateKey, ['encapsulateBits']);

            assert.strictEqual(publicKey.type, 'public');
            assert.strictEqual(publicKey.algorithm.name, test.name);
            assert.deepStrictEqual(publicKey.usages, ['encapsulateBits']);

            assert.strictEqual(subtle.supports('generateKey', { name: test.name }), true);
            assert.strictEqual(subtle.supports('encapsulateBits', test.name), true);
            assert.strictEqual(subtle.supports('decapsulateKey', test.name), true);
            assert.strictEqual(subtle.supports('getPublicKey', test.name), true);
            assert.strictEqual(subtle.supports('sign', test.name), false);
        }
    });

    it('rejects invalid usages, formats, roles and ciphertexts', async () => {
        await assert.rejects(
            subtle.generateKey({ name: 'MLKEM768-P256' }, true, ['encapsulateBits']),
            /decapsulateBits|decapsulateKey/
        );

        const pair = await subtle.generateKey({ name: 'MLKEM768-X25519' }, true,
            ['encapsulateBits', 'decapsulateBits']);

        await assert.rejects(
            subtle.encapsulateBits({ name: 'MLKEM768-X25519' }, pair.privateKey),
            /public key/
        );
        await assert.rejects(
            subtle.decapsulateBits({ name: 'MLKEM768-X25519' }, pair.publicKey, new ArrayBuffer(1120)),
            /private key/
        );
        await assert.rejects(
            subtle.decapsulateBits({ name: 'MLKEM768-X25519' }, pair.privateKey, new ArrayBuffer(1119)),
            /ciphertext length/
        );
        await assert.rejects(
            subtle.exportKey('spki', pair.publicKey),
            /does not support|spki/
        );
        await assert.rejects(
            subtle.importKey('pkcs8', new ArrayBuffer(1), { name: 'MLKEM768-X25519' }, true, ['decapsulateBits']),
            /does not support|pkcs8/
        );
    });
});
