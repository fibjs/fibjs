// PBKDF2 / HKDF deriveBits and deriveKey, with the RFC 6070 / RFC 5869
// vectors. The same file runs under Node.js 25.
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');

const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

describe("webcrypto", () => {
    describe("KDF", () => {
        it("should import a PBKDF2 key from raw bytes", async () => {
            const key = await crypto.subtle.importKey('raw', Buffer.from('password'),
                { name: 'PBKDF2' }, false, ['deriveBits', 'deriveKey']);

            assert.strictEqual(key.type, 'secret');
            assert.strictEqual(key.extractable, false);
            assert.deepStrictEqual(Object.assign({}, key.algorithm), { name: 'PBKDF2' });
        });

        it("should reject an extractable KDF key and JWK import", async () => {
            await assert.rejects(
                crypto.subtle.importKey('raw', Buffer.from('password'),
                    { name: 'PBKDF2' }, true, ['deriveBits']));

            const jwk = { kty: 'oct', k: Buffer.from('password').toString('base64url') };
            await assert.rejects(
                crypto.subtle.importKey('jwk', jwk, { name: 'HKDF' }, false, ['deriveBits']));
        });

        it("should reject generateKey for a KDF", async () => {
            await assert.rejects(crypto.subtle.generateKey({ name: 'PBKDF2' }, false, ['deriveBits']));
            await assert.rejects(crypto.subtle.generateKey({ name: 'HKDF' }, false, ['deriveBits']));
        });

        it("should match the RFC 6070 PBKDF2-SHA1 vector", async () => {
            const key = await crypto.subtle.importKey('raw', Buffer.from('password'),
                { name: 'PBKDF2' }, false, ['deriveBits']);

            const bits = await crypto.subtle.deriveBits(
                { name: 'PBKDF2', salt: Buffer.from('salt'), iterations: 1, hash: 'SHA-1' },
                key, 160);

            assert.strictEqual(Buffer.from(bits).toString('hex'),
                '0c60c80f961f0e71f3a9b524af6012062fe037a6');
        });

        it("should match the RFC 5869 HKDF-SHA256 vector", async () => {
            const key = await crypto.subtle.importKey('raw', Buffer.alloc(22, 0x0b),
                { name: 'HKDF' }, false, ['deriveBits']);

            const bits = await crypto.subtle.deriveBits({
                name: 'HKDF',
                hash: 'SHA-256',
                salt: Buffer.from('000102030405060708090a0b0c', 'hex'),
                info: Buffer.from('f0f1f2f3f4f5f6f7f8f9', 'hex')
            }, key, 42 * 8);

            assert.strictEqual(Buffer.from(bits).toString('hex'),
                '3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf' +
                '34007208d5b887185865');
        });

        it("should enforce the KDF deriveBits length rules", async () => {
            const key = await crypto.subtle.importKey('raw', Buffer.from('password'),
                { name: 'PBKDF2' }, false, ['deriveBits']);
            const algorithm = {
                name: 'PBKDF2', salt: Buffer.from('salt'), iterations: 1, hash: 'SHA-1'
            };

            await assert.rejects(crypto.subtle.deriveBits(algorithm, key, 130));
            await assert.rejects(crypto.subtle.deriveBits(algorithm, key));

            const empty = await crypto.subtle.deriveBits(algorithm, key, 0);
            assert.strictEqual(empty.byteLength, 0);
        });

        it("should derive an AES key with PBKDF2 and use it", async () => {
            const password = await crypto.subtle.importKey('raw', Buffer.from('password'),
                { name: 'PBKDF2' }, false, ['deriveKey']);

            const key = await crypto.subtle.deriveKey(
                { name: 'PBKDF2', salt: Buffer.from('salt'), iterations: 1000, hash: 'SHA-256' },
                password, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);

            assert.deepStrictEqual(Object.assign({}, key.algorithm), {
                name: 'AES-GCM',
                length: 256
            });
            assert.strictEqual(key.type, 'secret');

            const iv = Buffer.alloc(12);
            const ciphertext = await crypto.subtle.encrypt(
                { name: 'AES-GCM', iv }, key, Buffer.from('data'));
            assert.deepStrictEqual(Buffer.from(await crypto.subtle.decrypt(
                { name: 'AES-GCM', iv }, key, ciphertext)), Buffer.from('data'));
        });

        it("should derive an HMAC key using the hash block size", async () => {
            const secret = await crypto.subtle.importKey('raw', Buffer.from('secret'),
                { name: 'HKDF' }, false, ['deriveKey']);

            const key = await crypto.subtle.deriveKey(
                { name: 'HKDF', hash: 'SHA-256', salt: Buffer.from('salt'), info: Buffer.alloc(0) },
                secret, { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']);

            assert.deepStrictEqual(Object.assign({}, key.algorithm), {
                name: 'HMAC',
                length: 512,
                hash: { name: 'SHA-256' }
            });

            const signature = await crypto.subtle.sign('HMAC', key, Buffer.from('data'));
            assert.strictEqual(signature.byteLength, 32);
        });

        it("should derive a key with ECDH", async () => {
            const a = await crypto.subtle.generateKey(
                { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
            const b = await crypto.subtle.generateKey(
                { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);

            const key = await crypto.subtle.deriveKey(
                { name: 'ECDH', public: b.publicKey }, a.privateKey,
                { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);

            assert.deepStrictEqual(Object.assign({}, key.algorithm), {
                name: 'AES-GCM',
                length: 256
            });

            // the HMAC default (hash block size, 512 bits) does not fit a P-256
            // shared secret, exactly like Node
            await assert.rejects(crypto.subtle.deriveKey(
                { name: 'ECDH', public: b.publicKey }, a.privateKey,
                { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']));

            const hmac = await crypto.subtle.deriveKey(
                { name: 'ECDH', public: b.publicKey }, a.privateKey,
                { name: 'HMAC', hash: 'SHA-256', length: 256 }, true, ['sign']);
            assert.strictEqual(hmac.algorithm.length, 256);
        });

        it("should mask the bits past a non-byte-aligned ECDH length", async () => {
            const a = await crypto.subtle.generateKey(
                { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
            const b = await crypto.subtle.generateKey(
                { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
            const algorithm = { name: 'ECDH', public: b.publicKey };

            const full = Buffer.from(await crypto.subtle.deriveBits(algorithm, a.privateKey));
            const truncated = Buffer.from(
                await crypto.subtle.deriveBits(algorithm, a.privateKey, 129));

            assert.strictEqual(truncated.length, 17);
            assert.deepStrictEqual(truncated.subarray(0, 16), full.subarray(0, 16));
            assert.strictEqual(truncated[16] & 0x7f, 0);
        });

        it("should reject a derivedKeyType outside AES/HMAC", async () => {
            const secret = await crypto.subtle.importKey('raw', Buffer.from('secret'),
                { name: 'HKDF' }, false, ['deriveKey']);

            await assert.rejects(crypto.subtle.deriveKey(
                { name: 'HKDF', hash: 'SHA-256', salt: Buffer.alloc(0), info: Buffer.alloc(0) },
                secret, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']));
        });

        it("should support the fibjs Sync/Async aliases", async () => {
            if (!isFibjs)
                return;

            const key = await crypto.subtle.importKey('raw', Buffer.from('password'),
                { name: 'PBKDF2' }, false, ['deriveBits', 'deriveKey']);
            const algorithm = {
                name: 'PBKDF2', salt: Buffer.from('salt'), iterations: 1, hash: 'SHA-1'
            };

            const sync = crypto.subtle.deriveBitsSync(algorithm, key, 160);
            const asyncBits = await crypto.subtle.deriveBitsAsync(algorithm, key, 160);
            assert.deepStrictEqual(Buffer.from(sync), Buffer.from(asyncBits));

            const derived = crypto.subtle.deriveKeySync(algorithm, key,
                { name: 'AES-GCM', length: 256 }, true, ['encrypt']);
            assert.deepStrictEqual(Object.assign({}, derived.algorithm), {
                name: 'AES-GCM',
                length: 256
            });
        });
    });
});
