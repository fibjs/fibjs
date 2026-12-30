/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/Buffer.d.ts" />
/// <reference path="../interface/CryptoKey.d.ts" />
/**
 * @description Promise-based Web Crypto operations: digests, keys, signatures and ECDH/X25519 agreement
 *
 *  The subtle module is the operation surface of the Web Crypto API (the MDN SubtleCrypto
 *  interface). Every method returns a Promise; fibjs also generates a blocking `...Sync` alias
 *  and a `...Async` alias, so `await subtle.digest(...)`, `subtle.digestSync(...)` and
 *  `subtle.digestAsync(...)` all perform the same operation.
 *
 *  Obtained from:
 *  - `require('crypto').subtle` — the standalone entry point;
 *  - `require('crypto').webcrypto.subtle` and the global `crypto.subtle` — the same object;
 *  - `new subtle()` is not allowed: the object is a singleton.
 *
 *  Concepts:
 *
 *  - **Algorithm identifiers**: every method takes an algorithm that is either a string or an
 *    object with a `name`; the extra members differ per operation: `namedCurve` (ECDSA,
 *    ECDH), `hash` (HMAC/ECDSA signing/RSA keys), `length` in bits (HMAC/AES generation,
 *    AES-CTR, HMAC derived keys), `public` (the peer key of ECDH and X25519 agreement),
 *    `iv`/`counter`/`additionalData`/`tagLength` (AES modes), `label` (RSA-OAEP) and
 *    `saltLength` (RSA-PSS). Names match case-insensitively.
 *  - **Supported algorithms**: digest accepts every OpenSSL digest name; key generation,
 *    import and export cover ECDSA, Ed25519, X25519, ECDH (P-256/P-384/P-521), HMAC
 *    (SHA-1/SHA-256/SHA-384/SHA-512), AES (AES-CTR/AES-CBC/AES-GCM/AES-KW) and RSA
 *    (RSASSA-PKCS1-v1_5/RSA-PSS/RSA-OAEP); PBKDF2 and HKDF keys are import-only. encrypt,
 *    decrypt, wrapKey and unwrapKey cover the AES modes and RSA-OAEP, while sign, verify
 *    and deriveKey cover the signing, KDF and ECDH/X25519 paths.
 *  - **Key usages**: a key can only perform operations listed in its usages, otherwise the
 *    returned promise rejects. ECDSA and Ed25519 pairs distribute 'sign' to the private key
 *    and 'verify' to the public key; ECDH and X25519 public keys carry no usages.
 *  - **extractable**: only extractable keys can be exported. Public keys are always
 *    extractable; a private or secret key is extractable only when the caller asks for it.
 *  - **Data and encodings**: data and key material accept a Buffer, a typed array, an
 *    ArrayBuffer or a string (read as utf8). Signatures use the Web Crypto encodings: ECDSA is
 *    the fixed-size P1363 r||s pair (64 bytes for P-256) and Ed25519 is the raw 64-byte
 *    signature, unlike the DER encoding that `crypto.sign` uses by default (`dsaEncoding:
 *    'ieee-p1363'` makes the crypto module interoperate).
 *  - **Errors**: unsupported algorithms, names, curves, hashes or usages reject with an Error
 *    whose `number` is ERR_INVALID_STATE; wrong argument types throw a TypeError (20005).
 *
 *  Example 1 — SHA-256 digest of a fixed message:
 *  ```JavaScript
 *  const crypto = require('crypto');
 *
 *  (async () => {
 *      const digest = await crypto.subtle.digest('SHA-256', 'abc');
 *      console.log(Buffer.from(digest).toString('hex'));
 *      // ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad
 *  })();
 *  ```
 *
 *  Example 2 — sign and verify with an ECDSA P-256 key pair:
 *  ```JavaScript
 *  const crypto = require('crypto');
 *
 *  (async () => {
 *      const pair = await crypto.subtle.generateKey(
 *          { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
 *      const signature = await crypto.subtle.sign(
 *          { name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, 'message');
 *
 *      console.log(signature.byteLength); // 64
 *      console.log(await crypto.subtle.verify(
 *          { name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, signature, 'message')); // true
 *      console.log(await crypto.subtle.verify(
 *          { name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, signature, 'tampered')); // false
 *  })();
 *  ```
 *
 *  Example 3 — both sides of an ECDH exchange derive the same secret:
 *  ```JavaScript
 *  const crypto = require('crypto');
 *
 *  (async () => {
 *      const alice = await crypto.subtle.generateKey(
 *          { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
 *      const bob = await crypto.subtle.generateKey(
 *          { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
 *
 *      const fromAlice = await crypto.subtle.deriveBits(
 *          { name: 'ECDH', public: bob.publicKey }, alice.privateKey, 256);
 *      const fromBob = await crypto.subtle.deriveBits(
 *          { name: 'ECDH', public: alice.publicKey }, bob.privateKey, 256);
 *
 *      console.log(fromAlice.byteLength); // 32
 *      console.log(Buffer.from(fromAlice).equals(Buffer.from(fromBob))); // true
 *  })();
 *  ```
 *
 */
