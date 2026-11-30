// WebCrypto digest and the subtle alias.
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
        it("subtle alias", () => {
            assert.strictEqual(crypto.subtle, global.crypto.subtle);
        });

        describe("digest", () => {
            const testData = {
                empty: Buffer.alloc(0),
                short: Buffer.from([1, 2, 3, 4]),  // Use small fixed input for test vector verification
                medium: Buffer.from("Hello, WebCrypto!"),
                long: Buffer.alloc(1024).fill('A')
            };

            const algorithms = {
                'SHA-1': 20,
                'SHA-256': 32,
                'SHA-384': 48,
                'SHA-512': 64
            };

            // Test vectors calculated using Node.js crypto module for verification
            const testVectors = {
                'SHA-1': {
                    empty: [218, 57, 163, 238, 94, 107, 75, 13, 50, 85, 191, 239, 149, 96, 24, 144, 175, 216, 7, 9],
                    short: [18, 218, 218, 31, 255, 77, 71, 135, 173, 227, 51, 49, 71, 32, 44, 59, 68, 62, 55, 111],
                },
                'SHA-256': {
                    empty: [227, 176, 196, 66, 152, 252, 28, 20, 154, 251, 244, 200, 153, 111, 185, 36, 39, 174, 65, 228, 100, 155, 147, 76, 164, 149, 153, 27, 120, 82, 184, 85],
                    short: [159, 100, 167, 71, 225, 185, 127, 19, 31, 171, 182, 180, 71, 41, 108, 155, 111, 2, 1, 231, 159, 179, 197, 53, 110, 108, 119, 232, 155, 106, 128, 106],
                }
            };

            it("should digest data with all supported algorithms", async () => {
                for (const [algorithm, expectedLength] of Object.entries(algorithms)) {
                    for (const [name, data] of Object.entries(testData)) {
                        const hash = await global.crypto.subtle.digest(algorithm, data);
                        assert(hash instanceof ArrayBuffer);
                        assert(hash.byteLength > 0);

                        // Verify the hash length matches the algorithm
                        assert.strictEqual(hash.byteLength, expectedLength);

                        // Verify known test vectors
                        if (testVectors[algorithm] && testVectors[algorithm][name]) {
                            const hashArray = Array.from(new Uint8Array(hash));
                            assert.deepStrictEqual(hashArray, testVectors[algorithm][name]);
                        }
                    }
                }
            });

            it("should handle case-insensitive algorithm names", async () => {
                const data = new Uint8Array([1, 2, 3, 4]);

                const hash1 = await global.crypto.subtle.digest("SHA-256", data);
                const hash2 = await global.crypto.subtle.digest("sha-256", data);
                const hash3 = await global.crypto.subtle.digest("Sha-256", data);

                assert.deepStrictEqual(new Uint8Array(hash1), new Uint8Array(hash2));
                assert.deepStrictEqual(new Uint8Array(hash1), new Uint8Array(hash3));
            });

            it("should accept different input types", async () => {
                const data = [1, 2, 3, 4];

                // Test with Uint8Array
                const hash1 = await global.crypto.subtle.digest("SHA-256", new Uint8Array(data));

                // Test with ArrayBuffer
                const buffer = new ArrayBuffer(4);
                const view = new Uint8Array(buffer);
                view.set(data);
                const hash2 = await global.crypto.subtle.digest("SHA-256", buffer);

                // Test with Buffer
                const hash3 = await global.crypto.subtle.digest("SHA-256", Buffer.from(data));

                assert.deepStrictEqual(new Uint8Array(hash1), new Uint8Array(hash2));
                assert.deepStrictEqual(new Uint8Array(hash1), new Uint8Array(hash3));
            });

            describe("Edge Cases", () => {
                it("should handle extremely large data", async () => {
                    // Test with 1MB of data
                    const largeData = new Uint8Array(1024 * 1024).fill(0xAA);
                    const hash = await global.crypto.subtle.digest("SHA-256", largeData);
                    assert.strictEqual(hash.byteLength, 32);
                });

                it("should handle zero-length data consistently", async () => {
                    const emptyBuffer = new ArrayBuffer(0);
                    const emptyUint8 = new Uint8Array(0);
                    const emptyBuffer2 = Buffer.alloc(0);

                    const hash1 = await global.crypto.subtle.digest("SHA-256", emptyBuffer);
                    const hash2 = await global.crypto.subtle.digest("SHA-256", emptyUint8);
                    const hash3 = await global.crypto.subtle.digest("SHA-256", emptyBuffer2);

                    assert.deepStrictEqual(new Uint8Array(hash1), new Uint8Array(hash2));
                    assert.deepStrictEqual(new Uint8Array(hash1), new Uint8Array(hash3));
                });

                it("should reject invalid algorithm names", async () => {
                    const data = new Uint8Array([1, 2, 3]);

                    await assert.rejects(async () => {
                        await global.crypto.subtle.digest("INVALID_ALGO_12345", data);
                    }, { name: 'TypeError', number: 20011 });

                    await assert.rejects(async () => {
                        await global.crypto.subtle.digest("SHA-999", data);
                    }, { name: 'TypeError', number: 20011 });

                    await assert.rejects(async () => {
                        await global.crypto.subtle.digest("", data);
                    }, { name: 'TypeError', number: 20011 });
                });

                it("should handle unusual but valid input types", async () => {
                    const data = [1, 2, 3, 4];

                    // Test with Int8Array
                    const int8Array = new Int8Array(data);
                    const hash1 = await global.crypto.subtle.digest("SHA-256", int8Array);

                    // Test with Uint16Array (should be treated as bytes)
                    const uint16Array = new Uint16Array([0x0201, 0x0403]);  // Same bytes as [1,2,3,4] in little endian
                    const hash2 = await global.crypto.subtle.digest("SHA-256", uint16Array);

                    assert.strictEqual(hash1.byteLength, 32);
                    assert.strictEqual(hash2.byteLength, 32);
                });

                it("should handle concurrent digest operations", async () => {
                    const data = new Uint8Array([1, 2, 3, 4]);
                    const promises = [];

                    for (let i = 0; i < 20; i++) {
                        promises.push(global.crypto.subtle.digest("SHA-256", data));
                    }

                    const results = await Promise.all(promises);

                    // All results should be identical
                    for (let i = 1; i < results.length; i++) {
                        assert.deepStrictEqual(new Uint8Array(results[0]), new Uint8Array(results[i]));
                    }
                });

                it("should verify digest compatibility with Node.js crypto", async () => {
                    const testData = new Uint8Array([0x48, 0x65, 0x6c, 0x6c, 0x6f]); // "Hello"

                    for (const algorithm of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) {
                        const webCryptoHash = await global.crypto.subtle.digest(algorithm, testData);
                        const nodeAlgorithm = algorithm.toLowerCase().replace('-', '');
                        const nodejsHash = crypto.createHash(nodeAlgorithm).update(testData).digest();

                        assert.deepStrictEqual(
                            new Uint8Array(webCryptoHash),
                            new Uint8Array(nodejsHash),
                            `${algorithm} hash mismatch`
                        );
                    }
                });
            });
        });

    });
});
