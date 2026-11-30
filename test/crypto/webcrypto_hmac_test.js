// WebCrypto HMAC key operations.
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
        describe("HMAC Key Operations", () => {
            const testVectors = [
                {
                    hash: 'SHA-256',
                    key: Buffer.from('0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b', 'hex'),
                    data: Buffer.from('4869205468657265', 'hex'),
                    signature: Buffer.from('b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7', 'hex')
                },
                {
                    hash: 'SHA-384',
                    key: Buffer.from('0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b', 'hex'),
                    data: Buffer.from('4869205468657265', 'hex'),
                    signature: Buffer.from('afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6', 'hex')
                },
                {
                    hash: 'SHA-512',
                    key: Buffer.from('0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b', 'hex'),
                    data: Buffer.from('4869205468657265', 'hex'),
                    signature: Buffer.from('87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854', 'hex')
                }
            ];

            describe("importKey", () => {
                it("should import HMAC key with raw format and SHA-256", async () => {
                    const { hash, key } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        {
                            name: 'HMAC',
                            hash: hash
                        },
                        false,
                        ['sign', 'verify']
                    );

                    assert(cryptoKey instanceof CryptoKey);
                    assert.strictEqual(cryptoKey.type, "secret");
                    assert.strictEqual(cryptoKey.algorithm.name, "HMAC");
                    assert.strictEqual(cryptoKey.algorithm.hash.name, hash);
                    assert.deepStrictEqual(cryptoKey.usages.sort(), ["sign", "verify"]);
                });

                it("should import HMAC key with raw format and SHA-384", async () => {
                    const { hash, key } = testVectors[1];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        {
                            name: 'HMAC',
                            hash: hash
                        },
                        false,
                        ['sign', 'verify']
                    );

                    assert(cryptoKey instanceof CryptoKey);
                    assert.strictEqual(cryptoKey.type, "secret");
                    assert.strictEqual(cryptoKey.algorithm.name, "HMAC");
                    assert.strictEqual(cryptoKey.algorithm.hash.name, hash);
                });

                it("should import HMAC key with raw format and SHA-512", async () => {
                    const { hash, key } = testVectors[2];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        {
                            name: 'HMAC',
                            hash: hash
                        },
                        false,
                        ['sign', 'verify']
                    );

                    assert(cryptoKey instanceof CryptoKey);
                    assert.strictEqual(cryptoKey.type, "secret");
                    assert.strictEqual(cryptoKey.algorithm.name, "HMAC");
                    assert.strictEqual(cryptoKey.algorithm.hash.name, hash);
                });

                it("should import HMAC key with only sign usage", async () => {
                    const { hash, key } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        {
                            name: 'HMAC',
                            hash: hash
                        },
                        false,
                        ['sign']
                    );

                    assert.deepStrictEqual(cryptoKey.usages, ["sign"]);
                });

                it("should import HMAC key with only verify usage", async () => {
                    const { hash, key } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        {
                            name: 'HMAC',
                            hash: hash
                        },
                        false,
                        ['verify']
                    );

                    assert.deepStrictEqual(cryptoKey.usages, ["verify"]);
                });

                it("should support hash parameter as object", async () => {
                    const { hash, key } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        {
                            name: 'HMAC',
                            hash: { name: hash }
                        },
                        false,
                        ['sign', 'verify']
                    );

                    assert.strictEqual(cryptoKey.algorithm.hash.name, hash);
                });

                it("should support different input types for key data", async () => {
                    const { hash, key } = testVectors[0];

                    // Test with Buffer
                    const key1 = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['sign']
                    );

                    // Test with Uint8Array
                    const key2 = await global.crypto.subtle.importKey(
                        'raw',
                        new Uint8Array(key),
                        { name: 'HMAC', hash },
                        false,
                        ['sign']
                    );

                    // Test with ArrayBuffer
                    const buffer = new ArrayBuffer(key.length);
                    new Uint8Array(buffer).set(key);
                    const key3 = await global.crypto.subtle.importKey(
                        'raw',
                        buffer,
                        { name: 'HMAC', hash },
                        false,
                        ['sign']
                    );

                    assert(key1 instanceof CryptoKey);
                    assert(key2 instanceof CryptoKey);
                    assert(key3 instanceof CryptoKey);
                });
            });

            describe("exportKey", () => {
                it("should export HMAC key in JWK format", async () => {
                    const { hash, key } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        true,  // extractable
                        ['sign', 'verify']
                    );

                    const jwk = await global.crypto.subtle.exportKey('jwk', cryptoKey);

                    assert.strictEqual(typeof jwk, 'object');
                    assert.strictEqual(jwk.kty, 'oct');
                    assert.strictEqual(typeof jwk.k, 'string');
                    assert.strictEqual(jwk.alg, `HS${hash.replace('SHA-', '')}`);
                });

                it("should export HMAC key in raw format", async () => {
                    const { hash, key } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        true,  // extractable
                        ['sign', 'verify']
                    );

                    const rawKey = await global.crypto.subtle.exportKey('raw', cryptoKey);

                    assert(rawKey instanceof ArrayBuffer);
                    assert.deepStrictEqual(new Uint8Array(rawKey), new Uint8Array(key));
                });

                it("should throw when exporting non-extractable key", async () => {
                    const { hash, key } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,  // not extractable
                        ['sign', 'verify']
                    );

                    await assert.rejects(
                        async () => {
                            await global.crypto.subtle.exportKey('raw', cryptoKey);
                        },
                        {
                            message: /[Kk]ey.*not.*extractable|not.*extractable/
                        }
                    );
                });

                it("should re-import exported JWK key", async () => {
                    const { hash, key } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        true,
                        ['sign', 'verify']
                    );

                    const jwk = await global.crypto.subtle.exportKey('jwk', cryptoKey);
                    const reimportedKey = await global.crypto.subtle.importKey(
                        'jwk',
                        jwk,
                        { name: 'HMAC', hash },
                        true,
                        ['sign', 'verify']
                    );

                    assert(reimportedKey instanceof CryptoKey);
                    assert.strictEqual(reimportedKey.algorithm.name, 'HMAC');
                    assert.strictEqual(reimportedKey.algorithm.hash.name, hash);
                });
            });

            describe("sign", () => {
                it("should return ArrayBuffer for all signature types", async () => {
                    // Test HMAC
                    const hmacKey = await global.crypto.subtle.importKey(
                        'raw',
                        new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]),
                        { name: 'HMAC', hash: 'SHA-256' },
                        false,
                        ['sign']
                    );
                    const data = new Uint8Array([1, 2, 3, 4]);
                    const hmacSignature = await global.crypto.subtle.sign('HMAC', hmacKey, data);

                    assert(hmacSignature instanceof ArrayBuffer, 'HMAC signature should be ArrayBuffer');
                    assert.strictEqual(hmacSignature.constructor.name, 'ArrayBuffer', 'HMAC signature constructor should be ArrayBuffer');
                    assert.strictEqual(typeof hmacSignature.byteLength, 'number', 'HMAC signature should have byteLength property');

                    // Test ECDSA
                    const ecdsaKeyPair = await global.crypto.subtle.generateKey(
                        { name: 'ECDSA', namedCurve: 'P-256' },
                        false,
                        ['sign', 'verify']
                    );
                    const ecdsaSignature = await global.crypto.subtle.sign(
                        { name: 'ECDSA', hash: 'SHA-256' },
                        ecdsaKeyPair.privateKey,
                        data
                    );

                    assert(ecdsaSignature instanceof ArrayBuffer, 'ECDSA signature should be ArrayBuffer');
                    assert.strictEqual(ecdsaSignature.constructor.name, 'ArrayBuffer', 'ECDSA signature constructor should be ArrayBuffer');
                    assert.strictEqual(typeof ecdsaSignature.byteLength, 'number', 'ECDSA signature should have byteLength property');

                    // Test Ed25519
                    const ed25519KeyPair = await global.crypto.subtle.generateKey(
                        { name: 'Ed25519' },
                        false,
                        ['sign', 'verify']
                    );
                    const ed25519Signature = await global.crypto.subtle.sign(
                        'Ed25519',
                        ed25519KeyPair.privateKey,
                        data
                    );

                    assert(ed25519Signature instanceof ArrayBuffer, 'Ed25519 signature should be ArrayBuffer');
                    assert.strictEqual(ed25519Signature.constructor.name, 'ArrayBuffer', 'Ed25519 signature constructor should be ArrayBuffer');
                    assert.strictEqual(typeof ed25519Signature.byteLength, 'number', 'Ed25519 signature should have byteLength property');
                });

                it("should sign data with HMAC-SHA256", async () => {
                    const { hash, key, data, signature: expectedSignature } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['sign']
                    );

                    const signature = await global.crypto.subtle.sign('HMAC', cryptoKey, data);

                    assert(signature instanceof ArrayBuffer);
                    assert.deepStrictEqual(
                        Buffer.from(signature),
                        expectedSignature
                    );
                });

                it("should sign data with HMAC-SHA384", async () => {
                    const { hash, key, data, signature: expectedSignature } = testVectors[1];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['sign']
                    );

                    const signature = await global.crypto.subtle.sign('HMAC', cryptoKey, data);

                    assert(signature instanceof ArrayBuffer);
                    assert.deepStrictEqual(
                        Buffer.from(signature),
                        expectedSignature
                    );
                });

                it("should sign data with HMAC-SHA512", async () => {
                    const { hash, key, data, signature: expectedSignature } = testVectors[2];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['sign']
                    );

                    const signature = await global.crypto.subtle.sign('HMAC', cryptoKey, data);

                    assert(signature instanceof ArrayBuffer);
                    assert.deepStrictEqual(
                        Buffer.from(signature),
                        expectedSignature
                    );
                });

                it("should support algorithm parameter as object with hash", async () => {
                    const { hash, key, data } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['sign']
                    );

                    const signature = await global.crypto.subtle.sign(
                        { name: 'HMAC', hash: { name: hash } },
                        cryptoKey,
                        data
                    );

                    assert(signature instanceof ArrayBuffer);
                });

                it("should support different input types for data", async () => {
                    const { hash, key } = testVectors[0];
                    const data = [1, 2, 3, 4];

                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['sign']
                    );

                    // Test with Uint8Array
                    const sig1 = await global.crypto.subtle.sign('HMAC', cryptoKey, new Uint8Array(data));

                    // Test with ArrayBuffer
                    const buffer = new ArrayBuffer(4);
                    const view = new Uint8Array(buffer);
                    view.set(data);
                    const sig2 = await global.crypto.subtle.sign('HMAC', cryptoKey, buffer);

                    // Test with Buffer
                    const sig3 = await global.crypto.subtle.sign('HMAC', cryptoKey, Buffer.from(data));

                    assert.deepStrictEqual(new Uint8Array(sig1), new Uint8Array(sig2));
                    assert.deepStrictEqual(new Uint8Array(sig1), new Uint8Array(sig3));
                });

                it("should throw if key usage does not include sign", async () => {
                    const { hash, key, data } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['verify']  // Only verify, not sign
                    );

                    await assert.rejects(
                        async () => {
                            await global.crypto.subtle.sign('HMAC', cryptoKey, data);
                        },
                        {
                            message: /[Uu]nable.*sign|not.*sign.*usage|does.*not.*have.*sign/
                        }
                    );
                });

                it("should match Node.js crypto HMAC output", async () => {
                    const { hash, key, data } = testVectors[0];

                    // Create HMAC using WebCrypto
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['sign']
                    );

                    const webCryptoSignature = await global.crypto.subtle.sign('HMAC', cryptoKey, data);

                    // Create HMAC using Node.js crypto module
                    const hmac = crypto.createHmac(hash.toLowerCase().replace('-', ''), key);
                    hmac.update(data);
                    const nodeSignature = hmac.digest();

                    assert.deepStrictEqual(
                        Buffer.from(webCryptoSignature),
                        nodeSignature
                    );
                });
            });

            describe("verify", () => {
                it("should verify HMAC-SHA256 signature", async () => {
                    const { hash, key, data, signature } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['verify']
                    );

                    const isValid = await global.crypto.subtle.verify('HMAC', cryptoKey, signature, data);

                    assert.strictEqual(isValid, true);
                });

                it("should verify HMAC-SHA384 signature", async () => {
                    const { hash, key, data, signature } = testVectors[1];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['verify']
                    );

                    const isValid = await global.crypto.subtle.verify('HMAC', cryptoKey, signature, data);

                    assert.strictEqual(isValid, true);
                });

                it("should verify HMAC-SHA512 signature", async () => {
                    const { hash, key, data, signature } = testVectors[2];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['verify']
                    );

                    const isValid = await global.crypto.subtle.verify('HMAC', cryptoKey, signature, data);

                    assert.strictEqual(isValid, true);
                });

                it("should verify self-signed HMAC signature", async () => {
                    const { hash, key, data } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['sign', 'verify']
                    );

                    const signature = await global.crypto.subtle.sign('HMAC', cryptoKey, data);
                    const isValid = await global.crypto.subtle.verify('HMAC', cryptoKey, signature, data);

                    assert.strictEqual(isValid, true);
                });

                it("should fail verification with wrong signature", async () => {
                    const { hash, key, data } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['verify']
                    );

                    const wrongSignature = Buffer.alloc(32, 0xFF);
                    const isValid = await global.crypto.subtle.verify('HMAC', cryptoKey, wrongSignature, data);

                    assert.strictEqual(isValid, false);
                });

                it("should fail verification with altered data", async () => {
                    const { hash, key, data, signature } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['verify']
                    );

                    const alteredData = Buffer.from(data);
                    alteredData[0] = 255 - alteredData[0];
                    const isValid = await global.crypto.subtle.verify('HMAC', cryptoKey, signature, alteredData);

                    assert.strictEqual(isValid, false);
                });

                it("should throw if key usage does not include verify", async () => {
                    const { hash, key, data, signature } = testVectors[0];
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['sign']  // Only sign, not verify
                    );

                    await assert.rejects(
                        async () => {
                            await global.crypto.subtle.verify('HMAC', cryptoKey, signature, data);
                        },
                        {
                            message: /[Uu]nable.*verify|not.*verify.*usage|does.*not.*have.*verify/
                        }
                    );
                });

                it("should verify Node.js crypto HMAC signature", async () => {
                    const { hash, key, data } = testVectors[0];

                    // Create HMAC using Node.js crypto module
                    const hmac = crypto.createHmac(hash.toLowerCase().replace('-', ''), key);
                    hmac.update(data);
                    const nodeSignature = hmac.digest();

                    // Verify with WebCrypto
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        key,
                        { name: 'HMAC', hash },
                        false,
                        ['verify']
                    );

                    const isValid = await global.crypto.subtle.verify('HMAC', cryptoKey, nodeSignature, data);

                    assert.strictEqual(isValid, true);
                });
            });

            describe("Edge Cases", () => {
                it("should handle extremely small and large key sizes", async () => {
                    // Test with very small key (8 bytes)
                    const smallKey = new Uint8Array(8).fill(0xAA);
                    const cryptoKeySmall = await global.crypto.subtle.importKey(
                        'raw',
                        smallKey,
                        { name: 'HMAC', hash: 'SHA-256' },
                        true,
                        ['sign', 'verify']
                    );

                    // Test with very large key (1KB)
                    const largeKey = new Uint8Array(1024);
                    for (let i = 0; i < largeKey.length; i++) {
                        largeKey[i] = i % 256;
                    }
                    const cryptoKeyLarge = await global.crypto.subtle.importKey(
                        'raw',
                        largeKey,
                        { name: 'HMAC', hash: 'SHA-256' },
                        true,
                        ['sign', 'verify']
                    );

                    const data = new Uint8Array([1, 2, 3, 4]);

                    // Both should work
                    const sigSmall = await global.crypto.subtle.sign('HMAC', cryptoKeySmall, data);
                    const sigLarge = await global.crypto.subtle.sign('HMAC', cryptoKeyLarge, data);

                    assert(sigSmall instanceof ArrayBuffer);
                    assert(sigLarge instanceof ArrayBuffer);
                    assert.strictEqual(sigSmall.byteLength, 32); // SHA-256 output
                    assert.strictEqual(sigLarge.byteLength, 32); // SHA-256 output
                });

                it("should handle all combinations of hash algorithms", async () => {
                    const hashes = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
                    const expectedSizes = { 'SHA-1': 20, 'SHA-256': 32, 'SHA-384': 48, 'SHA-512': 64 };

                    const keyData = new Uint8Array(32).fill(0x42);
                    const data = new Uint8Array([1, 2, 3, 4]);

                    for (const hash of hashes) {
                        const cryptoKey = await global.crypto.subtle.importKey(
                            'raw',
                            keyData,
                            { name: 'HMAC', hash },
                            true,
                            ['sign', 'verify']
                        );

                        const signature = await global.crypto.subtle.sign('HMAC', cryptoKey, data);
                        assert.strictEqual(signature.byteLength, expectedSizes[hash], `Wrong size for ${hash}`);

                        const isValid = await global.crypto.subtle.verify('HMAC', cryptoKey, signature, data);
                        assert.strictEqual(isValid, true, `Verification failed for ${hash}`);
                    }
                });

                it("should handle concurrent HMAC operations", async () => {
                    const keyData = new Uint8Array(32).fill(0x42);
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        keyData,
                        { name: 'HMAC', hash: 'SHA-256' },
                        true,
                        ['sign', 'verify']
                    );

                    const data = new Uint8Array([1, 2, 3, 4]);
                    const numOperations = 20;

                    // Concurrent signing
                    const signPromises = Array(numOperations).fill().map(() =>
                        global.crypto.subtle.sign('HMAC', cryptoKey, data)
                    );

                    const signatures = await Promise.all(signPromises);

                    // All signatures should be identical (HMAC is deterministic)
                    for (let i = 1; i < signatures.length; i++) {
                        assert.deepStrictEqual(
                            new Uint8Array(signatures[0]),
                            new Uint8Array(signatures[i]),
                            `Signature ${i} differs`
                        );
                    }

                    // Concurrent verification
                    const verifyPromises = signatures.map(sig =>
                        global.crypto.subtle.verify('HMAC', cryptoKey, sig, data)
                    );

                    const results = await Promise.all(verifyPromises);
                    results.forEach((result, index) => {
                        assert.strictEqual(result, true, `Verification ${index} failed`);
                    });
                });

                it("should handle malformed HMAC signatures", async () => {
                    const keyData = new Uint8Array(32).fill(0x42);
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        keyData,
                        { name: 'HMAC', hash: 'SHA-256' },
                        true,
                        ['sign', 'verify']
                    );

                    const data = new Uint8Array([1, 2, 3, 4]);

                    // Test with empty signature
                    const valid1 = await global.crypto.subtle.verify('HMAC', cryptoKey, new ArrayBuffer(0), data);
                    assert.strictEqual(valid1, false);

                    // Test with wrong length signature
                    const wrongLengthSig = new ArrayBuffer(16); // Should be 32 for SHA-256
                    const valid2 = await global.crypto.subtle.verify('HMAC', cryptoKey, wrongLengthSig, data);
                    assert.strictEqual(valid2, false);

                    // Test with random signature
                    const randomSig = new ArrayBuffer(32);
                    new Uint8Array(randomSig).fill(0xFF);
                    const valid3 = await global.crypto.subtle.verify('HMAC', cryptoKey, randomSig, data);
                    assert.strictEqual(valid3, false);
                });

                it("should handle large data efficiently", async () => {
                    const keyData = new Uint8Array(32).fill(0x42);
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        keyData,
                        { name: 'HMAC', hash: 'SHA-256' },
                        true,
                        ['sign', 'verify']
                    );

                    // Test with 10MB data
                    const largeData = new Uint8Array(10 * 1024 * 1024);
                    for (let i = 0; i < largeData.length; i++) {
                        largeData[i] = i % 256;
                    }

                    const signature = await global.crypto.subtle.sign('HMAC', cryptoKey, largeData);
                    const isValid = await global.crypto.subtle.verify('HMAC', cryptoKey, signature, largeData);

                    assert.strictEqual(isValid, true);
                    assert.strictEqual(signature.byteLength, 32); // SHA-256
                });

                it("should validate comprehensive Node.js compatibility", async () => {
                    const testVectors = [
                        { hash: 'SHA-1', key: Buffer.from('secret-key'), data: Buffer.from('test-data') },
                        { hash: 'SHA-256', key: Buffer.from('another-secret'), data: Buffer.from('more-test-data') },
                        { hash: 'SHA-384', key: Buffer.from('yet-another-key'), data: Buffer.from('even-more-data') },
                        { hash: 'SHA-512', key: Buffer.from('final-secret-key'), data: Buffer.from('final-test-data') }
                    ];

                    for (const vector of testVectors) {
                        // Create HMAC with Node.js
                        const nodeHmac = crypto.createHmac(vector.hash.toLowerCase().replace('-', ''), vector.key);
                        const nodeSignature = nodeHmac.update(vector.data).digest();

                        // Import key to WebCrypto
                        const cryptoKey = await global.crypto.subtle.importKey(
                            'raw',
                            vector.key,
                            { name: 'HMAC', hash: vector.hash },
                            true,
                            ['sign', 'verify']
                        );

                        // Sign with WebCrypto
                        const webSignature = await global.crypto.subtle.sign('HMAC', cryptoKey, vector.data);

                        // Compare signatures
                        assert.deepStrictEqual(
                            new Uint8Array(webSignature),
                            new Uint8Array(nodeSignature),
                            `Signature mismatch for ${vector.hash}`
                        );

                        // Cross-verify
                        const webVerified = await global.crypto.subtle.verify('HMAC', cryptoKey, nodeSignature, vector.data);
                        assert.strictEqual(webVerified, true, `WebCrypto failed to verify Node.js signature for ${vector.hash}`);
                    }
                });

                it("should handle JWK format edge cases", async () => {
                    const keyData = new Uint8Array(32).fill(0x42);
                    const cryptoKey = await global.crypto.subtle.importKey(
                        'raw',
                        keyData,
                        { name: 'HMAC', hash: 'SHA-256' },
                        true,
                        ['sign', 'verify']
                    );

                    const jwk = await global.crypto.subtle.exportKey('jwk', cryptoKey);

                    // Test re-import with case variations
                    const jwkVariation = {
                        ...jwk,
                        kty: 'oct',  // Ensure lowercase
                        alg: 'HS256'  // Standard algorithm identifier
                    };

                    const reimportedKey = await global.crypto.subtle.importKey(
                        'jwk',
                        jwkVariation,
                        { name: 'HMAC', hash: 'SHA-256' },
                        true,
                        ['sign', 'verify']
                    );

                    // Test that reimported key works the same
                    const data = new Uint8Array([1, 2, 3, 4]);
                    const sig1 = await global.crypto.subtle.sign('HMAC', cryptoKey, data);
                    const sig2 = await global.crypto.subtle.sign('HMAC', reimportedKey, data);

                    assert.deepStrictEqual(new Uint8Array(sig1), new Uint8Array(sig2));
                });
            });
        });
    });
});