declare module 'subtle' {
    /**
     * @description Computes the digest of data and resolves to an ArrayBuffer
     *
     *      The algorithm is a digest name or an object with a `name` member; any digest OpenSSL
     *      knows is accepted (SHA-1, SHA-256, SHA-384, SHA-512, SHA3-256, MD5, SM3, ...) and names
     *      match case-insensitively. The data may be a Buffer, a typed array, an ArrayBuffer or a
     *      string (encoded as utf8). The result size follows the algorithm: 20 bytes for SHA-1,
     *      32 for SHA-256, 48 for SHA-384 and 64 for SHA-512. An unknown algorithm rejects with
     *      ERR_INVALID_STATE and an unsupported data type throws a TypeError.
     *
     *      Example - an object algorithm and a typed array input:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const digest = await crypto.subtle.digest(
     *              { name: 'SHA-256' }, new Uint8Array([1, 2, 3]));
     *          console.log(digest.byteLength); // 32
     *      })();
     *      ```
     *
     *      @param algorithm the digest name or an object with a name member
     *      @param data the data to digest
     *      @return the digest as an ArrayBuffer
     *
     */
    function digest(algorithm: FIBJS.GeneralObject | string, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<ArrayBuffer>;

    /**
     * @description Computes the digest of data and resolves to an ArrayBuffer
     *
     *      The algorithm is a digest name or an object with a `name` member; any digest OpenSSL
     *      knows is accepted (SHA-1, SHA-256, SHA-384, SHA-512, SHA3-256, MD5, SM3, ...) and names
     *      match case-insensitively. The data may be a Buffer, a typed array, an ArrayBuffer or a
     *      string (encoded as utf8). The result size follows the algorithm: 20 bytes for SHA-1,
     *      32 for SHA-256, 48 for SHA-384 and 64 for SHA-512. An unknown algorithm rejects with
     *      ERR_INVALID_STATE and an unsupported data type throws a TypeError.
     *
     *      Example - an object algorithm and a typed array input:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const digest = await crypto.subtle.digest(
     *              { name: 'SHA-256' }, new Uint8Array([1, 2, 3]));
     *          console.log(digest.byteLength); // 32
     *      })();
     *      ```
     *
     *      @param algorithm the digest name or an object with a name member
     *      @param data the data to digest
     *      @return the digest as an ArrayBuffer
     *
     */
    function digestSync(algorithm: FIBJS.GeneralObject | string, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): ArrayBuffer;

    /**
     * @description Computes the digest of data and resolves to an ArrayBuffer
     *
     *      The algorithm is a digest name or an object with a `name` member; any digest OpenSSL
     *      knows is accepted (SHA-1, SHA-256, SHA-384, SHA-512, SHA3-256, MD5, SM3, ...) and names
     *      match case-insensitively. The data may be a Buffer, a typed array, an ArrayBuffer or a
     *      string (encoded as utf8). The result size follows the algorithm: 20 bytes for SHA-1,
     *      32 for SHA-256, 48 for SHA-384 and 64 for SHA-512. An unknown algorithm rejects with
     *      ERR_INVALID_STATE and an unsupported data type throws a TypeError.
     *
     *      Example - an object algorithm and a typed array input:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const digest = await crypto.subtle.digest(
     *              { name: 'SHA-256' }, new Uint8Array([1, 2, 3]));
     *          console.log(digest.byteLength); // 32
     *      })();
     *      ```
     *
     *      @param algorithm the digest name or an object with a name member
     *      @param data the data to digest
     *      @return the digest as an ArrayBuffer
     *
     */
    function digestAsync(algorithm: FIBJS.GeneralObject | string, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<ArrayBuffer>;

    /**
     *  'jwk' returns the key parameters, every other format the raw bytes
     */
    function exportKey(format: "jwk", key: Class_CryptoKey): Promise<FIBJS.Jwk>;

    /**
     *  'jwk' returns the key parameters, every other format the raw bytes
     */
    function exportKeySync(format: "jwk", key: Class_CryptoKey): FIBJS.Jwk;

    /**
     *  'jwk' returns the key parameters, every other format the raw bytes
     */
    function exportKeyAsync(format: "jwk", key: Class_CryptoKey): Promise<FIBJS.Jwk>;

    /**
     * @description Exports a key as raw, pkcs8, spki or jwk
     *
     *      The formats work as follows:
     *      - `raw` - the key material itself: the uncompressed EC point (65 bytes for P-256), the
     *        32-byte Ed25519 or X25519 public key or the secret bytes of an HMAC key; public
     *        EC/Ed25519/X25519 keys and secret keys only;
     *      - `pkcs8` - DER-encoded private key (EC, Ed25519 and X25519);
     *      - `spki` - DER-encoded public key (EC, Ed25519 and X25519);
     *      - `jwk` - a plain object: EC keys expose `kty`, `crv`, `x`, `y` and, when private, `d`;
     *        Ed25519 and X25519 keys use `kty: 'OKP'` with their curve name in `crv`; HMAC keys
     *        use `kty: 'oct'`, the base64url key `k` and an `alg` field such as `HS256`;
     *        PQC/hybrid KEM keys use `kty: 'AKP'`, and hybrid KEM exports also carry `key_ops` and
     *        `ext`.
     *
     *      The key must be extractable, otherwise the promise rejects with `Key is not extractable`
     *      (ERR_INVALID_STATE); public keys are always extractable.
     *
     *      Example - export an EC public key as JWK and re-import it:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
     *
     *          const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
     *          console.log(jwk.kty, jwk.crv, typeof jwk.x); // EC P-256 string
     *
     *          const imported = await crypto.subtle.importKey('jwk', jwk,
     *              { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify']);
     *          console.log(imported.type); // public
     *      })();
     *      ```
     *
     *      @param format the export format: 'raw', 'pkcs8', 'spki' or 'jwk'
     *      @param key the key to export; it must be extractable
     *      @return the exported material as an ArrayBuffer, or a JWK map for jwk
     *
     */
    function exportKey(format: string, key: Class_CryptoKey): Promise<FIBJS.Jwk | ArrayBuffer>;

    /**
     * @description Exports a key as raw, pkcs8, spki or jwk
     *
     *      The formats work as follows:
     *      - `raw` - the key material itself: the uncompressed EC point (65 bytes for P-256), the
     *        32-byte Ed25519 or X25519 public key or the secret bytes of an HMAC key; public
     *        EC/Ed25519/X25519 keys and secret keys only;
     *      - `pkcs8` - DER-encoded private key (EC, Ed25519 and X25519);
     *      - `spki` - DER-encoded public key (EC, Ed25519 and X25519);
     *      - `jwk` - a plain object: EC keys expose `kty`, `crv`, `x`, `y` and, when private, `d`;
     *        Ed25519 and X25519 keys use `kty: 'OKP'` with their curve name in `crv`; HMAC keys
     *        use `kty: 'oct'`, the base64url key `k` and an `alg` field such as `HS256`;
     *        PQC/hybrid KEM keys use `kty: 'AKP'`, and hybrid KEM exports also carry `key_ops` and
     *        `ext`.
     *
     *      The key must be extractable, otherwise the promise rejects with `Key is not extractable`
     *      (ERR_INVALID_STATE); public keys are always extractable.
     *
     *      Example - export an EC public key as JWK and re-import it:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
     *
     *          const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
     *          console.log(jwk.kty, jwk.crv, typeof jwk.x); // EC P-256 string
     *
     *          const imported = await crypto.subtle.importKey('jwk', jwk,
     *              { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify']);
     *          console.log(imported.type); // public
     *      })();
     *      ```
     *
     *      @param format the export format: 'raw', 'pkcs8', 'spki' or 'jwk'
     *      @param key the key to export; it must be extractable
     *      @return the exported material as an ArrayBuffer, or a JWK map for jwk
     *
     */
    function exportKeySync(format: string, key: Class_CryptoKey): FIBJS.Jwk | ArrayBuffer;

    /**
     * @description Exports a key as raw, pkcs8, spki or jwk
     *
     *      The formats work as follows:
     *      - `raw` - the key material itself: the uncompressed EC point (65 bytes for P-256), the
     *        32-byte Ed25519 or X25519 public key or the secret bytes of an HMAC key; public
     *        EC/Ed25519/X25519 keys and secret keys only;
     *      - `pkcs8` - DER-encoded private key (EC, Ed25519 and X25519);
     *      - `spki` - DER-encoded public key (EC, Ed25519 and X25519);
     *      - `jwk` - a plain object: EC keys expose `kty`, `crv`, `x`, `y` and, when private, `d`;
     *        Ed25519 and X25519 keys use `kty: 'OKP'` with their curve name in `crv`; HMAC keys
     *        use `kty: 'oct'`, the base64url key `k` and an `alg` field such as `HS256`;
     *        PQC/hybrid KEM keys use `kty: 'AKP'`, and hybrid KEM exports also carry `key_ops` and
     *        `ext`.
     *
     *      The key must be extractable, otherwise the promise rejects with `Key is not extractable`
     *      (ERR_INVALID_STATE); public keys are always extractable.
     *
     *      Example - export an EC public key as JWK and re-import it:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
     *
     *          const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
     *          console.log(jwk.kty, jwk.crv, typeof jwk.x); // EC P-256 string
     *
     *          const imported = await crypto.subtle.importKey('jwk', jwk,
     *              { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify']);
     *          console.log(imported.type); // public
     *      })();
     *      ```
     *
     *      @param format the export format: 'raw', 'pkcs8', 'spki' or 'jwk'
     *      @param key the key to export; it must be extractable
     *      @return the exported material as an ArrayBuffer, or a JWK map for jwk
     *
     */
    function exportKeyAsync(format: string, key: Class_CryptoKey): Promise<FIBJS.Jwk | ArrayBuffer>;

    /**
     * @description Generates a new key or key pair
     *
     *      The algorithm selects the key type and its parameters:
     *      - `ECDSA` with namedCurve - an EC signing key pair;
     *      - `Ed25519` - an Ed25519 signing key pair (no extra parameter);
     *      - `X25519` - an X25519 key-agreement key pair (no extra parameter);
     *      - `ECDH` with namedCurve - an EC key-agreement key pair;
     *      - `HMAC` with hash, and optionally length in bits - one secret key.
     *
     *      A CryptoKey is returned for HMAC and a CryptoKeyPair - a record with
     *      `publicKey` and `privateKey` - for ECDSA, Ed25519, X25519 and ECDH. The private key is
     *      extractable only when the extractable argument is true; public keys are always
     *      extractable. usages is the allow-list the key will accept: ECDSA and Ed25519 need
     *      'sign' (the pair then gets 'verify' on the public key); ECDH and X25519 need
     *      'deriveKey' or 'deriveBits'; HMAC accepts 'sign' and/or 'verify'. An HMAC key generated
     *      without length uses the hash block size (512 bits for SHA-256), reported in
     *      `key.algorithm.length`. An explicit HMAC length may be any positive bit count
     *      (9, 130, ...); the unused trailing bits of the last byte are zero. Unsupported names,
     *      curves, hashes or usages reject with ERR_INVALID_STATE.
     *
     *      Example 1 - generate an Ed25519 pair and use it:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'Ed25519' }, true, ['sign', 'verify']);
     *          console.log(pair.privateKey.type, pair.publicKey.type); // private public
     *          console.log(pair.privateKey.algorithm.name, pair.publicKey.usages.length);
     *          // Ed25519 1
     *
     *          const signature = await crypto.subtle.sign('Ed25519', pair.privateKey, 'message');
     *          console.log(signature.byteLength); // 64
     *          console.log(await crypto.subtle.verify(
     *              'Ed25519', pair.publicKey, signature, 'message')); // true
     *      })();
     *      ```
     *
     *      Example 2 - an HMAC key with an explicit length:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'HMAC', hash: 'SHA-256', length: 256 }, true, ['sign']);
     *          console.log(key.type, key.algorithm.length); // secret 256
     *          console.log((await crypto.subtle.exportKey('raw', key)).byteLength); // 32
     *      })();
     *      ```
     *
     *      @param algorithm the algorithm name or an object with the parameters of the key
     *      @param extractable whether the generated private or secret key can be exported later
     *      @param usages the operations the key may perform; see the module Concepts
     *      @return a CryptoKey, or the CryptoKeyPair record for a key pair
     *
     */
    function generateKey(algorithm: FIBJS.GeneralObject | string, extractable: boolean, usages: string[]): Promise<Class_CryptoKey | {
        publicKey: Class_CryptoKey;
        privateKey: Class_CryptoKey;
    }>;

    /**
     * @description Generates a new key or key pair
     *
     *      The algorithm selects the key type and its parameters:
     *      - `ECDSA` with namedCurve - an EC signing key pair;
     *      - `Ed25519` - an Ed25519 signing key pair (no extra parameter);
     *      - `X25519` - an X25519 key-agreement key pair (no extra parameter);
     *      - `ECDH` with namedCurve - an EC key-agreement key pair;
     *      - `HMAC` with hash, and optionally length in bits - one secret key.
     *
     *      A CryptoKey is returned for HMAC and a CryptoKeyPair - a record with
     *      `publicKey` and `privateKey` - for ECDSA, Ed25519, X25519 and ECDH. The private key is
     *      extractable only when the extractable argument is true; public keys are always
     *      extractable. usages is the allow-list the key will accept: ECDSA and Ed25519 need
     *      'sign' (the pair then gets 'verify' on the public key); ECDH and X25519 need
     *      'deriveKey' or 'deriveBits'; HMAC accepts 'sign' and/or 'verify'. An HMAC key generated
     *      without length uses the hash block size (512 bits for SHA-256), reported in
     *      `key.algorithm.length`. An explicit HMAC length may be any positive bit count
     *      (9, 130, ...); the unused trailing bits of the last byte are zero. Unsupported names,
     *      curves, hashes or usages reject with ERR_INVALID_STATE.
     *
     *      Example 1 - generate an Ed25519 pair and use it:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'Ed25519' }, true, ['sign', 'verify']);
     *          console.log(pair.privateKey.type, pair.publicKey.type); // private public
     *          console.log(pair.privateKey.algorithm.name, pair.publicKey.usages.length);
     *          // Ed25519 1
     *
     *          const signature = await crypto.subtle.sign('Ed25519', pair.privateKey, 'message');
     *          console.log(signature.byteLength); // 64
     *          console.log(await crypto.subtle.verify(
     *              'Ed25519', pair.publicKey, signature, 'message')); // true
     *      })();
     *      ```
     *
     *      Example 2 - an HMAC key with an explicit length:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'HMAC', hash: 'SHA-256', length: 256 }, true, ['sign']);
     *          console.log(key.type, key.algorithm.length); // secret 256
     *          console.log((await crypto.subtle.exportKey('raw', key)).byteLength); // 32
     *      })();
     *      ```
     *
     *      @param algorithm the algorithm name or an object with the parameters of the key
     *      @param extractable whether the generated private or secret key can be exported later
     *      @param usages the operations the key may perform; see the module Concepts
     *      @return a CryptoKey, or the CryptoKeyPair record for a key pair
     *
     */
    function generateKeySync(algorithm: FIBJS.GeneralObject | string, extractable: boolean, usages: string[]): Class_CryptoKey | {
        publicKey: Class_CryptoKey;
        privateKey: Class_CryptoKey;
    };

    /**
     * @description Generates a new key or key pair
     *
     *      The algorithm selects the key type and its parameters:
     *      - `ECDSA` with namedCurve - an EC signing key pair;
     *      - `Ed25519` - an Ed25519 signing key pair (no extra parameter);
     *      - `X25519` - an X25519 key-agreement key pair (no extra parameter);
     *      - `ECDH` with namedCurve - an EC key-agreement key pair;
     *      - `HMAC` with hash, and optionally length in bits - one secret key.
     *
     *      A CryptoKey is returned for HMAC and a CryptoKeyPair - a record with
     *      `publicKey` and `privateKey` - for ECDSA, Ed25519, X25519 and ECDH. The private key is
     *      extractable only when the extractable argument is true; public keys are always
     *      extractable. usages is the allow-list the key will accept: ECDSA and Ed25519 need
     *      'sign' (the pair then gets 'verify' on the public key); ECDH and X25519 need
     *      'deriveKey' or 'deriveBits'; HMAC accepts 'sign' and/or 'verify'. An HMAC key generated
     *      without length uses the hash block size (512 bits for SHA-256), reported in
     *      `key.algorithm.length`. An explicit HMAC length may be any positive bit count
     *      (9, 130, ...); the unused trailing bits of the last byte are zero. Unsupported names,
     *      curves, hashes or usages reject with ERR_INVALID_STATE.
     *
     *      Example 1 - generate an Ed25519 pair and use it:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'Ed25519' }, true, ['sign', 'verify']);
     *          console.log(pair.privateKey.type, pair.publicKey.type); // private public
     *          console.log(pair.privateKey.algorithm.name, pair.publicKey.usages.length);
     *          // Ed25519 1
     *
     *          const signature = await crypto.subtle.sign('Ed25519', pair.privateKey, 'message');
     *          console.log(signature.byteLength); // 64
     *          console.log(await crypto.subtle.verify(
     *              'Ed25519', pair.publicKey, signature, 'message')); // true
     *      })();
     *      ```
     *
     *      Example 2 - an HMAC key with an explicit length:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'HMAC', hash: 'SHA-256', length: 256 }, true, ['sign']);
     *          console.log(key.type, key.algorithm.length); // secret 256
     *          console.log((await crypto.subtle.exportKey('raw', key)).byteLength); // 32
     *      })();
     *      ```
     *
     *      @param algorithm the algorithm name or an object with the parameters of the key
     *      @param extractable whether the generated private or secret key can be exported later
     *      @param usages the operations the key may perform; see the module Concepts
     *      @return a CryptoKey, or the CryptoKeyPair record for a key pair
     *
     */
    function generateKeyAsync(algorithm: FIBJS.GeneralObject | string, extractable: boolean, usages: string[]): Promise<Class_CryptoKey | {
        publicKey: Class_CryptoKey;
        privateKey: Class_CryptoKey;
    }>;

    /**
     * @description Imports existing key material as a CryptoKey
     *
     *      The keyData depends on the format:
     *      - `raw` - the key bytes as a Buffer, typed array or ArrayBuffer: the uncompressed EC
     *        point, the 32-byte Ed25519 or X25519 public key or the HMAC secret; the algorithm's
     *        namedCurve is required for EC keys and must match the data;
     *      - `pkcs8` - a DER private key; `spki` - a DER public key;
     *      - `jwk` - the object exported by exportKey (or a compatible one); `kty` is
     *        required. The RFC 7517 metadata is validated when present: `key_ops` must not
     *        repeat and must cover the requested usages, `ext: false` cannot be combined with
     *        an extractable import, and `use` must be 'sig' for HMAC/ECDSA/Ed25519/RSA signing
     *        keys and 'enc' for AES/ECDH/X25519/RSA-OAEP keys; `alg`, when present, must match
     *        the requested algorithm.
     *
     *      The algorithm must match the material: an EC key on a different curve is rejected.
     *      An HMAC key's explicit `length` must not exceed the material; a shorter length
     *      truncates the material and masks the trailing bits.
     *      usages must be consistent with the key type: a private key needs 'sign' and must not
     *      have 'verify'; a public key needs 'verify' and must not have 'sign'; ECDH and X25519
     *      private keys need 'deriveKey' or 'deriveBits' while ECDH and X25519 public keys must
     *      have no usages; HMAC keys need 'sign' or 'verify'. Violations and malformed material
     *      reject with ERR_INVALID_STATE.
     *
     *      Example - import a fixed HMAC key and match the RFC 4231 test vector:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const key = await crypto.subtle.importKey('raw', Buffer.from('0b'.repeat(20), 'hex'),
     *              { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']);
     *
     *          const signature = await crypto.subtle.sign('HMAC', key, 'Hi There');
     *          console.log(Buffer.from(signature).toString('hex'));
     *          // b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7
     *      })();
     *      ```
     *
     *      @param format the import format: 'raw', 'pkcs8', 'spki' or 'jwk'
     *      @param keyData the key material (Buffer, typed array, ArrayBuffer, or an object for jwk)
     *      @param algorithm the algorithm name or an object describing the imported key
     *      @param extractable whether the imported key can later be exported
     *      @param usages the operations the key may perform
     *      @return the imported CryptoKey
     *
     */
    function importKey(format: string, keyData: any, algorithm: FIBJS.GeneralObject | string, extractable: boolean, usages: string[]): Promise<Class_CryptoKey>;

    /**
     * @description Imports existing key material as a CryptoKey
     *
     *      The keyData depends on the format:
     *      - `raw` - the key bytes as a Buffer, typed array or ArrayBuffer: the uncompressed EC
     *        point, the 32-byte Ed25519 or X25519 public key or the HMAC secret; the algorithm's
     *        namedCurve is required for EC keys and must match the data;
     *      - `pkcs8` - a DER private key; `spki` - a DER public key;
     *      - `jwk` - the object exported by exportKey (or a compatible one); `kty` is
     *        required. The RFC 7517 metadata is validated when present: `key_ops` must not
     *        repeat and must cover the requested usages, `ext: false` cannot be combined with
     *        an extractable import, and `use` must be 'sig' for HMAC/ECDSA/Ed25519/RSA signing
     *        keys and 'enc' for AES/ECDH/X25519/RSA-OAEP keys; `alg`, when present, must match
     *        the requested algorithm.
     *
     *      The algorithm must match the material: an EC key on a different curve is rejected.
     *      An HMAC key's explicit `length` must not exceed the material; a shorter length
     *      truncates the material and masks the trailing bits.
     *      usages must be consistent with the key type: a private key needs 'sign' and must not
     *      have 'verify'; a public key needs 'verify' and must not have 'sign'; ECDH and X25519
     *      private keys need 'deriveKey' or 'deriveBits' while ECDH and X25519 public keys must
     *      have no usages; HMAC keys need 'sign' or 'verify'. Violations and malformed material
     *      reject with ERR_INVALID_STATE.
     *
     *      Example - import a fixed HMAC key and match the RFC 4231 test vector:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const key = await crypto.subtle.importKey('raw', Buffer.from('0b'.repeat(20), 'hex'),
     *              { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']);
     *
     *          const signature = await crypto.subtle.sign('HMAC', key, 'Hi There');
     *          console.log(Buffer.from(signature).toString('hex'));
     *          // b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7
     *      })();
     *      ```
     *
     *      @param format the import format: 'raw', 'pkcs8', 'spki' or 'jwk'
     *      @param keyData the key material (Buffer, typed array, ArrayBuffer, or an object for jwk)
     *      @param algorithm the algorithm name or an object describing the imported key
     *      @param extractable whether the imported key can later be exported
     *      @param usages the operations the key may perform
     *      @return the imported CryptoKey
     *
     */
    function importKeySync(format: string, keyData: any, algorithm: FIBJS.GeneralObject | string, extractable: boolean, usages: string[]): Class_CryptoKey;

    /**
     * @description Imports existing key material as a CryptoKey
     *
     *      The keyData depends on the format:
     *      - `raw` - the key bytes as a Buffer, typed array or ArrayBuffer: the uncompressed EC
     *        point, the 32-byte Ed25519 or X25519 public key or the HMAC secret; the algorithm's
     *        namedCurve is required for EC keys and must match the data;
     *      - `pkcs8` - a DER private key; `spki` - a DER public key;
     *      - `jwk` - the object exported by exportKey (or a compatible one); `kty` is
     *        required. The RFC 7517 metadata is validated when present: `key_ops` must not
     *        repeat and must cover the requested usages, `ext: false` cannot be combined with
     *        an extractable import, and `use` must be 'sig' for HMAC/ECDSA/Ed25519/RSA signing
     *        keys and 'enc' for AES/ECDH/X25519/RSA-OAEP keys; `alg`, when present, must match
     *        the requested algorithm.
     *
     *      The algorithm must match the material: an EC key on a different curve is rejected.
     *      An HMAC key's explicit `length` must not exceed the material; a shorter length
     *      truncates the material and masks the trailing bits.
     *      usages must be consistent with the key type: a private key needs 'sign' and must not
     *      have 'verify'; a public key needs 'verify' and must not have 'sign'; ECDH and X25519
     *      private keys need 'deriveKey' or 'deriveBits' while ECDH and X25519 public keys must
     *      have no usages; HMAC keys need 'sign' or 'verify'. Violations and malformed material
     *      reject with ERR_INVALID_STATE.
     *
     *      Example - import a fixed HMAC key and match the RFC 4231 test vector:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const key = await crypto.subtle.importKey('raw', Buffer.from('0b'.repeat(20), 'hex'),
     *              { name: 'HMAC', hash: 'SHA-256' }, true, ['sign']);
     *
     *          const signature = await crypto.subtle.sign('HMAC', key, 'Hi There');
     *          console.log(Buffer.from(signature).toString('hex'));
     *          // b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7
     *      })();
     *      ```
     *
     *      @param format the import format: 'raw', 'pkcs8', 'spki' or 'jwk'
     *      @param keyData the key material (Buffer, typed array, ArrayBuffer, or an object for jwk)
     *      @param algorithm the algorithm name or an object describing the imported key
     *      @param extractable whether the imported key can later be exported
     *      @param usages the operations the key may perform
     *      @return the imported CryptoKey
     *
     */
    function importKeyAsync(format: string, keyData: any, algorithm: FIBJS.GeneralObject | string, extractable: boolean, usages: string[]): Promise<Class_CryptoKey>;

    /**
     * @description Signs data with a private or secret key and resolves to the signature
     *
     *      The key must include 'sign' in its usages. Parameters per algorithm:
     *      - `ECDSA`: `hash` is required when the algorithm is an object (a string such as
     *        'SHA-256' or an object with a `name`) and may be any digest OpenSSL knows; the result
     *        is the raw P1363 r||s pair, 64 bytes for P-256;
     *      - `Ed25519`: no parameters; the signature is 64 bytes;
     *      - `HMAC`: the hash comes from the key, so an algorithm object may omit it and a `hash`
     *        member is ignored.
     *
     *      fibjs also accepts the algorithm as a plain string. In that form the parameters come
     *      from the key: HMAC and Ed25519 use the key's hash, and ECDSA signs the data without a
     *      pre-hash (a fibjs extension; pass `{ name: 'ECDSA', hash: '...' }` for the standard
     *      behavior, otherwise the object form throws a TypeError when hash is missing).
     *
     *      Example - sign with ECDSA and repeat through the blocking alias:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
     *          const data = 'a message';
     *
     *          const signature = await crypto.subtle.sign(
     *              { name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, data);
     *          const same = crypto.subtle.signSync(
     *              { name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, data);
     *          console.log(signature.byteLength, same.byteLength); // 64 64
     *      })();
     *      ```
     *
     *      @param algorithm the signing algorithm and its parameters
     *      @param key the signing key; it must have the 'sign' usage
     *      @param data the data to sign (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @return the signature as an ArrayBuffer
     *
     */
    function sign(algorithm: FIBJS.GeneralObject | string, key: Class_CryptoKey, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<ArrayBuffer>;

    /**
     * @description Signs data with a private or secret key and resolves to the signature
     *
     *      The key must include 'sign' in its usages. Parameters per algorithm:
     *      - `ECDSA`: `hash` is required when the algorithm is an object (a string such as
     *        'SHA-256' or an object with a `name`) and may be any digest OpenSSL knows; the result
     *        is the raw P1363 r||s pair, 64 bytes for P-256;
     *      - `Ed25519`: no parameters; the signature is 64 bytes;
     *      - `HMAC`: the hash comes from the key, so an algorithm object may omit it and a `hash`
     *        member is ignored.
     *
     *      fibjs also accepts the algorithm as a plain string. In that form the parameters come
     *      from the key: HMAC and Ed25519 use the key's hash, and ECDSA signs the data without a
     *      pre-hash (a fibjs extension; pass `{ name: 'ECDSA', hash: '...' }` for the standard
     *      behavior, otherwise the object form throws a TypeError when hash is missing).
     *
     *      Example - sign with ECDSA and repeat through the blocking alias:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
     *          const data = 'a message';
     *
     *          const signature = await crypto.subtle.sign(
     *              { name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, data);
     *          const same = crypto.subtle.signSync(
     *              { name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, data);
     *          console.log(signature.byteLength, same.byteLength); // 64 64
     *      })();
     *      ```
     *
     *      @param algorithm the signing algorithm and its parameters
     *      @param key the signing key; it must have the 'sign' usage
     *      @param data the data to sign (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @return the signature as an ArrayBuffer
     *
     */
    function signSync(algorithm: FIBJS.GeneralObject | string, key: Class_CryptoKey, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): ArrayBuffer;

    /**
     * @description Signs data with a private or secret key and resolves to the signature
     *
     *      The key must include 'sign' in its usages. Parameters per algorithm:
     *      - `ECDSA`: `hash` is required when the algorithm is an object (a string such as
     *        'SHA-256' or an object with a `name`) and may be any digest OpenSSL knows; the result
     *        is the raw P1363 r||s pair, 64 bytes for P-256;
     *      - `Ed25519`: no parameters; the signature is 64 bytes;
     *      - `HMAC`: the hash comes from the key, so an algorithm object may omit it and a `hash`
     *        member is ignored.
     *
     *      fibjs also accepts the algorithm as a plain string. In that form the parameters come
     *      from the key: HMAC and Ed25519 use the key's hash, and ECDSA signs the data without a
     *      pre-hash (a fibjs extension; pass `{ name: 'ECDSA', hash: '...' }` for the standard
     *      behavior, otherwise the object form throws a TypeError when hash is missing).
     *
     *      Example - sign with ECDSA and repeat through the blocking alias:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
     *          const data = 'a message';
     *
     *          const signature = await crypto.subtle.sign(
     *              { name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, data);
     *          const same = crypto.subtle.signSync(
     *              { name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, data);
     *          console.log(signature.byteLength, same.byteLength); // 64 64
     *      })();
     *      ```
     *
     *      @param algorithm the signing algorithm and its parameters
     *      @param key the signing key; it must have the 'sign' usage
     *      @param data the data to sign (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @return the signature as an ArrayBuffer
     *
     */
    function signAsync(algorithm: FIBJS.GeneralObject | string, key: Class_CryptoKey, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<ArrayBuffer>;

    /**
     * @description Verifies a signature and resolves to true or false
     *
     *      The algorithm, key and data arguments mirror sign: the key must include 'verify' in its
     *      usages and the signature must use the same encoding (P1363 for ECDSA, the raw 64 bytes
     *      for Ed25519, the key's hash for HMAC). A signature with the wrong length or corrupted
     *      bytes resolves to false instead of throwing, so callers normally do not need to catch;
     *      a key without the 'verify' usage, an unsupported algorithm or a key from a different
     *      algorithm family rejects with ERR_INVALID_STATE.
     *
     *      Example - a valid signature is true and a tampered one is false:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'Ed25519' }, false, ['sign', 'verify']);
     *          const signature = await crypto.subtle.sign('Ed25519', pair.privateKey, 'message');
     *
     *          const tampered = Buffer.from(signature);
     *          tampered[0] ^= 0xff;
     *
     *          console.log(await crypto.subtle.verify(
     *              'Ed25519', pair.publicKey, signature, 'message')); // true
     *          console.log(await crypto.subtle.verify(
     *              'Ed25519', pair.publicKey, tampered, 'message')); // false
     *      })();
     *      ```
     *
     *      @param algorithm the signing algorithm and its parameters
     *      @param key the verification key; it must have the 'verify' usage
     *      @param signature the signature bytes (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @param data the data whose signature is verified
     *      @return whether the signature is valid for the data and the key
     *
     */
    function verify(algorithm: FIBJS.GeneralObject | string, key: Class_CryptoKey, signature: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<boolean>;

    /**
     * @description Verifies a signature and resolves to true or false
     *
     *      The algorithm, key and data arguments mirror sign: the key must include 'verify' in its
     *      usages and the signature must use the same encoding (P1363 for ECDSA, the raw 64 bytes
     *      for Ed25519, the key's hash for HMAC). A signature with the wrong length or corrupted
     *      bytes resolves to false instead of throwing, so callers normally do not need to catch;
     *      a key without the 'verify' usage, an unsupported algorithm or a key from a different
     *      algorithm family rejects with ERR_INVALID_STATE.
     *
     *      Example - a valid signature is true and a tampered one is false:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'Ed25519' }, false, ['sign', 'verify']);
     *          const signature = await crypto.subtle.sign('Ed25519', pair.privateKey, 'message');
     *
     *          const tampered = Buffer.from(signature);
     *          tampered[0] ^= 0xff;
     *
     *          console.log(await crypto.subtle.verify(
     *              'Ed25519', pair.publicKey, signature, 'message')); // true
     *          console.log(await crypto.subtle.verify(
     *              'Ed25519', pair.publicKey, tampered, 'message')); // false
     *      })();
     *      ```
     *
     *      @param algorithm the signing algorithm and its parameters
     *      @param key the verification key; it must have the 'verify' usage
     *      @param signature the signature bytes (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @param data the data whose signature is verified
     *      @return whether the signature is valid for the data and the key
     *
     */
    function verifySync(algorithm: FIBJS.GeneralObject | string, key: Class_CryptoKey, signature: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): boolean;

    /**
     * @description Verifies a signature and resolves to true or false
     *
     *      The algorithm, key and data arguments mirror sign: the key must include 'verify' in its
     *      usages and the signature must use the same encoding (P1363 for ECDSA, the raw 64 bytes
     *      for Ed25519, the key's hash for HMAC). A signature with the wrong length or corrupted
     *      bytes resolves to false instead of throwing, so callers normally do not need to catch;
     *      a key without the 'verify' usage, an unsupported algorithm or a key from a different
     *      algorithm family rejects with ERR_INVALID_STATE.
     *
     *      Example - a valid signature is true and a tampered one is false:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'Ed25519' }, false, ['sign', 'verify']);
     *          const signature = await crypto.subtle.sign('Ed25519', pair.privateKey, 'message');
     *
     *          const tampered = Buffer.from(signature);
     *          tampered[0] ^= 0xff;
     *
     *          console.log(await crypto.subtle.verify(
     *              'Ed25519', pair.publicKey, signature, 'message')); // true
     *          console.log(await crypto.subtle.verify(
     *              'Ed25519', pair.publicKey, tampered, 'message')); // false
     *      })();
     *      ```
     *
     *      @param algorithm the signing algorithm and its parameters
     *      @param key the verification key; it must have the 'verify' usage
     *      @param signature the signature bytes (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @param data the data whose signature is verified
     *      @return whether the signature is valid for the data and the key
     *
     */
    function verifyAsync(algorithm: FIBJS.GeneralObject | string, key: Class_CryptoKey, signature: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<boolean>;

    /**
     * @description Encrypts data with a key and resolves to the ciphertext
     *
     *      AES-CBC, AES-CTR, AES-GCM and RSA-OAEP are supported. The algorithm object selects the
     *      mode and carries its parameters: `iv` for AES-CBC (16 bytes) and AES-GCM, `counter`
     *      (16 bytes) and `length` for AES-CTR, `additionalData` and `tagLength` (default 128) for
     *      AES-GCM, and `label` for RSA-OAEP. The key must include 'encrypt' in its usages: an AES
     *      secret key or an RSA public key. AES-GCM resolves to the ciphertext followed by the
     *      authentication tag.
     *
     *      Example - AES-GCM round trip through decrypt:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          const iv = crypto.getRandomValues(new Uint8Array(12));
     *
     *          const ciphertext = await crypto.subtle.encrypt(
     *              { name: 'AES-GCM', iv }, key, 'secret message');
     *          const plaintext = await crypto.subtle.decrypt(
     *              { name: 'AES-GCM', iv }, key, ciphertext);
     *
     *          console.log(Buffer.from(plaintext).toString()); // secret message
     *      })();
     *      ```
     *
     *      @param algorithm the encryption algorithm and its parameters
     *      @param key the encryption key; it must have the 'encrypt' usage
     *      @param data the plaintext (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @return the ciphertext as an ArrayBuffer
     *
     */
    function encrypt(algorithm: FIBJS.GeneralObject | string, key: Class_CryptoKey, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<ArrayBuffer>;

    /**
     * @description Encrypts data with a key and resolves to the ciphertext
     *
     *      AES-CBC, AES-CTR, AES-GCM and RSA-OAEP are supported. The algorithm object selects the
     *      mode and carries its parameters: `iv` for AES-CBC (16 bytes) and AES-GCM, `counter`
     *      (16 bytes) and `length` for AES-CTR, `additionalData` and `tagLength` (default 128) for
     *      AES-GCM, and `label` for RSA-OAEP. The key must include 'encrypt' in its usages: an AES
     *      secret key or an RSA public key. AES-GCM resolves to the ciphertext followed by the
     *      authentication tag.
     *
     *      Example - AES-GCM round trip through decrypt:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          const iv = crypto.getRandomValues(new Uint8Array(12));
     *
     *          const ciphertext = await crypto.subtle.encrypt(
     *              { name: 'AES-GCM', iv }, key, 'secret message');
     *          const plaintext = await crypto.subtle.decrypt(
     *              { name: 'AES-GCM', iv }, key, ciphertext);
     *
     *          console.log(Buffer.from(plaintext).toString()); // secret message
     *      })();
     *      ```
     *
     *      @param algorithm the encryption algorithm and its parameters
     *      @param key the encryption key; it must have the 'encrypt' usage
     *      @param data the plaintext (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @return the ciphertext as an ArrayBuffer
     *
     */
    function encryptSync(algorithm: FIBJS.GeneralObject | string, key: Class_CryptoKey, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): ArrayBuffer;

    /**
     * @description Encrypts data with a key and resolves to the ciphertext
     *
     *      AES-CBC, AES-CTR, AES-GCM and RSA-OAEP are supported. The algorithm object selects the
     *      mode and carries its parameters: `iv` for AES-CBC (16 bytes) and AES-GCM, `counter`
     *      (16 bytes) and `length` for AES-CTR, `additionalData` and `tagLength` (default 128) for
     *      AES-GCM, and `label` for RSA-OAEP. The key must include 'encrypt' in its usages: an AES
     *      secret key or an RSA public key. AES-GCM resolves to the ciphertext followed by the
     *      authentication tag.
     *
     *      Example - AES-GCM round trip through decrypt:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          const iv = crypto.getRandomValues(new Uint8Array(12));
     *
     *          const ciphertext = await crypto.subtle.encrypt(
     *              { name: 'AES-GCM', iv }, key, 'secret message');
     *          const plaintext = await crypto.subtle.decrypt(
     *              { name: 'AES-GCM', iv }, key, ciphertext);
     *
     *          console.log(Buffer.from(plaintext).toString()); // secret message
     *      })();
     *      ```
     *
     *      @param algorithm the encryption algorithm and its parameters
     *      @param key the encryption key; it must have the 'encrypt' usage
     *      @param data the plaintext (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @return the ciphertext as an ArrayBuffer
     *
     */
    function encryptAsync(algorithm: FIBJS.GeneralObject | string, key: Class_CryptoKey, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<ArrayBuffer>;

    /**
     * @description Decrypts data with a key and resolves to the plaintext
     *
     *      The counterpart of encrypt: the algorithm object carries the same parameters, and the
     *      key must include 'decrypt' in its usages (an AES secret key or an RSA private key).
     *      AES-GCM expects the authentication tag appended to the ciphertext; a wrong tag, a wrong
     *      IV or a corrupted ciphertext rejects instead of returning unauthenticated plaintext.
     *
     *      Example - decrypt the ciphertext produced by encrypt:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          const iv = crypto.getRandomValues(new Uint8Array(12));
     *
     *          const ciphertext = await crypto.subtle.encrypt(
     *              { name: 'AES-GCM', iv }, key, 'secret message');
     *          const plaintext = await crypto.subtle.decrypt(
     *              { name: 'AES-GCM', iv }, key, ciphertext);
     *
     *          console.log(Buffer.from(plaintext).toString()); // secret message
     *      })();
     *      ```
     *
     *      @param algorithm the decryption algorithm and its parameters
     *      @param key the decryption key; it must have the 'decrypt' usage
     *      @param data the ciphertext (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @return the plaintext as an ArrayBuffer
     *
     */
    function decrypt(algorithm: FIBJS.GeneralObject | string, key: Class_CryptoKey, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<ArrayBuffer>;

    /**
     * @description Decrypts data with a key and resolves to the plaintext
     *
     *      The counterpart of encrypt: the algorithm object carries the same parameters, and the
     *      key must include 'decrypt' in its usages (an AES secret key or an RSA private key).
     *      AES-GCM expects the authentication tag appended to the ciphertext; a wrong tag, a wrong
     *      IV or a corrupted ciphertext rejects instead of returning unauthenticated plaintext.
     *
     *      Example - decrypt the ciphertext produced by encrypt:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          const iv = crypto.getRandomValues(new Uint8Array(12));
     *
     *          const ciphertext = await crypto.subtle.encrypt(
     *              { name: 'AES-GCM', iv }, key, 'secret message');
     *          const plaintext = await crypto.subtle.decrypt(
     *              { name: 'AES-GCM', iv }, key, ciphertext);
     *
     *          console.log(Buffer.from(plaintext).toString()); // secret message
     *      })();
     *      ```
     *
     *      @param algorithm the decryption algorithm and its parameters
     *      @param key the decryption key; it must have the 'decrypt' usage
     *      @param data the ciphertext (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @return the plaintext as an ArrayBuffer
     *
     */
    function decryptSync(algorithm: FIBJS.GeneralObject | string, key: Class_CryptoKey, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): ArrayBuffer;

    /**
     * @description Decrypts data with a key and resolves to the plaintext
     *
     *      The counterpart of encrypt: the algorithm object carries the same parameters, and the
     *      key must include 'decrypt' in its usages (an AES secret key or an RSA private key).
     *      AES-GCM expects the authentication tag appended to the ciphertext; a wrong tag, a wrong
     *      IV or a corrupted ciphertext rejects instead of returning unauthenticated plaintext.
     *
     *      Example - decrypt the ciphertext produced by encrypt:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          const iv = crypto.getRandomValues(new Uint8Array(12));
     *
     *          const ciphertext = await crypto.subtle.encrypt(
     *              { name: 'AES-GCM', iv }, key, 'secret message');
     *          const plaintext = await crypto.subtle.decrypt(
     *              { name: 'AES-GCM', iv }, key, ciphertext);
     *
     *          console.log(Buffer.from(plaintext).toString()); // secret message
     *      })();
     *      ```
     *
     *      @param algorithm the decryption algorithm and its parameters
     *      @param key the decryption key; it must have the 'decrypt' usage
     *      @param data the ciphertext (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @return the plaintext as an ArrayBuffer
     *
     */
    function decryptAsync(algorithm: FIBJS.GeneralObject | string, key: Class_CryptoKey, data: Class_Buffer | ArrayBufferView | ArrayBufferLike | string): Promise<ArrayBuffer>;

    /**
     * @description Exports a key and encrypts it with a wrapping key
     *
     *      The key is exported with the given format and the resulting bytes are encrypted with
     *      wrappingKey under wrapAlgorithm. `wrapKey` accepts the same formats as exportKey
     *      ('raw', 'pkcs8', 'spki' and 'jwk'; a jwk is serialized as JSON) and the same wrapping
     *      algorithms as encrypt (AES-KW, AES-GCM, AES-CBC, AES-CTR and RSA-OAEP). wrappingKey
     *      must include 'wrapKey' in its usages.
     *
     *      Example - wrap an AES key with AES-KW and unwrap it again:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const wrappingKey = await crypto.subtle.generateKey(
     *              { name: 'AES-KW', length: 256 }, true, ['wrapKey', 'unwrapKey']);
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *
     *          const wrapped = await crypto.subtle.wrapKey('raw', key, wrappingKey, 'AES-KW');
     *          const unwrapped = await crypto.subtle.unwrapKey('raw', wrapped, wrappingKey,
     *              'AES-KW', { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          console.log(unwrapped.algorithm.name); // AES-GCM
     *      })();
     *      ```
     *
     *      @param format the export format: 'raw', 'pkcs8', 'spki' or 'jwk'
     *      @param key the key to wrap; it must be extractable
     *      @param wrappingKey the key that encrypts the exported material
     *      @param wrapAlgorithm the wrapping algorithm and its parameters
     *      @return the wrapped key bytes as an ArrayBuffer
     *
     */
    function wrapKey(format: string, key: Class_CryptoKey, wrappingKey: Class_CryptoKey, wrapAlgorithm: FIBJS.GeneralObject | string): Promise<ArrayBuffer>;

    /**
     * @description Exports a key and encrypts it with a wrapping key
     *
     *      The key is exported with the given format and the resulting bytes are encrypted with
     *      wrappingKey under wrapAlgorithm. `wrapKey` accepts the same formats as exportKey
     *      ('raw', 'pkcs8', 'spki' and 'jwk'; a jwk is serialized as JSON) and the same wrapping
     *      algorithms as encrypt (AES-KW, AES-GCM, AES-CBC, AES-CTR and RSA-OAEP). wrappingKey
     *      must include 'wrapKey' in its usages.
     *
     *      Example - wrap an AES key with AES-KW and unwrap it again:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const wrappingKey = await crypto.subtle.generateKey(
     *              { name: 'AES-KW', length: 256 }, true, ['wrapKey', 'unwrapKey']);
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *
     *          const wrapped = await crypto.subtle.wrapKey('raw', key, wrappingKey, 'AES-KW');
     *          const unwrapped = await crypto.subtle.unwrapKey('raw', wrapped, wrappingKey,
     *              'AES-KW', { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          console.log(unwrapped.algorithm.name); // AES-GCM
     *      })();
     *      ```
     *
     *      @param format the export format: 'raw', 'pkcs8', 'spki' or 'jwk'
     *      @param key the key to wrap; it must be extractable
     *      @param wrappingKey the key that encrypts the exported material
     *      @param wrapAlgorithm the wrapping algorithm and its parameters
     *      @return the wrapped key bytes as an ArrayBuffer
     *
     */
    function wrapKeySync(format: string, key: Class_CryptoKey, wrappingKey: Class_CryptoKey, wrapAlgorithm: FIBJS.GeneralObject | string): ArrayBuffer;

    /**
     * @description Exports a key and encrypts it with a wrapping key
     *
     *      The key is exported with the given format and the resulting bytes are encrypted with
     *      wrappingKey under wrapAlgorithm. `wrapKey` accepts the same formats as exportKey
     *      ('raw', 'pkcs8', 'spki' and 'jwk'; a jwk is serialized as JSON) and the same wrapping
     *      algorithms as encrypt (AES-KW, AES-GCM, AES-CBC, AES-CTR and RSA-OAEP). wrappingKey
     *      must include 'wrapKey' in its usages.
     *
     *      Example - wrap an AES key with AES-KW and unwrap it again:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const wrappingKey = await crypto.subtle.generateKey(
     *              { name: 'AES-KW', length: 256 }, true, ['wrapKey', 'unwrapKey']);
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *
     *          const wrapped = await crypto.subtle.wrapKey('raw', key, wrappingKey, 'AES-KW');
     *          const unwrapped = await crypto.subtle.unwrapKey('raw', wrapped, wrappingKey,
     *              'AES-KW', { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          console.log(unwrapped.algorithm.name); // AES-GCM
     *      })();
     *      ```
     *
     *      @param format the export format: 'raw', 'pkcs8', 'spki' or 'jwk'
     *      @param key the key to wrap; it must be extractable
     *      @param wrappingKey the key that encrypts the exported material
     *      @param wrapAlgorithm the wrapping algorithm and its parameters
     *      @return the wrapped key bytes as an ArrayBuffer
     *
     */
    function wrapKeyAsync(format: string, key: Class_CryptoKey, wrappingKey: Class_CryptoKey, wrapAlgorithm: FIBJS.GeneralObject | string): Promise<ArrayBuffer>;

    /**
     * @description Decrypts a wrapped key and imports it as a CryptoKey
     *
     *      The counterpart of wrapKey: wrappedKey is decrypted with unwrappingKey under
     *      unwrapAlgorithm, then imported with the given format and unwrappedKeyAlgorithm.
     *      unwrappingKey must include 'unwrapKey' in its usages, and extractable/usages apply to
     *      the imported key. The algorithm of the returned key is the algorithm it was imported
     *      with, not the wrapping algorithm.
     *
     *      Example - unwrap a key wrapped with AES-KW:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const wrappingKey = await crypto.subtle.generateKey(
     *              { name: 'AES-KW', length: 256 }, true, ['wrapKey', 'unwrapKey']);
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *
     *          const wrapped = await crypto.subtle.wrapKey('raw', key, wrappingKey, 'AES-KW');
     *          const unwrapped = await crypto.subtle.unwrapKey('raw', wrapped, wrappingKey,
     *              'AES-KW', { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          console.log(unwrapped.algorithm.length); // 256
     *      })();
     *      ```
     *
     *      @param format the import format: 'raw', 'pkcs8', 'spki' or 'jwk'
     *      @param wrappedKey the wrapped key bytes (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @param unwrappingKey the key that decrypts the wrapped material
     *      @param unwrapAlgorithm the unwrapping algorithm and its parameters
     *      @param unwrappedKeyAlgorithm the algorithm to import the decrypted material with
     *      @param extractable whether the imported key can later be exported
     *      @param usages the operations the imported key may perform
     *      @return the imported CryptoKey
     *
     */
    function unwrapKey(format: string, wrappedKey: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, unwrappingKey: Class_CryptoKey, unwrapAlgorithm: FIBJS.GeneralObject | string, unwrappedKeyAlgorithm: FIBJS.GeneralObject | string, extractable: boolean, usages: string[]): Promise<Class_CryptoKey>;

    /**
     * @description Decrypts a wrapped key and imports it as a CryptoKey
     *
     *      The counterpart of wrapKey: wrappedKey is decrypted with unwrappingKey under
     *      unwrapAlgorithm, then imported with the given format and unwrappedKeyAlgorithm.
     *      unwrappingKey must include 'unwrapKey' in its usages, and extractable/usages apply to
     *      the imported key. The algorithm of the returned key is the algorithm it was imported
     *      with, not the wrapping algorithm.
     *
     *      Example - unwrap a key wrapped with AES-KW:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const wrappingKey = await crypto.subtle.generateKey(
     *              { name: 'AES-KW', length: 256 }, true, ['wrapKey', 'unwrapKey']);
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *
     *          const wrapped = await crypto.subtle.wrapKey('raw', key, wrappingKey, 'AES-KW');
     *          const unwrapped = await crypto.subtle.unwrapKey('raw', wrapped, wrappingKey,
     *              'AES-KW', { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          console.log(unwrapped.algorithm.length); // 256
     *      })();
     *      ```
     *
     *      @param format the import format: 'raw', 'pkcs8', 'spki' or 'jwk'
     *      @param wrappedKey the wrapped key bytes (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @param unwrappingKey the key that decrypts the wrapped material
     *      @param unwrapAlgorithm the unwrapping algorithm and its parameters
     *      @param unwrappedKeyAlgorithm the algorithm to import the decrypted material with
     *      @param extractable whether the imported key can later be exported
     *      @param usages the operations the imported key may perform
     *      @return the imported CryptoKey
     *
     */
    function unwrapKeySync(format: string, wrappedKey: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, unwrappingKey: Class_CryptoKey, unwrapAlgorithm: FIBJS.GeneralObject | string, unwrappedKeyAlgorithm: FIBJS.GeneralObject | string, extractable: boolean, usages: string[]): Class_CryptoKey;

    /**
     * @description Decrypts a wrapped key and imports it as a CryptoKey
     *
     *      The counterpart of wrapKey: wrappedKey is decrypted with unwrappingKey under
     *      unwrapAlgorithm, then imported with the given format and unwrappedKeyAlgorithm.
     *      unwrappingKey must include 'unwrapKey' in its usages, and extractable/usages apply to
     *      the imported key. The algorithm of the returned key is the algorithm it was imported
     *      with, not the wrapping algorithm.
     *
     *      Example - unwrap a key wrapped with AES-KW:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const wrappingKey = await crypto.subtle.generateKey(
     *              { name: 'AES-KW', length: 256 }, true, ['wrapKey', 'unwrapKey']);
     *          const key = await crypto.subtle.generateKey(
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *
     *          const wrapped = await crypto.subtle.wrapKey('raw', key, wrappingKey, 'AES-KW');
     *          const unwrapped = await crypto.subtle.unwrapKey('raw', wrapped, wrappingKey,
     *              'AES-KW', { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          console.log(unwrapped.algorithm.length); // 256
     *      })();
     *      ```
     *
     *      @param format the import format: 'raw', 'pkcs8', 'spki' or 'jwk'
     *      @param wrappedKey the wrapped key bytes (Buffer, typed array, ArrayBuffer or utf8 string)
     *      @param unwrappingKey the key that decrypts the wrapped material
     *      @param unwrapAlgorithm the unwrapping algorithm and its parameters
     *      @param unwrappedKeyAlgorithm the algorithm to import the decrypted material with
     *      @param extractable whether the imported key can later be exported
     *      @param usages the operations the imported key may perform
     *      @return the imported CryptoKey
     *
     */
    function unwrapKeyAsync(format: string, wrappedKey: Class_Buffer | ArrayBufferView | ArrayBufferLike | string, unwrappingKey: Class_CryptoKey, unwrapAlgorithm: FIBJS.GeneralObject | string, unwrappedKeyAlgorithm: FIBJS.GeneralObject | string, extractable: boolean, usages: string[]): Promise<Class_CryptoKey>;

    /**
     * @description Derives a key from a base key and imports it
     *
     *      The counterpart of deriveBits for key material: algorithm is the derivation algorithm
     *      ('ECDH', 'X25519', 'PBKDF2' or 'HKDF') with its parameters, baseKey must have the
     *      'deriveKey' usage, and derivedKeyType describes the key to create ('AES-*' with
     *      length, or 'HMAC' with hash and an optional length). The derived key is a secret key;
     *      extractable and usages apply to it. For HMAC without a length the hash block size is
     *      used, as the specification requires.
     *
     *      Example - derive an AES-GCM key from ECDH and a password:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const a = await crypto.subtle.generateKey(
     *              { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
     *          const b = await crypto.subtle.generateKey(
     *              { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
     *
     *          const key = await crypto.subtle.deriveKey(
     *              { name: 'ECDH', public: b.publicKey }, a.privateKey,
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          console.log(key.algorithm.name, key.type); // AES-GCM secret
     *      })();
     *      ```
     *
     *      @param algorithm the derivation algorithm and its parameters
     *      @param baseKey the base key; it must have the 'deriveKey' usage
     *      @param derivedKeyType the algorithm of the key to create
     *      @param extractable whether the derived key can later be exported
     *      @param usages the operations the derived key may perform
     *      @return the derived CryptoKey
     *
     */
    function deriveKey(algorithm: FIBJS.GeneralObject | string, baseKey: Class_CryptoKey, derivedKeyType: FIBJS.GeneralObject | string, extractable: boolean, usages: string[]): Promise<Class_CryptoKey>;

    /**
     * @description Derives a key from a base key and imports it
     *
     *      The counterpart of deriveBits for key material: algorithm is the derivation algorithm
     *      ('ECDH', 'X25519', 'PBKDF2' or 'HKDF') with its parameters, baseKey must have the
     *      'deriveKey' usage, and derivedKeyType describes the key to create ('AES-*' with
     *      length, or 'HMAC' with hash and an optional length). The derived key is a secret key;
     *      extractable and usages apply to it. For HMAC without a length the hash block size is
     *      used, as the specification requires.
     *
     *      Example - derive an AES-GCM key from ECDH and a password:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const a = await crypto.subtle.generateKey(
     *              { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
     *          const b = await crypto.subtle.generateKey(
     *              { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
     *
     *          const key = await crypto.subtle.deriveKey(
     *              { name: 'ECDH', public: b.publicKey }, a.privateKey,
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          console.log(key.algorithm.name, key.type); // AES-GCM secret
     *      })();
     *      ```
     *
     *      @param algorithm the derivation algorithm and its parameters
     *      @param baseKey the base key; it must have the 'deriveKey' usage
     *      @param derivedKeyType the algorithm of the key to create
     *      @param extractable whether the derived key can later be exported
     *      @param usages the operations the derived key may perform
     *      @return the derived CryptoKey
     *
     */
    function deriveKeySync(algorithm: FIBJS.GeneralObject | string, baseKey: Class_CryptoKey, derivedKeyType: FIBJS.GeneralObject | string, extractable: boolean, usages: string[]): Class_CryptoKey;

    /**
     * @description Derives a key from a base key and imports it
     *
     *      The counterpart of deriveBits for key material: algorithm is the derivation algorithm
     *      ('ECDH', 'X25519', 'PBKDF2' or 'HKDF') with its parameters, baseKey must have the
     *      'deriveKey' usage, and derivedKeyType describes the key to create ('AES-*' with
     *      length, or 'HMAC' with hash and an optional length). The derived key is a secret key;
     *      extractable and usages apply to it. For HMAC without a length the hash block size is
     *      used, as the specification requires.
     *
     *      Example - derive an AES-GCM key from ECDH and a password:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const a = await crypto.subtle.generateKey(
     *              { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
     *          const b = await crypto.subtle.generateKey(
     *              { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
     *
     *          const key = await crypto.subtle.deriveKey(
     *              { name: 'ECDH', public: b.publicKey }, a.privateKey,
     *              { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
     *          console.log(key.algorithm.name, key.type); // AES-GCM secret
     *      })();
     *      ```
     *
     *      @param algorithm the derivation algorithm and its parameters
     *      @param baseKey the base key; it must have the 'deriveKey' usage
     *      @param derivedKeyType the algorithm of the key to create
     *      @param extractable whether the derived key can later be exported
     *      @param usages the operations the derived key may perform
     *      @return the derived CryptoKey
     *
     */
    function deriveKeyAsync(algorithm: FIBJS.GeneralObject | string, baseKey: Class_CryptoKey, derivedKeyType: FIBJS.GeneralObject | string, extractable: boolean, usages: string[]): Promise<Class_CryptoKey>;

    /**
     * @description Derives bits with ECDH, X25519, PBKDF2 or HKDF
     *
     *      The algorithm selects the derivation: `ECDH` takes the peer `public` key and derives a
     *      shared secret from the private baseKey; `X25519` does the same with X25519 keys;
     *      `PBKDF2` takes `salt`, `iterations` and `hash`; `HKDF` takes `hash` and the optional
     *      `salt` and `info`. baseKey must include the 'deriveBits' usage (an ECDH/X25519 private
     *      key or a PBKDF2/HKDF secret key).
     *
     *      length is the number of bits to return. For ECDH and X25519, when it is omitted, null
     *      or negative the whole shared secret is returned (32 bytes for P-256 and X25519, 66
     *      bytes for P-521); a positive length truncates the result and masks the trailing bits
     *      when it is not a multiple of 8. For PBKDF2 and HKDF the length is required and must
     *      be a multiple of 8; zero returns an empty result. A length larger than the secret, a
     *      missing public key or peer key on another curve rejects.
     *
     *      Example - the full secret and a truncated half share the same prefix:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const alice = await crypto.subtle.generateKey(
     *              { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
     *          const bob = await crypto.subtle.generateKey(
     *              { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
     *
     *          const full = await crypto.subtle.deriveBits(
     *              { name: 'ECDH', public: bob.publicKey }, alice.privateKey);
     *          const half = await crypto.subtle.deriveBits(
     *              { name: 'ECDH', public: bob.publicKey }, alice.privateKey, 128);
     *
     *          console.log(full.byteLength, half.byteLength); // 32 16
     *          console.log(Buffer.from(full).slice(0, 16).equals(Buffer.from(half))); // true
     *      })();
     *      ```
     *
     *      @param algorithm an object with name 'ECDH' or 'X25519' and the peer public key in public, or PBKDF2/HKDF with salt/iterations/info
     *      @param baseKey the ECDH/X25519 private key or PBKDF2/HKDF secret key with deriveBits usage
     *      @param length the number of bits to derive; for ECDH/X25519 the whole secret when omitted or -1
     *      @return the derived bits as an ArrayBuffer
     *
     */
    function deriveBits(algorithm: FIBJS.GeneralObject | string, baseKey: Class_CryptoKey, length?: number): Promise<ArrayBuffer>;

    /**
     * @description Derives bits with ECDH, X25519, PBKDF2 or HKDF
     *
     *      The algorithm selects the derivation: `ECDH` takes the peer `public` key and derives a
     *      shared secret from the private baseKey; `X25519` does the same with X25519 keys;
     *      `PBKDF2` takes `salt`, `iterations` and `hash`; `HKDF` takes `hash` and the optional
     *      `salt` and `info`. baseKey must include the 'deriveBits' usage (an ECDH/X25519 private
     *      key or a PBKDF2/HKDF secret key).
     *
     *      length is the number of bits to return. For ECDH and X25519, when it is omitted, null
     *      or negative the whole shared secret is returned (32 bytes for P-256 and X25519, 66
     *      bytes for P-521); a positive length truncates the result and masks the trailing bits
     *      when it is not a multiple of 8. For PBKDF2 and HKDF the length is required and must
     *      be a multiple of 8; zero returns an empty result. A length larger than the secret, a
     *      missing public key or peer key on another curve rejects.
     *
     *      Example - the full secret and a truncated half share the same prefix:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const alice = await crypto.subtle.generateKey(
     *              { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
     *          const bob = await crypto.subtle.generateKey(
     *              { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
     *
     *          const full = await crypto.subtle.deriveBits(
     *              { name: 'ECDH', public: bob.publicKey }, alice.privateKey);
     *          const half = await crypto.subtle.deriveBits(
     *              { name: 'ECDH', public: bob.publicKey }, alice.privateKey, 128);
     *
     *          console.log(full.byteLength, half.byteLength); // 32 16
     *          console.log(Buffer.from(full).slice(0, 16).equals(Buffer.from(half))); // true
     *      })();
     *      ```
     *
     *      @param algorithm an object with name 'ECDH' or 'X25519' and the peer public key in public, or PBKDF2/HKDF with salt/iterations/info
     *      @param baseKey the ECDH/X25519 private key or PBKDF2/HKDF secret key with deriveBits usage
     *      @param length the number of bits to derive; for ECDH/X25519 the whole secret when omitted or -1
     *      @return the derived bits as an ArrayBuffer
     *
     */
    function deriveBitsSync(algorithm: FIBJS.GeneralObject | string, baseKey: Class_CryptoKey, length?: number): ArrayBuffer;

    /**
     * @description Derives bits with ECDH, X25519, PBKDF2 or HKDF
     *
     *      The algorithm selects the derivation: `ECDH` takes the peer `public` key and derives a
     *      shared secret from the private baseKey; `X25519` does the same with X25519 keys;
     *      `PBKDF2` takes `salt`, `iterations` and `hash`; `HKDF` takes `hash` and the optional
     *      `salt` and `info`. baseKey must include the 'deriveBits' usage (an ECDH/X25519 private
     *      key or a PBKDF2/HKDF secret key).
     *
     *      length is the number of bits to return. For ECDH and X25519, when it is omitted, null
     *      or negative the whole shared secret is returned (32 bytes for P-256 and X25519, 66
     *      bytes for P-521); a positive length truncates the result and masks the trailing bits
     *      when it is not a multiple of 8. For PBKDF2 and HKDF the length is required and must
     *      be a multiple of 8; zero returns an empty result. A length larger than the secret, a
     *      missing public key or peer key on another curve rejects.
     *
     *      Example - the full secret and a truncated half share the same prefix:
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const alice = await crypto.subtle.generateKey(
     *              { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
     *          const bob = await crypto.subtle.generateKey(
     *              { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
     *
     *          const full = await crypto.subtle.deriveBits(
     *              { name: 'ECDH', public: bob.publicKey }, alice.privateKey);
     *          const half = await crypto.subtle.deriveBits(
     *              { name: 'ECDH', public: bob.publicKey }, alice.privateKey, 128);
     *
     *          console.log(full.byteLength, half.byteLength); // 32 16
     *          console.log(Buffer.from(full).slice(0, 16).equals(Buffer.from(half))); // true
     *      })();
     *      ```
     *
     *      @param algorithm an object with name 'ECDH' or 'X25519' and the peer public key in public, or PBKDF2/HKDF with salt/iterations/info
     *      @param baseKey the ECDH/X25519 private key or PBKDF2/HKDF secret key with deriveBits usage
     *      @param length the number of bits to derive; for ECDH/X25519 the whole secret when omitted or -1
     *      @return the derived bits as an ArrayBuffer
     *
     */
    function deriveBitsAsync(algorithm: FIBJS.GeneralObject | string, baseKey: Class_CryptoKey, length?: number): Promise<ArrayBuffer>;

    /**
     * @description Derive a shared secret and ciphertext from a public encapsulation key
     *
     *      The algorithm is an ML-KEM algorithm (`ML-KEM-512`, `ML-KEM-768` or
     *      `ML-KEM-1024`). The key must be a public key with the `encapsulateBits`
     *      usage. The returned ciphertext is decapsulated by the matching private key.
     *
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'ML-KEM-768' }, true,
     *              ['encapsulateBits', 'decapsulateBits']);
     *          const result = await crypto.subtle.encapsulateBits(
     *              { name: 'ML-KEM-768' }, pair.publicKey);
     *          const secret = await crypto.subtle.decapsulateBits(
     *              { name: 'ML-KEM-768' }, pair.privateKey, result.ciphertext);
     *          console.log(Buffer.from(secret).equals(Buffer.from(result.sharedKey))); // true
     *      })();
     *      ```
     *
     *      @param algorithm an ML-KEM algorithm name or parameters object
     *      @param key the public encapsulation key
     *      @return the shared secret and ciphertext
     *
     */
    function encapsulateBits(algorithm: FIBJS.MlKemParams | string, key: Class_CryptoKey): Promise<{
        sharedKey: ArrayBuffer;
        ciphertext: ArrayBuffer;
    }>;

    /**
     * @description Derive a shared secret and ciphertext from a public encapsulation key
     *
     *      The algorithm is an ML-KEM algorithm (`ML-KEM-512`, `ML-KEM-768` or
     *      `ML-KEM-1024`). The key must be a public key with the `encapsulateBits`
     *      usage. The returned ciphertext is decapsulated by the matching private key.
     *
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'ML-KEM-768' }, true,
     *              ['encapsulateBits', 'decapsulateBits']);
     *          const result = await crypto.subtle.encapsulateBits(
     *              { name: 'ML-KEM-768' }, pair.publicKey);
     *          const secret = await crypto.subtle.decapsulateBits(
     *              { name: 'ML-KEM-768' }, pair.privateKey, result.ciphertext);
     *          console.log(Buffer.from(secret).equals(Buffer.from(result.sharedKey))); // true
     *      })();
     *      ```
     *
     *      @param algorithm an ML-KEM algorithm name or parameters object
     *      @param key the public encapsulation key
     *      @return the shared secret and ciphertext
     *
     */
    function encapsulateBitsSync(algorithm: FIBJS.MlKemParams | string, key: Class_CryptoKey): {
        sharedKey: ArrayBuffer;
        ciphertext: ArrayBuffer;
    };

    /**
     * @description Derive a shared secret and ciphertext from a public encapsulation key
     *
     *      The algorithm is an ML-KEM algorithm (`ML-KEM-512`, `ML-KEM-768` or
     *      `ML-KEM-1024`). The key must be a public key with the `encapsulateBits`
     *      usage. The returned ciphertext is decapsulated by the matching private key.
     *
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      (async () => {
     *          const pair = await crypto.subtle.generateKey(
     *              { name: 'ML-KEM-768' }, true,
     *              ['encapsulateBits', 'decapsulateBits']);
     *          const result = await crypto.subtle.encapsulateBits(
     *              { name: 'ML-KEM-768' }, pair.publicKey);
     *          const secret = await crypto.subtle.decapsulateBits(
     *              { name: 'ML-KEM-768' }, pair.privateKey, result.ciphertext);
     *          console.log(Buffer.from(secret).equals(Buffer.from(result.sharedKey))); // true
     *      })();
     *      ```
     *
     *      @param algorithm an ML-KEM algorithm name or parameters object
     *      @param key the public encapsulation key
     *      @return the shared secret and ciphertext
     *
     */
    function encapsulateBitsAsync(algorithm: FIBJS.MlKemParams | string, key: Class_CryptoKey): Promise<{
        sharedKey: ArrayBuffer;
        ciphertext: ArrayBuffer;
    }>;

    /**
     * @description Recover the shared secret from an ML-KEM ciphertext
     *
     *      The key must be a private key with the `decapsulateBits` usage.
     *
     *      @param algorithm an ML-KEM algorithm name or parameters object
     *      @param key the private decapsulation key
     *      @param ciphertext the ciphertext produced by encapsulateBits
     *      @return the shared secret
     *
     */
    function decapsulateBits(algorithm: FIBJS.MlKemParams | string, key: Class_CryptoKey, ciphertext: Class_Buffer | ArrayBufferView | ArrayBufferLike | ArrayBuffer): Promise<ArrayBuffer>;

    /**
     * @description Recover the shared secret from an ML-KEM ciphertext
     *
     *      The key must be a private key with the `decapsulateBits` usage.
     *
     *      @param algorithm an ML-KEM algorithm name or parameters object
     *      @param key the private decapsulation key
     *      @param ciphertext the ciphertext produced by encapsulateBits
     *      @return the shared secret
     *
     */
    function decapsulateBitsSync(algorithm: FIBJS.MlKemParams | string, key: Class_CryptoKey, ciphertext: Class_Buffer | ArrayBufferView | ArrayBufferLike | ArrayBuffer): ArrayBuffer;

    /**
     * @description Recover the shared secret from an ML-KEM ciphertext
     *
     *      The key must be a private key with the `decapsulateBits` usage.
     *
     *      @param algorithm an ML-KEM algorithm name or parameters object
     *      @param key the private decapsulation key
     *      @param ciphertext the ciphertext produced by encapsulateBits
     *      @return the shared secret
     *
     */
    function decapsulateBitsAsync(algorithm: FIBJS.MlKemParams | string, key: Class_CryptoKey, ciphertext: Class_Buffer | ArrayBufferView | ArrayBufferLike | ArrayBuffer): Promise<ArrayBuffer>;

    /**
     * @description Encapsulate a secret and wrap it as a symmetric CryptoKey
     *
     *      The shared-key algorithm supports HMAC, AES (CTR/CBC/GCM/KW) and the
     *      HKDF/PBKDF2 KDFs. The returned `sharedKey` is the symmetric key and
     *      `ciphertext` is the encapsulated value.
     *
     *      @param algorithm an ML-KEM algorithm name or parameters object
     *      @param key the public encapsulation key
     *      @param sharedKeyAlgorithm the symmetric key algorithm, for example {name:'HMAC', hash:'SHA-256'}
     *      @param extractable whether the derived key can be exported
     *      @param usages the allowed operations of the derived key
     *      @return the derived key and ciphertext
     *
     */
    function encapsulateKey(algorithm: FIBJS.MlKemParams | string, key: Class_CryptoKey, sharedKeyAlgorithm: FIBJS.SharedKeyParams | string, extractable: boolean, usages: string[]): Promise<{
        sharedKey: Class_CryptoKey;
        ciphertext: ArrayBuffer;
    }>;

    /**
     * @description Encapsulate a secret and wrap it as a symmetric CryptoKey
     *
     *      The shared-key algorithm supports HMAC, AES (CTR/CBC/GCM/KW) and the
     *      HKDF/PBKDF2 KDFs. The returned `sharedKey` is the symmetric key and
     *      `ciphertext` is the encapsulated value.
     *
     *      @param algorithm an ML-KEM algorithm name or parameters object
     *      @param key the public encapsulation key
     *      @param sharedKeyAlgorithm the symmetric key algorithm, for example {name:'HMAC', hash:'SHA-256'}
     *      @param extractable whether the derived key can be exported
     *      @param usages the allowed operations of the derived key
     *      @return the derived key and ciphertext
     *
     */
    function encapsulateKeySync(algorithm: FIBJS.MlKemParams | string, key: Class_CryptoKey, sharedKeyAlgorithm: FIBJS.SharedKeyParams | string, extractable: boolean, usages: string[]): {
        sharedKey: Class_CryptoKey;
        ciphertext: ArrayBuffer;
    };

    /**
     * @description Encapsulate a secret and wrap it as a symmetric CryptoKey
     *
     *      The shared-key algorithm supports HMAC, AES (CTR/CBC/GCM/KW) and the
     *      HKDF/PBKDF2 KDFs. The returned `sharedKey` is the symmetric key and
     *      `ciphertext` is the encapsulated value.
     *
     *      @param algorithm an ML-KEM algorithm name or parameters object
     *      @param key the public encapsulation key
     *      @param sharedKeyAlgorithm the symmetric key algorithm, for example {name:'HMAC', hash:'SHA-256'}
     *      @param extractable whether the derived key can be exported
     *      @param usages the allowed operations of the derived key
     *      @return the derived key and ciphertext
     *
     */
    function encapsulateKeyAsync(algorithm: FIBJS.MlKemParams | string, key: Class_CryptoKey, sharedKeyAlgorithm: FIBJS.SharedKeyParams | string, extractable: boolean, usages: string[]): Promise<{
        sharedKey: Class_CryptoKey;
        ciphertext: ArrayBuffer;
    }>;

    /**
     * @description Decapsulate a ciphertext into a symmetric CryptoKey
     *
     *      This is the private-key counterpart of `encapsulateKey`. The derived key
     *      uses the same shared-key algorithm as the encapsulation side; the two
     *      implementations agree on the secret, so the caller gets a usable
     *      symmetric key instead of raw bytes.
     *
     *      @param algorithm an ML-KEM algorithm name or parameters object
     *      @param key the private decapsulation key
     *      @param ciphertext the ciphertext produced by encapsulateKey
     *      @param sharedKeyAlgorithm the symmetric key algorithm, for example {name:'HMAC', hash:'SHA-256'}
     *      @param extractable whether the derived key can be exported
     *      @param usages the allowed operations of the derived key
     *      @return the derived symmetric key
     *
     */
    function decapsulateKey(algorithm: FIBJS.MlKemParams | string, key: Class_CryptoKey, ciphertext: Class_Buffer | ArrayBufferView | ArrayBufferLike | ArrayBuffer, sharedKeyAlgorithm: FIBJS.SharedKeyParams | string, extractable: boolean, usages: string[]): Promise<Class_CryptoKey>;

    /**
     * @description Decapsulate a ciphertext into a symmetric CryptoKey
     *
     *      This is the private-key counterpart of `encapsulateKey`. The derived key
     *      uses the same shared-key algorithm as the encapsulation side; the two
     *      implementations agree on the secret, so the caller gets a usable
     *      symmetric key instead of raw bytes.
     *
     *      @param algorithm an ML-KEM algorithm name or parameters object
     *      @param key the private decapsulation key
     *      @param ciphertext the ciphertext produced by encapsulateKey
     *      @param sharedKeyAlgorithm the symmetric key algorithm, for example {name:'HMAC', hash:'SHA-256'}
     *      @param extractable whether the derived key can be exported
     *      @param usages the allowed operations of the derived key
     *      @return the derived symmetric key
     *
     */
    function decapsulateKeySync(algorithm: FIBJS.MlKemParams | string, key: Class_CryptoKey, ciphertext: Class_Buffer | ArrayBufferView | ArrayBufferLike | ArrayBuffer, sharedKeyAlgorithm: FIBJS.SharedKeyParams | string, extractable: boolean, usages: string[]): Class_CryptoKey;

    /**
     * @description Decapsulate a ciphertext into a symmetric CryptoKey
     *
     *      This is the private-key counterpart of `encapsulateKey`. The derived key
     *      uses the same shared-key algorithm as the encapsulation side; the two
     *      implementations agree on the secret, so the caller gets a usable
     *      symmetric key instead of raw bytes.
     *
     *      @param algorithm an ML-KEM algorithm name or parameters object
     *      @param key the private decapsulation key
     *      @param ciphertext the ciphertext produced by encapsulateKey
     *      @param sharedKeyAlgorithm the symmetric key algorithm, for example {name:'HMAC', hash:'SHA-256'}
     *      @param extractable whether the derived key can be exported
     *      @param usages the allowed operations of the derived key
     *      @return the derived symmetric key
     *
     */
    function decapsulateKeyAsync(algorithm: FIBJS.MlKemParams | string, key: Class_CryptoKey, ciphertext: Class_Buffer | ArrayBufferView | ArrayBufferLike | ArrayBuffer, sharedKeyAlgorithm: FIBJS.SharedKeyParams | string, extractable: boolean, usages: string[]): Promise<Class_CryptoKey>;

    /**
     * @description Derive the public half of an asymmetric key pair
     *
     *      ML-KEM public keys expose the encapsulation operations while their private
     *      keys keep the decapsulation operations. `usages` selects the operations of
     *      the returned public key.
     *
     *      @param key the private key
     *      @param usages the operations the returned public key may perform
     *      @return the public key
     *
     */
    function getPublicKey(key: Class_CryptoKey, usages: string[]): Promise<Class_CryptoKey>;

    /**
     * @description Derive the public half of an asymmetric key pair
     *
     *      ML-KEM public keys expose the encapsulation operations while their private
     *      keys keep the decapsulation operations. `usages` selects the operations of
     *      the returned public key.
     *
     *      @param key the private key
     *      @param usages the operations the returned public key may perform
     *      @return the public key
     *
     */
    function getPublicKeySync(key: Class_CryptoKey, usages: string[]): Class_CryptoKey;

    /**
     * @description Derive the public half of an asymmetric key pair
     *
     *      ML-KEM public keys expose the encapsulation operations while their private
     *      keys keep the decapsulation operations. `usages` selects the operations of
     *      the returned public key.
     *
     *      @param key the private key
     *      @param usages the operations the returned public key may perform
     *      @return the public key
     *
     */
    function getPublicKeyAsync(key: Class_CryptoKey, usages: string[]): Promise<Class_CryptoKey>;

    /**
     * @description Test whether a WebCrypto algorithm supports an operation
     *
     *      This mirrors the static `SubtleCrypto.supports` helper: it answers whether
     *      the runtime implements the given operation for the algorithm, without
     *      creating a key or touching any key material.
     *
     *      ```JavaScript
     *      const crypto = require('crypto');
     *
     *      console.log(crypto.subtle.supports('generateKey', { name: 'ML-DSA-65' })); // true
     *      console.log(crypto.subtle.supports('sign', 'ML-KEM-768')); // false
     *      ```
     *
     *      @param operation the operation, for example generateKey, sign or encapsulateBits
     *      @param algorithm the algorithm name or parameters
     *      @return true when the operation is supported
     *
     */
    function supports(operation: string, algorithm: FIBJS.SupportedAlgorithm | string): boolean;


    type Jwk = FIBJS.Jwk;
}

