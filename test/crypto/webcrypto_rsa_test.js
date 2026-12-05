// RSA-OAEP / RSASSA-PKCS1-v1_5 / RSA-PSS through the WebCrypto subtle API.
// The round trips and the key shapes follow Node.js 25, so the file also runs
// under Node.
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');

const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

const EXPONENT = new Uint8Array([1, 0, 1]);
const MESSAGE = Buffer.from('The quick brown fox jumps over the lazy dog');

function keyGenParams(name, hash = 'SHA-256', bits = 1024) {
    return { name, modulusLength: bits, publicExponent: EXPONENT, hash };
}

async function generate(name, usages, hash = 'SHA-256') {
    return crypto.subtle.generateKey(keyGenParams(name, hash), true, usages);
}

describe("webcrypto", () => {
    describe("RSA", () => {
        it("should generate an RSA signing pair and distribute the usages", async () => {
            for (const name of ['RSASSA-PKCS1-v1_5', 'RSA-PSS']) {
                const pair = await generate(name, ['sign', 'verify']);

                assert.deepStrictEqual(pair.privateKey.usages, ['sign']);
                assert.deepStrictEqual(pair.publicKey.usages, ['verify']);
                assert.strictEqual(pair.privateKey.type, 'private');
                assert.strictEqual(pair.publicKey.type, 'public');

                const algorithm = pair.privateKey.algorithm;
                assert.strictEqual(algorithm.name, name);
                assert.strictEqual(algorithm.modulusLength, 1024);
                assert.deepStrictEqual(Buffer.from(algorithm.publicExponent), Buffer.from(EXPONENT));
                assert.deepStrictEqual(Object.assign({}, algorithm.hash), { name: 'SHA-256' });
            }
        });

        it("should generate an RSA-OAEP pair and distribute the usages", async () => {
            const pair = await generate('RSA-OAEP',
                ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']);

            assert.deepStrictEqual(pair.privateKey.usages.slice().sort(),
                ['decrypt', 'unwrapKey']);
            assert.deepStrictEqual(pair.publicKey.usages.slice().sort(),
                ['encrypt', 'wrapKey']);
            assert.strictEqual(pair.privateKey.algorithm.name, 'RSA-OAEP');
        });

        it("should reject a pair that would leave the private key without usages", async () => {
            await assert.rejects(generate('RSA-OAEP', ['encrypt']));
            await assert.rejects(generate('RSA-OAEP', ['wrapKey']));
            await assert.rejects(generate('RSASSA-PKCS1-v1_5', ['verify']));
        });

        it("should sign and verify with RSASSA-PKCS1-v1_5", async () => {
            const pair = await generate('RSASSA-PKCS1-v1_5', ['sign', 'verify']);
            const signature = await crypto.subtle.sign(
                { name: 'RSASSA-PKCS1-v1_5' }, pair.privateKey, MESSAGE);

            assert.strictEqual(signature.byteLength, 1024 / 8);
            assert.strictEqual(await crypto.subtle.verify(
                { name: 'RSASSA-PKCS1-v1_5' }, pair.publicKey, signature, MESSAGE), true);
            assert.strictEqual(await crypto.subtle.verify(
                { name: 'RSASSA-PKCS1-v1_5' }, pair.publicKey, signature,
                Buffer.from('tampered')), false);
        });

        it("should sign and verify with RSA-PSS and saltLength", async () => {
            const pair = await generate('RSA-PSS', ['sign', 'verify']);
            const signature = await crypto.subtle.sign(
                { name: 'RSA-PSS', saltLength: 32 }, pair.privateKey, MESSAGE);

            assert.strictEqual(signature.byteLength, 1024 / 8);
            assert.strictEqual(await crypto.subtle.verify(
                { name: 'RSA-PSS', saltLength: 32 }, pair.publicKey, signature, MESSAGE), true);
            assert.strictEqual(await crypto.subtle.verify(
                { name: 'RSA-PSS', saltLength: 32 }, pair.publicKey, signature,
                Buffer.from('tampered')), false);
        });

        it("should require saltLength for RSA-PSS", async () => {
            const pair = await generate('RSA-PSS', ['sign', 'verify']);
            await assert.rejects(
                crypto.subtle.sign({ name: 'RSA-PSS' }, pair.privateKey, MESSAGE));
        });

        it("should encrypt and decrypt with RSA-OAEP", async () => {
            const pair = await generate('RSA-OAEP', ['encrypt', 'decrypt']);
            const ciphertext = await crypto.subtle.encrypt(
                { name: 'RSA-OAEP' }, pair.publicKey, MESSAGE);

            assert.strictEqual(ciphertext.byteLength, 1024 / 8);
            assert.deepStrictEqual(Buffer.from(await crypto.subtle.decrypt(
                { name: 'RSA-OAEP' }, pair.privateKey, ciphertext)), MESSAGE);
        });

        it("should support an RSA-OAEP label", async () => {
            const pair = await generate('RSA-OAEP', ['encrypt', 'decrypt']);
            const label = Buffer.from('label');
            const algorithm = { name: 'RSA-OAEP', label };
            const ciphertext = await crypto.subtle.encrypt(algorithm, pair.publicKey, MESSAGE);

            assert.deepStrictEqual(Buffer.from(await crypto.subtle.decrypt(
                algorithm, pair.privateKey, ciphertext)), MESSAGE);
        });

        it("should reject the wrong RSA scheme", async () => {
            const pair = await generate('RSA-OAEP', ['encrypt', 'decrypt']);
            await assert.rejects(
                crypto.subtle.sign({ name: 'RSASSA-PKCS1-v1_5' }, pair.privateKey, MESSAGE));
            await assert.rejects(
                crypto.subtle.encrypt({ name: 'RSA-OAEP' }, pair.privateKey, MESSAGE));
            await assert.rejects(
                crypto.subtle.encrypt({ name: 'AES-GCM', iv: Buffer.alloc(12) }, pair.publicKey, MESSAGE));
        });

        it("should import and export RSA keys as JWK", async () => {
            const pair = await generate('RSA-OAEP', ['encrypt', 'decrypt']);

            const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
            assert.strictEqual(jwk.kty, 'RSA');
            assert.strictEqual(jwk.alg, 'RSA-OAEP-256');
            for (const field of ['n', 'e', 'd', 'p', 'q', 'dp', 'dq', 'qi'])
                assert.strictEqual(typeof jwk[field], 'string');

            const imported = await crypto.subtle.importKey('jwk', jwk,
                { name: 'RSA-OAEP', hash: 'SHA-256' }, true, ['decrypt']);
            assert.strictEqual(imported.algorithm.modulusLength, 1024);
            assert.deepStrictEqual(Buffer.from(imported.algorithm.publicExponent),
                Buffer.from(EXPONENT));

            const ciphertext = await crypto.subtle.encrypt(
                { name: 'RSA-OAEP' }, pair.publicKey, MESSAGE);
            assert.deepStrictEqual(Buffer.from(await crypto.subtle.decrypt(
                { name: 'RSA-OAEP' }, imported, ciphertext)), MESSAGE);
        });

        it("should import and export spki/pkcs8", async () => {
            const pair = await generate('RSASSA-PKCS1-v1_5', ['sign', 'verify']);
            const spki = await crypto.subtle.exportKey('spki', pair.publicKey);
            const pkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey);

            const publicKey = await crypto.subtle.importKey('spki', spki,
                { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, true, ['verify']);
            const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8,
                { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, true, ['sign']);

            const signature = await crypto.subtle.sign(
                { name: 'RSASSA-PKCS1-v1_5' }, privateKey, MESSAGE);
            assert.strictEqual(await crypto.subtle.verify(
                { name: 'RSASSA-PKCS1-v1_5' }, publicKey, signature, MESSAGE), true);
        });

        it("should wrap and unwrap an AES key with RSA-OAEP", async () => {
            const pair = await generate('RSA-OAEP', ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']);
            const aes = await crypto.subtle.generateKey(
                { name: 'AES-GCM', length: 256 }, true, ['encrypt']);

            const wrapped = await crypto.subtle.wrapKey('raw', aes, pair.publicKey, 'RSA-OAEP');
            const unwrapped = await crypto.subtle.unwrapKey('raw', wrapped, pair.privateKey,
                'RSA-OAEP', { name: 'AES-GCM', length: 256 }, true, ['encrypt']);

            assert.deepStrictEqual(Object.assign({}, unwrapped.algorithm), {
                name: 'AES-GCM',
                length: 256
            });
        });

        it("should enforce the key usages and key type", async () => {
            const pair = await generate('RSA-OAEP', ['encrypt', 'decrypt']);
            const ciphertext = await crypto.subtle.encrypt(
                { name: 'RSA-OAEP' }, pair.publicKey, MESSAGE);

            await assert.rejects(
                crypto.subtle.decrypt({ name: 'RSA-OAEP' }, pair.publicKey, ciphertext));
            await assert.rejects(
                crypto.subtle.encrypt({ name: 'RSA-OAEP' }, pair.privateKey, MESSAGE));
        });

        it("should support the fibjs Sync/Async aliases", async () => {
            if (!isFibjs)
                return;

            const pair = await generate('RSASSA-PKCS1-v1_5', ['sign', 'verify']);
            const algorithm = { name: 'RSASSA-PKCS1-v1_5' };

            const signature = Buffer.from(
                crypto.subtle.signSync(algorithm, pair.privateKey, MESSAGE));
            assert.strictEqual(crypto.subtle.verifySync(
                algorithm, pair.publicKey, signature, MESSAGE), true);
        });
    });
});
