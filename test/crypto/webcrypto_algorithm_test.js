// CryptoKey.algorithm exact shapes. The getter used to treat the
// CALL_RETURN_NULL "no such field" result as a value and leak the previous
// field into the next one (namedCurve/length), so each case pins the exact
// own-property set instead of only checking the fields it cares about.
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');

function shape(algorithm) {
    return Object.assign({}, algorithm);
}

describe("webcrypto", () => {
    describe("CryptoKey.algorithm", () => {
        it("should report exactly {name, namedCurve} for ECDSA keys", async () => {
            const pair = await crypto.subtle.generateKey(
                { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);

            assert.deepStrictEqual(shape(pair.privateKey.algorithm),
                { name: 'ECDSA', namedCurve: 'P-256' });
            assert.deepStrictEqual(shape(pair.publicKey.algorithm),
                { name: 'ECDSA', namedCurve: 'P-256' });
        });

        it("should report exactly {name, namedCurve} for ECDH keys", async () => {
            const pair = await crypto.subtle.generateKey(
                { name: 'ECDH', namedCurve: 'P-384' }, true, ['deriveBits']);

            assert.deepStrictEqual(shape(pair.privateKey.algorithm),
                { name: 'ECDH', namedCurve: 'P-384' });
        });

        it("should report exactly {name} for Ed25519 keys", async () => {
            const pair = await crypto.subtle.generateKey(
                { name: 'Ed25519' }, true, ['sign', 'verify']);

            assert.deepStrictEqual(shape(pair.privateKey.algorithm), { name: 'Ed25519' });
            assert.deepStrictEqual(shape(pair.publicKey.algorithm), { name: 'Ed25519' });
        });

        it("should report the resolved length and hash for generated HMAC keys", async () => {
            const key = await crypto.subtle.generateKey(
                { name: 'HMAC', hash: 'SHA-256', length: 256 }, true, ['sign']);

            assert.deepStrictEqual(shape(key.algorithm), {
                name: 'HMAC',
                length: 256,
                hash: { name: 'SHA-256' }
            });
        });

        it("should report the block size when the HMAC length is omitted", async () => {
            // SHA-1 block size: 512 bits
            const key = await crypto.subtle.generateKey(
                { name: 'HMAC', hash: 'SHA-1' }, true, ['sign']);

            assert.deepStrictEqual(shape(key.algorithm), {
                name: 'HMAC',
                length: 512,
                hash: { name: 'SHA-1' }
            });
        });

        it("should report the material length for imported HMAC keys", async () => {
            const key = await crypto.subtle.importKey('raw', Buffer.from('key'),
                { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']);

            const algorithm = shape(key.algorithm);
            assert.deepStrictEqual(algorithm, {
                name: 'HMAC',
                length: 24,
                hash: { name: 'SHA-256' }
            });
            assert.strictEqual(algorithm.namedCurve, undefined);
        });

        it("should not invent length for imported EC keys", async () => {
            const pair = await crypto.subtle.generateKey(
                { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
            const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
            const imported = await crypto.subtle.importKey('jwk', jwk,
                { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify']);

            assert.deepStrictEqual(shape(imported.algorithm),
                { name: 'ECDSA', namedCurve: 'P-256' });
        });
    });
});
