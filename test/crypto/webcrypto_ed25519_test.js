// WebCrypto Ed25519 key operations.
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
        describe("Ed25519 Key Operations", () => {
            // Test vectors from Node.js test fixtures
            const testVectors = {
                Ed25519: {
                    pkcs8: Buffer.from(
                        '302e020100300506032b657004220420f3c8f4c48df878146e8cd3bf6df4e50e389b' +
                        'a7074e15c2352dcd5d308d4ca81f', 'hex'),
                    spki: Buffer.from(
                        '302a300506032b6570032100d8e18963d809d487d9549accaec6742e7eeba24d8a0d' +
                        '3b14b7e3caea06893dcc', 'hex'),
                    data: Buffer.from(
                        '2b7ed0bc7795694ab4acd35903fe8cd7d80f6a1c8688a6c3414409457514a1457855bb' +
                        'b219e30a1beea8fe869082d99fc8282f9050d024e59eaf0730ba9db70a', 'hex'),
                    signature: Buffer.from(
                        '3d90de5e5743dfc28225bfadb341b116cbf8a3f1ceedbf4adc350ef5d3471843a418' +
                        '614dcb6e614862614cf7af1496f9340b3c844ea4dceab1d3d155eb7ecc00', 'hex')
                }
            };

            it("should generate Ed25519 key pair", async () => {
                const key = await global.crypto.subtle.generateKey(
                    {
                        name: "Ed25519"
                    },
                    true,
                    ["sign", "verify"]
                );

                assert(key.privateKey instanceof CryptoKey);
                assert(key.publicKey instanceof CryptoKey);

                // Verify key attributes
                assert.strictEqual(key.privateKey.type, "private");
                assert.strictEqual(key.publicKey.type, "public");
                assert.strictEqual(key.privateKey.algorithm.name, "Ed25519");
                assert.deepStrictEqual(key.privateKey.usages, ["sign"]);
                assert.deepStrictEqual(key.publicKey.usages, ["verify"]);
            });

            it("should import Ed25519 keys from test vectors", async () => {
                const { Ed25519 } = testVectors;

                const publicKey = await global.crypto.subtle.importKey(
                    'spki',
                    Ed25519.spki,
                    { name: "Ed25519" },
                    true,
                    ["verify"]
                );

                const privateKey = await global.crypto.subtle.importKey(
                    'pkcs8',
                    Ed25519.pkcs8,
                    { name: "Ed25519" },
                    true,
                    ["sign"]
                );

                assert(publicKey instanceof CryptoKey);
                assert(privateKey instanceof CryptoKey);
                assert.strictEqual(publicKey.type, "public");
                assert.strictEqual(privateKey.type, "private");
                assert.strictEqual(publicKey.algorithm.name, "Ed25519");
                assert.strictEqual(privateKey.algorithm.name, "Ed25519");
            });

            it("should export and re-import Ed25519 keys", async () => {
                const { Ed25519 } = testVectors;

                // Import original keys
                const originalPublicKey = await global.crypto.subtle.importKey(
                    'spki',
                    Ed25519.spki,
                    { name: "Ed25519" },
                    true,
                    ["verify"]
                );

                const originalPrivateKey = await global.crypto.subtle.importKey(
                    'pkcs8',
                    Ed25519.pkcs8,
                    { name: "Ed25519" },
                    true,
                    ["sign"]
                );

                // Export keys in different formats
                const spkiExported = await global.crypto.subtle.exportKey("spki", originalPublicKey);
                const pkcs8Exported = await global.crypto.subtle.exportKey("pkcs8", originalPrivateKey);
                const jwkPublicExported = await global.crypto.subtle.exportKey("jwk", originalPublicKey);
                const jwkPrivateExported = await global.crypto.subtle.exportKey("jwk", originalPrivateKey);

                // Verify SPKI and PKCS8 exports match originals
                assert.deepStrictEqual(new Uint8Array(spkiExported), new Uint8Array(Ed25519.spki));
                assert.deepStrictEqual(new Uint8Array(pkcs8Exported), new Uint8Array(Ed25519.pkcs8));

                // Re-import keys
                const reimportedPublicKey = await global.crypto.subtle.importKey(
                    'jwk',
                    jwkPublicExported,
                    { name: "Ed25519" },
                    true,
                    ["verify"]
                );

                const reimportedPrivateKey = await global.crypto.subtle.importKey(
                    'jwk',
                    jwkPrivateExported,
                    { name: "Ed25519" },
                    true,
                    ["sign"]
                );

                assert(reimportedPublicKey instanceof CryptoKey);
                assert(reimportedPrivateKey instanceof CryptoKey);
            });

            it("should sign and verify with Ed25519", async () => {
                const { Ed25519 } = testVectors;

                const publicKey = await global.crypto.subtle.importKey(
                    'spki',
                    Ed25519.spki,
                    { name: "Ed25519" },
                    true,
                    ["verify"]
                );

                const privateKey = await global.crypto.subtle.importKey(
                    'pkcs8',
                    Ed25519.pkcs8,
                    { name: "Ed25519" },
                    true,
                    ["sign"]
                );

                // Test signing
                const signature = await global.crypto.subtle.sign(
                    { name: "Ed25519" },
                    privateKey,
                    Ed25519.data
                );

                // Check signature is ArrayBuffer
                assert(signature instanceof ArrayBuffer, 'Ed25519 signature should be ArrayBuffer');
                assert.strictEqual(signature.constructor.name, 'ArrayBuffer', 'Ed25519 signature constructor should be ArrayBuffer');

                // Test verification
                const isValid = await global.crypto.subtle.verify(
                    { name: "Ed25519" },
                    publicKey,
                    signature,
                    Ed25519.data
                );

                assert.strictEqual(isValid, true);
            });

            it("should verify test vector signature", async () => {
                const { Ed25519 } = testVectors;

                const publicKey = await global.crypto.subtle.importKey(
                    'spki',
                    Ed25519.spki,
                    { name: "Ed25519" },
                    true,
                    ["verify"]
                );

                // Verify known signature from test vectors
                const isValid = await global.crypto.subtle.verify(
                    { name: "Ed25519" },
                    publicKey,
                    Ed25519.signature,
                    Ed25519.data
                );

                assert.strictEqual(isValid, true);
            });

            it("should fail verification with wrong data", async () => {
                const { Ed25519 } = testVectors;

                const publicKey = await global.crypto.subtle.importKey(
                    'spki',
                    Ed25519.spki,
                    { name: "Ed25519" },
                    true,
                    ["verify"]
                );

                // Alter the data
                const wrongData = Buffer.from(Ed25519.data);
                wrongData[0] = 255 - wrongData[0];

                const isValid = await global.crypto.subtle.verify(
                    { name: "Ed25519" },
                    publicKey,
                    Ed25519.signature,
                    wrongData
                );

                assert.strictEqual(isValid, false);
            });

            it("should fail verification with wrong signature", async () => {
                const { Ed25519 } = testVectors;

                const publicKey = await global.crypto.subtle.importKey(
                    'spki',
                    Ed25519.spki,
                    { name: "Ed25519" },
                    true,
                    ["verify"]
                );

                // Alter the signature
                const wrongSignature = Buffer.from(Ed25519.signature);
                wrongSignature[0] = 255 - wrongSignature[0];

                const isValid = await global.crypto.subtle.verify(
                    { name: "Ed25519" },
                    publicKey,
                    wrongSignature,
                    Ed25519.data
                );

                assert.strictEqual(isValid, false);
            });

            it("should throw with wrong key usage", async () => {
                const { Ed25519 } = testVectors;

                const publicKey = await global.crypto.subtle.importKey(
                    'spki',
                    Ed25519.spki,
                    { name: "Ed25519" },
                    true,
                    ["verify"]
                );

                const privateKey = await global.crypto.subtle.importKey(
                    'pkcs8',
                    Ed25519.pkcs8,
                    { name: "Ed25519" },
                    true,
                    ["sign"]
                );

                // Try to sign with public key
                await assert.rejects(async () => {
                    await global.crypto.subtle.sign(
                        { name: "Ed25519" },
                        publicKey,
                        Ed25519.data
                    );
                }, { name: 'TypeError', number: 20011 });

                // Try to verify with private key
                await assert.rejects(async () => {
                    await global.crypto.subtle.verify(
                        { name: "Ed25519" },
                        privateKey,
                        Ed25519.signature,
                        Ed25519.data
                    );
                }, { name: 'TypeError', number: 20011 });
            });

            it("should throw with unsupported algorithm", async () => {
                await assert.rejects(async () => {
                    await global.crypto.subtle.generateKey(
                        {
                            name: "Ed25520" // Intentionally typo to test error handling
                        },
                        true,
                        ["sign", "verify"]
                    );
                }, { name: 'TypeError', number: 20011 });
            });

            describe("Edge Cases", () => {
                it("should handle extremely large data", async () => {
                    const keyPair = await global.crypto.subtle.generateKey(
                        { name: "Ed25519" },
                        true,
                        ["sign", "verify"]
                    );

                    // Test with 1MB data
                    const largeData = new Uint8Array(1024 * 1024);
                    for (let i = 0; i < largeData.length; i++) {
                        largeData[i] = i % 256;
                    }

                    const signature = await global.crypto.subtle.sign(
                        { name: "Ed25519" },
                        keyPair.privateKey,
                        largeData
                    );

                    const isValid = await global.crypto.subtle.verify(
                        { name: "Ed25519" },
                        keyPair.publicKey,
                        signature,
                        largeData
                    );

                    assert.strictEqual(isValid, true);
                    assert.strictEqual(signature.byteLength, 64); // Ed25519 signatures are always 64 bytes
                });

                it("should handle concurrent operations", async () => {
                    const keyPair = await global.crypto.subtle.generateKey(
                        { name: "Ed25519" },
                        true,
                        ["sign", "verify"]
                    );

                    const data = new Uint8Array([1, 2, 3, 4]);
                    const numOperations = 15;

                    // Concurrent signing
                    const signPromises = Array(numOperations).fill().map(() =>
                        global.crypto.subtle.sign({ name: "Ed25519" }, keyPair.privateKey, data)
                    );

                    const signatures = await Promise.all(signPromises);

                    // All signatures should be deterministic and identical for Ed25519
                    for (let i = 1; i < signatures.length; i++) {
                        assert.deepStrictEqual(
                            new Uint8Array(signatures[0]),
                            new Uint8Array(signatures[i]),
                            `Signature ${i} differs from signature 0`
                        );
                    }

                    // Concurrent verification
                    const verifyPromises = signatures.map(sig =>
                        global.crypto.subtle.verify({ name: "Ed25519" }, keyPair.publicKey, sig, data)
                    );

                    const results = await Promise.all(verifyPromises);
                    results.forEach((result, index) => {
                        assert.strictEqual(result, true, `Verification failed for signature ${index}`);
                    });
                });

                it("should handle malformed keys gracefully", async () => {
                    const { Ed25519 } = testVectors;

                    // Test with truncated PKCS8
                    const truncatedPkcs8 = Buffer.from(Ed25519.pkcs8, 'hex').slice(0, 20);
                    await assert.rejects(async () => {
                        await global.crypto.subtle.importKey(
                            'pkcs8',
                            truncatedPkcs8,
                            { name: "Ed25519" },
                            true,
                            ["sign"]
                        );
                    }, { name: 'Error', number: 20020 });

                    // Test with corrupted SPKI
                    const corruptedSpki = Buffer.from(Ed25519.spki, 'hex');
                    corruptedSpki[10] = 0xFF; // Corrupt a byte
                    await assert.rejects(async () => {
                        await global.crypto.subtle.importKey(
                            'spki',
                            corruptedSpki,
                            { name: "Ed25519" },
                            true,
                            ["verify"]
                        );
                    }, { name: 'Error', number: 20020 });
                });

                it("should handle edge cases in JWK format", async () => {
                    const keyPair = await global.crypto.subtle.generateKey(
                        { name: "Ed25519" },
                        true,
                        ["sign", "verify"]
                    );

                    const jwkPublic = await global.crypto.subtle.exportKey("jwk", keyPair.publicKey);
                    const jwkPrivate = await global.crypto.subtle.exportKey("jwk", keyPair.privateKey);

                    // Test case sensitivity
                    const jwkUpperCase = { ...jwkPublic, kty: "OKP", crv: "Ed25519" };
                    const importedKey = await global.crypto.subtle.importKey(
                        "jwk",
                        jwkUpperCase,
                        { name: "Ed25519" },
                        true,
                        ["verify"]
                    );
                    assert(importedKey instanceof CryptoKey);

                    // Test with extra properties
                    const jwkWithExtra = { ...jwkPrivate, extra_prop: "should_be_ignored" };
                    const importedPrivateKey = await global.crypto.subtle.importKey(
                        "jwk",
                        jwkWithExtra,
                        { name: "Ed25519" },
                        true,
                        ["sign"]
                    );
                    assert(importedPrivateKey instanceof CryptoKey);

                    // Test with missing optional properties
                    const jwkMinimal = {
                        kty: jwkPublic.kty,
                        crv: jwkPublic.crv,
                        x: jwkPublic.x
                    };
                    const importedMinimal = await global.crypto.subtle.importKey(
                        "jwk",
                        jwkMinimal,
                        { name: "Ed25519" },
                        true,
                        ["verify"]
                    );
                    assert(importedMinimal instanceof CryptoKey);
                });

                it("should validate signature determinism", async () => {
                    const keyPair = await global.crypto.subtle.generateKey(
                        { name: "Ed25519" },
                        true,
                        ["sign", "verify"]
                    );

                    const data = new Uint8Array([1, 2, 3, 4]);

                    // Sign the same data multiple times
                    const sig1 = await global.crypto.subtle.sign({ name: "Ed25519" }, keyPair.privateKey, data);
                    const sig2 = await global.crypto.subtle.sign({ name: "Ed25519" }, keyPair.privateKey, data);
                    const sig3 = await global.crypto.subtle.sign({ name: "Ed25519" }, keyPair.privateKey, data);

                    // Ed25519 signatures should be deterministic
                    assert.deepStrictEqual(new Uint8Array(sig1), new Uint8Array(sig2));
                    assert.deepStrictEqual(new Uint8Array(sig1), new Uint8Array(sig3));
                });

                it("should test Ed25519 internal consistency", async () => {
                    // Test Ed25519 key generation and signing consistency
                    const keyPair1 = await global.crypto.subtle.generateKey(
                        { name: "Ed25519" },
                        true,
                        ["sign", "verify"]
                    );

                    const keyPair2 = await global.crypto.subtle.generateKey(
                        { name: "Ed25519" },
                        true,
                        ["sign", "verify"]
                    );

                    const data = Buffer.from([1, 2, 3, 4]);

                    // Test that different keys produce different signatures
                    const sig1 = await global.crypto.subtle.sign(
                        { name: "Ed25519" },
                        keyPair1.privateKey,
                        data
                    );

                    const sig2 = await global.crypto.subtle.sign(
                        { name: "Ed25519" },
                        keyPair2.privateKey,
                        data
                    );

                    // Signatures should be different with different keys
                    assert.notDeepStrictEqual(new Uint8Array(sig1), new Uint8Array(sig2));

                    // But each key should verify its own signature
                    const valid1 = await global.crypto.subtle.verify(
                        { name: "Ed25519" },
                        keyPair1.publicKey,
                        sig1,
                        data
                    );

                    const valid2 = await global.crypto.subtle.verify(
                        { name: "Ed25519" },
                        keyPair2.publicKey,
                        sig2,
                        data
                    );

                    assert.strictEqual(valid1, true);
                    assert.strictEqual(valid2, true);

                    // Cross-verification should fail
                    const invalidCross = await global.crypto.subtle.verify(
                        { name: "Ed25519" },
                        keyPair1.publicKey,
                        sig2,
                        data
                    );

                    assert.strictEqual(invalidCross, false);
                });
            });
        });
    });
});
