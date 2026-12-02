// Signature suites: KeyObject sign/verify over RSA, DSA, EC and BLS keys.
const { describe, it } = require('node:test');
const {
    assert,
    crypto,
    hex,
    base64,
    fs,
    path,
    isFibjs,
    readKey,
    readSync,
    rsa4096_pem,
    pub_rsa4096_pem,
    ec_pem,
    ec256_pem,
    pub_ec_pem,
    sm2_pem,
    pub_sm2_pem,
    ca1,
    ca2,
    ca3,
    pk,
    req1,
    req2,
    sm2_req,
    rsa_pub_key,
    data,
    art1,
    art2,
    art3,
    publicPem,
    privatePem,
    publicDsa,
    privateDsa,
    jwk,
    publicJwk
} = require('./_helpers');
var signCertificate = require('../_helpers/certificate').signCertificate;

describe('crypto', () => {
    describe('KeyObject', () => {
        describe('sign/verify', () => {
            const certPem = readKey('rsa_cert.crt');
            const keyPem = readKey('rsa_private.pem');
            const keySize = 2048;
            const rsaPubPem = readKey('rsa_public.pem', 'ascii');
            const rsaKeyPem = readKey('rsa_private.pem', 'ascii');
            const rsaPkcs8KeyPem = readKey('rsa_private_pkcs8.pem');
            const rsaKeyPemEncrypted = readKey('rsa_private_encrypted.pem', 'ascii');
            const dsaPubPem = readKey('dsa_public.pem', 'ascii');
            const dsaKeyPem = readKey('dsa_private.pem', 'ascii');
            const dsaKeyPemEncrypted = readKey('dsa_private_encrypted.pem', 'ascii');
            const dsaPkcs8KeyPem = readKey('dsa_private_pkcs8.pem');

            it('RSA key signing/verification', () => {
                let rsaSign = crypto.createSign('SHA1');
                let rsaVerify = crypto.createVerify('SHA1');
                assert.ok(rsaSign);
                assert.ok(rsaVerify);

                const expectedSignature = readKey(
                    'rsa_public_sha1_signature_signedby_rsa_private_pkcs8.sha1',
                    'hex'
                );

                rsaSign.update(rsaPubPem);
                let rsaSignature = rsaSign.sign(rsaKeyPem, 'hex');
                assert.equal(rsaSignature, expectedSignature);

                rsaVerify.update(rsaPubPem);
                assert.equal(rsaVerify.verify(rsaPubPem, rsaSignature, 'hex'), true);

                // Test RSA PKCS#8 key signing/verification
                rsaSign = crypto.createSign('SHA1');
                rsaSign.update(rsaPubPem);
                rsaSignature = rsaSign.sign(rsaPkcs8KeyPem, 'hex');
                assert.equal(rsaSignature, expectedSignature);

                rsaVerify = crypto.createVerify('SHA1');
                rsaVerify.update(rsaPubPem);
                assert.equal(rsaVerify.verify(rsaPubPem, rsaSignature, 'hex'), true);

                // Test RSA key signing/verification with encrypted key
                rsaSign = crypto.createSign('SHA1');
                rsaSign.update(rsaPubPem);
                const signOptions = { key: rsaKeyPemEncrypted, passphrase: 'password' };
                rsaSignature = rsaSign.sign(signOptions, 'hex');
                assert.equal(rsaSignature, expectedSignature);

                rsaVerify = crypto.createVerify('SHA1');
                rsaVerify.update(rsaPubPem);
                assert.equal(rsaVerify.verify(rsaPubPem, rsaSignature, 'hex'), true);

                rsaSign = crypto.createSign('SHA1');
                rsaSign.update(rsaPubPem);
                assert.throws(() => {
                    const signOptions = { key: rsaKeyPemEncrypted, passphrase: 'wrong' };
                    rsaSign.sign(signOptions, 'hex');
                }, { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });
            });

            it('RSA signing and verification', () => {
                const privateKey = readKey('rsa_private_b.pem');
                const publicKey = readKey('rsa_public_b.pem');

                const input = 'I AM THE WALRUS';

                const signature = readKey(
                    'I_AM_THE_WALRUS_sha256_signature_signedby_rsa_private_b.sha256',
                    'hex'
                );

                const sign = crypto.createSign('SHA256');
                sign.update(input);

                const output = sign.sign(privateKey, 'hex');
                assert.equal(output, signature);

                const verify = crypto.createVerify('SHA256');
                verify.update(input);

                assert.equal(verify.verify(publicKey, signature, 'hex'), true);

                const sign2 = crypto.createSign('RSA-SHA256');
                sign2.update(input);

                const output2 = sign2.sign(privateKey, 'hex');
                assert.equal(output2, signature);

                const verify2 = crypto.createVerify('SHA256');
                verify2.update(input);

                assert.equal(verify2.verify(publicKey, signature, 'hex'), true);
            });

            it('DSA signing and verification', () => {
                const input = 'I AM THE WALRUS';

                const sign = crypto.createSign('SHA1');
                sign.update(input);
                const signature = sign.sign(dsaKeyPem, 'hex');

                const verify = crypto.createVerify('SHA1');
                verify.update(input);

                assert.equal(verify.verify(dsaPubPem, signature, 'hex'), true);

                const sign2 = crypto.createSign('DSS1');
                sign2.update(input);
                const signature2 = sign2.sign(dsaKeyPem, 'hex');

                const verify2 = crypto.createVerify('DSS1');
                verify2.update(input);

                assert.equal(verify2.verify(dsaPubPem, signature2, 'hex'), true);
            });

            it('DSA signing and verification with PKCS#8 private key', () => {
                const input = 'I AM THE WALRUS';

                const sign = crypto.createSign('SHA1');
                sign.update(input);
                const signature = sign.sign(dsaPkcs8KeyPem, 'hex');

                const verify = crypto.createVerify('SHA1');
                verify.update(input);

                assert.equal(verify.verify(dsaPubPem, signature, 'hex'), true);
            });

            it('DSA signing and verification with encrypted key', () => {
                const input = 'I AM THE WALRUS';

                const sign = crypto.createSign('SHA1');
                sign.update(input);
                assert.throws(() => {
                    sign.sign({ key: dsaKeyPemEncrypted, passphrase: 'wrong' }, 'hex');
                }, { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });
            });

            it('signatures vary across runs so there is no static string to verify against', () => {
                const input = 'I AM THE WALRUS';

                const sign = crypto.createSign('SHA1');
                sign.update(input);
                const signOptions = { key: dsaKeyPemEncrypted, passphrase: 'password' };
                const signature = sign.sign(signOptions, 'hex');

                const verify = crypto.createVerify('SHA1');
                verify.update(input);

                assert.equal(verify.verify(dsaPubPem, signature, 'hex'), true);
            });

            it('check arguments', () => {
                assert.throws(
                    () => crypto.createVerify('SHA256').verify({
                        key: certPem,
                        padding: null,
                    }), { name: 'TypeError', number: 20002 });

                assert.throws(
                    () => crypto.createVerify('SHA256').verify({
                        key: certPem,
                        saltLength: null,
                    }), { name: 'TypeError', number: 20002 });

                const sign = crypto.createSign('SHA1');
                const verify = crypto.createVerify('SHA1');

                [1, [], {}, undefined, null, true, Infinity].forEach((input) => {
                    // node: TypeError, the algorithm must be of type string
                    assert.throws(() => crypto.createSign(input), { name: 'TypeError', number: 20005 });
                    assert.throws(() => crypto.createVerify(input), { name: 'TypeError', number: 20005 });
                    // assert.throws(() => sign.update(input));
                    // assert.throws(() => verify.update(input));
                    assert.throws(() => sign._write(input, 'utf8', () => { }), { name: 'TypeError' });
                    assert.throws(() => verify._write(input, 'utf8', () => { }), { name: 'TypeError' });
                });

                [
                    Uint8Array, Uint16Array, Uint32Array, Float32Array, Float64Array,
                ].forEach((clazz) => {
                    // These should all just work
                    sign.update(new clazz());
                    verify.update(new clazz());
                });

                [1, {}, [], Infinity].forEach((input) => {
                    assert.throws(() => sign.sign(input), (err) => { assert.ok((err.name === 'TypeError' && err.number === 20005) || (err.name === 'TypeError' && err.number === 20002) || (err.name === 'TypeError' && err.number === 20011) || (err.name === 'Error' && err.number === 20011), 'unexpected: ' + err); return true; });
                    assert.throws(() => verify.verify(input), { name: 'TypeError', number: 20002 });
                });

                [1, {}, Infinity].forEach((input) => {
                    // node: the signature must be a string or a buffer, an
                    // invalid signature reports the argument error
                    assert.throws(() => verify.verify('test', input), { name: 'TypeError', number: 20005 });
                });

                // an array is a valid buffer source, so an empty array is an
                // empty signature and the key is validated first
                assert.throws(() => verify.verify('test', []), { name: 'Error', number: 20011 });

                assert.throws(() => crypto.createSign('sha8'), { name: 'TypeError', number: 20011 });
                assert.throws(() => crypto.sign('sha8', Buffer.alloc(1), keyPem), { name: 'TypeError', number: 20011 });

                assert.throws(() => crypto.createSign('SHA1').update('Test123').sign(null, 'base64'), { name: 'TypeError', number: 20005 });

                [1, {}, [], true, Infinity].forEach((input) => {
                    const data = Buffer.alloc(1);
                    const sig = Buffer.alloc(1);

                    assert.throws(() => crypto.sign(null, input, 'asdf'), (err) => { assert.ok((err.name === 'TypeError' && err.number === 20005) || (err.name === 'TypeError' && err.number === 20011) || (err.name === 'Error' && err.number === 20011), 'unexpected: ' + err); return true; });
                    assert.throws(() => crypto.verify(null, input, 'asdf', sig), (err) => { assert.ok((err.name === 'TypeError' && err.number === 20005) || (err.name === 'TypeError' && err.number === 20011) || (err.name === 'Error' && err.number === 20011), 'unexpected: ' + err); return true; });

                    assert.throws(() => crypto.sign(null, data, input), (err) => { assert.ok((err.name === 'TypeError' && err.number === 20005) || (err.name === 'TypeError' && err.number === 20002) || (err.name === 'TypeError' && err.number === 20011) || (err.name === 'Error' && err.number === 20011), 'unexpected: ' + err); return true; });
                    assert.throws(() => crypto.verify(null, data, input, sig), (err) => { assert.ok((err.name === 'TypeError' && err.number === 20005) || (err.name === 'TypeError' && err.number === 20002) || (err.name === 'TypeError' && err.number === 20011) || (err.name === 'Error' && err.number === 20011), 'unexpected: ' + err); return true; });

                    assert.throws(() => crypto.verify(null, data, 'test', input), (err) => { assert.ok((err.name === 'TypeError' && err.number === 20005) || (err.name === 'TypeError' && err.number === 20011) || (err.name === 'Error' && err.number === 20011), 'unexpected: ' + err); return true; });
                });

                for (const key of ['', 'foo', null, undefined, true, Boolean]) {
                    assert.throws(() => {
                        crypto.verify('sha256', 'foo', { key, format: 'jwk' }, Buffer.alloc(0));
                    }, (err) => { assert.ok((err.name === 'TypeError' && err.number === 20005) || (err.name === 'TypeError' && err.number === 20002), 'unexpected: ' + err); return true; });
                    assert.throws(() => {
                        crypto.createVerify('sha256').verify({ key, format: 'jwk' }, Buffer.alloc(0));
                    }, (err) => { assert.ok((err.name === 'TypeError' && err.number === 20005) || (err.name === 'TypeError' && err.number === 20002), 'unexpected: ' + err); return true; });
                    assert.throws(() => {
                        crypto.sign('sha256', 'foo', { key, format: 'jwk' });
                    }, (err) => { assert.ok((err.name === 'TypeError' && err.number === 20005) || (err.name === 'TypeError' && err.number === 20002), 'unexpected: ' + err); return true; });
                    assert.throws(() => {
                        crypto.createSign('sha256').sign({ key, format: 'jwk' });
                    }, (err) => { assert.ok((err.name === 'TypeError' && err.number === 20005) || (err.name === 'TypeError' && err.number === 20002), 'unexpected: ' + err); return true; });
                }
            });

            it('Special tests for RSA_PKCS1_PSS_PADDING', () => {
                function testPSS(algo, hLen) {
                    // Maximum permissible salt length
                    const max = keySize / 8 - hLen - 2;

                    function getEffectiveSaltLength(saltLength) {
                        switch (saltLength) {
                            case crypto.constants.RSA_PSS_SALTLEN_DIGEST:
                                return hLen;
                            case crypto.constants.RSA_PSS_SALTLEN_MAX_SIGN:
                                return max;
                            default:
                                return saltLength;
                        }
                    }

                    const signSaltLengths = [
                        crypto.constants.RSA_PSS_SALTLEN_DIGEST,
                        getEffectiveSaltLength(crypto.constants.RSA_PSS_SALTLEN_DIGEST),
                        crypto.constants.RSA_PSS_SALTLEN_MAX_SIGN,
                        getEffectiveSaltLength(crypto.constants.RSA_PSS_SALTLEN_MAX_SIGN),
                        0, 16, 32, 64, 128,
                    ];

                    const verifySaltLengths = [
                        crypto.constants.RSA_PSS_SALTLEN_DIGEST,
                        getEffectiveSaltLength(crypto.constants.RSA_PSS_SALTLEN_DIGEST),
                        getEffectiveSaltLength(crypto.constants.RSA_PSS_SALTLEN_MAX_SIGN),
                        0, 16, 32, 64, 128,
                    ];
                    const errMessage = /^Error:.*data too large for key size$/;

                    const data = Buffer.from('Test123');

                    signSaltLengths.forEach((signSaltLength) => {
                        if (signSaltLength > max) {
                            // If the salt length is too big, an Error should be thrown
                            assert.throws(() => {
                                crypto.createSign(algo)
                                    .update(data)
                                    .sign({
                                        key: keyPem,
                                        padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
                                        saltLength: signSaltLength
                                    });
                            }, errMessage);
                            assert.throws(() => {
                                crypto.sign(algo, data, {
                                    key: keyPem,
                                    padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
                                    saltLength: signSaltLength
                                });
                            }, errMessage);
                        } else {
                            // Otherwise, a valid signature should be generated
                            const s4 = crypto.createSign(algo)
                                .update(data)
                                .sign({
                                    key: keyPem,
                                    padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
                                    saltLength: signSaltLength
                                });
                            const s4_2 = crypto.sign(algo, data, {
                                key: keyPem,
                                padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
                                saltLength: signSaltLength
                            });

                            [s4, s4_2].forEach((sig) => {
                                let verified;
                                verifySaltLengths.forEach((verifySaltLength) => {
                                    // Verification should succeed if and only if the salt length is
                                    // correct
                                    verified = crypto.createVerify(algo)
                                        .update(data)
                                        .verify({
                                            key: certPem,
                                            padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
                                            saltLength: verifySaltLength
                                        }, sig);
                                    assert.strictEqual(verified, crypto.verify(algo, data, {
                                        key: certPem,
                                        padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
                                        saltLength: verifySaltLength
                                    }, sig));
                                    const saltLengthCorrect = getEffectiveSaltLength(signSaltLength) ===
                                        getEffectiveSaltLength(verifySaltLength);
                                    assert.strictEqual(verified, saltLengthCorrect);
                                });

                                // Verification using RSA_PSS_SALTLEN_AUTO should always work
                                verified = crypto.createVerify(algo)
                                    .update(data)
                                    .verify({
                                        key: certPem,
                                        padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
                                        saltLength: crypto.constants.RSA_PSS_SALTLEN_AUTO
                                    }, sig);
                                assert.strictEqual(verified, true);
                                assert.strictEqual(verified, crypto.verify(algo, data, {
                                    key: certPem,
                                    padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
                                    saltLength: crypto.constants.RSA_PSS_SALTLEN_AUTO
                                }, sig));

                                // Verifying an incorrect message should never work
                                const wrongData = Buffer.from('Test1234');
                                verified = crypto.createVerify(algo)
                                    .update(wrongData)
                                    .verify({
                                        key: certPem,
                                        padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
                                        saltLength: crypto.constants.RSA_PSS_SALTLEN_AUTO
                                    }, sig);
                                assert.strictEqual(verified, false);
                                assert.strictEqual(verified, crypto.verify(algo, wrongData, {
                                    key: certPem,
                                    padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
                                    saltLength: crypto.constants.RSA_PSS_SALTLEN_AUTO
                                }, sig));
                            });
                        }
                    });
                }

                testPSS('SHA1', 20);
                testPSS('SHA256', 32);
            });

            it('Test vectors for RSA_PKCS1_PSS_PADDING provided by the RSA Laboratories', () => {
                function testVerify(cert, vector) {
                    const verified = crypto.createVerify('SHA1')
                        .update(Buffer.from(vector.message, 'hex'))
                        .verify({
                            key: cert,
                            padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
                            saltLength: vector.salt.length / 2
                        }, vector.signature, 'hex');
                    assert.strictEqual(verified, true);
                }

                const examples = JSON.parse(readSync('pss-vectors.json', 'utf8'));

                for (const key in examples) {
                    const example = examples[key];
                    const publicKey = example.publicKey.join('\n');
                    example.tests.forEach((test) => testVerify(publicKey, test));
                }
            });

            it('exceptions for invalid `padding` and `saltLength` values', () => {
                [NaN, 'boom', {}, [], true, false]
                    .forEach((invalidValue) => {
                        assert.throws(() => {
                            crypto.createSign('SHA256')
                                .update('Test123')
                                .sign({
                                    key: keyPem,
                                    padding: invalidValue
                                });
                        }, { name: 'TypeError', number: 20005 });

                        assert.throws(() => {
                            crypto.createSign('SHA256')
                                .update('Test123')
                                .sign({
                                    key: keyPem,
                                    padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
                                    saltLength: invalidValue
                                });
                        }, { name: 'TypeError', number: 20005 });
                    });

                assert.throws(() => {
                    crypto.createSign('SHA1')
                        .update('Test123')
                        .sign({
                            key: keyPem,
                            padding: crypto.constants.RSA_PKCS1_OAEP_PADDING
                        });
                }, { code: 'ERR_OSSL_ILLEGAL_OR_UNSUPPORTED_PADDING_MODE' });
            });

            it('ed signing and verification', () => {
                [
                    {
                        private: readKey('ed25519_private.pem', 'ascii'),
                        public: readKey('ed25519_public.pem', 'ascii'),
                        algo: null,
                        sigLen: 64
                    },
                    {
                        private: readKey('ed448_private.pem', 'ascii'),
                        public: readKey('ed448_public.pem', 'ascii'),
                        algo: null,
                        sigLen: 114
                    },
                    {
                        private: readKey('rsa_private_2048.pem', 'ascii'),
                        public: readKey('rsa_public_2048.pem', 'ascii'),
                        algo: 'sha1',
                        sigLen: 256
                    },
                ].forEach((pair) => {
                    const algo = pair.algo;

                    {
                        const data = Buffer.from('Hello world');
                        const sig = crypto.sign(algo, data, pair.private);
                        assert.strictEqual(sig.length, pair.sigLen);

                        assert.strictEqual(crypto.verify(algo, data, pair.private, sig),
                            true);
                        assert.strictEqual(crypto.verify(algo, data, pair.public, sig),
                            true);
                    }

                    {
                        const data = Buffer.from('Hello world');
                        const privKeyObj = crypto.createPrivateKey(pair.private);
                        const pubKeyObj = crypto.createPublicKey(pair.public);

                        const sig = crypto.sign(algo, data, privKeyObj);
                        assert.strictEqual(sig.length, pair.sigLen);

                        assert.strictEqual(crypto.verify(algo, data, privKeyObj, sig), true);
                        assert.strictEqual(crypto.verify(algo, data, pubKeyObj, sig), true);
                    }

                    {
                        const data = Buffer.from('Hello world');
                        const otherData = Buffer.from('Goodbye world');
                        const otherSig = crypto.sign(algo, otherData, pair.private);
                        assert.strictEqual(crypto.verify(algo, data, pair.private, otherSig),
                            false);
                    }
                });
            });

            it('ec signing and verification', () => {
                const data = Buffer.from('Hello world');
                const keys = [['ec-key.pem', 64], ['dsa_private_1025.pem', 40]];

                for (const [file, length] of keys) {
                    const privKey = readKey(file);
                    [
                        crypto.createSign('sha1').update(data).sign(privKey),
                        crypto.sign('sha1', data, privKey),
                        crypto.sign('sha1', data, { key: privKey, dsaEncoding: 'der' }),
                    ].forEach((sig) => {
                        // Signature length variability due to DER encoding
                        assert(sig.length >= length + 4 && sig.length <= length + 8);

                        assert.strictEqual(
                            crypto.createVerify('sha1').update(data).verify(privKey, sig),
                            true
                        );
                        assert.strictEqual(crypto.verify('sha1', data, privKey, sig), true);
                    });

                    // Test (EC)DSA signature conversion.
                    const opts = { key: privKey, dsaEncoding: 'ieee-p1363' };
                    let sig = crypto.sign('sha1', data, opts);
                    // Unlike DER signatures, IEEE P1363 signatures have a predictable length.
                    assert.strictEqual(sig.length, length);
                    assert.strictEqual(crypto.verify('sha1', data, opts, sig), true);
                    assert.strictEqual(crypto.createVerify('sha1')
                        .update(data)
                        .verify(opts, sig), true);

                    // Test invalid signature lengths.
                    for (const i of [-2, -1, 1, 2, 4, 8]) {
                        sig = crypto.randomBytes(length + i);
                        let result;
                        try {
                            result = crypto.verify('sha1', data, opts, sig);
                        } catch (err) {
                            assert.match(err.message, /asn1 encoding/);
                            assert.strictEqual(err.library, 'asn1 encoding routines');
                            continue;
                        }
                        assert.strictEqual(result, false);
                    }
                }

                // Test verifying externally signed messages.
                const extSig = Buffer.from('494c18ab5c8a62a72aea5041966902bcfa229821af2bf65' +
                    '0b5b4870d1fe6aebeaed9460c62210693b5b0a300033823' +
                    '33d9529c8abd8c5948940af944828be16c', 'hex');
                for (const ok of [true, false]) {
                    assert.strictEqual(
                        crypto.verify('sha256', data, {
                            key: readKey('ec-key.pem'),
                            dsaEncoding: 'ieee-p1363'
                        }, extSig),
                        ok
                    );

                    assert.strictEqual(
                        crypto.createVerify('sha256').update(data).verify({
                            key: readKey('ec-key.pem'),
                            dsaEncoding: 'ieee-p1363'
                        }, extSig),
                        ok
                    );

                    extSig[Math.floor(Math.random() * extSig.length)] ^= 1;
                }

                // Non-(EC)DSA keys should ignore the option.
                const sig = crypto.sign('sha1', data, {
                    key: keyPem,
                    dsaEncoding: 'ieee-p1363'
                });
                assert.strictEqual(crypto.verify('sha1', data, certPem, sig), true);
                assert.strictEqual(
                    crypto.verify('sha1', data, {
                        key: certPem,
                        dsaEncoding: 'ieee-p1363'
                    }, sig),
                    true
                );
                assert.strictEqual(
                    crypto.verify('sha1', data, {
                        key: certPem,
                        dsaEncoding: 'der'
                    }, sig),
                    true
                );

                for (const dsaEncoding of ['foo', null, {}, 5, true, NaN]) {
                    // A value with a string form reaches the signer (which
                    // rejects an unknown encoding); a value that is not a
                    // string at all is rejected while the options record is
                    // loaded.
                    const expected = (typeof dsaEncoding === 'string' || dsaEncoding === null)
                        ? { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' }
                        : { name: 'TypeError', number: 20005, code: 'ERR_INVALID_ARG_TYPE' };
                    assert.throws(() => {
                        crypto.sign('sha1', data, {
                            key: certPem,
                            dsaEncoding
                        });
                    }, expected);
                }
            });

            describe('RSA-PSS', () => {
                it('This key pair does not restrict the message digest algorithm or salt length', () => {
                    const publicPem = readKey('rsa_pss_public_2048.pem');
                    const privatePem = readKey('rsa_pss_private_2048.pem');

                    const publicKey = crypto.createPublicKey(publicPem);
                    const privateKey = crypto.createPrivateKey(privatePem);

                    for (const key of [privatePem, privateKey]) {
                        // Any algorithm should work.
                        for (const algo of ['sha1', 'sha256']) {
                            // Any salt length should work.
                            for (const saltLength of [undefined, 8, 10, 12, 16, 18, 20]) {
                                const signature = crypto.sign(algo, 'foo', { key, saltLength });

                                for (const pkey of [key, publicKey, publicPem]) {
                                    const okay = crypto.verify(
                                        algo,
                                        'foo',
                                        { key: pkey, saltLength },
                                        signature
                                    );

                                    assert.ok(okay);
                                }
                            }
                        }
                    }
                });

                it('This key pair enforces sha256 as the message digest and the MGF1 message digest and a salt length of at least 16 bytes', () => {
                    const publicPem = readKey('rsa_pss_public_2048_sha256_sha256_16.pem');
                    const privatePem = readKey('rsa_pss_private_2048_sha256_sha256_16.pem');

                    const publicKey = crypto.createPublicKey(publicPem);
                    const privateKey = crypto.createPrivateKey(privatePem);

                    for (const key of [privatePem, privateKey]) {
                        // Signing with anything other than sha256 should fail.
                        assert.throws(() => {
                            crypto.sign('sha1', 'foo', key);
                        }, (err) => { assert.ok(err.code === 'ERR_OSSL_DIGEST_NOT_ALLOWED' || err.code === 'ERR_OSSL_PSS_SALTLEN_TOO_SMALL', 'unexpected: ' + err); return true; });

                        // Signing with salt lengths less than 16 bytes should fail.
                        for (const saltLength of [8, 10, 12]) {
                            assert.throws(() => {
                                crypto.sign('sha256', 'foo', { key, saltLength });
                            }, (err) => { assert.ok(err.code === 'ERR_OSSL_DIGEST_NOT_ALLOWED' || err.code === 'ERR_OSSL_PSS_SALTLEN_TOO_SMALL', 'unexpected: ' + err); return true; });
                        }

                        // Signing with sha256 and appropriate salt lengths should work.
                        for (const saltLength of [undefined, 16, 18, 20]) {
                            const signature = crypto.sign('sha256', 'foo', { key, saltLength });

                            for (const pkey of [key, publicKey, publicPem]) {
                                const okay = crypto.verify(
                                    'sha256',
                                    'foo',
                                    { key: pkey, saltLength },
                                    signature
                                );

                                assert.ok(okay);
                            }
                        }
                    }
                });

                it('This key enforces sha512 as the message digest and sha256 as the MGF1 message digest', () => {
                    const publicPem = readKey('rsa_pss_public_2048_sha512_sha256_20.pem');
                    const privatePem = readKey('rsa_pss_private_2048_sha512_sha256_20.pem');

                    const publicKey = crypto.createPublicKey(publicPem);
                    const privateKey = crypto.createPrivateKey(privatePem);

                    for (const key of [privatePem, privateKey]) {
                        // sha256 matches the MGF1 hash function and should be used internally,
                        // but it should not be permitted as the main message digest algorithm.
                        for (const algo of ['sha1', 'sha256']) {
                            assert.throws(() => {
                                crypto.sign(algo, 'foo', key);
                            }, { code: 'ERR_OSSL_DIGEST_NOT_ALLOWED' });
                        }

                        // sha512 should produce a valid signature.
                        const signature = crypto.sign('sha512', 'foo', key);

                        for (const pkey of [key, publicKey, publicPem]) {
                            const okay = crypto.verify('sha512', 'foo', pkey, signature);

                            assert.ok(okay);
                        }
                    }
                });

            });
        });

        if (isFibjs)
            describe('bls', () => {
                var g1_key = {
                    "kty": "OKP",
                    "crv": "Bls12381G1",
                    "x": "tCgCNuUYQotPEsrljWi-lIRIPpzhqsnJV1NPnE7je6glUb-FJm9IYkuv2hbHw22i",
                    "d": "TXNvJBBG3h23H5hFJcnRZmYd_j1TqpwtJOllYGU3yyw"
                };
                var g2_key = {
                    "kty": "OKP",
                    "crv": "Bls12381G2",
                    "x": "h_rkcTKXXzRbOPr9UxSfegCbid2U_cVNXQUaKeGF7UhwrMJFP70uMH0VQ9-3-_2zDPAAjflsdeLkOXW3-ShktLxuPy8UlXSNgKNmkfb-rrj-FRwbs13pv_WsIf-eV66-",
                    "d": "PofPmtCTsMilP9gluxrSDTC7DPbKwSMEzxVCZxq_L2I"
                };

                var data = [
                    {
                        "key": {
                            "kty": "OKP",
                            "crv": "Bls12381G1",
                            "x": "uElgtW9XsEMOa9tPoVcOe2JeShWPP10ChSFnh3V7Q-7R5qwX8BDtzMfJumlzsORn",
                            "d": "CSSRytF2pUMEA6Bogcr0iL3nhj14Lk9vQeA1pzfi6rY"
                        },
                        "msg": "jElpsgs1VmagSI1PBFsZjy2pqgIDdY7IhjhYNZ6keZESuBlqfeUgm7tLUFCiQkS0fkFDvppKA4nVdjUmlTR6oxkogtVD0TBO4ZupYrupy4S01Vzq2a2pdJ5GeG2JVHNEPdk2pysreghhkbR1ivdBoW3FuuL61hNP3KTa4l7BiEg=",
                        "sig": "kv83d2R0yGvrm6W111HTwo9Dj2NkIWXP/Uxc/93Nxe5aMkSQoL/Aa4D2tex0G+p/E3mzNJ6GZfTQrtMardoVXFq84EAahifIwgABo53dmPzFV56n5hfojOn9uYKJeS8f"
                    },
                    {
                        "key": {
                            "kty": "OKP",
                            "crv": "Bls12381G1",
                            "x": "iL__ckqXV81buV8-hlvwbwauTw14ZWTR43q6ldpKvCz-WrAMyWTlRgGhF2wqwPRm",
                            "d": "aA3_w3JT3al7_tnTjcqxLW4qR9b9Yg1z_0nW2SCdPX0"
                        },
                        "msg": "HIlNfFLhWwjgM/qmSH5Z2ssSbHr8PSL+eTuVUclvAd5SfNAFDWaN0yK9lGrPnXXjhNg6mBdFKFWq5kqAN69p2JLEylN5XmVHvnQ3mpToxL1HgQ6wHdCecoDFKw2Xz0OLyxBDazLqxlIIx2HYIY996zh2QoxR+weuSK2tzs2P6cw=",
                        "sig": "suveDMw9QwNvwHNX0kVeicxdrcflsxWgG/d24zlHDuVfn1b61bXlg5I6LhGoiUkyFvo1htWwIoYM8gfMBagYoTm7plfRRKlVNT/w7Kc6Le/YWsF/vioVQesPBgprFh23"
                    },
                    {
                        "key": {
                            "kty": "OKP",
                            "crv": "Bls12381G1",
                            "x": "tUDPV1FO8O095QrxsrAdn8mqv6J4pZV-Y8befAUM3Q2MMSvnVLdzw-CcDFOOcFim",
                            "d": "EZgncKJp5TuYoNVnsrkiZskoB5Mtni3ak27gTqCHUUY"
                        },
                        "msg": "ioTlVvHd45u7qKcFe31QBXlpLWM2LOTGXPQPbf/qMLk67I0nxT3G7rZ7KP54xRJFV+qscadyepgGBnqNk9EHjbUmt5+4bB9F2/JSr+0g5v99krUVR0R1+bQfjO83eleejMzzDUxe60uXUPkKxOg7vxAhOaeR6JG6gGpm1gXAp2U=",
                        "sig": "jreHdvZoTJAsaovcGz2icn0GK2qQAyU35kB1hhLGJDl8ErHFhiAJDjhMPHnhimTaEf5eaKiHqCqoOTDpLzXEzbY3jK+tNqN3/Qh+KxX8aQXFWU62JuqjiQxiuIrCTkhm"
                    },
                    {
                        "key": {
                            "kty": "OKP",
                            "crv": "Bls12381G1",
                            "x": "iCNl2W1XJ6T5I7P5jYng32ZooWxdf2fwgGTG0O8pRSpkk_ghYnl-iy51glBOvBkG",
                            "d": "YI3BbYXyb7-NrgAyz_0mzGyp0mivOswUT-H_I4pTKRs"
                        },
                        "msg": "uzZ52nehqBO1CaBgACRsOO79gMHQzAF85vChfnMA31qHNKKaWPaVYXiXLxRxydLF+I8YwzsLq9PjWFyseKXD/o+xQ9OJNasfpofGhJ+2aHIrUl4CcLNvDwfJBdUPl4f9NoEpJPYnoXs4NJ7snlOQ7Zw0WdXcLTqE5iXgudUDPuE=",
                        "sig": "qiRqZDulMGbho2cTuiGMPcqfZmVEmknAnq6dzQ9yksBgOIxCI/C1HVRicT773CODEftxAjgnY2/E9ERac2mBkj1rkiaKcFbWLUi5+JfMzNQaxdo5YAwX2ylRY+aVTjIW"
                    },
                    {
                        "key": {
                            "kty": "OKP",
                            "crv": "Bls12381G1",
                            "x": "oPMpdV39d4eJnqrZTEu2ynLNc4Y5mDF0FN66XZqpi4TJBn5pvtO-DTcbSH6KV9sA",
                            "d": "beISCSgyCIyNBFUQWtk54W_zt8BakojKzxbFKzz7FvA"
                        },
                        "msg": "iM5SZ7qFMGMzX7gPRvWVnMuWAwaqep0KB9FHHKTuPqSOdnR15BLBuJvfmvVRtVKgeDf73739WQyd5N8h5JDPa2cuOomhjmK5KpwJ7SUxmnuQINK6Dlp8GlYXj8asVv6w0JLsRebsui/YQosNCaLXuZKxfhgXq1K9uP+nLU7KesY=",
                        "sig": "uXsyK7BbREOomV9GcIProtwe6Rl6rsVcB4hgRGIjYygS6hSGi//A/L0fl+EVrSGEFndF4UyqK10K8pPl2fDZC182eGqZeDc4X/Wh5EUjFvR1TcEqjTNMj/3/oPt70bAz"
                    },
                    {
                        "key": {
                            "kty": "OKP",
                            "crv": "Bls12381G2",
                            "x": "tgtAZDN060uN5g_PuHMkUV6h1nSAlM9qX6y1WxEe5AQNX3BXbnxMozbfvcCI6ga8CnA-uqMjhd1faq_y3V_lRcuY6bw2AdlRHoIWQRF3EmEdZNfQbLF1oLJrQg7gIBhE",
                            "d": "LMiMiwVdG2qiBw-GnIxeGDoGjBeHEKXP5FX5OqKS-wU"
                        },
                        "msg": "1GwhHJGZaB84s/S1lUD6fDS0ud+kfD755wpBvYwh1aJEXsVMxveoZ92mTi14PG2ppnLcC0FcnPJHj3QCKBlnbokx5pTei1mC1tPMxHRxG0JgrfX4XR8Fk7tFErVIQVu7FnCyyuZtcSc+dijTxVvssGOKggVe0yihR6MnFbdK/ok=",
                        "sig": "iQHZfwQWbFItoEZaF1DwNuFkoU7j9NWvMbdlc/5gaL2uRXvxCrfkTK7ZefaxdvlS"
                    },
                    {
                        "key": {
                            "kty": "OKP",
                            "crv": "Bls12381G2",
                            "x": "gROJOPH9n1ylOfSXOZlw0_wN-MR44IZIESsOG51OaRaSjtoVW-BT2e5OCl9Jdy-oChtPDfTqcTdzsyCNNBKMIETTxGHhcAbsV3nvM5ZZAyDvzvFF2-q3BnElzORpg9AF",
                            "d": "PTVSoVgZWlQZGjs_xEK6EsNot44DSlgIgN9jEFrjsU8"
                        },
                        "msg": "TkDnNc0eSPLqkqqI+OgZsP2ZUS6q5nNTk0/PHuP9vYfckBXE/ZZjHW0hyNu/bySDle/htSSNph8TIb0mhdjmAEdYH6CnvwzA/LWzc1tDO8RPBPuonKWVogfn3IrW7X7vIYX27QTsNGw/Vhd6V5jM6sg0IN7l/TFU114SdLVb/kw=",
                        "sig": "svIOXfy5H0F8bSf36O5sOD0Zbn7BYQ80p3GBD6atwLZjOskYp34KPLcF4PA4d4Mr"
                    },
                    {
                        "key": {
                            "kty": "OKP",
                            "crv": "Bls12381G2",
                            "x": "keE8femPCf2ySK2T-_RapxMdhhRYDCqqwu3aCUXbASj2nzhnYroO-WUj0NNxcehaADRdHMraw-fLLwyENm1sw0P_lOOV3zWf6UHE30B8uDJD7l5fzpoXaRLjAIjfED8y",
                            "d": "PYg77h91cMKYX9g66IpiGl7lkzrhM97jjd0MPIl_EG8"
                        },
                        "msg": "ATWwyqbyWIJnZf+8ogqnfoe78BtiQafBVePVx9BMAPO+AAMnY3Fe9bh5D3wbqUPOksv84prFdn+8vXgxnu71elfdzjd9XIZKKLgB2/VmQKW8d8QgahcX+1KG/j9FniOmWshTUmnv3Tk3ssJn/iSRrV0r9vWan+NUu/2ski+rBBc=",
                        "sig": "kK9bKX7DdkBB6e2l9ima2iV9APdXFupfGaCY1YeL09I/o7FpmAYoO69zEhzoTGuN"
                    },
                    {
                        "key": {
                            "kty": "OKP",
                            "crv": "Bls12381G2",
                            "x": "te4Ca0MzlN-oRx0Yn6-RSW-k4Erg8IXvWjgIrgePOjnkQoZEZlxPHCP3awIp1X76Aj4w3HADDTXGpvyiJiT7lfUWcN3FM9YCthI7eDI5P6IW4_XBGBlRkzHB3_Fl8239",
                            "d": "aez939T2kwIwinRaAQkvhCy6COKCd2wdilmWQNAYHRs"
                        },
                        "msg": "BwCzYxHjRVMAO2ORRh3VxSqEadRJn9YAleoMOF1JoMqxYir0brCCe66WVvFHHYEZ8mqPGj+4pBpK6+JdzQM/clIL98YDGl2w5L0BpAK4GcaV87+K37uCoq9Vugj5Fx/1jKqYeeGasSLJ8jcGUDDmrSfIpkJtrJ+lPLUtzgmUwhM=",
                        "sig": "hIW/7naMNFKHq3/tn0GvczGaUP/4XGIE45HeG3f5FCyAaIen/SSxTtrwxk0ykPMM"
                    },
                    {
                        "key": {
                            "kty": "OKP",
                            "crv": "Bls12381G2",
                            "x": "sTkg0tr5zKlD6RBUZPd6lss51M68bgKOuygneAgEoS5BItuBjnbrZ-Wf4z7Uw1ZSGaTZILiz8BMsSxlUJZQlBFfRpY6SSDKwY9s82tHCrU1P2l0M6zO_wxI6ZI8zqk23",
                            "d": "ZTazAk2Zzj0y0wZx0q2lazNiTDlBsAgeUaXywUgPcNA"
                        },
                        "msg": "PhYCksp+xgq8xMIdcMXur4KQSAPJQEc3YMuW74FUj3duOnBZharx1ToEFaUS5U/vq8mWr4zZp8NCN5rqXi1WVX/XPDXmSQRgSXq29dA3Ry8AY5tiBH3i4ka65TACzdMLxT3u7zkiKlKrsosmt+uPZha+AGdg+99w/+XAcNUWZFU=",
                        "sig": "slZnay/PUX6yXQxnhCzla7NMlx7FRD4OqlXDj+mXzqFLIgffY4r3nmN4aR7WIV7o"
                    }
                ];

                it("export/import json", () => {
                    var sk = crypto.createPrivateKey({
                        key: g1_key
                    });
                    assert.deepEqual(sk.toJSON(), g1_key);

                    var sk = crypto.createPrivateKey({
                        key: g2_key
                    });
                    assert.deepEqual(sk.toJSON(), g2_key);
                });

                it("private only key", () => {
                    var sk = crypto.createPrivateKey({
                        key: {
                            "kty": "OKP",
                            "crv": "Bls12381G1",
                            "d": "TXNvJBBG3h23H5hFJcnRZmYd_j1TqpwtJOllYGU3yyw"
                        }
                    });
                    assert.deepEqual(sk.toJSON(), g1_key);

                    var sk = crypto.createPrivateKey({
                        key: {
                            "kty": "OKP",
                            "crv": "Bls12381G2",
                            "d": "PofPmtCTsMilP9gluxrSDTC7DPbKwSMEzxVCZxq_L2I"
                        }
                    });
                    assert.deepEqual(sk.toJSON(), g2_key);
                });

                it("get public key", () => {
                    var sk = crypto.createPrivateKey({
                        key: g1_key
                    });
                    assert.deepEqual(crypto.createPublicKey(sk).toJSON(), {
                        "kty": "OKP", "crv": "Bls12381G1",
                        "x": "tCgCNuUYQotPEsrljWi-lIRIPpzhqsnJV1NPnE7je6glUb-FJm9IYkuv2hbHw22i"
                    });

                    var sk = crypto.createPrivateKey({
                        key: g2_key
                    });
                    assert.deepEqual(crypto.createPublicKey(sk).toJSON(), {
                        "kty": "OKP", "crv": "Bls12381G2",
                        "x": "h_rkcTKXXzRbOPr9UxSfegCbid2U_cVNXQUaKeGF7UhwrMJFP70uMH0VQ9-3-_2zDPAAjflsdeLkOXW3-ShktLxuPy8UlXSNgKNmkfb-rrj-FRwbs13pv_WsIf-eV66-"
                    });
                });

                it("sign/verify", () => {
                    var sk = crypto.createPrivateKey({
                        key: g1_key
                    });
                    var pk = crypto.createPublicKey(sk);

                    var sig = crypto.sign('SHA256', 'abcd', sk);
                    assert.isTrue(crypto.verify('SHA256', 'abcd', pk, sig));
                    assert.isFalse(crypto.verify('SHA256', 'abcd1', pk, sig));
                });

                it("generateKey", () => {
                    var keys = crypto.generateKeyPair('Bls12381G1');

                    var sig = crypto.sign('SHA256', 'abcd', keys.privateKey);
                    assert.isTrue(crypto.verify('SHA256', 'abcd', keys.publicKey, sig));
                    assert.isFalse(crypto.verify('SHA256', 'abcd1', keys.publicKey, sig));

                    var keys = crypto.generateKeyPair('Bls12381G2');

                    var sig = crypto.sign('SHA256', 'abcd', keys.privateKey);
                    assert.isTrue(crypto.verify('SHA256', 'abcd', keys.publicKey, sig));
                    assert.isFalse(crypto.verify('SHA256', 'abcd1', keys.publicKey, sig));
                });

                it("asymmetricKeyType", () => {
                    var sk = crypto.createPrivateKey({
                        key: g1_key
                    });
                    assert.deepEqual(sk.asymmetricKeyType, "Bls12381G1");

                    var sk = crypto.createPrivateKey({
                        key: g2_key
                    });
                    assert.deepEqual(sk.asymmetricKeyType, "Bls12381G2");
                });

                it("raw round trip", () => {
                    [['Bls12381G1', 48, 96], ['Bls12381G2', 96, 48]].forEach(([name, pubLen, sigLen]) => {
                        var keys = crypto.generateKeyPair(name);

                        var priv = keys.privateKey.export({ format: 'raw', namedCurve: name });
                        var pub = keys.publicKey.export({ format: 'raw', namedCurve: name });
                        assert.equal(priv.length, 32);
                        assert.equal(pub.length, pubLen);

                        var sk = crypto.createPrivateKey({ key: priv, format: 'raw', namedCurve: name });
                        var pk = crypto.createPublicKey({ key: pub, format: 'raw', namedCurve: name });
                        assert.equal(sk.asymmetricKeyType, name);
                        assert.equal(pk.asymmetricKeyType, name);

                        var sig = crypto.sign('SHA256', 'abcd', sk);
                        assert.equal(sig.length, sigLen);
                        assert.isTrue(crypto.verify('SHA256', 'abcd', pk, sig));
                    });
                });

                it("jwk public import", () => {
                    var pk = crypto.createPublicKey({
                        key: { kty: 'OKP', crv: 'Bls12381G1', x: g1_key.x },
                        format: 'jwk'
                    });
                    assert.equal(pk.type, 'public');
                    assert.equal(pk.asymmetricKeyType, 'Bls12381G1');
                    assert.deepEqual(pk.export({ format: 'jwk' }), {
                        kty: 'OKP', crv: 'Bls12381G1', x: g1_key.x
                    });
                });

                it("rejects pem and der export", () => {
                    var keys = crypto.generateKeyPair('Bls12381G1');

                    [['pkcs8', 'pem'], ['pkcs8', 'der']].forEach(([type, format]) => {
                        assert.throws(() => keys.privateKey.export({ type, format }),
                            { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE' });
                    });
                    [['spki', 'pem'], ['spki', 'der']].forEach(([type, format]) => {
                        assert.throws(() => keys.publicKey.export({ type, format }),
                            { name: 'TypeError', code: 'ERR_INVALID_ARG_VALUE' });
                    });
                });

                it("createSign/createVerify", () => {
                    var keys = crypto.generateKeyPair('Bls12381G2');

                    var sig = crypto.createSign('SHA256').update('abcd').sign(keys.privateKey);
                    assert.isTrue(crypto.createVerify('SHA256').update('abcd').verify(keys.publicKey, sig));
                    assert.isFalse(crypto.createVerify('SHA256').update('abcd1').verify(keys.publicKey, sig));

                    // Chunked updates must reach the same digest as one call.
                    var chunked = crypto.createSign('SHA256');
                    chunked.update('ab');
                    chunked.update('cd');
                    assert.deepEqual(chunked.sign(keys.privateKey), sig);
                });

                it("signs with any digest", () => {
                    var keys = crypto.generateKeyPair('Bls12381G1');

                    ['SHA1', 'SHA384', 'SHA512'].forEach((md) => {
                        var sig = crypto.sign(md, 'abcd', keys.privateKey);
                        assert.isTrue(crypto.verify(md, 'abcd', keys.publicKey, sig));
                        assert.isFalse(crypto.verify(md, 'abcd1', keys.publicKey, sig));
                    });
                });

                it("duplicates a provider key", () => {
                    var keys = crypto.generateKeyPair('Bls12381G1');

                    var sk = crypto.createPrivateKey({ key: keys.privateKey });
                    assert.equal(sk.type, 'private');
                    assert.equal(sk.asymmetricKeyType, 'Bls12381G1');

                    var pub = crypto.createPublicKey({ key: keys.publicKey });
                    assert.equal(pub.type, 'public');

                    var sig = crypto.sign('SHA256', 'abcd', sk);
                    assert.isTrue(crypto.verify('SHA256', 'abcd', pub, sig));

                    assert.isTrue(keys.privateKey.equals(sk));
                    assert.isTrue(keys.publicKey.equals(pub));
                    assert.isFalse(keys.privateKey.equals(crypto.generateKeyPair('Bls12381G1').privateKey));
                });

                it("rejects signatures from another group", () => {
                    var g1 = crypto.generateKeyPair('Bls12381G1');
                    var g2 = crypto.generateKeyPair('Bls12381G2');

                    var sig = crypto.sign('SHA256', 'abcd', g2.privateKey);
                    assert.isFalse(crypto.verify('SHA256', 'abcd', g1.publicKey, sig));
                    assert.isFalse(crypto.verify('SHA256', 'abcd', g1.publicKey, Buffer.alloc(96)));
                });

                it("test suite", () => {
                    data.forEach(c => {
                        var sk = crypto.createPrivateKey({
                            key: c.key
                        });

                        var pk = crypto.createPublicKey(sk);

                        var data = Buffer.from(c.msg, 'base64');

                        var sig = crypto.sign('SHA256', data, sk);
                        assert.equal(sig.toString('base64'), c.sig);
                        assert.isTrue(crypto.verify('SHA256', data, pk, sig));
                        data[0] = (data[0] + 1) & 0xff;
                        assert.isFalse(crypto.verify('SHA256', data, pk, sig));
                    });
                });
            });

        if (isFibjs)
            describe('sm2', () => {
                it("generate/sign/verify with sm3", () => {
                    var keys = crypto.generateKeyPair('sm2');

                    assert.equal(keys.privateKey.asymmetricKeyType, 'sm2');
                    assert.equal(keys.publicKey.asymmetricKeyType, 'sm2');

                    var sig = crypto.sign('sm3', 'abcd', keys.privateKey);
                    assert.isTrue(crypto.verify('sm3', 'abcd', keys.publicKey, sig));
                    assert.isFalse(crypto.verify('sm3', 'abcd1', keys.publicKey, sig));

                    // OpenSSL 4.x produces standard DER ECDSA-style SM2
                    // signatures, not the old raw r||s dialect.
                    assert.equal(sig[0], 0x30);
                    assert.equal(sig[1], sig.length - 2);
                });

                it("jwk round trip", () => {
                    var keys = crypto.generateKeyPair('sm2');
                    var jwk = keys.privateKey.export({ format: 'jwk' });

                    assert.equal(jwk.kty, 'EC');
                    assert.equal(jwk.crv, 'SM2');
                    assert.equal(typeof jwk.x, 'string');
                    assert.equal(typeof jwk.y, 'string');
                    assert.equal(typeof jwk.d, 'string');

                    var sk = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
                    var pk = crypto.createPublicKey({ key: jwk, format: 'jwk' });
                    var sig = crypto.sign('sm3', 'abcd', sk);
                    assert.isTrue(crypto.verify('sm3', 'abcd', pk, sig));
                });

                it("pem and raw round trip", () => {
                    var keys = crypto.generateKeyPair('sm2');

                    var sk = crypto.createPrivateKey(
                        keys.privateKey.export({ type: 'pkcs8', format: 'pem' }));
                    var pk = crypto.createPublicKey(
                        keys.publicKey.export({ type: 'spki', format: 'pem' }));
                    var sig = crypto.sign('sm3', 'abcd', sk);
                    assert.isTrue(crypto.verify('sm3', 'abcd', pk, sig));

                    var raw_priv = keys.privateKey.export({
                        format: 'raw', namedCurve: 'SM2'
                    });
                    var raw_pub = keys.publicKey.export({
                        format: 'raw', namedCurve: 'SM2'
                    });
                    assert.equal(raw_priv.length, 32);
                    assert.equal(raw_pub.length, 65);

                    var sk = crypto.createPrivateKey({
                        key: raw_priv, format: 'raw', namedCurve: 'SM2'
                    });
                    var pk = crypto.createPublicKey({
                        key: raw_pub, format: 'raw', namedCurve: 'SM2'
                    });
                    var sig = crypto.sign('sm3', 'abcd', sk);
                    assert.isTrue(crypto.verify('sm3', 'abcd', pk, sig));
                });

                it("certificate request and signing", () => {
                    var keys = crypto.generateKeyPair('sm2');
                    var csr = crypto.createCertificateRequest({
                        key: keys.privateKey,
                        subject: { CN: 'sm2.example' }
                    });
                    assert.equal(csr.subject, 'CN=sm2.example');

                    var crt = signCertificate(csr, {
                        key: keys.privateKey,
                        validFrom: new Date(new Date() - 1000),
                        issuer: { CN: 'sm2.example' }
                    });
                    assert.equal(crt.subject, 'CN=sm2.example');
                    assert.equal(crt.publicKey.asymmetricKeyType, 'sm2');
                    assert.isTrue(crt.verify(crt.publicKey));
                });

                it("provider key from pem", () => {
                    var sk = crypto.createPrivateKey(sm2_pem);
                    assert.equal(sk.asymmetricKeyType, 'sm2');
                    assert.deepEqual(sk.asymmetricKeyDetails, { namedCurve: 'sm2' });

                    var pk = crypto.createPublicKey(sk);
                    assert.equal(pk.export({ type: 'spki', format: 'pem' }), pub_sm2_pem);

                    // The key has no legacy EC_KEY behind it, so sec1 cannot be produced.
                    assert.throws(() => sk.export({ type: 'sec1', format: 'pem' }),
                        { code: 'ERR_OSSL_UNSUPPORTED' });

                    assert.equal(sk.export({ format: 'raw', namedCurve: 'SM2' }).length, 32);
                    assert.equal(pk.export({ format: 'raw', namedCurve: 'SM2' }).length, 65);

                    var jwk = sk.export({ format: 'jwk' });
                    assert.equal(jwk.kty, 'EC');
                    assert.equal(jwk.crv, 'SM2');

                    var fromJwk = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
                    var sig = crypto.sign('sm3', 'abcd', fromJwk);
                    assert.isTrue(crypto.verify('sm3', 'abcd', pk, sig));

                    assert.isTrue(sk.equals(crypto.createPrivateKey(sm2_pem)));
                    assert.isFalse(sk.equals(crypto.generateKeyPair('sm2').privateKey));
                });

                it("sec1 and duplicated keys", () => {
                    var keys = crypto.generateKeyPair('sm2');

                    // Generated keys keep the legacy EC_KEY, so sec1 works.
                    var sec1 = keys.privateKey.export({ type: 'sec1', format: 'pem' });
                    var sk = crypto.createPrivateKey({ key: sec1, format: 'pem', type: 'sec1' });
                    assert.equal(sk.asymmetricKeyType, 'sm2');
                    assert.isTrue(crypto.verify('sm3', 'abcd', keys.publicKey,
                        crypto.sign('sm3', 'abcd', sk)));

                    var copy = crypto.createPrivateKey({ key: keys.privateKey });
                    assert.equal(copy.type, 'private');
                    assert.equal(copy.asymmetricKeyType, 'sm2');
                    assert.isTrue(crypto.verify('sm3', 'abcd', keys.publicKey,
                        crypto.sign('sm3', 'abcd', copy)));
                });

                it("createSign/createVerify", () => {
                    var keys = crypto.generateKeyPair('sm2');

                    var sig = crypto.createSign('sm3').update('abcd').sign(keys.privateKey);
                    assert.isTrue(crypto.createVerify('sm3').update('abcd').verify(keys.publicKey, sig));
                    assert.isFalse(crypto.createVerify('sm3').update('abcd1').verify(keys.publicKey, sig));
                });

                it("diffieHellman agreement", () => {
                    var a = crypto.generateKeyPair('sm2');
                    var b = crypto.generateKeyPair('sm2');

                    var s1 = crypto.diffieHellman({ privateKey: a.privateKey, publicKey: b.publicKey });
                    var s2 = crypto.diffieHellman({ privateKey: b.privateKey, publicKey: a.publicKey });

                    assert.equal(s1.length, 32);
                    assert.isTrue(s1.equals(s2));
                });

                it("ieee-p1363 signatures", () => {
                    var pemKey = crypto.createPrivateKey(sm2_pem);

                    [crypto.generateKeyPair('sm2'),
                    { privateKey: pemKey, publicKey: crypto.createPublicKey(pemKey) }].forEach((keys) => {
                        var sig = crypto.sign('sm3', 'abcd', {
                            key: keys.privateKey,
                            dsaEncoding: 'ieee-p1363'
                        });
                        assert.equal(sig.length, 64);

                        assert.isTrue(crypto.verify('sm3', 'abcd', {
                            key: keys.publicKey,
                            dsaEncoding: 'ieee-p1363'
                        }, sig));
                        assert.isFalse(crypto.verify('sm3', 'abcd1', {
                            key: keys.publicKey,
                            dsaEncoding: 'ieee-p1363'
                        }, sig));
                    });
                });

                it("rejects a non-sm3 digest", () => {
                    var keys = crypto.generateKeyPair('sm2');
                    assert.throws(() => crypto.sign('sha256', 'abcd', keys.privateKey),
                        { code: 'ERR_OSSL_INVALID_DIGEST' });
                });
            });

            it('does not leak OpenSSL errors from a failed verify', () => {
                const keyPair = crypto.generateKeyPair('Bls12381G1');

                // A provider signature failure queues an OpenSSL error, but
                // verify() itself must only report false.
                assert.strictEqual(crypto.verify('SHA256', 'abc',
                    keyPair.publicKey, Buffer.alloc(96)), false);

                const key = crypto.scryptSync('secret', 'salt', 32);
                const decipher = crypto.createDecipheriv('aes-256-cbc', key,
                    Buffer.alloc(16, 0));

                // The next failure must report its own reason instead of the
                // stale verify error still sitting on the queue.
                assert.throws(() => decipher.final(),
                    { code: 'ERR_OSSL_WRONG_FINAL_BLOCK_LENGTH' });
            });
    });

});
