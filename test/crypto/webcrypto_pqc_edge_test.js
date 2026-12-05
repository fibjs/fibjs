// Edge cases ported from Node's WebCrypto ML-DSA/ML-KEM/hybrid tests.
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');

const subtle = crypto.subtle;

const HYBRID = [
    { name: 'MLKEM768-P256', groupLength: 65 },
    { name: 'MLKEM768-X25519', groupLength: 32 },
    { name: 'MLKEM1024-P384', groupLength: 97 }
];

function generatePqc(name, extractable = true) {
    if (name.startsWith('MLKEM'))
        return subtle.generateKey({ name }, extractable,
            ['encapsulateBits', 'encapsulateKey', 'decapsulateBits', 'decapsulateKey']);
    if (name.startsWith('ML-KEM'))
        return subtle.generateKey({ name }, extractable,
            ['encapsulateBits', 'decapsulateBits']);
    return subtle.generateKey({ name }, extractable, ['sign', 'verify']);
}

describe('webcrypto PQC edge cases', () => {
    it('exposes only the algorithm name and rejects getPublicKey on public keys', async () => {
        for (const name of ['ML-DSA-65', 'ML-KEM-768', 'MLKEM768-P256']) {
            const pair = await generatePqc(name);
            const publicUsages = name === 'ML-DSA-65' ? ['verify'] : ['encapsulateBits'];

            assert.deepStrictEqual(Object.keys(pair.privateKey.algorithm), ['name']);
            assert.strictEqual(pair.privateKey.algorithm.name, name);
            assert.deepStrictEqual(Object.keys(pair.publicKey.algorithm), ['name']);

            await assert.rejects(
                subtle.getPublicKey(pair.publicKey, publicUsages),
                /private key/
            );
        }

        const mldsa = await generatePqc('ML-DSA-65');
        await assert.rejects(
            subtle.getPublicKey(mldsa.privateKey, ['deriveBits']),
            /verify|usage/
        );

        const mlkem = await generatePqc('ML-KEM-768');
        await assert.rejects(
            subtle.getPublicKey(mlkem.privateKey, ['verify']),
            /encapsulation|usage/
        );
    });

    it('handles ML-DSA context boundaries and tampering', async () => {
        const pair = await generatePqc('ML-DSA-65');
        const data = Buffer.from('edge context');

        const empty = await subtle.sign({ name: 'ML-DSA-65', context: Buffer.alloc(0) }, pair.privateKey, data);
        assert.strictEqual(await subtle.verify({ name: 'ML-DSA-65' }, pair.publicKey, empty, data), true);

        const max = await subtle.sign({ name: 'ML-DSA-65', context: Buffer.alloc(255) }, pair.privateKey, data);
        assert.strictEqual(await subtle.verify({ name: 'ML-DSA-65', context: Buffer.alloc(255) }, pair.publicKey, max, data), true);

        await assert.rejects(
            subtle.sign({ name: 'ML-DSA-65', context: Buffer.alloc(256) }, pair.privateKey, data),
            /255|context/
        );

        const signature = await subtle.sign({ name: 'ML-DSA-65', context: Buffer.from('ctx') }, pair.privateKey, data);
        await assert.rejects(
            subtle.verify({ name: 'ML-DSA-65', context: Buffer.alloc(256) }, pair.publicKey, signature, data),
            /255|context/
        );
        assert.strictEqual(await subtle.verify({ name: 'ML-DSA-65', context: Buffer.from('other') }, pair.publicKey, signature, data), false);

        const badSignature = Buffer.from(signature);
        badSignature[0] ^= 0xff;
        assert.strictEqual(await subtle.verify({ name: 'ML-DSA-65', context: Buffer.from('ctx') }, pair.publicKey, badSignature, data), false);
        assert.strictEqual(await subtle.verify({ name: 'ML-DSA-65', context: Buffer.from('ctx') }, pair.publicKey, Buffer.from(signature).subarray(1), data), false);

        const badData = Buffer.from(data);
        badData[0] ^= 0xff;
        assert.strictEqual(await subtle.verify({ name: 'ML-DSA-65', context: Buffer.from('ctx') }, pair.publicKey, signature, badData), false);

        await assert.rejects(
            subtle.sign({ name: 'ML-DSA-65' }, pair.publicKey, data),
            /sign|usage|private/
        );
        await assert.rejects(
            subtle.verify({ name: 'ML-DSA-65' }, pair.privateKey, signature, data),
            /verify|usage|public/
        );
    });

    it('enforces non-extractable and raw PQC export rules', async () => {
        const mldsa = await generatePqc('ML-DSA-65', false);
        await assert.rejects(subtle.exportKey('raw-seed', mldsa.privateKey), /extractable/i);
        await assert.rejects(subtle.exportKey('jwk', mldsa.privateKey), /extractable/i);

        const mlkem = await generatePqc('ML-KEM-768', false);
        await assert.rejects(subtle.exportKey('raw-seed', mlkem.privateKey), /extractable/i);
        await assert.rejects(subtle.exportKey('jwk', mlkem.privateKey), /extractable/i);

        const extractable = await generatePqc('ML-KEM-768');
        const rawPublic = Buffer.from(await subtle.exportKey('raw-public', extractable.publicKey));
        const seed = Buffer.from(await subtle.exportKey('raw-seed', extractable.privateKey));

        await assert.rejects(subtle.exportKey('raw-public', extractable.privateKey), /public/);
        await assert.rejects(subtle.exportKey('raw-seed', extractable.publicKey), /private/);
        await assert.rejects(subtle.exportKey('raw', extractable.publicKey), /raw|format|key/);
        await assert.rejects(
            subtle.importKey('raw', rawPublic, { name: 'ML-KEM-768' }, true, ['encapsulateBits']),
            /raw|format|key|support/
        );
        await assert.rejects(
            subtle.importKey('raw-private', seed, { name: 'ML-KEM-768' }, true, ['decapsulateBits']),
            /raw-private|format|key|support/
        );

        await assert.rejects(
            subtle.importKey('raw-public', rawPublic.subarray(1), { name: 'ML-KEM-768' }, true, ['encapsulateBits']),
            /length|key/
        );
        await assert.rejects(
            subtle.importKey('raw-seed', seed.subarray(1), { name: 'ML-KEM-768' }, true, ['decapsulateBits']),
            /length|seed|key/
        );

        const publicJwk = await subtle.exportKey('jwk', extractable.publicKey);
        const privateJwk = await subtle.exportKey('jwk', extractable.privateKey);
        assert.deepStrictEqual(publicJwk.key_ops, ['encapsulateBits']);
        assert.deepStrictEqual(privateJwk.key_ops, ['decapsulateBits']);
        assert.strictEqual(publicJwk.ext, true);
        assert.strictEqual(privateJwk.ext, true);

        await assert.rejects(
            subtle.importKey('jwk', { ...privateJwk, kty: 'OKP' }, { name: 'ML-KEM-768' }, true, ['decapsulateBits']),
            /kty|AKP|key|crv|optional/
        );
        await assert.rejects(
            subtle.importKey('jwk', { ...privateJwk, alg: 'ML-KEM-1024' }, { name: 'ML-KEM-768' }, true, ['decapsulateBits']),
            /alg|algorithm|key/
        );

        const mldsaExtractable = await generatePqc('ML-DSA-65');
        const mldsaPublic = Buffer.from(await subtle.exportKey('raw-public', mldsaExtractable.publicKey));
        const mldsaSeed = Buffer.from(await subtle.exportKey('raw-seed', mldsaExtractable.privateKey));
        assert.strictEqual(mldsaPublic.byteLength, 1952);
        assert.strictEqual(mldsaSeed.byteLength, 32);
        await assert.rejects(subtle.exportKey('raw-public', mldsaExtractable.privateKey), /public/);
        await assert.rejects(subtle.exportKey('raw-seed', mldsaExtractable.publicKey), /private/);
        await assert.rejects(
            subtle.importKey('raw-public', mldsaPublic.subarray(1), { name: 'ML-DSA-65' }, true, ['verify']),
            /length|key/
        );
        await assert.rejects(
            subtle.importKey('raw-seed', mldsaSeed.subarray(1), { name: 'ML-DSA-65' }, true, ['sign']),
            /length|seed|key/
        );

        const mldsaPublicJwk = await subtle.exportKey('jwk', mldsaExtractable.publicKey);
        const mldsaPrivateJwk = await subtle.exportKey('jwk', mldsaExtractable.privateKey);
        assert.deepStrictEqual(mldsaPublicJwk.key_ops, ['verify']);
        assert.deepStrictEqual(mldsaPrivateJwk.key_ops, ['sign']);
        assert.strictEqual(mldsaPublicJwk.ext, true);
        assert.strictEqual(mldsaPrivateJwk.ext, true);
        assert.strictEqual(mldsaPrivateJwk.kty, 'AKP');
        assert.strictEqual(mldsaPrivateJwk.alg, 'ML-DSA-65');
    });

    it('checks ML-KEM role, usage and ciphertext boundaries', async () => {
        const pair = await generatePqc('ML-KEM-768');
        const rawPublic = Buffer.from(await subtle.exportKey('raw-public', pair.publicKey));
        const seed = Buffer.from(await subtle.exportKey('raw-seed', pair.privateKey));

        const encapsulateOnly = await subtle.importKey('raw-public', rawPublic,
            { name: 'ML-KEM-768' }, true, ['encapsulateKey']);
        const decapsulateOnly = await subtle.importKey('raw-seed', seed,
            { name: 'ML-KEM-768' }, true, ['decapsulateKey']);

        await assert.rejects(
            subtle.encapsulateBits({ name: 'ML-KEM-768' }, encapsulateOnly),
            /usage/
        );
        await assert.rejects(
            subtle.decapsulateBits({ name: 'ML-KEM-768' }, decapsulateOnly, new ArrayBuffer(1088)),
            /usage/
        );
        await assert.rejects(
            subtle.encapsulateBits({ name: 'ML-KEM-768' }, pair.privateKey),
            /public|usage/
        );
        await assert.rejects(
            subtle.decapsulateBits({ name: 'ML-KEM-768' }, pair.publicKey, new ArrayBuffer(1088)),
            /private|usage/
        );

        for (const length of [0, 1087, 1089]) {
            await assert.rejects(
                subtle.decapsulateBits({ name: 'ML-KEM-768' }, pair.privateKey, new ArrayBuffer(length)),
                /ciphertext|length/
            );
        }

        const encapsulated = await subtle.encapsulateKey({ name: 'ML-KEM-768' },
            await subtle.getPublicKey(pair.privateKey, ['encapsulateKey']),
            { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
        assert.strictEqual(encapsulated.sharedKey.extractable, false);
        assert.deepStrictEqual(encapsulated.sharedKey.usages, ['sign']);
        assert.strictEqual(encapsulated.sharedKey.algorithm.name, 'HMAC');

        await assert.rejects(
            subtle.generateKey({ name: 'ML-KEM-768' }, true, ['encapsulateBits']),
            /decapsulate/
        );
    });

    it('rejects hybrid key material and group element edge cases', async () => {
        for (const test of HYBRID) {
            const pair = await generatePqc(test.name);
            const rawPublic = Buffer.from(await subtle.exportKey('raw-public', pair.publicKey));
            const seed = Buffer.from(await subtle.exportKey('raw-seed', pair.privateKey));

            await assert.rejects(
                subtle.importKey('raw-public', rawPublic.subarray(0, rawPublic.byteLength - 1),
                    { name: test.name }, true, ['encapsulateBits']),
                /length|key/
            );
            await assert.rejects(
                subtle.importKey('raw-seed', seed.subarray(1), { name: test.name }, true, ['decapsulateBits']),
                /length|seed|key/
            );
            await assert.rejects(
                subtle.importKey('raw-public', rawPublic, { name: test.name }, true, ['decapsulateBits']),
                /usage/
            );
            await assert.rejects(
                subtle.importKey('raw-seed', seed, { name: test.name }, true, ['encapsulateBits']),
                /usage/
            );
            await assert.rejects(subtle.exportKey('spki', pair.publicKey), /spki|support/);
            await assert.rejects(subtle.exportKey('pkcs8', pair.privateKey), /pkcs8|support/);
            await assert.rejects(subtle.importKey('raw', rawPublic, { name: test.name }, true, ['encapsulateBits']), /raw|format|support/);
            await assert.rejects(subtle.importKey('raw-private', seed, { name: test.name }, true, ['decapsulateBits']), /raw-private|format|support/);

            const jwk = await subtle.exportKey('jwk', pair.privateKey);
            await assert.rejects(
                subtle.importKey('jwk', { ...jwk, alg: 'ML-KEM-768' }, { name: test.name }, true, ['decapsulateBits']),
                /alg|algorithm|key/
            );
            await assert.rejects(
                subtle.importKey('jwk', { ...jwk, kty: 'OKP' }, { name: test.name }, true, ['decapsulateBits']),
                /kty|AKP|key/
            );
            const badPub = Buffer.from(jwk.pub, 'base64url');
            badPub[0] ^= 0x01;
            await assert.rejects(
                subtle.importKey('jwk', { ...jwk, pub: badPub.toString('base64url') }, { name: test.name }, true, ['decapsulateBits']),
                /key|public|seed/
            );

            if (test.groupLength !== 32) {
                const nonCanonical = Buffer.from(rawPublic);
                const pointOffset = nonCanonical.byteLength - test.groupLength;
                nonCanonical[pointOffset] = 0x06 | (nonCanonical[nonCanonical.byteLength - 1] & 1);
                await assert.rejects(
                    subtle.importKey('raw-public', nonCanonical, { name: test.name }, true, ['encapsulateBits']),
                    /uncompressed|public|key/
                );
            }

            const encapsulated = await subtle.encapsulateBits({ name: test.name }, pair.publicKey);
            const badCiphertext = Buffer.from(encapsulated.ciphertext);
            badCiphertext.fill(0, badCiphertext.byteLength - test.groupLength);
            await assert.rejects(
                subtle.decapsulateBits({ name: test.name }, pair.privateKey, badCiphertext),
                /encoding|key|ciphertext|operation|DERIVE/i
            );

            if (test.groupLength !== 32) {
                const nonCanonicalCiphertext = Buffer.from(encapsulated.ciphertext);
                const offset = nonCanonicalCiphertext.byteLength - test.groupLength;
                nonCanonicalCiphertext[offset] = 0x06 | (nonCanonicalCiphertext[nonCanonicalCiphertext.byteLength - 1] & 1);
                await assert.rejects(
                    subtle.decapsulateBits({ name: test.name }, pair.privateKey, nonCanonicalCiphertext),
                    /uncompressed|public|key|ciphertext/i
                );
            }
        }
    });

    it('supports hybrid implicit rejection and preserves usage order', async () => {
        for (const test of HYBRID) {
            const pair = await subtle.generateKey({ name: test.name }, true,
                ['encapsulateKey', 'encapsulateBits', 'decapsulateKey', 'decapsulateBits']);
            assert.deepStrictEqual(pair.publicKey.usages, ['encapsulateKey', 'encapsulateBits']);
            assert.deepStrictEqual(pair.privateKey.usages, ['decapsulateKey', 'decapsulateBits']);

            const encapsulated = await subtle.encapsulateBits({ name: test.name }, pair.publicKey);
            const implicit = Buffer.from(encapsulated.ciphertext);
            implicit.fill(0, 0, implicit.byteLength - test.groupLength);

            const first = await subtle.decapsulateBits({ name: test.name }, pair.privateKey, implicit);
            const second = await subtle.decapsulateBits({ name: test.name }, pair.privateKey, implicit);
            assert.strictEqual(first.byteLength, 32);
            assert.ok(Buffer.from(first).equals(Buffer.from(second)));
            assert.strictEqual(Buffer.from(first).equals(Buffer.from(encapsulated.sharedKey)), false);
        }
    });
});
