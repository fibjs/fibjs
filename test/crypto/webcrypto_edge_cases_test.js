// WebCrypto edge cases, resource limits and platform compatibility.
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');

// Detect if running in fibjs or nodejs
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

// JIT-less builds (iOS/iPadOS compile V8 with V8_JITLESS) have no WebAssembly,
// so the cases that need a WebAssembly.Memory cannot run there.
const hasWasm = typeof WebAssembly !== 'undefined';

describe("webcrypto", () => {
    describe("Comprehensive Edge Cases and Error Handling", () => {
        describe("Memory and Resource Management", () => {
            it("should handle multiple large key generations", async () => {
                const keys = [];
                const numKeys = 20;

                for (let i = 0; i < numKeys; i++) {
                    const keyPair = await global.crypto.subtle.generateKey(
                        { name: "ECDSA", namedCurve: "P-521" }, // Largest curve
                        true,
                        ["sign", "verify"]
                    );
                    keys.push(keyPair);
                }

                // Verify all keys are valid
                const data = new Uint8Array([1, 2, 3, 4]);
                for (const keyPair of keys) {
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

                    assert.strictEqual(isValid, true);
                }
            });

            it("should handle rapid key operations", async () => {
                const operations = [];
                const numOps = 50;

                for (let i = 0; i < numOps; i++) {
                    operations.push(global.crypto.subtle.generateKey(
                        { name: "ECDSA", namedCurve: "P-256" },
                        true,
                        ["sign", "verify"]
                    ));
                }

                const keyPairs = await Promise.all(operations);
                assert.strictEqual(keyPairs.length, numOps);

                // Ensure all generated keys are unique
                const publicKeyExports = await Promise.all(
                    keyPairs.map(kp => global.crypto.subtle.exportKey("raw", kp.publicKey))
                );

                for (let i = 0; i < publicKeyExports.length; i++) {
                    for (let j = i + 1; j < publicKeyExports.length; j++) {
                        assert.notDeepStrictEqual(
                            new Uint8Array(publicKeyExports[i]),
                            new Uint8Array(publicKeyExports[j]),
                            `Keys ${i} and ${j} are identical`
                        );
                    }
                }
            });
        });

        describe("Input Validation and Error Conditions", () => {
            it("should handle null and undefined parameters gracefully", async () => {
                // Test null algorithm (node: TypeError, the algorithm must be a string or an object)
                await assert.rejects(async () => {
                    await global.crypto.subtle.digest(null, new Uint8Array([1, 2, 3]));
                }, { name: 'TypeError', number: 20005 });

                // Test undefined data
                await assert.rejects(async () => {
                    await global.crypto.subtle.digest("SHA-256", undefined);
                }, { name: 'TypeError', number: 20005 });

                // Test null key in generateKey (node: TypeError)
                await assert.rejects(async () => {
                    await global.crypto.subtle.generateKey(null, true, ["sign"]);
                }, { name: 'TypeError', number: 20005 });
            });

            it("should handle invalid type conversions", async () => {
                // Test that string data is accepted (fibjs auto-converts strings to buffers)
                const stringResult = await global.crypto.subtle.digest("SHA-256", "test-string");
                assert.strictEqual(stringResult.byteLength, 32);

                // Test object data (should fail)
                await assert.rejects(async () => {
                    await global.crypto.subtle.digest("SHA-256", {});
                }, { name: 'TypeError', number: 20005 });

                // Test null data (should fail)
                await assert.rejects(async () => {
                    await global.crypto.subtle.digest("SHA-256", null);
                }, { name: 'TypeError', number: 20005 });

                // Test invalid generateKey calls
                await assert.rejects(async () => {
                    await global.crypto.subtle.generateKey(
                        { invalidProperty: true },
                        true,
                        ["sign"]
                    );
                }, { name: 'TypeError', number: 20002 });

                // Test invalid key usages
                await assert.rejects(async () => {
                    await global.crypto.subtle.generateKey(
                        { name: "ECDSA", namedCurve: "P-256" },
                        true,
                        "not-an-array"
                    );
                }, { name: 'TypeError', number: 20005 });
            });

            it("should handle extreme parameter values", async () => {
                // Test with extremely large arrays for getRandomValues
                assert.throws(() => {
                    global.crypto.getRandomValues(new Uint8Array(65537)); // Over limit
                }, { name: 'RangeError', number: 20006 });

                // Test digest with maximum practical data size
                const maxData = new Uint8Array(10 * 1024 * 1024); // 10MB
                maxData.fill(0xAA);
                const hash = await global.crypto.subtle.digest("SHA-256", maxData);
                assert.strictEqual(hash.byteLength, 32);
            });

            it("should handle malformed key import data", async () => {
                // Test with invalid JWK
                const invalidJwk = {
                    kty: "EC",
                    crv: "P-256",
                    x: "invalid-base64",
                    y: "also-invalid"
                };

                await assert.rejects(async () => {
                    await global.crypto.subtle.importKey(
                        "jwk",
                        invalidJwk,
                        { name: "ECDSA", namedCurve: "P-256" },
                        true,
                        ["verify"]
                    );
                }, { name: 'Error', number: 20020 });

                // Test with truncated SPKI data
                const truncatedSpki = new Uint8Array([48, 59, 48, 19]); // Invalid ASN.1
                await assert.rejects(async () => {
                    await global.crypto.subtle.importKey(
                        "spki",
                        truncatedSpki,
                        { name: "ECDSA", namedCurve: "P-256" },
                        true,
                        ["verify"]
                    );
                }, { name: 'Error', number: 20020 });
            });
        });

        describe("Cross-Algorithm Compatibility", () => {
            it("should prevent cross-algorithm key usage", async () => {
                const ecdsaKey = await global.crypto.subtle.generateKey(
                    { name: "ECDSA", namedCurve: "P-256" },
                    true,
                    ["sign", "verify"]
                );

                const ed25519Key = await global.crypto.subtle.generateKey(
                    { name: "Ed25519" },
                    true,
                    ["sign", "verify"]
                );

                const data = new Uint8Array([1, 2, 3, 4]);

                // Try to use ECDSA key with Ed25519 algorithm
                await assert.rejects(async () => {
                    await global.crypto.subtle.sign(
                        { name: "Ed25519" },
                        ecdsaKey.privateKey,
                        data
                    );
                }, { name: 'TypeError', number: 20011 });

                // Try to use Ed25519 key with ECDSA algorithm
                await assert.rejects(async () => {
                    await global.crypto.subtle.sign(
                        { name: "ECDSA", hash: "SHA-256" },
                        ed25519Key.privateKey,
                        data
                    );
                }, { name: 'TypeError', number: 20011 });
            });

            it("should handle algorithm parameter variations", async () => {
                const keyPair = await global.crypto.subtle.generateKey(
                    { name: "ECDSA", namedCurve: "P-256" },
                    true,
                    ["sign", "verify"]
                );

                const data = new Uint8Array([1, 2, 3, 4]);

                // Test different case variations
                const signature1 = await global.crypto.subtle.sign(
                    { name: "ECDSA", hash: "SHA-256" },
                    keyPair.privateKey,
                    data
                );

                const signature2 = await global.crypto.subtle.sign(
                    { name: "ecdsa", hash: "sha-256" },
                    keyPair.privateKey,
                    data
                );

                // Both should work (case insensitive)
                const valid1 = await global.crypto.subtle.verify(
                    { name: "ECDSA", hash: "SHA-256" },
                    keyPair.publicKey,
                    signature1,
                    data
                );

                const valid2 = await global.crypto.subtle.verify(
                    { name: "ecdsa", hash: "sha-256" },
                    keyPair.publicKey,
                    signature2,
                    data
                );

                assert.strictEqual(valid1, true);
                assert.strictEqual(valid2, true);
            });
        });

        describe("Performance and Stress Testing", () => {
            it("should handle high-frequency operations", async () => {
                const keyPair = await global.crypto.subtle.generateKey(
                    { name: "ECDSA", namedCurve: "P-256" },
                    true,
                    ["sign", "verify"]
                );

                const operations = [];
                const numOps = 100;
                const data = new Uint8Array([1, 2, 3, 4]);

                // High-frequency signing
                for (let i = 0; i < numOps; i++) {
                    operations.push(global.crypto.subtle.sign(
                        { name: "ECDSA", hash: "SHA-256" },
                        keyPair.privateKey,
                        data
                    ));
                }

                const signatures = await Promise.all(operations);
                assert.strictEqual(signatures.length, numOps);

                // Verify all signatures
                const verifications = signatures.map(sig =>
                    global.crypto.subtle.verify(
                        { name: "ECDSA", hash: "SHA-256" },
                        keyPair.publicKey,
                        sig,
                        data
                    )
                );

                const results = await Promise.all(verifications);
                results.forEach((result, index) => {
                    assert.strictEqual(result, true, `Verification ${index} failed`);
                });
            });

            it("should handle mixed algorithm concurrent operations", async () => {
                const ecdsaKeyPair = await global.crypto.subtle.generateKey(
                    { name: "ECDSA", namedCurve: "P-256" },
                    true,
                    ["sign", "verify"]
                );

                const ed25519KeyPair = await global.crypto.subtle.generateKey(
                    { name: "Ed25519" },
                    true,
                    ["sign", "verify"]
                );

                const hmacKey = await global.crypto.subtle.importKey(
                    'raw',
                    new Uint8Array(32).fill(0x42),
                    { name: 'HMAC', hash: 'SHA-256' },
                    true,
                    ['sign', 'verify']
                );

                const data = new Uint8Array([1, 2, 3, 4]);

                // Concurrent operations across different algorithms
                const [ecdsaSig, ed25519Sig, hmacSig, hash] = await Promise.all([
                    global.crypto.subtle.sign(
                        { name: "ECDSA", hash: "SHA-256" },
                        ecdsaKeyPair.privateKey,
                        data
                    ),
                    global.crypto.subtle.sign(
                        { name: "Ed25519" },
                        ed25519KeyPair.privateKey,
                        data
                    ),
                    global.crypto.subtle.sign(
                        'HMAC',
                        hmacKey,
                        data
                    ),
                    global.crypto.subtle.digest("SHA-256", data)
                ]);

                // Verify all operations succeeded
                assert(ecdsaSig instanceof ArrayBuffer);
                assert(ed25519Sig instanceof ArrayBuffer);
                assert(hmacSig instanceof ArrayBuffer);
                assert(hash instanceof ArrayBuffer);

                // Cross-verify
                const [ecdsaValid, ed25519Valid, hmacValid] = await Promise.all([
                    global.crypto.subtle.verify(
                        { name: "ECDSA", hash: "SHA-256" },
                        ecdsaKeyPair.publicKey,
                        ecdsaSig,
                        data
                    ),
                    global.crypto.subtle.verify(
                        { name: "Ed25519" },
                        ed25519KeyPair.publicKey,
                        ed25519Sig,
                        data
                    ),
                    global.crypto.subtle.verify(
                        'HMAC',
                        hmacKey,
                        hmacSig,
                        data
                    )
                ]);

                assert.strictEqual(ecdsaValid, true);
                assert.strictEqual(ed25519Valid, true);
                assert.strictEqual(hmacValid, true);
            });
        });

        describe("Platform Compatibility Validation", () => {
            it("should match Node.js crypto behavior for all digest algorithms", async () => {
                const testData = new Uint8Array([72, 101, 108, 108, 111, 32, 87, 111, 114, 108, 100]); // "Hello World"
                const algorithms = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];

                for (const algorithm of algorithms) {
                    const webCryptoHash = await global.crypto.subtle.digest(algorithm, testData);
                    const nodeAlgorithm = algorithm.toLowerCase().replace('-', '');
                    const nodeHash = crypto.createHash(nodeAlgorithm).update(testData).digest();

                    assert.deepStrictEqual(
                        new Uint8Array(webCryptoHash),
                        new Uint8Array(nodeHash),
                        `${algorithm} mismatch between WebCrypto and Node.js`
                    );
                }
            });

            it("should maintain consistent key export formats", async () => {
                const algorithms = [
                    { name: "ECDSA", namedCurve: "P-256" },
                    { name: "ECDSA", namedCurve: "P-384" },
                    { name: "ECDSA", namedCurve: "P-521" }
                ];

                for (const algorithm of algorithms) {
                    const keyPair = await global.crypto.subtle.generateKey(
                        algorithm,
                        true,
                        ["sign", "verify"]
                    );

                    // Export in all supported formats
                    const [jwkPublic, jwkPrivate, spki, pkcs8, raw] = await Promise.all([
                        global.crypto.subtle.exportKey("jwk", keyPair.publicKey),
                        global.crypto.subtle.exportKey("jwk", keyPair.privateKey),
                        global.crypto.subtle.exportKey("spki", keyPair.publicKey),
                        global.crypto.subtle.exportKey("pkcs8", keyPair.privateKey),
                        global.crypto.subtle.exportKey("raw", keyPair.publicKey)
                    ]);

                    // Verify format integrity
                    assert.strictEqual(typeof jwkPublic, "object");
                    assert.strictEqual(typeof jwkPrivate, "object");
                    assert(spki instanceof ArrayBuffer);
                    assert(pkcs8 instanceof ArrayBuffer);
                    assert(raw instanceof ArrayBuffer);

                    // Verify JWK structure
                    assert.strictEqual(jwkPublic.kty, "EC");
                    assert.strictEqual(jwkPrivate.kty, "EC");
                    assert.strictEqual(jwkPublic.crv, algorithm.namedCurve);
                    assert.strictEqual(jwkPrivate.crv, algorithm.namedCurve);

                    // Test round-trip import
                    const [reimportedPublic, reimportedPrivate] = await Promise.all([
                        global.crypto.subtle.importKey("jwk", jwkPublic, algorithm, true, ["verify"]),
                        global.crypto.subtle.importKey("jwk", jwkPrivate, algorithm, true, ["sign"])
                    ]);

                    assert(reimportedPublic instanceof CryptoKey);
                    assert(reimportedPrivate instanceof CryptoKey);
                }
            });
        });
    });
});
