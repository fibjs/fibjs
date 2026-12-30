// WebCrypto X25519 key operations.
const { describe, it } = require('node:test');
const assert = require('assert');

// Detect if running in fibjs or nodejs
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

const subtle = globalThis.crypto.subtle;
const hex = (buf) => Buffer.from(buf).toString('hex');

// RFC 7748 section 6.1 X25519 test vector
const vector = {
    alicePrivate: Buffer.from(
        '77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a', 'hex'),
    alicePublic: Buffer.from(
        '8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a', 'hex'),
    bobPrivate: Buffer.from(
        '5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb', 'hex'),
    bobPublic: Buffer.from(
        'de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f', 'hex'),
    sharedSecret: Buffer.from(
        '4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742', 'hex'),
};

// DER prefixes for X25519 keys (OID 1.3.101.110)
const PKCS8_PREFIX = Buffer.from('302e020100300506032b656e04220420', 'hex');
const SPKI_PREFIX = Buffer.from('302a300506032b656e032100', 'hex');

const ZERO_PUBLIC = Buffer.alloc(32);
const LOW_ORDER_PUBLIC = Buffer.from(
    'e0eb7a7c3b41b8ae1656e3faf19fc46ada098deb9c32b1fd866205165f49b800', 'hex');

// Error classes follow each runtime's WebCrypto implementation: DOMException
// SyntaxError/InvalidAccessError in Node, TypeError with number 20011 in fibjs.
const usageError = () => (isFibjs ? { name: 'TypeError', number: 20011 } : { name: 'SyntaxError' });

async function importVectorKeys() {
    const alicePrivate = await subtle.importKey('jwk', {
        kty: 'OKP',
        crv: 'X25519',
        d: vector.alicePrivate.toString('base64url'),
        x: vector.alicePublic.toString('base64url'),
    }, { name: 'X25519' }, true, ['deriveKey', 'deriveBits']);

    const bobPrivate = await subtle.importKey('pkcs8',
        Buffer.concat([PKCS8_PREFIX, vector.bobPrivate]),
        { name: 'X25519' }, true, ['deriveKey', 'deriveBits']);

    const alicePublic = await subtle.importKey('raw', vector.alicePublic,
        { name: 'X25519' }, true, []);

    const bobPublic = await subtle.importKey('spki',
        Buffer.concat([SPKI_PREFIX, vector.bobPublic]),
        { name: 'X25519' }, true, []);

    return { alicePrivate, bobPrivate, alicePublic, bobPublic };
}

