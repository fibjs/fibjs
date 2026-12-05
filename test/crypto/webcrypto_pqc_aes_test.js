// WebCrypto PQC shared keys: AES and the Node HMAC length rules.
const { describe, it } = require('node:test');
const assert = require('assert');
const crypto = require('crypto');

const subtle = crypto.subtle;

describe('webcrypto PQC shared AES keys', () => {
    it('encapsulates an AES-GCM key with ML-KEM and uses it', async () => {
        const pair = await subtle.generateKey({ name: 'ML-KEM-768' }, true,
            ['encapsulateKey', 'decapsulateKey']);

        const algorithm = { name: 'AES-GCM', length: 256 };
        const encapsulated = await subtle.encapsulateKey(
            { name: 'ML-KEM-768' }, pair.publicKey, algorithm, true,
            ['encrypt', 'decrypt']);
        const decapsulated = await subtle.decapsulateKey(
            { name: 'ML-KEM-768' }, pair.privateKey, encapsulated.ciphertext,
            algorithm, true, ['encrypt', 'decrypt']);

        assert.strictEqual(encapsulated.sharedKey.algorithm.name, 'AES-GCM');
        assert.strictEqual(encapsulated.sharedKey.algorithm.length, 256);
        assert.deepStrictEqual(encapsulated.sharedKey.usages, ['encrypt', 'decrypt']);

        const encapsulatedBytes = Buffer.from(await subtle.exportKey('raw', encapsulated.sharedKey));
        const decapsulatedBytes = Buffer.from(await subtle.exportKey('raw', decapsulated));
        assert.strictEqual(encapsulatedBytes.byteLength, 32);
        assert.ok(encapsulatedBytes.equals(decapsulatedBytes));

        const iv = new Uint8Array(12);
        const plaintext = Buffer.from('pqc aes-gcm');
        const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv },
            encapsulated.sharedKey, plaintext);
        const recovered = await subtle.decrypt({ name: 'AES-GCM', iv },
            decapsulated, ciphertext);
        assert.ok(Buffer.from(recovered).equals(plaintext));
    });

    it('wraps a key with an AES-KW key from a hybrid KEM', async () => {
        const pair = await subtle.generateKey({ name: 'MLKEM768-X25519' }, true,
            ['encapsulateKey', 'decapsulateKey']);

        const encapsulated = await subtle.encapsulateKey(
            { name: 'MLKEM768-X25519' }, pair.publicKey, 'AES-KW', true,
            ['wrapKey', 'unwrapKey']);
        const decapsulated = await subtle.decapsulateKey(
            { name: 'MLKEM768-X25519' }, pair.privateKey, encapsulated.ciphertext,
            'AES-KW', true, ['wrapKey', 'unwrapKey']);

        const target = await subtle.generateKey({ name: 'AES-GCM', length: 256 },
            true, ['encrypt', 'decrypt']);

        const wrapped = await subtle.wrapKey('raw', target, encapsulated.sharedKey, 'AES-KW');
        const unwrapped = await subtle.unwrapKey('raw', wrapped, decapsulated,
            'AES-KW', { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);

        const expected = Buffer.from(await subtle.exportKey('raw', target));
        const actual = Buffer.from(await subtle.exportKey('raw', unwrapped));
        assert.ok(expected.equals(actual));
    });

    it('applies the HMAC length and masking rules to an ML-KEM shared key', async () => {
        const pair = await subtle.generateKey({ name: 'ML-KEM-768' }, true,
            ['encapsulateKey', 'decapsulateKey']);

        const shared = await subtle.encapsulateKey(
            { name: 'ML-KEM-768' }, pair.publicKey,
            { name: 'HMAC', hash: 'SHA-256', length: 255 }, true, ['sign', 'verify']);

        const material = Buffer.from(await subtle.exportKey('raw', shared.sharedKey));
        assert.strictEqual(material.byteLength, 32);
        assert.strictEqual(material[31] & 1, 0);
        assert.strictEqual(shared.sharedKey.algorithm.length, 255);
    });
});
