// WebCrypto parameter shapes and fibjs extensions.
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');

// Detect if running in fibjs or nodejs
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

// JIT-less builds (iOS/iPadOS compile V8 with V8_JITLESS) have no WebAssembly,
// so the cases that need a WebAssembly.Memory cannot run there.
const hasWasm = typeof WebAssembly !== 'undefined';

describe("webcrypto", () => {
    describe("SubtleCrypto", () => {
        describe("ECDH deriveBits and HMAC key material", () => {
            // a single union entry must not read a slot that the current shape
            // did not write: the ECDH alternative used to dereference an absent
            // public key (crash), and generateKey(HMAC) produced a key without
            // key material, which crashed on .type / sign / verify
            it("should reject an ECDH algorithm without 'public'", async () => {
                const pair = await global.crypto.subtle.generateKey(
                    { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);

                await assert.rejects(
                    global.crypto.subtle.deriveBits('ECDH', pair.privateKey, 128),
                    (e) => {
                        assert.strictEqual(e.number, 20011);
                        assert.match(e.message, /public/);
                        return true;
                    });

                await assert.rejects(
                    global.crypto.subtle.deriveBits({ name: 'ECDH' }, pair.privateKey, 128),
                    (e) => e.number === 20011);
            });

            it("should still derive the same bits with a complete algorithm", async () => {
                const a = await global.crypto.subtle.generateKey(
                    { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
                const b = await global.crypto.subtle.generateKey(
                    { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);

                const s1 = await global.crypto.subtle.deriveBits(
                    { name: 'ECDH', public: b.publicKey }, a.privateKey, 128);
                const s2 = await global.crypto.subtle.deriveBits(
                    { name: 'ECDH', public: a.publicKey }, b.privateKey, 128);

                assert.strictEqual(Buffer.from(s1).toString('hex'),
                    Buffer.from(s2).toString('hex'));
            });

            it("should generate a usable HMAC key", async () => {
                const key = await global.crypto.subtle.generateKey(
                    { name: 'HMAC', hash: 'SHA-256' }, true, ['sign', 'verify']);

                assert.strictEqual(key.type, 'secret');
                assert.strictEqual(key.extractable, true);
                assert.deepStrictEqual(key.usages.slice().sort(), ['sign', 'verify']);
                // WebCrypto: without an explicit length it is the hash block size
                assert.strictEqual(key.algorithm.length, 512);

                const data = Buffer.from('the quick brown fox');
                const sig = await global.crypto.subtle.sign('HMAC', key, data);
                assert.strictEqual(
                    await global.crypto.subtle.verify('HMAC', key, sig, data), true);
                assert.strictEqual(
                    await global.crypto.subtle.verify('HMAC', key, sig, Buffer.from('other')), false);
            });

            it("should honor the HMAC length and export the raw material", async () => {
                // the length is in bits, the export is length / 8 bytes
                const key = await global.crypto.subtle.generateKey(
                    { name: 'HMAC', hash: 'SHA-1', length: 256 }, true, ['sign']);

                assert.strictEqual(key.algorithm.length, 256);
                const raw = await global.crypto.subtle.exportKey('raw', key);
                assert.strictEqual(raw.byteLength, 32);

                await assert.rejects(
                    global.crypto.subtle.generateKey(
                        { name: 'HMAC', hash: 'SHA-256', length: -8 }, true, ['sign']),
                    (e) => e.number === 20011);
            });
        });

        describe("String Algorithm Parameter Compatibility", () => {
            it("should support string algorithm in generateKey", async () => {
                const key = await global.crypto.subtle.generateKey(
                    "Ed25519",  // String format
                    true,
                    ["sign", "verify"]
                );

                assert(key.privateKey instanceof CryptoKey);
                assert(key.publicKey instanceof CryptoKey);
                assert.strictEqual(key.privateKey.algorithm.name, "Ed25519");
                assert.strictEqual(key.publicKey.algorithm.name, "Ed25519");
            });

            it("should support string algorithm in sign/verify", async () => {
                const key = await global.crypto.subtle.generateKey(
                    { name: "Ed25519" },
                    true,
                    ["sign", "verify"]
                );

                const data = new Uint8Array([1, 2, 3, 4]);

                // Sign with string algorithm
                const signature = await global.crypto.subtle.sign(
                    "Ed25519",  // String format
                    key.privateKey,
                    data
                );

                // Verify with string algorithm
                const isValid = await global.crypto.subtle.verify(
                    "Ed25519",  // String format
                    key.publicKey,
                    signature,
                    data
                );

                assert.strictEqual(isValid, true);
            });

            it("should support string algorithm in importKey", async () => {
                const key = await global.crypto.subtle.generateKey(
                    { name: "Ed25519" },
                    true,
                    ["sign", "verify"]
                );

                const rawKey = await global.crypto.subtle.exportKey("raw", key.publicKey);

                const importedKey = await global.crypto.subtle.importKey(
                    "raw",
                    rawKey,
                    "Ed25519",  // String format
                    true,
                    ["verify"]
                );

                assert(importedKey instanceof CryptoKey);
                assert.strictEqual(importedKey.algorithm.name, "Ed25519");
                assert.strictEqual(importedKey.type, "public");
            });

            it("should support mixed string/object formats", async () => {
                // Generate key with string
                const key1 = await global.crypto.subtle.generateKey(
                    "Ed25519",
                    true,
                    ["sign", "verify"]
                );

                // Generate key with object
                const key2 = await global.crypto.subtle.generateKey(
                    { name: "Ed25519" },
                    true,
                    ["sign", "verify"]
                );

                const data = new Uint8Array([1, 2, 3, 4]);

                // Sign with string, verify with object
                const sig1 = await global.crypto.subtle.sign("Ed25519", key1.privateKey, data);
                const valid1 = await global.crypto.subtle.verify({ name: "Ed25519" }, key1.publicKey, sig1, data);

                // Sign with object, verify with string
                const sig2 = await global.crypto.subtle.sign({ name: "Ed25519" }, key2.privateKey, data);
                const valid2 = await global.crypto.subtle.verify("Ed25519", key2.publicKey, sig2, data);

                assert.strictEqual(valid1, true);
                assert.strictEqual(valid2, true);
            });
        });
    });
});

describe("webcrypto", () => {
    if (isFibjs) {
        describe("fibjs Enhanced WebCrypto Features", () => {
            // Pre-generated test key pair for cross-module compatibility testing
            const testKeys = crypto.generateKeyPairSync("ec", {
                namedCurve: "P-256",
                publicKeyEncoding: {
                    format: "jwk"
                },
                privateKeyEncoding: {
                    format: "jwk"
                }
            });

            describe("Enhanced JWK Compatibility", () => {
                it("should support exact JWK import/export compatibility", async () => {
                    const importedPublicKey = await global.crypto.subtle.importKey("jwk", testKeys.publicKey, {
                        name: "ECDSA",
                        namedCurve: "P-256"
                    }, true, ["verify"]);

                    const importedPrivateKey = await global.crypto.subtle.importKey("jwk", testKeys.privateKey, {
                        name: "ECDSA",
                        namedCurve: "P-256"
                    }, true, ["sign"]);

                    const exportedPublicKey = await global.crypto.subtle.exportKey("jwk", importedPublicKey);
                    const exportedPrivateKey = await global.crypto.subtle.exportKey("jwk", importedPrivateKey);

                    // In fibjs, expect exact JWK match
                    assert.deepStrictEqual(exportedPublicKey, testKeys.publicKey);
                    assert.deepStrictEqual(exportedPrivateKey, testKeys.privateKey);
                });
            });

            describe("Enhanced Raw Format Support", () => {
                it("should export raw format compatible with Node.js crypto", async () => {
                    const importedPublicKey = await global.crypto.subtle.importKey("jwk", testKeys.publicKey, {
                        name: "ECDSA",
                        namedCurve: "P-256"
                    }, true, ["verify"]);

                    const exportedPublicKey = await global.crypto.subtle.exportKey("raw", importedPublicKey);

                    // In fibjs, we can directly compare with Node.js crypto raw export
                    const pk = crypto.createPublicKey({
                        key: testKeys.publicKey
                    });

                    const nodeRawKey = pk.export({ format: "raw" });
                    assert.deepStrictEqual(new Uint8Array(exportedPublicKey), new Uint8Array(nodeRawKey));
                });

                it("should import raw format from Node.js crypto", async () => {
                    const pk = crypto.createPublicKey({
                        key: testKeys.publicKey,
                        format: 'jwk'
                    });

                    // In fibjs, Node.js crypto supports raw export directly
                    const rawKey = pk.export({ format: "raw" });

                    const importedPublicKey = await global.crypto.subtle.importKey("raw", rawKey, {
                        name: "ECDSA",
                        namedCurve: "P-256"
                    }, true, ["verify"]);

                    const exportedPublicKey = await global.crypto.subtle.exportKey("jwk", importedPublicKey);

                    // Compare key components
                    assert.strictEqual(exportedPublicKey.kty, testKeys.publicKey.kty);
                    assert.strictEqual(exportedPublicKey.crv, testKeys.publicKey.crv);
                    assert.strictEqual(exportedPublicKey.x, testKeys.publicKey.x);
                    assert.strictEqual(exportedPublicKey.y, testKeys.publicKey.y);
                });
            });

            describe("Enhanced Algorithm Support", () => {
                it("should handle case-insensitive algorithm names in sign/verify", async () => {
                    const privateKey = await global.crypto.subtle.importKey("jwk", testKeys.privateKey, {
                        name: "ECDSA",
                        namedCurve: "P-256"
                    }, true, ["sign"]);

                    const publicKey = await global.crypto.subtle.importKey("jwk", testKeys.publicKey, {
                        name: "ECDSA",
                        namedCurve: "P-256"
                    }, true, ["verify"]);

                    const data = new Uint8Array([1, 2, 3, 4]);

                    // Test with lowercase algorithm name
                    const signature = await global.crypto.subtle.sign({
                        name: "ecdsa",  // lowercase
                        hash: "SHA-256"
                    }, privateKey, data);

                    const verified = await global.crypto.subtle.verify({
                        name: "ecdsa",  // lowercase
                        hash: "SHA-256"
                    }, publicKey, signature, data);

                    assert.strictEqual(verified, true);
                });
            });
        });
    }    // Pre-generated test key pair for cross-module compatibility testing
});
