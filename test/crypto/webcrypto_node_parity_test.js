// Cross-checks taken from Node.js' WebCrypto test suite
// (node/test/parallel/test-webcrypto-*.js). The file also runs under Node, so
// the cases that pin behavior which Node 25 (the reference runtime used while
// developing) does not have yet -- mostly Node 27 changes -- are fibjs-only and
// documented as such.
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');

const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;
const EXPONENT = new Uint8Array([1, 0, 1]);

function rawHex(buffer) {
    return Buffer.from(buffer).toString('hex');
}

async function importRaw(raw, algorithm, usages, extractable = true) {
    return crypto.subtle.importKey('raw', raw, algorithm, extractable, usages);
}

function octJwk(key) {
    return { kty: 'oct', k: Buffer.from(key).toString('base64url') };
}

describe("webcrypto", () => {
    describe("Node.js parity", () => {
        // node/test/parallel/test-webcrypto-deduplicate-usages.js
        it("should de-duplicate usages and return them in canonical order", async () => {
            if (!isFibjs)
                return;

            const hmac = await importRaw(Buffer.alloc(32), { name: 'HMAC', hash: 'SHA-256' },
                ['verify', 'sign', 'verify', 'sign'], false);
            assert.deepStrictEqual(hmac.usages, ['sign', 'verify']);

            const ctr = await crypto.subtle.generateKey({ name: 'AES-CTR', length: 128 }, true,
                ['wrapKey', 'encrypt', 'decrypt', 'encrypt', 'wrapKey', 'unwrapKey']);
            assert.deepStrictEqual(ctr.usages, ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']);

            const ecdh = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true,
                ['deriveBits', 'deriveKey', 'deriveBits', 'deriveKey']);
            assert.deepStrictEqual(ecdh.privateKey.usages, ['deriveKey', 'deriveBits']);
            assert.deepStrictEqual(ecdh.publicKey.usages, []);

            const rsa = await crypto.subtle.generateKey({
                name: 'RSA-OAEP', modulusLength: 1024, publicExponent: EXPONENT, hash: 'SHA-256'
            }, true, ['wrapKey', 'unwrapKey', 'decrypt', 'encrypt', 'unwrapKey', 'wrapKey']);
            assert.deepStrictEqual(rsa.privateKey.usages, ['decrypt', 'unwrapKey']);
            assert.deepStrictEqual(rsa.publicKey.usages, ['encrypt', 'wrapKey']);
        });

        it("should not let callers mutate the usages of a key", async () => {
            if (!isFibjs)
                return;

            const key = await importRaw(Buffer.alloc(16), 'AES-GCM', ['encrypt', 'decrypt']);
            const usages = key.usages;

            usages.push('sign');
            assert.deepStrictEqual(key.usages, ['encrypt', 'decrypt']);
        });

        // node/test/parallel/test-webcrypto-cryptokey-brand-check.js
        it("should reject a foreign receiver in the CryptoKey getters", async () => {
            const key = await importRaw(Buffer.alloc(16), 'AES-GCM', ['encrypt']);
            const prototype = key.constructor.prototype;

            for (const name of ['type', 'algorithm', 'extractable', 'usages']) {
                const descriptor = Object.getOwnPropertyDescriptor(prototype, name);

                assert.strictEqual(typeof descriptor.get, 'function');
                for (const receiver of [{}, 1, null, undefined, Buffer.alloc(4)]) {
                    assert.throws(() => descriptor.get.call(receiver), TypeError,
                        `${name} accepted ${String(receiver)}`);
                }
            }
        });

        // node/test/parallel/test-webcrypto-aes-gcm-iv-length.js
        it("should accept any non-empty AES-GCM IV length", async () => {
            const key = await importRaw(Buffer.alloc(32), 'AES-GCM', ['encrypt', 'decrypt'], false);
            const plaintext = Buffer.from('AES-GCM with a variable-length IV');
            const additionalData = Buffer.from('additional data');

            // Node 27 accepts short IVs; Node 25 still requires 12 bytes or more.
            const lengths = isFibjs ? [1, 8, 11, 12, 16, 128] : [12, 16, 128];

            for (const length of lengths) {
                const algorithm = { name: 'AES-GCM', iv: Buffer.alloc(length, 1), additionalData };
                const ciphertext = await crypto.subtle.encrypt(algorithm, key, plaintext);

                assert.deepStrictEqual(
                    Buffer.from(await crypto.subtle.decrypt(algorithm, key, ciphertext)),
                    plaintext);
            }

            await assert.rejects(crypto.subtle.encrypt(
                { name: 'AES-GCM', iv: Buffer.alloc(0) }, key, plaintext));
        });

        // node/test/parallel/test-crypto-subtle-zero-length.js
        it("should match the NIST vector for a zero-length AES-GCM plaintext", async () => {
            const key = await importRaw(Buffer.alloc(32), 'AES-GCM', ['encrypt', 'decrypt'], false);
            const algorithm = { name: 'AES-GCM', iv: Buffer.alloc(12) };

            const ciphertext = Buffer.from(await crypto.subtle.encrypt(algorithm, key, Buffer.alloc(0)));
            assert.strictEqual(rawHex(ciphertext), '530f8afbc74536b9a963b4f1c4cb738b');

            const plaintext = await crypto.subtle.decrypt(algorithm, key, ciphertext);
            assert.strictEqual(plaintext.byteLength, 0);
        });

        // node/test/parallel/test-crypto-webcrypto-aes-decrypt-tag-too-small.js
        it("should reject an AES-GCM payload shorter than the tag", async () => {
            const key = await importRaw(Buffer.alloc(32), 'AES-GCM', ['encrypt', 'decrypt'], false);
            const algorithm = { name: 'AES-GCM', iv: Buffer.alloc(12) };

            for (const length of [0, 15]) {
                await assert.rejects(crypto.subtle.decrypt(algorithm, key, Buffer.alloc(length)));
            }
        });

        // node/test/parallel/test-webcrypto-encrypt-decrypt.js
        it("should enforce the AES-CTR counter length bounds", async () => {
            const key = await crypto.subtle.generateKey(
                { name: 'AES-CTR', length: 128 }, false, ['encrypt', 'decrypt']);
            const counter = Buffer.alloc(16);

            const ciphertext = await crypto.subtle.encrypt(
                { name: 'AES-CTR', counter, length: 1 }, key, Buffer.alloc(16));
            assert.strictEqual(ciphertext.byteLength, 16);

            for (const length of [0, 129]) {
                await assert.rejects(crypto.subtle.encrypt(
                    { name: 'AES-CTR', counter, length }, key, Buffer.alloc(16)));
            }
        });

        it("should encrypt an empty AES-CBC plaintext to one padding block", async () => {
            const key = await importRaw(Buffer.alloc(16), 'AES-CBC', ['encrypt', 'decrypt'], false);
            const algorithm = { name: 'AES-CBC', iv: Buffer.alloc(16) };

            const ciphertext = await crypto.subtle.encrypt(algorithm, key, Buffer.alloc(0));
            assert.strictEqual(ciphertext.byteLength, 16);
            assert.strictEqual((await crypto.subtle.decrypt(algorithm, key, ciphertext)).byteLength, 0);
        });

        // node/test/parallel/test-webcrypto-aes-kw-short-input.js
        it("should reject AES-KW input outside the RFC 3394 lengths", async () => {
            const wrappingKey = await crypto.subtle.generateKey(
                { name: 'AES-KW', length: 128 }, false, ['wrapKey', 'unwrapKey']);

            const shortKey = await importRaw(Buffer.alloc(8),
                { name: 'HMAC', hash: 'SHA-256' }, ['sign']);

            await assert.rejects(
                crypto.subtle.wrapKey('raw', shortKey, wrappingKey, 'AES-KW'),
                { name: 'OperationError' });

            for (const length of [8, 16, 23]) {
                await assert.rejects(crypto.subtle.unwrapKey(
                    'raw', Buffer.alloc(length), wrappingKey, 'AES-KW',
                    'HKDF', false, ['deriveBits']), { name: 'OperationError' });
            }

            // Node 27 rejects an empty ciphertext as well; Node 25 still lets
            // OpenSSL unwrap it into an empty HKDF key.
            if (isFibjs) {
                await assert.rejects(crypto.subtle.unwrapKey(
                    'raw', Buffer.alloc(0), wrappingKey, 'AES-KW',
                    'HKDF', false, ['deriveBits']), { name: 'OperationError' });
            }

            const target = await importRaw(Buffer.alloc(16), 'AES-GCM', ['encrypt']);
            const wrapped = await crypto.subtle.wrapKey('raw', target, wrappingKey, 'AES-KW');
            assert.strictEqual(wrapped.byteLength, 24);

            const unwrapped = await crypto.subtle.unwrapKey('raw', wrapped, wrappingKey,
                'AES-KW', { name: 'AES-GCM', length: 128 }, true, ['encrypt']);
            assert.strictEqual(rawHex(await crypto.subtle.exportKey('raw', unwrapped)),
                rawHex(Buffer.alloc(16)));
        });

        // node/test/parallel/test-webcrypto-rsa-modulus-length.js
        it("should generate usable RSA keys at non-standard modulus lengths", async () => {
            const message = Buffer.from('modulus length');

            for (const [name, modulusLength] of [['RSA-PSS', 1025], ['RSA-OAEP', 2049]]) {
                const usages = name === 'RSA-OAEP' ? ['encrypt', 'decrypt'] : ['sign', 'verify'];
                const pair = await crypto.subtle.generateKey({
                    name, modulusLength, publicExponent: EXPONENT, hash: 'SHA-256'
                }, true, usages);

                // backends may round the requested size by a byte or so
                assert.ok(Math.abs(pair.publicKey.algorithm.modulusLength - modulusLength) <= 8);

                if (name === 'RSA-OAEP') {
                    const ciphertext = await crypto.subtle.encrypt({ name }, pair.publicKey, message);
                    assert.deepStrictEqual(
                        Buffer.from(await crypto.subtle.decrypt({ name }, pair.privateKey, ciphertext)),
                        message);
                } else {
                    const signature = await crypto.subtle.sign(
                        { name, saltLength: 32 }, pair.privateKey, message);
                    assert.strictEqual(await crypto.subtle.verify(
                        { name, saltLength: 32 }, pair.publicKey, signature, message), true);
                }
            }
        });

        // node/test/parallel/test-webcrypto-rsa-exponent-length.js
        it("should accept a public exponent with leading zero bytes", async () => {
            const small = await crypto.subtle.generateKey({
                name: 'RSA-PSS', modulusLength: 1024, hash: 'SHA-256',
                publicExponent: new Uint8Array([3])
            }, true, ['sign', 'verify']);
            assert.deepStrictEqual(
                Buffer.from(small.publicKey.algorithm.publicExponent), Buffer.from([3]));

            const padded = new Uint8Array([0, 0, 0, 0, 1, 0, 1]);
            const pair = await crypto.subtle.generateKey({
                name: 'RSA-PSS', modulusLength: 1024, hash: 'SHA-256',
                publicExponent: padded
            }, true, ['sign', 'verify']);

            // the caller's array is not modified
            assert.deepStrictEqual(Buffer.from(padded), Buffer.from([0, 0, 0, 0, 1, 0, 1]));

            // Node 27 normalizes the padding away; Node 25 keeps it as passed
            if (isFibjs)
                assert.deepStrictEqual(
                    Buffer.from(pair.publicKey.algorithm.publicExponent), Buffer.from(EXPONENT));
        });

        it("should reject an RSA-PSS salt length larger than the modulus allows", async () => {
            const pair = await crypto.subtle.generateKey({
                name: 'RSA-PSS', modulusLength: 1024, publicExponent: EXPONENT, hash: 'SHA-256'
            }, true, ['sign', 'verify']);

            await assert.rejects(crypto.subtle.sign(
                { name: 'RSA-PSS', saltLength: 200 }, pair.privateKey, Buffer.alloc(8)));
        });

        // node/test/parallel/test-webcrypto-export-import.js
        it("should validate the HMAC import length", async () => {
            const algorithm = { name: 'HMAC', hash: 'SHA-256' };
            const material = Buffer.alloc(32);

            await assert.rejects(
                crypto.subtle.importKey('raw', material, { ...algorithm, length: 384 },
                    true, ['sign']),
                { name: 'DataError' });

            const key = await crypto.subtle.importKey('raw', material,
                { ...algorithm, length: 256 }, true, ['sign']);
            assert.strictEqual(key.algorithm.length, 256);
            assert.strictEqual((await crypto.subtle.exportKey('raw', key)).byteLength, 32);
        });

        // Node 27 supports bit lengths for HMAC; Node 25 requires bytes.
        it("should mask the bits of an HMAC key shorter than its material", async () => {
            if (!isFibjs)
                return;

            const algorithm = { name: 'HMAC', hash: 'SHA-256' };

            const imported = await crypto.subtle.importKey('raw', Buffer.from([0xff, 0xff]),
                { ...algorithm, length: 9 }, true, ['sign']);
            assert.strictEqual(imported.algorithm.length, 9);
            assert.strictEqual(rawHex(await crypto.subtle.exportKey('raw', imported)), 'ff80');

            const truncated = await crypto.subtle.importKey('raw', Buffer.alloc(32, 0xff),
                { ...algorithm, length: 128 }, true, ['sign']);
            assert.strictEqual(truncated.algorithm.length, 128);
            assert.strictEqual((await crypto.subtle.exportKey('raw', truncated)).byteLength, 16);

            const generated = await crypto.subtle.generateKey(
                { ...algorithm, length: 9 }, true, ['sign']);
            const raw = Buffer.from(await crypto.subtle.exportKey('raw', generated));
            assert.strictEqual(generated.algorithm.length, 9);
            assert.strictEqual(raw.length, 2);
            assert.strictEqual(raw[1] & 0x7f, 0);
        });

        // node/test/parallel/test-webcrypto-hash-normalization.js
        it("should read the HMAC hash parameter exactly once", async () => {
            if (!isFibjs)
                return;

            let reads = 0;
            const key = await crypto.subtle.importKey('raw', Buffer.alloc(32), {
                name: 'HMAC',
                hash: {
                    get name() {
                        reads++;
                        return reads === 1 ? 'SHA-384' : 'SHA-256';
                    }
                }
            }, false, ['sign']);

            assert.strictEqual(reads, 1);
            assert.strictEqual(key.algorithm.hash.name, 'SHA-384');
            assert.strictEqual((await crypto.subtle.sign('HMAC', key, Buffer.alloc(32))).byteLength, 48);
        });

        // node/test/parallel/test-webcrypto-key-ops-duplicates.js
        // node/test/parallel/test-webcrypto-export-import-rsa.js (use/ext)
        it("should validate JWK metadata on import", async () => {
            const algorithm = { name: 'HMAC', hash: 'SHA-256' };
            const jwk = octJwk(Buffer.alloc(16));

            const accepted = await crypto.subtle.importKey('jwk',
                { ...jwk, key_ops: ['sign', 'future'] }, algorithm, false, ['sign']);
            assert.deepStrictEqual(accepted.usages, ['sign']);

            await assert.rejects(crypto.subtle.importKey('jwk',
                { ...jwk, key_ops: ['sign', 'sign'] }, algorithm, false, ['sign']),
                { name: 'DataError' });

            // Node 27 also catches non-adjacent repeats; Node 25 only the
            // adjacent ones.
            if (isFibjs) {
                await assert.rejects(crypto.subtle.importKey('jwk',
                    { ...jwk, key_ops: ['sign', 'future', 'future'] }, algorithm, false, ['sign']),
                    { name: 'DataError' });
            }

            await assert.rejects(crypto.subtle.importKey('jwk',
                { ...jwk, key_ops: ['verify'] }, algorithm, false, ['sign']),
                { name: 'DataError' });

            await assert.rejects(crypto.subtle.importKey('jwk',
                { ...jwk, ext: false }, algorithm, true, ['sign']),
                { name: 'DataError' });

            const notExtractable = await crypto.subtle.importKey('jwk',
                { ...jwk, ext: true }, algorithm, false, ['sign']);
            assert.strictEqual(notExtractable.extractable, false);

            await assert.rejects(crypto.subtle.importKey('jwk',
                { ...jwk, use: 'enc' }, algorithm, false, ['sign']),
                { name: 'DataError' });

            const signer = await crypto.subtle.importKey('jwk',
                { ...jwk, use: 'sig' }, algorithm, false, ['sign']);
            assert.strictEqual(signer.type, 'secret');

            const ecdsa = await crypto.subtle.generateKey(
                { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
            const ecdsaJwk = await crypto.subtle.exportKey('jwk', ecdsa.privateKey);

            const ecSigner = await crypto.subtle.importKey('jwk',
                { ...ecdsaJwk, use: 'sig' }, { name: 'ECDSA', namedCurve: 'P-256' },
                true, ['sign']);
            assert.strictEqual(ecSigner.type, 'private');
            await assert.rejects(crypto.subtle.importKey('jwk',
                { ...ecdsaJwk, use: 'enc' }, { name: 'ECDSA', namedCurve: 'P-256' },
                true, ['sign']), { name: 'DataError' });

            const ecdh = await crypto.subtle.generateKey(
                { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
            const ecdhJwk = await crypto.subtle.exportKey('jwk', ecdh.privateKey);

            const ecDeriver = await crypto.subtle.importKey('jwk',
                { ...ecdhJwk, use: 'enc' }, { name: 'ECDH', namedCurve: 'P-256' },
                true, ['deriveBits']);
            assert.strictEqual(ecDeriver.type, 'private');
            await assert.rejects(crypto.subtle.importKey('jwk',
                { ...ecdhJwk, use: 'sig' }, { name: 'ECDH', namedCurve: 'P-256' },
                true, ['deriveBits']), { name: 'DataError' });
        });

        // node/test/parallel/test-webcrypto-wrap-unwrap.js
        it("should wrap and unwrap key material with every AES wrapping mode", async () => {
            const target = await crypto.subtle.generateKey(
                { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
            const targetRaw = Buffer.from(await crypto.subtle.exportKey('raw', target));

            const modes = [
                { name: 'AES-CTR', params: { counter: Buffer.alloc(16), length: 64 } },
                { name: 'AES-CBC', params: { iv: Buffer.alloc(16) } },
                {
                    name: 'AES-GCM',
                    params: { iv: Buffer.alloc(12), additionalData: Buffer.from('aad'), tagLength: 64 }
                },
                { name: 'AES-KW', params: {} }
            ];

            for (const mode of modes) {
                const wrappingKey = await crypto.subtle.generateKey(
                    { name: mode.name, length: 128 }, true, ['wrapKey', 'unwrapKey']);
                const algorithm = { name: mode.name, ...mode.params };

                const wrapped = await crypto.subtle.wrapKey('raw', target, wrappingKey, algorithm);
                const unwrapped = await crypto.subtle.unwrapKey('raw', wrapped, wrappingKey,
                    algorithm, 'AES-GCM', true, ['encrypt', 'decrypt']);

                assert.deepStrictEqual(
                    Buffer.from(await crypto.subtle.exportKey('raw', unwrapped)), targetRaw,
                    mode.name);
            }
        });

        it("should wrap and unwrap a JWK with AES-KW or RSA-OAEP", async () => {
            const pair = await crypto.subtle.generateKey(
                { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
            const exported = await crypto.subtle.exportKey('jwk', pair.privateKey);

            const kw = await crypto.subtle.generateKey(
                { name: 'AES-KW', length: 128 }, true, ['wrapKey', 'unwrapKey']);

            const wrappedJwk = await crypto.subtle.wrapKey('jwk', pair.privateKey, kw, 'AES-KW');
            const unwrappedJwk = await crypto.subtle.unwrapKey('jwk', wrappedJwk, kw, 'AES-KW',
                { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
            assert.deepStrictEqual(await crypto.subtle.exportKey('jwk', unwrappedJwk), exported);

            const rsa = await crypto.subtle.generateKey({
                name: 'RSA-OAEP', modulusLength: 1024, publicExponent: EXPONENT, hash: 'SHA-256'
            }, true, ['encrypt', 'decrypt', 'wrapKey', 'unwrapKey']);

            const target = await crypto.subtle.generateKey(
                { name: 'AES-GCM', length: 128 }, true, ['encrypt', 'decrypt']);
            const targetRaw = Buffer.from(await crypto.subtle.exportKey('raw', target));
            const label = Buffer.from('wrap label');
            const algorithm = { name: 'RSA-OAEP', label };

            const wrapped = await crypto.subtle.wrapKey('raw', target, rsa.publicKey, algorithm);
            const unwrapped = await crypto.subtle.unwrapKey('raw', wrapped, rsa.privateKey,
                algorithm, 'AES-GCM', true, ['encrypt', 'decrypt']);

            assert.deepStrictEqual(
                Buffer.from(await crypto.subtle.exportKey('raw', unwrapped)), targetRaw);
        });

        it("should reject a public key in the pkcs8 format", async () => {
            const pair = await crypto.subtle.generateKey(
                { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
            const spki = await crypto.subtle.exportKey('spki', pair.publicKey);

            await assert.rejects(crypto.subtle.importKey('pkcs8', spki,
                { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']));
        });

        // node/test/parallel/test-webcrypto-algorithm-name-ascii.js
        it("should normalize algorithm and hash names case-insensitively", async () => {
            const upper = Buffer.from(await crypto.subtle.digest('SHA-256', Buffer.from('x')));
            const lower = Buffer.from(await crypto.subtle.digest('sha-256', Buffer.from('x')));
            assert.deepStrictEqual(lower, upper);

            const key = await importRaw(Buffer.alloc(16), 'aes-cbc', ['encrypt']);
            assert.strictEqual(key.algorithm.name, 'AES-CBC');

            if (isFibjs) {
                // non-ASCII letters must not fold to an ASCII algorithm name
                await assert.rejects(crypto.subtle.digest('\u017fha-256', Buffer.alloc(0)));
            }
        });

        // node/test/parallel/test-webcrypto-sign-verify.js
        it("should sign P-521 with a 132-byte raw signature", async () => {
            const pair = await crypto.subtle.generateKey(
                { name: 'ECDSA', namedCurve: 'P-521' }, true, ['sign', 'verify']);

            const signature = await crypto.subtle.sign(
                { name: 'ECDSA', hash: 'SHA-512' }, pair.privateKey, Buffer.from('P-521'));

            assert.strictEqual(signature.byteLength, 132);
            assert.strictEqual(await crypto.subtle.verify(
                { name: 'ECDSA', hash: 'SHA-512' }, pair.publicKey, signature,
                Buffer.from('P-521')), true);
        });

        // node/test/parallel/test-webcrypto-import-union.js
        it("should reject keyData that does not have the shape of the format", async () => {
            for (const keyData of [new ArrayBuffer(16), Buffer.alloc(16), {}, null]) {
                await assert.rejects(crypto.subtle.importKey('jwk', keyData,
                    'AES-GCM', true, ['encrypt']));
            }

            await assert.rejects(crypto.subtle.importKey('raw', {},
                'AES-GCM', true, ['encrypt']));
        });

        // node/test/parallel/test-webcrypto-export-import.js
        it("should emit the JWA alg member for HMAC, AES and RSA JWKs", async () => {
            for (const [hash, alg] of [['SHA-256', 'HS256'], ['SHA-384', 'HS384'], ['SHA-512', 'HS512']]) {
                const key = await crypto.subtle.generateKey({ name: 'HMAC', hash }, true, ['sign']);
                assert.strictEqual((await crypto.subtle.exportKey('jwk', key)).alg, alg);
            }

            for (const [name, length, alg] of [
                ['AES-CTR', 128, 'A128CTR'],
                ['AES-CBC', 256, 'A256CBC'],
                ['AES-GCM', 192, 'A192GCM'],
                ['AES-KW', 128, 'A128KW']
            ]) {
                const usages = name === 'AES-KW' ? ['wrapKey', 'unwrapKey'] : ['encrypt'];
                const key = await crypto.subtle.generateKey({ name, length }, true, usages);
                assert.strictEqual((await crypto.subtle.exportKey('jwk', key)).alg, alg);
            }

            for (const [name, alg] of [['RSASSA-PKCS1-v1_5', 'RS256'], ['RSA-PSS', 'PS256']]) {
                const pair = await crypto.subtle.generateKey({
                    name, modulusLength: 1024, publicExponent: EXPONENT, hash: 'SHA-256'
                }, true, ['sign', 'verify']);
                assert.strictEqual((await crypto.subtle.exportKey('jwk', pair.publicKey)).alg, alg);
            }
        });

        it("should reject malformed JWK key material", async () => {
            await assert.rejects(crypto.subtle.importKey('jwk',
                { kty: 'RSA', n: 'AQAB', e: 'AQAB' }, 'AES-GCM', true, ['encrypt']));

            await assert.rejects(crypto.subtle.importKey('jwk',
                { kty: 'oct' }, 'AES-GCM', true, ['encrypt']));

            await assert.rejects(crypto.subtle.importKey('jwk',
                { kty: 'RSA', e: 'AQAB' }, { name: 'RSA-OAEP', hash: 'SHA-256' }, true, ['encrypt']));

            const pair = await crypto.subtle.generateKey(
                { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
            const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);

            await assert.rejects(crypto.subtle.importKey('jwk',
                { ...jwk, crv: 'P-384' }, { name: 'ECDSA', namedCurve: 'P-384' }, true, ['sign']));
        });

        it("should reject a JWK alg that disagrees with the requested algorithm", async () => {
            const aes = await crypto.subtle.generateKey(
                { name: 'AES-CBC', length: 128 }, true, ['encrypt', 'decrypt']);
            const aesJwk = await crypto.subtle.exportKey('jwk', aes);
            assert.strictEqual(aesJwk.alg, 'A128CBC');

            await assert.rejects(crypto.subtle.importKey('jwk', aesJwk,
                'AES-GCM', true, ['encrypt']), { name: 'DataError' });

            const imported = await crypto.subtle.importKey('jwk', aesJwk,
                'AES-CBC', true, ['encrypt']);
            assert.strictEqual(imported.algorithm.length, 128);

            const hmac = await crypto.subtle.generateKey(
                { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']);
            const hmacJwk = await crypto.subtle.exportKey('jwk', hmac);
            assert.strictEqual(hmacJwk.alg, 'HS256');

            await assert.rejects(crypto.subtle.importKey('jwk', hmacJwk,
                { name: 'HMAC', hash: 'SHA-384' }, true, ['sign']), { name: 'DataError' });

            const hmacImported = await crypto.subtle.importKey('jwk', hmacJwk,
                { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']);
            // no explicit length: the hash block size (SHA-256 -> 512 bits)
            assert.strictEqual(hmacImported.algorithm.length, 512);
        });

        it("should honor the hash bound to an RSA key", async () => {
            const message = Buffer.from('RSA hash');

            for (const hash of ['SHA-256', 'SHA-384', 'SHA-512']) {
                const pair = await crypto.subtle.generateKey({
                    name: 'RSASSA-PKCS1-v1_5', modulusLength: 1024,
                    publicExponent: EXPONENT, hash
                }, true, ['sign', 'verify']);

                const signature = await crypto.subtle.sign(
                    { name: 'RSASSA-PKCS1-v1_5' }, pair.privateKey, message);
                assert.strictEqual(await crypto.subtle.verify(
                    { name: 'RSASSA-PKCS1-v1_5' }, pair.publicKey, signature, message), true);
            }

            for (const hash of ['SHA-256', 'SHA-384']) {
                const pair = await crypto.subtle.generateKey({
                    name: 'RSA-OAEP', modulusLength: 1024,
                    publicExponent: EXPONENT, hash
                }, true, ['encrypt', 'decrypt']);

                const ciphertext = await crypto.subtle.encrypt(
                    { name: 'RSA-OAEP' }, pair.publicKey, message);
                assert.deepStrictEqual(Buffer.from(await crypto.subtle.decrypt(
                    { name: 'RSA-OAEP' }, pair.privateKey, ciphertext)), message);
            }
        });
    });
});
