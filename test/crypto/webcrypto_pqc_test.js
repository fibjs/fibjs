// WebCrypto ML-DSA and ML-KEM support.
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');

const subtle = crypto.subtle;

describe('webcrypto PQC', () => {
    it('signs and verifies with ML-DSA, including the context string', async () => {
        const pair = await subtle.generateKey({ name: 'ML-DSA-65' }, true, ['sign', 'verify']);
        assert.strictEqual(pair.privateKey.type, 'private');
        assert.strictEqual(pair.publicKey.type, 'public');
        assert.strictEqual(pair.privateKey.algorithm.name, 'ML-DSA-65');

        const data = Buffer.from('webcrypto ml-dsa');
        const signature = await subtle.sign({ name: 'ML-DSA-65' }, pair.privateKey, data);
        assert.strictEqual(signature.byteLength, 3309);
        assert.strictEqual(await subtle.verify({ name: 'ML-DSA-65' }, pair.publicKey, signature, data), true);

        const context = Buffer.from('ctx');
        const contextual = await subtle.sign({ name: 'ML-DSA-65', context }, pair.privateKey, data);
        assert.strictEqual(await subtle.verify({ name: 'ML-DSA-65', context }, pair.publicKey, contextual, data), true);
        assert.strictEqual(await subtle.verify({ name: 'ML-DSA-65', context: Buffer.from('other') }, pair.publicKey, contextual, data), false);
    });

    it('round-trips ML-DSA through spki, pkcs8, raw-public, raw-seed and jwk', async () => {
        const pair = await subtle.generateKey({ name: 'ML-DSA-44' }, true, ['sign', 'verify']);
        const data = Buffer.from('format roundtrip');

        const spki = await subtle.exportKey('spki', pair.publicKey);
        const pkcs8 = await subtle.exportKey('pkcs8', pair.privateKey);
        const rawPublic = await subtle.exportKey('raw-public', pair.publicKey);
        const rawSeed = await subtle.exportKey('raw-seed', pair.privateKey);
        const jwk = await subtle.exportKey('jwk', pair.privateKey);

        assert.strictEqual(rawPublic.byteLength, 1312);
        assert.strictEqual(rawSeed.byteLength, 32);
        assert.strictEqual(jwk.kty, 'AKP');
        assert.strictEqual(jwk.alg, 'ML-DSA-44');

        const fromSpki = await subtle.importKey('spki', spki, { name: 'ML-DSA-44' }, true, ['verify']);
        const fromPkcs8 = await subtle.importKey('pkcs8', pkcs8, { name: 'ML-DSA-44' }, true, ['sign']);
        const fromRawPublic = await subtle.importKey('raw-public', rawPublic, { name: 'ML-DSA-44' }, true, ['verify']);
        const fromSeed = await subtle.importKey('raw-seed', rawSeed, { name: 'ML-DSA-44' }, true, ['sign']);
        const fromJwk = await subtle.importKey('jwk', jwk, { name: 'ML-DSA-44' }, true, ['sign']);

        for (const privateKey of [fromPkcs8, fromSeed, fromJwk]) {
            const signature = await subtle.sign({ name: 'ML-DSA-44' }, privateKey, data);
            for (const publicKey of [fromSpki, fromRawPublic])
                assert.strictEqual(await subtle.verify({ name: 'ML-DSA-44' }, publicKey, signature, data), true);
        }

        await assert.rejects(
            subtle.importKey('spki', spki, { name: 'ML-DSA-65' }, true, ['verify']),
            /key type|ML-DSA-65/
        );
    });

    it('encapsulates and decapsulates ML-KEM bits and keys', async () => {
        const pair = await subtle.generateKey({ name: 'ML-KEM-768' }, true,
            ['encapsulateBits', 'encapsulateKey', 'decapsulateBits', 'decapsulateKey']);

        const bits = await subtle.encapsulateBits({ name: 'ML-KEM-768' }, pair.publicKey);
        assert.strictEqual(bits.sharedKey.byteLength, 32);
        assert.strictEqual(bits.ciphertext.byteLength, 1088);

        const recovered = await subtle.decapsulateBits({ name: 'ML-KEM-768' }, pair.privateKey, bits.ciphertext);
        assert.ok(Buffer.from(recovered).equals(Buffer.from(bits.sharedKey)));

        const key = await subtle.encapsulateKey({ name: 'ML-KEM-768' }, pair.publicKey,
            { name: 'HMAC', hash: 'SHA-256' }, true, ['sign', 'verify']);
        const key2 = await subtle.decapsulateKey({ name: 'ML-KEM-768' }, pair.privateKey, key.ciphertext,
            { name: 'HMAC', hash: 'SHA-256' }, true, ['sign', 'verify']);
        assert.strictEqual(key.sharedKey.algorithm.name, 'HMAC');
        assert.strictEqual(key2.algorithm.name, 'HMAC');
        assert.deepStrictEqual(key.sharedKey.usages, ['sign', 'verify']);
        assert.deepStrictEqual(key2.usages, ['sign', 'verify']);

        const data = Buffer.from('shared key');
        const signature = await subtle.sign({ name: 'HMAC' }, key.sharedKey, data);
        assert.strictEqual(await subtle.verify({ name: 'HMAC' }, key2, signature, data), true);
    });

    it('derives public keys and imports raw ML-KEM keys', async () => {
        const pair = await subtle.generateKey({ name: 'ML-KEM-512' }, true,
            ['encapsulateBits', 'decapsulateBits']);

        const publicKey = await subtle.getPublicKey(pair.privateKey, ['encapsulateBits']);
        assert.strictEqual(publicKey.type, 'public');
        assert.deepStrictEqual(publicKey.usages, ['encapsulateBits']);

        const rawPublic = await subtle.exportKey('raw-public', publicKey);
        const rawSeed = await subtle.exportKey('raw-seed', pair.privateKey);
        assert.strictEqual(rawPublic.byteLength, 800);
        assert.strictEqual(rawSeed.byteLength, 64);

        const importedPublic = await subtle.importKey('raw-public', rawPublic, { name: 'ML-KEM-512' }, true, ['encapsulateBits']);
        const importedPrivate = await subtle.importKey('raw-seed', rawSeed, { name: 'ML-KEM-512' }, true, ['decapsulateBits']);

        const bits = await subtle.encapsulateBits({ name: 'ML-KEM-512' }, importedPublic);
        const recovered = await subtle.decapsulateBits({ name: 'ML-KEM-512' }, importedPrivate, bits.ciphertext);
        assert.ok(Buffer.from(recovered).equals(Buffer.from(bits.sharedKey)));
    });

    it('reports PQC algorithm support and derives ML-DSA public keys', async () => {
        assert.strictEqual(subtle.supports('generateKey', { name: 'ML-DSA-65' }), true);
        assert.strictEqual(subtle.supports('sign', 'ML-DSA-65'), true);
        assert.strictEqual(subtle.supports('sign', 'ML-KEM-768'), false);
        assert.strictEqual(subtle.supports('encapsulateBits', { name: 'ML-KEM-768' }), true);
        assert.strictEqual(subtle.supports('decapsulateKey', 'ML-KEM-768'), true);
        assert.strictEqual(subtle.supports('generateKey', 'MLKEM768-P256'), true);
        assert.strictEqual(subtle.supports('encapsulateBits', 'MLKEM768-P256'), true);

        const pair = await subtle.generateKey({ name: 'ML-DSA-65' }, true, ['sign', 'verify']);
        const publicKey = await subtle.getPublicKey(pair.privateKey, ['verify']);
        const signature = await subtle.sign({ name: 'ML-DSA-65' }, pair.privateKey, Buffer.from('public'));
        assert.strictEqual(await subtle.verify({ name: 'ML-DSA-65' }, publicKey, signature, Buffer.from('public')), true);
    });

    it('rejects invalid ML-KEM usages, roles and ciphertexts', async () => {
        await assert.rejects(
            subtle.generateKey({ name: 'ML-KEM-768' }, true, ['encapsulateBits']),
            /decapsulateBits|decapsulateKey/
        );

        const pair = await subtle.generateKey({ name: 'ML-KEM-768' }, true,
            ['encapsulateBits', 'decapsulateBits']);

        await assert.rejects(
            subtle.encapsulateBits({ name: 'ML-KEM-768' }, pair.privateKey),
            /public key/
        );
        await assert.rejects(
            subtle.decapsulateBits({ name: 'ML-KEM-768' }, pair.publicKey,
                new ArrayBuffer(1088)),
            /private key/
        );
        await assert.rejects(
            subtle.decapsulateBits({ name: 'ML-KEM-768' }, pair.privateKey,
                new ArrayBuffer(1087)),
            /ciphertext length/
        );
        await assert.rejects(
            subtle.importKey('raw-public', new ArrayBuffer(800), { name: 'ML-KEM-768' }, true, ['encapsulateBits']),
            /length|raw-public|key/
        );
    });
});
