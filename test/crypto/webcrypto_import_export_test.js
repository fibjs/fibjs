// Cross-module key import/export and standalone sign/verify.
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');

// Detect if running in fibjs or nodejs
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

// JIT-less builds (iOS/iPadOS compile V8 with V8_JITLESS) have no WebAssembly,
// so the cases that need a WebAssembly.Memory cannot run there.
const hasWasm = typeof WebAssembly !== 'undefined';

describe("webcrypto", () => {
    const testKeys = crypto.generateKeyPairSync("ec", {
        namedCurve: "P-256",
        publicKeyEncoding: {
            format: "jwk"
        },
        privateKeyEncoding: {
            format: "jwk"
        }
    });

    describe("Cross-module Key Import/Export Tests", () => {
        it("should import/export JWK keys maintaining compatibility", async () => {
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

            // Compare key components, ignoring extra WebCrypto properties
            assert.strictEqual(exportedPublicKey.kty, testKeys.publicKey.kty);
            assert.strictEqual(exportedPublicKey.crv, testKeys.publicKey.crv);
            assert.strictEqual(exportedPublicKey.x, testKeys.publicKey.x);
            assert.strictEqual(exportedPublicKey.y, testKeys.publicKey.y);

            assert.strictEqual(exportedPrivateKey.kty, testKeys.privateKey.kty);
            assert.strictEqual(exportedPrivateKey.crv, testKeys.privateKey.crv);
            assert.strictEqual(exportedPrivateKey.x, testKeys.privateKey.x);
            assert.strictEqual(exportedPrivateKey.y, testKeys.privateKey.y);
            assert.strictEqual(exportedPrivateKey.d, testKeys.privateKey.d);
        });



        it("should export PKCS8 format", async () => {
            const importedPrivateKey = await global.crypto.subtle.importKey("jwk", testKeys.privateKey, {
                name: "ECDSA",
                namedCurve: "P-256"
            }, true, ["sign"]);

            const exportedPrivateKey = await global.crypto.subtle.exportKey("pkcs8", importedPrivateKey);

            const sk = crypto.createPrivateKey({
                key: testKeys.privateKey,
                format: 'jwk'
            });

            const referenceKey = sk.export({ format: "der", type: "pkcs8" });

            assert.deepStrictEqual(new Uint8Array(exportedPrivateKey), new Uint8Array(referenceKey));
        });

        it("should import PKCS8 format", async () => {
            const sk = crypto.createPrivateKey({
                key: testKeys.privateKey,
                format: 'jwk'
            });

            const pkcs8Data = sk.export({ format: "der", type: "pkcs8" });

            const importedPrivateKey = await global.crypto.subtle.importKey("pkcs8", pkcs8Data, {
                name: "ECDSA",
                namedCurve: "P-256"
            }, true, ["sign"]);

            const exportedPrivateKey = await global.crypto.subtle.exportKey("jwk", importedPrivateKey);

            // Compare key components
            assert.strictEqual(exportedPrivateKey.kty, testKeys.privateKey.kty);
            assert.strictEqual(exportedPrivateKey.crv, testKeys.privateKey.crv);
            assert.strictEqual(exportedPrivateKey.d, testKeys.privateKey.d);
        });

        it("should export SPKI format", async () => {
            const importedPublicKey = await global.crypto.subtle.importKey("jwk", testKeys.publicKey, {
                name: "ECDSA",
                namedCurve: "P-256"
            }, true, ["verify"]);

            const exportedPublicKey = await global.crypto.subtle.exportKey("spki", importedPublicKey);

            const pk = crypto.createPublicKey({
                key: testKeys.publicKey,
                format: 'jwk'
            });

            const referenceKey = pk.export({ format: "der", type: "spki" });

            assert.deepStrictEqual(new Uint8Array(exportedPublicKey), new Uint8Array(referenceKey));
        });

        it("should import SPKI format", async () => {
            const pk = crypto.createPublicKey({
                key: testKeys.publicKey,
                format: 'jwk'
            });

            const spkiData = pk.export({ format: "der", type: "spki" });

            const importedPublicKey = await global.crypto.subtle.importKey("spki", spkiData, {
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

        it("should export raw format", async () => {
            const importedPublicKey = await global.crypto.subtle.importKey("jwk", testKeys.publicKey, {
                name: "ECDSA",
                namedCurve: "P-256"
            }, true, ["verify"]);

            const exportedPublicKey = await global.crypto.subtle.exportKey("raw", importedPublicKey);

            // Create reference raw key from SPKI format
            const pk = crypto.createPublicKey({
                key: testKeys.publicKey,
                format: 'jwk'
            });

            // Export as SPKI first, then extract raw bytes
            const spki = pk.export({ format: "der", type: "spki" });

            // For P-256, the raw public key is the last 65 bytes of SPKI (1 + 32 + 32)
            // The raw format is: 0x04 + x-coordinate (32 bytes) + y-coordinate (32 bytes)
            const referenceRawKey = spki.slice(-65);

            assert.deepStrictEqual(new Uint8Array(exportedPublicKey), new Uint8Array(referenceRawKey));
        });



        it("should import raw format", async () => {
            const pk = crypto.createPublicKey({
                key: testKeys.publicKey,
                format: 'jwk'
            });

            // Export as SPKI first, then extract raw bytes (uncompressed point format)
            const spkiData = pk.export({ format: "der", type: "spki" });

            // For P-256, the raw key is the last 65 bytes of SPKI (1 byte + 32 bytes x + 32 bytes y)
            const rawKey = spkiData.slice(-65);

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

    describe("Standalone Sign/Verify Tests", () => {
        it("should sign data and verify with Node.js crypto", async () => {
            const privateKey = await global.crypto.subtle.importKey("jwk", testKeys.privateKey, {
                name: "ECDSA",
                namedCurve: "P-256"
            }, true, ["sign"]);

            const data = new Uint8Array([1, 2, 3, 4]);
            const signature = await global.crypto.subtle.sign({
                name: "ECDSA",
                hash: "SHA-256"
            }, privateKey, data);

            const verified = crypto.verify("sha256", data, {
                format: 'jwk',
                key: testKeys.publicKey,
                dsaEncoding: 'ieee-p1363'
            }, Buffer.from(signature));

            assert.strictEqual(verified, true);
        });

        it("should verify Node.js crypto signatures", async () => {
            const publicKey = await global.crypto.subtle.importKey("jwk", testKeys.publicKey, {
                name: "ECDSA",
                namedCurve: "P-256"
            }, true, ["verify"]);

            const data = new Uint8Array([1, 2, 3, 4]);
            const signature = crypto.sign("sha256", data, {
                format: 'jwk',
                key: testKeys.privateKey,
                dsaEncoding: 'ieee-p1363'
            });

            const verified = await global.crypto.subtle.verify({
                name: "ECDSA",
                hash: "SHA-256"
            }, publicKey, signature, data);

            assert.strictEqual(verified, true);
        });

        it("should support hash parameter as object in standalone tests", async () => {
            const publicKey = await global.crypto.subtle.importKey("jwk", testKeys.publicKey, {
                name: "ECDSA",
                namedCurve: "P-256"
            }, true, ["verify"]);

            const data = new Uint8Array([1, 2, 3, 4]);
            const signature = crypto.sign("sha256", data, {
                format: 'jwk',
                key: testKeys.privateKey,
                dsaEncoding: 'ieee-p1363'
            });

            const verified = await global.crypto.subtle.verify({
                name: "ECDSA",
                hash: {
                    name: "SHA-256"
                }
            }, publicKey, signature, data);

            assert.strictEqual(verified, true);
        });
    });

    // Comprehensive edge case and error handling tests
});