describe("webcrypto", () => {
    describe("SubtleCrypto", () => {
        describe("X25519 Key Operations", () => {
            it("should generate X25519 key pairs", async () => {
                const pair = await subtle.generateKey(
                    { name: "X25519" }, true, ["deriveKey", "deriveBits"]);

                assert(pair.privateKey instanceof CryptoKey);
                assert(pair.publicKey instanceof CryptoKey);
                assert.strictEqual(pair.privateKey.type, "private");
                assert.strictEqual(pair.publicKey.type, "public");
                assert.deepStrictEqual(Object.assign({}, pair.privateKey.algorithm), { name: "X25519" });
                assert.deepStrictEqual(Object.assign({}, pair.publicKey.algorithm), { name: "X25519" });
                assert.strictEqual(pair.privateKey.extractable, true);
                assert.strictEqual(pair.publicKey.extractable, true);
                assert.deepStrictEqual(pair.privateKey.usages, ["deriveKey", "deriveBits"]);
                assert.deepStrictEqual(pair.publicKey.usages, []);

                // algorithm names match case-insensitively
                const lower = await subtle.generateKey({ name: "x25519" }, true, ["deriveBits"]);
                assert.strictEqual(lower.privateKey.algorithm.name, "X25519");
                assert.deepStrictEqual(lower.privateKey.usages, ["deriveBits"]);
                assert.deepStrictEqual(lower.publicKey.usages, []);

                // usages are de-duplicated and reported in canonical order
                const deriveKeyOnly = await subtle.generateKey({ name: "X25519" }, true, ["deriveKey"]);
                assert.deepStrictEqual(deriveKeyOnly.privateKey.usages, ["deriveKey"]);
                const duplicated = await subtle.generateKey(
                    { name: "X25519" }, true, ["deriveBits", "deriveKey", "deriveBits"]);
                assert.deepStrictEqual(duplicated.privateKey.usages, ["deriveKey", "deriveBits"]);
                assert.deepStrictEqual(duplicated.publicKey.usages, []);

                // public keys stay extractable when the private key is not
                const hidden = await subtle.generateKey({ name: "X25519" }, false, ["deriveBits"]);
                assert.strictEqual(hidden.privateKey.extractable, false);
                assert.strictEqual(hidden.publicKey.extractable, true);
            });

            it("should reject invalid usages when generating X25519 keys", async () => {
                await assert.rejects(
                    subtle.generateKey({ name: "X25519" }, true, ["sign"]), usageError());
                await assert.rejects(
                    subtle.generateKey({ name: "X25519" }, true, ["sign", "verify"]), usageError());
                await assert.rejects(
                    subtle.generateKey({ name: "X25519" }, true, []), usageError());
            });

            it("should export and re-import X25519 keys in every format", async () => {
                const pair = await subtle.generateKey(
                    { name: "X25519" }, true, ["deriveKey", "deriveBits"]);

                const rawPublic = await subtle.exportKey("raw", pair.publicKey);
                assert(rawPublic instanceof ArrayBuffer);
                assert.strictEqual(rawPublic.byteLength, 32);

                const spki = Buffer.from(await subtle.exportKey("spki", pair.publicKey));
                assert.strictEqual(spki.byteLength, 44);
                assert.deepStrictEqual(spki.subarray(0, SPKI_PREFIX.length), SPKI_PREFIX);
                assert.deepStrictEqual(spki.subarray(SPKI_PREFIX.length), Buffer.from(rawPublic));

                const pkcs8 = Buffer.from(await subtle.exportKey("pkcs8", pair.privateKey));
                assert.strictEqual(pkcs8.byteLength, 48);
                assert.deepStrictEqual(pkcs8.subarray(0, PKCS8_PREFIX.length), PKCS8_PREFIX);

                const jwkPublic = await subtle.exportKey("jwk", pair.publicKey);
                const jwkPrivate = await subtle.exportKey("jwk", pair.privateKey);
                assert.strictEqual(jwkPublic.kty, "OKP");
                assert.strictEqual(jwkPublic.crv, "X25519");
                assert.strictEqual(jwkPrivate.kty, "OKP");
                assert.strictEqual(jwkPrivate.crv, "X25519");
                assert.strictEqual(jwkPublic.x, Buffer.from(rawPublic).toString("base64url"));
                assert.strictEqual(jwkPrivate.x, jwkPublic.x);
                assert.strictEqual(jwkPrivate.d, pkcs8.subarray(PKCS8_PREFIX.length).toString("base64url"));

                // import each exported form back
                const fromRaw = await subtle.importKey("raw", rawPublic, { name: "X25519" }, true, []);
                const fromSpki = await subtle.importKey("spki", spki, { name: "X25519" }, true, []);
                const fromPkcs8 = await subtle.importKey("pkcs8", pkcs8, { name: "X25519" }, true, ["deriveBits"]);
                const fromJwkPublic = await subtle.importKey("jwk", jwkPublic, { name: "X25519" }, true, []);
                const fromJwkPrivate = await subtle.importKey("jwk", jwkPrivate,
                    { name: "X25519" }, true, ["deriveKey", "deriveBits"]);
                const fromJwkKeyOps = await subtle.importKey("jwk",
                    Object.assign({}, jwkPrivate, { key_ops: ["deriveBits"] }),
                    { name: "X25519" }, true, ["deriveBits"]);

                assert.strictEqual(fromRaw.type, "public");
                assert.strictEqual(fromSpki.type, "public");
                assert.strictEqual(fromPkcs8.type, "private");
                assert.strictEqual(fromJwkPublic.type, "public");
                assert.strictEqual(fromJwkPrivate.type, "private");
                assert.strictEqual(fromJwkKeyOps.type, "private");

                for (const pub of [fromRaw, fromSpki, fromJwkPublic])
                    assert.deepStrictEqual(Buffer.from(await subtle.exportKey("raw", pub)),
                        Buffer.from(rawPublic));

                const peer = await subtle.generateKey({ name: "X25519" }, true, ["deriveBits"]);
                const secrets = await Promise.all([fromPkcs8, fromJwkPrivate, fromJwkKeyOps, pair.privateKey].map(
                    (priv) => subtle.deriveBits({ name: "X25519", public: peer.publicKey }, priv, 256)));
                for (const secret of secrets)
                    assert.deepStrictEqual(Buffer.from(secret), Buffer.from(secrets[0]));

                // raw export is public-only, and non-extractable private keys cannot be exported
                await assert.rejects(subtle.exportKey("raw", pair.privateKey), isFibjs
                    ? { name: "NotSupportedError" }
                    : { name: "InvalidAccessError" });

                const hidden = await subtle.generateKey({ name: "X25519" }, false, ["deriveBits"]);
                await assert.rejects(subtle.exportKey("jwk", hidden.privateKey),
                    { message: /not extractable/ });
            });

            it("should derive the RFC 7748 X25519 shared secret", async () => {
                const { alicePrivate, alicePublic, bobPrivate, bobPublic } = await importVectorKeys();

                assert.deepStrictEqual(Buffer.from(await subtle.exportKey("raw", alicePublic)), vector.alicePublic);
                assert.deepStrictEqual(Buffer.from(await subtle.exportKey("raw", bobPublic)), vector.bobPublic);

                // both sides agree with the vector, with explicit, null and omitted lengths
                const a1 = await subtle.deriveBits({ name: "X25519", public: bobPublic }, alicePrivate, 256);
                const a2 = await subtle.deriveBits({ name: "X25519", public: bobPublic }, alicePrivate, null);
                const a3 = await subtle.deriveBits({ name: "X25519", public: bobPublic }, alicePrivate);
                const b1 = await subtle.deriveBits({ name: "x25519", public: alicePublic }, bobPrivate, 256);
                const b2 = await subtle.deriveBits({ name: "x25519", public: alicePublic }, bobPrivate, null);

                for (const bits of [a1, a2, a3, b1, b2]) {
                    assert(bits instanceof ArrayBuffer);
                    assert.strictEqual(bits.byteLength, 32);
                    assert.strictEqual(hex(bits), hex(vector.sharedSecret));
                }

                // prefixes and non-multiple-of-8 lengths
                const half = await subtle.deriveBits({ name: "X25519", public: bobPublic }, alicePrivate, 128);
                assert.strictEqual(hex(half), hex(vector.sharedSecret.subarray(0, 16)));

                const masked = await subtle.deriveBits({ name: "X25519", public: bobPublic }, alicePrivate, 253);
                const expected = Buffer.from(vector.sharedSecret);
                expected[31] &= 0b11111000;
                assert.strictEqual(hex(masked), hex(expected));

                const empty = await subtle.deriveBits({ name: "X25519", public: bobPublic }, alicePrivate, 0);
                assert.strictEqual(empty.byteLength, 0);

                // more bits than the shared secret provides
                await assert.rejects(
                    subtle.deriveBits({ name: "X25519", public: bobPublic }, alicePrivate, 257),
                    isFibjs ? { name: "RangeError" } : { name: "OperationError" });
            });

            it("should derive AES and HMAC keys from X25519", async () => {
                const { alicePrivate, bobPublic } = await importVectorKeys();

                const aes256 = await subtle.deriveKey(
                    { name: "X25519", public: bobPublic }, alicePrivate,
                    { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
                assert.strictEqual(aes256.type, "secret");
                assert.strictEqual(aes256.algorithm.name, "AES-GCM");
                assert.strictEqual(aes256.algorithm.length, 256);
                assert.deepStrictEqual(Buffer.from(await subtle.exportKey("raw", aes256)), vector.sharedSecret);

                const aes128 = await subtle.deriveKey(
                    { name: "X25519", public: bobPublic }, alicePrivate,
                    { name: "AES-GCM", length: 128 }, true, ["encrypt"]);
                assert.deepStrictEqual(Buffer.from(await subtle.exportKey("raw", aes128)),
                    vector.sharedSecret.subarray(0, 16));

                const hmac = await subtle.deriveKey(
                    { name: "X25519", public: bobPublic }, alicePrivate,
                    { name: "HMAC", hash: "SHA-256", length: 256 }, true, ["sign"]);
                assert.deepStrictEqual(Buffer.from(await subtle.exportKey("raw", hmac)), vector.sharedSecret);

                // the default HMAC length (512 bits) exceeds the 256-bit secret
                await assert.rejects(
                    subtle.deriveKey({ name: "X25519", public: bobPublic }, alicePrivate,
                        { name: "HMAC", hash: "SHA-256" }, true, ["sign"]),
                    { message: /derived bit length is too small/ });

                // deriveKey validates the peer key like deriveBits
                await assert.rejects(
                    subtle.deriveKey({ name: "X25519", public: alicePrivate }, alicePrivate,
                        { name: "AES-GCM", length: 256 }, true, ["encrypt"]),
                    { message: /public key/ });
            });

            it("should reject invalid X25519 key material and metadata", async () => {
                const pair = await subtle.generateKey({ name: "X25519" }, true, ["deriveBits"]);
                const rawPublic = Buffer.from(await subtle.exportKey("raw", pair.publicKey));
                const pkcs8 = Buffer.from(await subtle.exportKey("pkcs8", pair.privateKey));
                const spki = Buffer.from(await subtle.exportKey("spki", pair.publicKey));
                const jwkPublic = await subtle.exportKey("jwk", pair.publicKey);
                const jwkPrivate = await subtle.exportKey("jwk", pair.privateKey);

                // raw keys are exactly 32 bytes; the all-zero public key imports but agrees to nothing
                await assert.rejects(subtle.importKey("raw", rawPublic.subarray(0, 31),
                    { name: "X25519" }, true, []), { name: "DataError" });
                await assert.rejects(subtle.importKey("raw", Buffer.concat([rawPublic, Buffer.alloc(1)]),
                    { name: "X25519" }, true, []), { name: "DataError" });
                const zero = await subtle.importKey("raw", ZERO_PUBLIC, { name: "X25519" }, true, []);
                assert.strictEqual(zero.type, "public");

                // malformed DER and keys of another curve
                await assert.rejects(subtle.importKey("pkcs8", spki, { name: "X25519" }, true, ["deriveBits"]),
                    { name: "DataError" });
                await assert.rejects(subtle.importKey("spki", pkcs8, { name: "X25519" }, true, []),
                    { name: "DataError" });

                const ed = await subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
                await assert.rejects(subtle.importKey("pkcs8", await subtle.exportKey("pkcs8", ed.privateKey),
                    { name: "X25519" }, true, ["deriveBits"]), { name: "DataError" });
                await assert.rejects(subtle.importKey("spki", await subtle.exportKey("spki", ed.publicKey),
                    { name: "X25519" }, true, []), { name: "DataError" });

                const ec = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
                await assert.rejects(subtle.importKey("spki", await subtle.exportKey("spki", ec.publicKey),
                    { name: "X25519" }, true, []), { name: "DataError" });

                // usages follow key type: public keys carry none, private keys derive
                await assert.rejects(subtle.importKey("raw", rawPublic, { name: "X25519" }, true, ["deriveBits"]),
                    usageError());
                await assert.rejects(subtle.importKey("spki", spki, { name: "X25519" }, true, ["deriveBits"]),
                    usageError());
                await assert.rejects(subtle.importKey("pkcs8", pkcs8, { name: "X25519" }, true, []),
                    usageError());
                await assert.rejects(subtle.importKey("pkcs8", pkcs8, { name: "X25519" }, true, ["sign"]),
                    usageError());

                // JWK validation
                await assert.rejects(subtle.importKey("jwk", { crv: "X25519", x: jwkPublic.x },
                    { name: "X25519" }, true, []), { name: "DataError" });
                await assert.rejects(subtle.importKey("jwk", { kty: "EC", crv: "X25519", x: jwkPublic.x },
                    { name: "X25519" }, true, []), { name: "DataError" });
                await assert.rejects(subtle.importKey("jwk", { kty: "OKP", crv: "Ed25519", x: jwkPublic.x },
                    { name: "X25519" }, true, []), { name: "DataError" });
                await assert.rejects(subtle.importKey("jwk", { kty: "OKP", crv: "x25519", x: jwkPublic.x },
                    { name: "X25519" }, true, []), { name: "DataError" });
                await assert.rejects(subtle.importKey("jwk", Object.assign({}, jwkPrivate, { use: "sig" }),
                    { name: "X25519" }, true, ["deriveBits"]), { name: "DataError" });
                await assert.rejects(subtle.importKey("jwk", Object.assign({}, jwkPrivate, { ext: false }),
                    { name: "X25519" }, true, ["deriveBits"]), { name: "DataError" });
                await assert.rejects(subtle.importKey("jwk", Object.assign({}, jwkPrivate, { key_ops: ["deriveKey"] }),
                    { name: "X25519" }, true, ["deriveBits"]), { name: "DataError" });
                await assert.rejects(subtle.importKey("jwk",
                    Object.assign({}, jwkPrivate, { x: Buffer.alloc(32, 1).toString("base64url") }),
                    { name: "X25519" }, true, ["deriveBits"]), { name: "DataError" });
                const noX = Object.assign({}, jwkPrivate);
                delete noX.x;
                await assert.rejects(subtle.importKey("jwk", noX, { name: "X25519" }, true, ["deriveBits"]),
                    { name: "DataError" });
                await assert.rejects(subtle.importKey("jwk", Object.assign({}, jwkPrivate,
                    { d: Buffer.alloc(31).toString("base64url") }),
                    { name: "X25519" }, true, ["deriveBits"]), { name: "DataError" });

                // minimal public JWK and enc use are accepted
                const minimal = await subtle.importKey("jwk",
                    { kty: "OKP", crv: "X25519", x: jwkPublic.x }, { name: "X25519" }, true, []);
                assert.strictEqual(minimal.type, "public");
                const enc = await subtle.importKey("jwk", Object.assign({}, jwkPrivate, { use: "enc" }),
                    { name: "X25519" }, true, ["deriveBits"]);
                assert.strictEqual(enc.type, "private");
            });

            it("should reject invalid derive operations", async () => {
                const { alicePrivate, alicePublic, bobPrivate, bobPublic } = await importVectorKeys();
                const keys = await subtle.generateKey({ name: "X25519" }, true, ["deriveKey", "deriveBits"]);

                // missing or malformed public key
                await assert.rejects(subtle.deriveBits({ name: "X25519" }, alicePrivate, 256),
                    { code: "ERR_MISSING_OPTION" });
                await assert.rejects(subtle.deriveBits({ name: "X25519", public: "not a key" }, alicePrivate, 256));
                await assert.rejects(subtle.deriveBits({ name: "X25519", public: alicePrivate }, alicePrivate, 256),
                    { message: /algorithm.public must be a public key/ });

                // public base key, or a private key without the deriveBits usage
                await assert.rejects(subtle.deriveBits({ name: "X25519", public: bobPublic }, alicePublic, 256),
                    { message: /baseKey does not have deriveBits usage/ });
                const pkcs8 = await subtle.exportKey("pkcs8", keys.privateKey);
                const deriveKeyOnly = await subtle.importKey("pkcs8", pkcs8,
                    { name: "X25519" }, true, ["deriveKey"]);
                await assert.rejects(subtle.deriveBits({ name: "X25519", public: bobPublic }, deriveKeyOnly, 256),
                    { message: /baseKey does not have deriveBits usage/ });

                // keys and algorithm names must agree
                const ec = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey", "deriveBits"]);
                await assert.rejects(subtle.deriveBits({ name: "X25519", public: ec.publicKey }, alicePrivate, 256),
                    isFibjs ? { message: /algorithm.public must be an X25519 key/ }
                        : { message: /same type/ });
                await assert.rejects(subtle.deriveBits({ name: "ECDH", public: bobPublic }, ec.privateKey, 256),
                    isFibjs ? { message: /algorithm.public must be an ECDH key/ }
                        : { message: /same type/ });
                await assert.rejects(subtle.deriveBits({ name: "ECDH", public: bobPublic }, alicePrivate, 256),
                    isFibjs ? { message: /invalid key algorithm/ } : { message: /Key algorithm mismatch/ });

                // deriveKey needs the deriveKey usage
                const bitsOnly = await subtle.importKey("pkcs8", pkcs8,
                    { name: "X25519" }, true, ["deriveBits"]);
                await assert.rejects(
                    subtle.deriveKey({ name: "X25519", public: bobPublic }, bitsOnly,
                        { name: "AES-GCM", length: 256 }, true, ["encrypt"]),
                    { message: /deriveKey usage/ });

                // low-order public keys agree to an all-zero secret, which is rejected
                for (const raw of [ZERO_PUBLIC, LOW_ORDER_PUBLIC]) {
                    const low = await subtle.importKey("raw", raw, { name: "X25519" }, true, []);
                    await assert.rejects(
                        subtle.deriveBits({ name: "X25519", public: low }, alicePrivate, 256),
                        { name: "OperationError" });
                }

                // X25519 keys are not signing keys
                await assert.rejects(subtle.sign("X25519", bobPrivate, Buffer.alloc(4)));
            });
        });
    });
});
