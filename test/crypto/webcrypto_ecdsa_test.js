// WebCrypto ECDSA key operations.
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
        describe("ECDSA Key Operations", () => {
            const keyParams = {
                name: "ECDSA",
                namedCurve: "P-256"
            };

            it("should generate ECDSA key pair", async () => {
                const key = await global.crypto.subtle.generateKey(
                    keyParams,
                    true,
                    ["sign", "verify"]
                );

                assert(key.privateKey instanceof CryptoKey);
                assert(key.publicKey instanceof CryptoKey);

                // Verify key attributes
                assert.strictEqual(key.privateKey.type, "private");
                assert.strictEqual(key.publicKey.type, "public");
                assert.strictEqual(key.privateKey.algorithm.name, "ECDSA");
                assert.strictEqual(key.privateKey.algorithm.namedCurve, "P-256");
                assert.deepStrictEqual(key.privateKey.usages, ["sign"]);
                assert.deepStrictEqual(key.publicKey.usages, ["verify"]);
            });

            it("should not include 'verify' when it is not in keyUsages", async () => {
                const key = await global.crypto.subtle.generateKey(
                    keyParams,
                    true,
                    ["sign"]
                );

                assert.deepStrictEqual(key.privateKey.usages, ["sign"]);
                assert.deepStrictEqual(key.publicKey.usages, []);
            });

            it("should set public key extractable to true by default", async () => {
                const key = await global.crypto.subtle.generateKey(
                    keyParams,
                    false,
                    ["sign", "verify"]
                );

                assert.strictEqual(key.privateKey.extractable, false);
                assert.strictEqual(key.publicKey.extractable, true);
            });

            it("should throw if unsupported key type", async () => {
                await assert.rejects(async () => {
                    await global.crypto.subtle.generateKey(
                        {
                            name: "UNKNOWN",
                            namedCurve: "P-256"
                        },
                        true,
                        ["sign", "verify"]
                    );
                }, { name: 'TypeError', number: 20011 });
            });

            it("should throw if unsupported curve", async () => {
                await assert.rejects(async () => {
                    await global.crypto.subtle.generateKey(
                        {
                            name: "ECDSA",
                            namedCurve: "UNKNOWN"
                        },
                        true,
                        ["sign", "verify"]
                    );
                }, { name: 'TypeError', number: 20011 });
            });

            it("should throw if unsupported key usage", async () => {
                await assert.rejects(async () => {
                    await global.crypto.subtle.generateKey(
                        keyParams,
                        true,
                        ["sign", "verify", "encrypt"]
                    );
                }, { name: 'TypeError', number: 20011 });
            });

            it("should throw if 'sign' is not included in keyUsages", async () => {
                await assert.rejects(async () => {
                    await global.crypto.subtle.generateKey(
                        keyParams,
                        true,
                        ["verify"]
                    );
                }, { name: 'TypeError', number: 20011 });
            });

            it("should accept Uint8Array as keydata", async () => {
                const spki = new Uint8Array([
                    48, 57, 48, 19, 6, 7, 42, 134, 72, 206, 61, 2, 1, 6, 8, 42, 134, 72, 206, 61, 3, 1, 7,
                    3, 34, 0, 3, 177, 130, 208, 28, 236, 189, 76, 208, 22, 192, 87, 0, 150, 156, 100, 169,
                    16, 57, 58, 235, 105, 88, 42, 213, 60, 69, 172, 129, 233, 98, 252, 160
                ]);

                const publicKey = await global.crypto.subtle.importKey(
                    'spki',
                    spki,
                    {
                        name: "ECDSA",
                        namedCurve: "P-256"
                    },
                    true,
                    ["verify"]
                );

                assert(publicKey instanceof CryptoKey);
                assert.strictEqual(publicKey.type, "public");
            });

            it("should import/export keys in different formats", async () => {
                // Generate a key pair first
                const key = await global.crypto.subtle.generateKey(
                    keyParams,
                    true,
                    ["sign", "verify"]
                );

                // Test JWK format
                const jwkPrivate = await global.crypto.subtle.exportKey("jwk", key.privateKey);
                const jwkPublic = await global.crypto.subtle.exportKey("jwk", key.publicKey);

                assert.strictEqual(typeof jwkPrivate, "object");
                assert.strictEqual(typeof jwkPublic, "object");
                assert.strictEqual(jwkPrivate.kty, "EC");
                assert.strictEqual(jwkPublic.kty, "EC");

                // Re-import the exported keys
                const importedPrivate = await global.crypto.subtle.importKey(
                    "jwk",
                    jwkPrivate,
                    keyParams,
                    true,
                    ["sign"]
                );

                const importedPublic = await global.crypto.subtle.importKey(
                    "jwk",
                    jwkPublic,
                    keyParams,
                    true,
                    ["verify"]
                );

                assert(importedPrivate instanceof CryptoKey);
                assert(importedPublic instanceof CryptoKey);

                // Test PKCS8 format
                const pkcs8Key = await global.crypto.subtle.exportKey("pkcs8", key.privateKey);
                assert(pkcs8Key instanceof ArrayBuffer);
                const importedPkcs8Key = await global.crypto.subtle.importKey(
                    "pkcs8",
                    pkcs8Key,
                    keyParams,
                    true,
                    ["sign"]
                );
                assert(importedPkcs8Key instanceof CryptoKey);

                // Test SPKI format
                const spkiKey = await global.crypto.subtle.exportKey("spki", key.publicKey);
                assert(spkiKey instanceof ArrayBuffer);
                const importedSpkiKey = await global.crypto.subtle.importKey(
                    "spki",
                    spkiKey,
                    keyParams,
                    true,
                    ["verify"]
                );
                assert(importedSpkiKey instanceof CryptoKey);

                // Test Raw format
                const rawKey = await global.crypto.subtle.exportKey("raw", key.publicKey);
                assert(rawKey instanceof ArrayBuffer);
                const importedRawKey = await global.crypto.subtle.importKey(
                    "raw",
                    rawKey,
                    {
                        name: "ECDSA",
                        namedCurve: "P-256"
                    },
                    true,
                    ["verify"]
                );
                assert(importedRawKey instanceof CryptoKey);
            });

            it("should throw if algorithm name is not matching", async () => {
                const key = await global.crypto.subtle.generateKey(
                    keyParams,
                    true,
                    ["sign", "verify"]
                );

                const jwkPublic = await global.crypto.subtle.exportKey("jwk", key.publicKey);

                await assert.rejects(async () => {
                    await global.crypto.subtle.importKey("jwk", jwkPublic, {
                        name: "RSA-PSS",
                        namedCurve: "P-256"
                    }, true, ["verify"]);
                }, { name: 'TypeError', number: 20011 });
            });

            it("should throw if namedCurve is not matching", async () => {
                const key = await global.crypto.subtle.generateKey(
                    keyParams,
                    true,
                    ["sign", "verify"]
                );

                const jwkPublic = await global.crypto.subtle.exportKey("jwk", key.publicKey);

                await assert.rejects(async () => {
                    await global.crypto.subtle.importKey("jwk", jwkPublic, {
                        name: "ECDSA",
                        namedCurve: "P-384"
                    }, true, ["verify"]);
                }, { name: 'TypeError', number: 20011 });
            });

            it("should throw if key type and usage mismatch", async () => {
                const key = await global.crypto.subtle.generateKey(
                    keyParams,
                    true,
                    ["sign", "verify"]
                );

                const jwkPublic = await global.crypto.subtle.exportKey("jwk", key.publicKey);
                const jwkPrivate = await global.crypto.subtle.exportKey("jwk", key.privateKey);

                // Public key cannot be used for signing
                await assert.rejects(async () => {
                    await global.crypto.subtle.importKey("jwk", jwkPublic, keyParams, true, ["sign"]);
                }, { name: 'TypeError', number: 20011 });

                // Private key cannot be used for verification
                await assert.rejects(async () => {
                    await global.crypto.subtle.importKey("jwk", jwkPrivate, keyParams, true, ["verify"]);
                }, { name: 'TypeError', number: 20011 });
            });

            it("should sign and verify data", async () => {
                const key = await global.crypto.subtle.generateKey(
                    keyParams,
                    true,
                    ["sign", "verify"]
                );

                const data = new Uint8Array([1, 2, 3, 4]);
                const signature = await global.crypto.subtle.sign(
                    {
                        name: "ECDSA",
                        hash: "SHA-256"
                    },
                    key.privateKey,
                    data
                );

                // Check signature is ArrayBuffer
                assert(signature instanceof ArrayBuffer, 'ECDSA signature should be ArrayBuffer');
                assert.strictEqual(signature.constructor.name, 'ArrayBuffer', 'ECDSA signature constructor should be ArrayBuffer');

                const isValid = await global.crypto.subtle.verify(
                    {
                        name: "ECDSA",
                        hash: "SHA-256"
                    },
                    key.publicKey,
                    signature,
                    data
                );

                assert.strictEqual(isValid, true);
            });

            it("should support hash parameter as object", async () => {
                const key = await global.crypto.subtle.generateKey(
                    keyParams,
                    true,
                    ["sign", "verify"]
                );

                const data = new Uint8Array([1, 2, 3, 4]);
                const signature = await global.crypto.subtle.sign(
                    {
                        name: "ECDSA",
                        hash: {
                            name: "SHA-256"
                        }
                    },
                    key.privateKey,
                    data
                );

                const isValid = await global.crypto.subtle.verify(
                    {
                        name: "ECDSA",
                        hash: {
                            name: "SHA-256"
                        }
                    },
                    key.publicKey,
                    signature,
                    data
                );

                assert.strictEqual(isValid, true);
            });

            it("should verify signature with node crypto module", async () => {
                const key = await global.crypto.subtle.generateKey(
                    keyParams,
                    true,
                    ["sign", "verify"]
                );

                const jwkPublic = await global.crypto.subtle.exportKey("jwk", key.publicKey);
                const jwkPrivate = await global.crypto.subtle.exportKey("jwk", key.privateKey);

                const data = new Uint8Array([1, 2, 3, 4]);

                // Use WebCrypto to sign
                const signature = await global.crypto.subtle.sign(
                    {
                        name: "ECDSA",
                        hash: "SHA-256"
                    },
                    key.privateKey,
                    data
                );

                // Verify with Node.js crypto
                const verified = crypto.verify(
                    "sha256",
                    data,
                    {
                        format: 'jwk',
                        key: jwkPublic,
                        dsaEncoding: 'ieee-p1363'
                    },
                    Buffer.from(signature)
                );

                assert.strictEqual(verified, true);
            });

            it("should verify Node.js signature with WebCrypto", async () => {
                const key = await global.crypto.subtle.generateKey(
                    keyParams,
                    true,
                    ["sign", "verify"]
                );

                const jwkPublic = await global.crypto.subtle.exportKey("jwk", key.publicKey);
                const jwkPrivate = await global.crypto.subtle.exportKey("jwk", key.privateKey);

                const data = new Uint8Array([1, 2, 3, 4]);

                // Use Node.js crypto to sign
                const signature = crypto.sign("sha256", data, {
                    format: 'jwk',
                    key: jwkPrivate,
                    dsaEncoding: 'ieee-p1363'
                });

                // Verify with WebCrypto
                const isValid = await global.crypto.subtle.verify(
                    {
                        name: "ECDSA",
                        hash: "SHA-256"
                    },
                    key.publicKey,
                    signature,
                    data
                );

                assert.strictEqual(isValid, true);
            });

            describe("Edge Cases", () => {
                it("should handle all supported curves", async () => {
                    const curves = ["P-256", "P-384", "P-521"];

                    for (const curve of curves) {
                        const keyPair = await global.crypto.subtle.generateKey(
                            {
                                name: "ECDSA",
                                namedCurve: curve
                            },
                            true,
                            ["sign", "verify"]
                        );

                        assert.strictEqual(keyPair.privateKey.algorithm.namedCurve, curve);
                        assert.strictEqual(keyPair.publicKey.algorithm.namedCurve, curve);

                        // Test sign/verify with each curve
                        const data = new Uint8Array([1, 2, 3, 4]);
                        const signature = await global.crypto.subtle.sign(
                            { name: "ECDSA", hash: "SHA-256" },
                            keyPair.privateKey,
                            data
                        );

                        const isValid = await global.crypto.subtle.verify(
                            { name: "ECDSA", hash: "SHA-256" },
                            keyPair.publicKey,
                            signature,
                            data
                        );

                        assert.strictEqual(isValid, true, `Failed for curve ${curve}`);
                    }
                });

                it("should handle all supported hash algorithms", async () => {
                    const hashes = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"];

                    const keyPair = await global.crypto.subtle.generateKey(
                        { name: "ECDSA", namedCurve: "P-256" },
                        true,
                        ["sign", "verify"]
                    );

                    const data = new Uint8Array([1, 2, 3, 4]);

                    for (const hash of hashes) {
                        const signature = await global.crypto.subtle.sign(
                            { name: "ECDSA", hash },
                            keyPair.privateKey,
                            data
                        );

                        const isValid = await global.crypto.subtle.verify(
                            { name: "ECDSA", hash },
                            keyPair.publicKey,
                            signature,
                            data
                        );

                        assert.strictEqual(isValid, true, `Failed for hash ${hash}`);
                    }
                });

                it("should reject invalid key usages combinations", async () => {
                    const keyParams = { name: "ECDSA", namedCurve: "P-256" };

                    // Invalid: empty usages
                    await assert.rejects(async () => {
                        await global.crypto.subtle.generateKey(keyParams, true, []);
                    }, { name: 'TypeError', number: 20011 });

                    // Invalid: unsupported usage
                    await assert.rejects(async () => {
                        await global.crypto.subtle.generateKey(keyParams, true, ["encrypt"]);
                    }, { name: 'TypeError', number: 20011 });

                    // Invalid: mixed usages from different algorithms
                    await assert.rejects(async () => {
                        await global.crypto.subtle.generateKey(keyParams, true, ["sign", "deriveKey"]);
                    }, { name: 'TypeError', number: 20011 });
                });

                it("should handle malformed signatures gracefully", async () => {
                    const keyPair = await global.crypto.subtle.generateKey(
                        { name: "ECDSA", namedCurve: "P-256" },
                        true,
                        ["sign", "verify"]
                    );

                    const data = new Uint8Array([1, 2, 3, 4]);

                    // Test with empty signature
                    const isValid1 = await global.crypto.subtle.verify(
                        { name: "ECDSA", hash: "SHA-256" },
                        keyPair.publicKey,
                        new ArrayBuffer(0),
                        data
                    );
                    assert.strictEqual(isValid1, false);

                    // Test with wrong length signature
                    const isValid2 = await global.crypto.subtle.verify(
                        { name: "ECDSA", hash: "SHA-256" },
                        keyPair.publicKey,
                        new ArrayBuffer(32), // Should be 64 bytes for P-256
                        data
                    );
                    assert.strictEqual(isValid2, false);

                    // Test with random signature
                    const randomSig = new ArrayBuffer(64);
                    new Uint8Array(randomSig).fill(0xFF);
                    const isValid3 = await global.crypto.subtle.verify(
                        { name: "ECDSA", hash: "SHA-256" },
                        keyPair.publicKey,
                        randomSig,
                        data
                    );
                    assert.strictEqual(isValid3, false);
                });

                it("should handle large data efficiently", async () => {
                    const keyPair = await global.crypto.subtle.generateKey(
                        { name: "ECDSA", namedCurve: "P-256" },
                        true,
                        ["sign", "verify"]
                    );

                    // Test with 1MB data
                    const largeData = new Uint8Array(1024 * 1024);
                    for (let i = 0; i < largeData.length; i++) {
                        largeData[i] = i % 256;
                    }

                    const signature = await global.crypto.subtle.sign(
                        { name: "ECDSA", hash: "SHA-256" },
                        keyPair.privateKey,
                        largeData
                    );

                    const isValid = await global.crypto.subtle.verify(
                        { name: "ECDSA", hash: "SHA-256" },
                        keyPair.publicKey,
                        signature,
                        largeData
                    );

                    assert.strictEqual(isValid, true);
                });

                it("should validate cross-platform compatibility", async () => {
                    const keyPair = await global.crypto.subtle.generateKey(
                        { name: "ECDSA", namedCurve: "P-256" },
                        true,
                        ["sign", "verify"]
                    );

                    const data = new Uint8Array([1, 2, 3, 4]);

                    // Export keys to JWK format
                    const jwkPublic = await global.crypto.subtle.exportKey("jwk", keyPair.publicKey);
                    const jwkPrivate = await global.crypto.subtle.exportKey("jwk", keyPair.privateKey);

                    // Sign with WebCrypto
                    const webCryptoSig = await global.crypto.subtle.sign(
                        { name: "ECDSA", hash: "SHA-256" },
                        keyPair.privateKey,
                        data
                    );

                    // Verify with Node.js crypto
                    const nodeVerified = crypto.verify("sha256", data, {
                        format: 'jwk',
                        key: jwkPublic,
                        dsaEncoding: 'ieee-p1363'
                    }, Buffer.from(webCryptoSig));

                    assert.strictEqual(nodeVerified, true);

                    // Sign with Node.js crypto
                    const nodeSig = crypto.sign("sha256", data, {
                        format: 'jwk',
                        key: jwkPrivate,
                        dsaEncoding: 'ieee-p1363'
                    });

                    // Verify with WebCrypto
                    const webCryptoVerified = await global.crypto.subtle.verify(
                        { name: "ECDSA", hash: "SHA-256" },
                        keyPair.publicKey,
                        nodeSig,
                        data
                    );

                    assert.strictEqual(webCryptoVerified, true);
                });
            });
        });
    });
});
