// AES-CTR/CBC/GCM/KW through the WebCrypto subtle API, with the deterministic
// vectors also produced by Node.js 25 (same key/IV/data => same bytes).
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');

const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

const KEY_128 = Buffer.from('000102030405060708090a0b0c0d0e0f', 'hex');
const KEY_256 = Buffer.from('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f', 'hex');
const IV_12 = Buffer.from('000102030405060708090a0b', 'hex');
const IV_16 = Buffer.from('000102030405060708090a0b0c0d0e0f', 'hex');
const DATA = Buffer.from('The quick brown fox jumps over the lazy dog');
const AAD = Buffer.from('feedface', 'hex');

async function importAes(raw, name, usages) {
    return crypto.subtle.importKey('raw', raw, { name }, true, usages);
}

describe("webcrypto", () => {
    describe("AES", () => {
        it("should import a raw key and derive the length from the material", async () => {
            for (const raw of [KEY_128, KEY_256]) {
                const key = await importAes(raw, 'AES-GCM', ['encrypt', 'decrypt']);
                assert.strictEqual(key.type, 'secret');
                assert.deepStrictEqual(Object.assign({}, key.algorithm), {
                    name: 'AES-GCM',
                    length: raw.length * 8
                });
            }
        });

        it("should reject raw key material of an invalid length", async () => {
            await assert.rejects(
                crypto.subtle.importKey('raw', Buffer.alloc(15), { name: 'AES-GCM' }, true, ['encrypt']));
        });

        it("should require a length for generateKey", async () => {
            await assert.rejects(
                crypto.subtle.generateKey({ name: 'AES-GCM' }, true, ['encrypt']));
            await assert.rejects(
                crypto.subtle.generateKey({ name: 'AES-GCM', length: 512 }, true, ['encrypt']));
        });

        it("should match the Node reference ciphertext for AES-GCM", async () => {
            const key = await importAes(KEY_256, 'AES-GCM', ['encrypt', 'decrypt']);
            const ciphertext = Buffer.from(await crypto.subtle.encrypt(
                { name: 'AES-GCM', iv: IV_12, additionalData: AAD }, key, DATA));

            assert.strictEqual(ciphertext.toString('hex'),
                '136ab33bb490ab78e661f5f9de9e164de5b9ff149a0e320c4b478af3781b20c669758e90cebb' +
                '6bb810cb18dbddc60fff83e72915d313d1a35b4aca');

            const plaintext = Buffer.from(await crypto.subtle.decrypt(
                { name: 'AES-GCM', iv: IV_12, additionalData: AAD }, key, ciphertext));
            assert.deepStrictEqual(plaintext, DATA);
        });

        it("should match the Node reference ciphertext for AES-CBC", async () => {
            const key = await importAes(KEY_256, 'AES-CBC', ['encrypt', 'decrypt']);
            const ciphertext = Buffer.from(await crypto.subtle.encrypt(
                { name: 'AES-CBC', iv: IV_16 }, key, DATA));

            assert.strictEqual(ciphertext.toString('hex'),
                '4846f83aa211e239aa62a21f527f089ee9ddbead30ee15d4e79b607a621b97be038b06d28923' +
                'c94bca2c60df36761146');

            const plaintext = Buffer.from(await crypto.subtle.decrypt(
                { name: 'AES-CBC', iv: IV_16 }, key, ciphertext));
            assert.deepStrictEqual(plaintext, DATA);
        });

        it("should match the Node reference ciphertext for AES-CTR", async () => {
            const key = await importAes(KEY_128, 'AES-CTR', ['encrypt', 'decrypt']);
            const ciphertext = Buffer.from(await crypto.subtle.encrypt(
                { name: 'AES-CTR', counter: IV_16, length: 64 }, key, DATA));

            assert.strictEqual(ciphertext.toString('hex'),
                '5efc6e95301b99269ae3f62aa924847a640c94b40c6d1fe6e9fa92792ed62fa87248b4df7066' +
                'dcd8d9adaf');

            const plaintext = Buffer.from(await crypto.subtle.decrypt(
                { name: 'AES-CTR', counter: IV_16, length: 64 }, key, ciphertext));
            assert.deepStrictEqual(plaintext, DATA);
        });

        it("should match the RFC 3394 AES-KW vector", async () => {
            const wrappingKey = await importAes(KEY_128, 'AES-KW', ['wrapKey', 'unwrapKey']);
            const target = await importAes(Buffer.from('00112233445566778899aabbccddeeff', 'hex'),
                'AES-GCM', ['encrypt']);

            const wrapped = Buffer.from(await crypto.subtle.wrapKey('raw', target, wrappingKey, 'AES-KW'));
            assert.strictEqual(wrapped.toString('hex'),
                '1fa68b0a8112b447aef34bd8fb5a7b829d3e862371d2cfe5');

            const unwrapped = await crypto.subtle.unwrapKey('raw', wrapped, wrappingKey,
                'AES-KW', { name: 'AES-GCM', length: 128 }, true, ['encrypt']);
            assert.strictEqual(unwrapped.type, 'secret');
            assert.deepStrictEqual(Object.assign({}, unwrapped.algorithm), {
                name: 'AES-GCM',
                length: 128
            });
        });

        it("should round-trip every AES mode and key length", async () => {
            const cases = [
                { name: 'AES-GCM', params: { iv: IV_12 } },
                { name: 'AES-CBC', params: { iv: IV_16 } },
                { name: 'AES-CTR', params: { counter: IV_16, length: 64 } }
            ];

            for (const { name, params } of cases) {
                for (const bits of [128, 192, 256]) {
                    const key = await crypto.subtle.generateKey(
                        { name, length: bits }, true, ['encrypt', 'decrypt']);
                    const algorithm = Object.assign({ name }, params);
                    const ciphertext = await crypto.subtle.encrypt(algorithm, key, DATA);
                    const plaintext = await crypto.subtle.decrypt(algorithm, key, ciphertext);
                    assert.deepStrictEqual(Buffer.from(plaintext), DATA);
                }
            }
        });

        it("should round-trip AES-GCM with additionalData and tag lengths", async () => {
            const key = await importAes(KEY_256, 'AES-GCM', ['encrypt', 'decrypt']);

            for (const tagLength of [32, 64, 96, 104, 112, 120, 128]) {
                const algorithm = { name: 'AES-GCM', iv: IV_12, additionalData: AAD, tagLength };
                const ciphertext = Buffer.from(await crypto.subtle.encrypt(algorithm, key, DATA));
                assert.strictEqual(ciphertext.length, DATA.length + tagLength / 8);

                const plaintext = await crypto.subtle.decrypt(algorithm, key, ciphertext);
                assert.deepStrictEqual(Buffer.from(plaintext), DATA);
            }
        });

        it("should reject a corrupted AES-GCM tag instead of returning plaintext", async () => {
            const key = await importAes(KEY_256, 'AES-GCM', ['encrypt', 'decrypt']);
            const algorithm = { name: 'AES-GCM', iv: IV_12, additionalData: AAD };
            const ciphertext = Buffer.from(await crypto.subtle.encrypt(algorithm, key, DATA));

            ciphertext[ciphertext.length - 1] ^= 0xff;
            await assert.rejects(crypto.subtle.decrypt(algorithm, key, ciphertext));
        });

        it("should reject malformed IV/counter sizes", async () => {
            const key = await importAes(KEY_256, 'AES-CBC', ['encrypt', 'decrypt']);
            await assert.rejects(
                crypto.subtle.encrypt({ name: 'AES-CBC', iv: Buffer.alloc(12) }, key, DATA),
                /16 bytes/);

            const ctr = await importAes(KEY_128, 'AES-CTR', ['encrypt', 'decrypt']);
            await assert.rejects(
                crypto.subtle.encrypt({ name: 'AES-CTR', counter: Buffer.alloc(12), length: 64 }, ctr, DATA),
                /16 bytes/);
            await assert.rejects(
                crypto.subtle.encrypt({ name: 'AES-CTR', counter: IV_16, length: 129 }, ctr, DATA),
                /between 1 and 128/);
        });

        it("should enforce the key usages of each mode", async () => {
            const encryptOnly = await importAes(KEY_256, 'AES-GCM', ['encrypt']);
            const algorithm = { name: 'AES-GCM', iv: IV_12 };

            const ciphertext = await crypto.subtle.encrypt(algorithm, encryptOnly, DATA);
            await assert.rejects(
                crypto.subtle.decrypt(algorithm, encryptOnly, ciphertext));

            const kw = await crypto.subtle.generateKey(
                { name: 'AES-KW', length: 128 }, true, ['wrapKey', 'unwrapKey']);
            await assert.rejects(
                crypto.subtle.encrypt({ name: 'AES-KW' }, kw, DATA));
        });

        it("should reject a key of another AES mode", async () => {
            const key = await importAes(KEY_256, 'AES-CBC', ['encrypt', 'decrypt']);
            await assert.rejects(
                crypto.subtle.encrypt({ name: 'AES-GCM', iv: IV_12 }, key, DATA));
        });

        it("should export raw bytes and a JWK carrying alg", async () => {
            const key = await importAes(KEY_256, 'AES-GCM', ['encrypt', 'decrypt']);

            const raw = Buffer.from(await crypto.subtle.exportKey('raw', key));
            assert.deepStrictEqual(raw, KEY_256);

            const jwk = await crypto.subtle.exportKey('jwk', key);
            assert.strictEqual(jwk.kty, 'oct');
            assert.strictEqual(jwk.k, KEY_256.toString('base64url'));
            assert.strictEqual(jwk.alg, 'A256GCM');

            const imported = await crypto.subtle.importKey('jwk', jwk,
                { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
            assert.strictEqual(imported.algorithm.length, 256);
        });

        it("should wrap and unwrap a JWK with AES-KW", async () => {
            const wrappingKey = await importAes(KEY_128, 'AES-KW', ['wrapKey', 'unwrapKey']);
            const target = await importAes(KEY_256, 'AES-CBC', ['encrypt', 'decrypt']);

            const wrapped = await crypto.subtle.wrapKey('jwk', target, wrappingKey, 'AES-KW');
            const unwrapped = await crypto.subtle.unwrapKey('jwk', wrapped, wrappingKey,
                'AES-KW', { name: 'AES-CBC' }, true, ['encrypt', 'decrypt']);

            assert.deepStrictEqual(Object.assign({}, unwrapped.algorithm), {
                name: 'AES-CBC',
                length: 256
            });

            const ciphertext = await crypto.subtle.encrypt(
                { name: 'AES-CBC', iv: IV_16 }, unwrapped, DATA);
            assert.deepStrictEqual(
                Buffer.from(await crypto.subtle.decrypt(
                    { name: 'AES-CBC', iv: IV_16 }, unwrapped, ciphertext)),
                DATA);
        });

        it("should refuse to wrap a non-extractable key", async () => {
            const wrappingKey = await importAes(KEY_128, 'AES-KW', ['wrapKey', 'unwrapKey']);
            const key = await crypto.subtle.generateKey(
                { name: 'AES-GCM', length: 128 }, false, ['encrypt']);

            await assert.rejects(
                crypto.subtle.wrapKey('raw', key, wrappingKey, 'AES-KW'),
                /not extractable/);
        });

        it("should support the fibjs Sync/Async aliases", async () => {
            if (!isFibjs)
                return;

            const key = await importAes(KEY_256, 'AES-GCM', ['encrypt', 'decrypt']);
            const algorithm = { name: 'AES-GCM', iv: IV_12 };

            const viaSync = Buffer.from(crypto.subtle.encryptSync(algorithm, key, DATA));
            const viaAwait = Buffer.from(await crypto.subtle.encrypt(algorithm, key, DATA));
            const viaAsync = Buffer.from(await crypto.subtle.encryptAsync(algorithm, key, DATA));

            assert.deepStrictEqual(viaSync, viaAwait);
            assert.deepStrictEqual(viaAsync, viaAwait);
        });
    });
});
