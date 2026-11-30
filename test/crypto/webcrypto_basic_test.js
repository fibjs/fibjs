// WebCrypto entry points and getRandomValues/randomUUID coverage.
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');

// Detect if running in fibjs or nodejs
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

// JIT-less builds (iOS/iPadOS compile V8 with V8_JITLESS) have no WebAssembly,
// so the cases that need a WebAssembly.Memory cannot run there.
const hasWasm = typeof WebAssembly !== 'undefined';

describe("webcrypto", () => {
    it("global.crypto should equal require('crypto').webcrypto", () => {
        assert.strictEqual(global.crypto, require('crypto').webcrypto);
    });

    describe("Basic WebCrypto", () => {
        it("getRandomValues", () => {
            const arrays = [
                'Int8Array',
                'Int16Array',
                'Int32Array',
                'BigInt64Array',
                'Uint8Array',
                'Uint8ClampedArray',
                'Uint16Array',
                'Uint32Array',
                'BigUint64Array',
            ];

            for (const array of arrays) {
                const ctor = globalThis[array];
                const result = global.crypto.getRandomValues(new ctor(8));

                // Check type
                assert.strictEqual(result.constructor, ctor);
                // Check length
                assert.strictEqual(result.length, 8);

                // Test overflow protection (65536 bytes limit)
                const maxlength = 65536 / ctor.BYTES_PER_ELEMENT;
                assert.throws(() => {
                    global.crypto.getRandomValues(new ctor(maxlength + 1));
                }, { name: 'RangeError', number: 20006 });

                // Test empty array
                assert.strictEqual(global.crypto.getRandomValues(new ctor(0)).length, 0);
            }
        });

        it("randomUUID", () => {
            const iterations = 256;
            const uuids = new Set();

            for (let i = 0; i < iterations; i++) {
                const uuid = global.crypto.randomUUID();
                // Check for collisions
                assert.strictEqual(uuids.has(uuid), false);
                uuids.add(uuid);

                // Validate UUID version (v4)
                const version = parseInt(uuid.split('-')[2].charAt(0), 16);
                assert.strictEqual(version, 4);

                // Validate UUID format (xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx)
                const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
                assert(uuidRegex.test(uuid), `Invalid UUID format: ${uuid}`);

                // Check specific version and variant bits
                const versionBits = parseInt(uuid.split('-')[2].slice(0, 1), 16);
                assert.strictEqual(versionBits, 4); // Version 4

                const variantBits = parseInt(uuid.split('-')[3].slice(0, 1), 16);
                assert.strictEqual(variantBits & 0b1100, 0b1000); // Variant bits should be 10xx
            }
        });

        describe("Edge Cases", () => {
            it("should handle extreme array sizes for getRandomValues", () => {
                // Test minimum size
                const minResult = global.crypto.getRandomValues(new Uint8Array(1));
                assert.strictEqual(minResult.length, 1);

                // Test maximum allowed size
                const maxAllowed = 65536;
                const maxResult = global.crypto.getRandomValues(new Uint8Array(maxAllowed));
                assert.strictEqual(maxResult.length, maxAllowed);

                // Test just over the limit
                assert.throws(() => {
                    global.crypto.getRandomValues(new Uint8Array(maxAllowed + 1));
                }, { name: 'RangeError', number: 20006 });
            });

            it("should validate UUID format strictly", () => {
                for (let i = 0; i < 100; i++) {
                    const uuid = global.crypto.randomUUID();

                    // Check exact length
                    assert.strictEqual(uuid.length, 36);

                    // Check dash positions
                    assert.strictEqual(uuid[8], '-');
                    assert.strictEqual(uuid[13], '-');
                    assert.strictEqual(uuid[18], '-');
                    assert.strictEqual(uuid[23], '-');

                    // Check version 4 in position 14
                    assert.strictEqual(uuid[14], '4');

                    // Check variant bits in position 19 (should be 8, 9, a, or b)
                    assert(/[89ab]/.test(uuid[19]));

                    // Check all other characters are hex
                    const withoutDashes = uuid.replace(/-/g, '');
                    assert(/^[0-9a-f]{32}$/i.test(withoutDashes));
                }
            });

            it("should handle concurrent getRandomValues calls", () => {
                const results = [];
                const numCalls = 50;

                for (let i = 0; i < numCalls; i++) {
                    results.push(global.crypto.getRandomValues(new Uint8Array(16)));
                }

                // Check all results are different
                for (let i = 0; i < results.length; i++) {
                    for (let j = i + 1; j < results.length; j++) {
                        assert.notDeepStrictEqual(results[i], results[j]);
                    }
                }
            });

            it("should handle concurrent randomUUID calls", () => {
                const uuids = new Set();
                const numCalls = 100;

                for (let i = 0; i < numCalls; i++) {
                    const uuid = global.crypto.randomUUID();
                    assert.strictEqual(uuids.has(uuid), false, `Duplicate UUID: ${uuid}`);
                    uuids.add(uuid);
                }
            });

            it("should handle typed array views correctly", () => {
                const buffer = new ArrayBuffer(16);
                const view1 = new Uint8Array(buffer, 0, 8);
                const view2 = new Uint8Array(buffer, 8, 8);

                global.crypto.getRandomValues(view1);
                global.crypto.getRandomValues(view2);

                // Check that both views were filled
                const fullView = new Uint8Array(buffer);
                let hasNonZero = false;
                for (let i = 0; i < fullView.length; i++) {
                    if (fullView[i] !== 0) {
                        hasNonZero = true;
                        break;
                    }
                }
                assert.strictEqual(hasNonZero, true);
            });

            it("should fill a view over a large backing store, not the whole buffer",
                { skip: !hasWasm }, () => {
                // WebAssembly.Memory is normally > 64KB, so the 65536-byte
                // limit must apply to the view, not to the backing store.
                const memory = new WebAssembly.Memory({ initial: 2 }); // 128KB
                const all = new Uint8Array(memory.buffer);
                all.fill(0xaa);

                const view = new Uint8Array(memory.buffer, 1000, 16);
                const result = global.crypto.getRandomValues(view);

                assert.strictEqual(result, view);
                assert.ok(view.some(x => x !== 0xaa), "view was not filled");
                assert.ok(all.subarray(0, 1000).every(x => x === 0xaa),
                    "bytes before the view were modified");
                assert.ok(all.subarray(1016).every(x => x === 0xaa),
                    "bytes after the view were modified");
            });

            it("should fill a view over shared WebAssembly memory",
                { skip: !hasWasm }, () => {
                const memory = new WebAssembly.Memory({ initial: 2, maximum: 2, shared: true });
                const view = new Uint8Array(memory.buffer, 64, 16);

                global.crypto.getRandomValues(view);
                assert.ok(view.some(x => x !== 0), "shared memory view was not filled");
            });
        });
    });

});
