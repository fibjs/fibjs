// KeyObject: secret/public/private keys and asymmetric key generation.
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

describe('crypto', () => {
    describe('KeyObject', () => {
        describe('createSecretKey', () => {
            it('normal', () => {
                const keybuf = crypto.randomBytes(32);
                const key = crypto.createSecretKey(keybuf);

                assert.strictEqual(key.type, 'secret');
                // the purpose is to check the object type
                assert.ok(key instanceof crypto.KeyObject);
                assert.strictEqual(key.symmetricKeySize, 32);
                assert.strictEqual(key.asymmetricKeyType, undefined);
                assert.strictEqual(key.asymmetricKeyDetails, undefined);

                const exportedKey = key.export();
                assert.ok(keybuf.equals(exportedKey));
            });

            it('encoding', () => {
                const buffer = Buffer.from('Hello World');
                const key1 = crypto.createSecretKey(buffer);
                const key2 = crypto.createSecretKey('Hello World');

                assert.ok(key1.export().equals(key2.export()));
            });

            it('export', () => {
                const buffer = Buffer.from('Hello World');
                const keyObject = crypto.createSecretKey(buffer);
                assert.deepEqual(keyObject.export(), buffer);
                assert.deepEqual(keyObject.export({}), buffer);
                assert.deepEqual(keyObject.export({ format: 'buffer' }), buffer);
                assert.deepEqual(keyObject.export({ format: undefined }), buffer);
            });

            it('export jwk', () => {
                const buffer = Buffer.from('Hello World');
                const keyObject = crypto.createSecretKey(buffer);
                assert.deepEqual(
                    keyObject.export({ format: 'jwk' }),
                    { kty: 'oct', k: 'SGVsbG8gV29ybGQ' }
                );
            });

            it('equals', () => {
                const first = Buffer.from('Hello');
                const second = Buffer.from('World');

                const keyObject = crypto.createSecretKey(first);
                assert.ok(crypto.createSecretKey(first).equals(crypto.createSecretKey(first)));
                assert.ok(!crypto.createSecretKey(first).equals(crypto.createSecretKey(second)));

                assert.throws(() => keyObject.equals(0), { name: 'TypeError', number: 20005 });

                assert.ok(keyObject.equals(keyObject));
            });

            it('equals with empty key', () => {
                const first = crypto.createSecretKey(Buffer.alloc(0));
                const second = crypto.createSecretKey(new ArrayBuffer(0));
                const third = crypto.createSecretKey(Buffer.alloc(1));
                assert.ok(first.equals(first));
                assert.ok(first.equals(second));
                assert.ok(!first.equals(third));
                assert.ok(!third.equals(first));
            });
        });


        describe('createPublicKey/createPrivateKey', () => {
            it('instanceof', () => {
                const publicKey = crypto.createPublicKey(publicPem);
                const privateKey = crypto.createPrivateKey(privatePem);

                assert.ok(publicKey instanceof crypto.KeyObject);
                assert.ok(privateKey instanceof crypto.KeyObject);
            });

            it('check arguments', () => {
                const publicKey = crypto.createPublicKey(publicPem);
                // fibjs allows createPublicKey(publicKey), Node.js expects private key
                if (isFibjs) {
                    const publicKey1 = crypto.createPublicKey(publicKey);
                }

                assert.throws(() => crypto.createPrivateKey(crypto.createPublicKey(privatePem)), { name: 'TypeError', number: 20005 });

                const privateKey = crypto.createPrivateKey(privatePem);
                assert.throws(() => crypto.createPrivateKey(privateKey), { name: 'TypeError', number: 20005 });

                for (const key of ['', 'foo', null, undefined, true, Boolean]) {
                    assert.throws(() => createPublicKey({ key, format: 'jwk' }), { name: 'ReferenceError' });
                    assert.throws(() => createPrivateKey({ key, format: 'jwk' }), { name: 'ReferenceError' });
                }

                assert.throws(() => {
                    createPrivateKey({ key: '' });
                }, { name: 'ReferenceError' });

                assert.throws(() => {
                    createPrivateKey({ key: Buffer.alloc(0), format: 'der', type: 'spki' });
                }, { name: 'ReferenceError' });

                assert.throws(() => {
                    const key = createPublicKey(publicPem).export({
                        format: 'der',
                        type: 'pkcs1'
                    });
                    createPrivateKey({ key, format: 'der', type: 'pkcs1' });
                }, { name: 'ReferenceError' });
            });

            it('create with pem', () => {
                const publicKey = crypto.createPublicKey(publicPem);
                assert.equal(publicKey.type, 'public');
                assert.ok(publicKey instanceof crypto.KeyObject);
                assert.equal(publicKey.asymmetricKeyType, 'rsa');
                assert.equal(publicKey.symmetricKeySize, undefined);

                const privateKey = crypto.createPrivateKey(privatePem);
                assert.equal(privateKey.type, 'private');
                assert.ok(privateKey instanceof crypto.KeyObject);
                assert.equal(privateKey.asymmetricKeyType, 'rsa');
                assert.equal(privateKey.symmetricKeySize, undefined);
            });

            it('create public key from private key', () => {
                const privateKey = crypto.createPrivateKey(privatePem);
                const derivedPublicKey = crypto.createPublicKey(privateKey);
                assert.equal(derivedPublicKey.type, 'public');
                assert.ok(derivedPublicKey instanceof crypto.KeyObject);
                assert.equal(derivedPublicKey.asymmetricKeyType, 'rsa');
                assert.equal(derivedPublicKey.symmetricKeySize, undefined);
            });

            it('create with jwk', () => {
                const publicKeyFromJwk = crypto.createPublicKey({ key: publicJwk, format: 'jwk' });
                assert.equal(publicKeyFromJwk.type, 'public');
                assert.ok(publicKeyFromJwk instanceof crypto.KeyObject);
                assert.equal(publicKeyFromJwk.asymmetricKeyType, 'rsa');
                assert.equal(publicKeyFromJwk.symmetricKeySize, undefined);

                const privateKeyFromJwk = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
                assert.equal(privateKeyFromJwk.type, 'private');
                assert.ok(privateKeyFromJwk instanceof crypto.KeyObject);
                assert.equal(privateKeyFromJwk.asymmetricKeyType, 'rsa');
                assert.equal(privateKeyFromJwk.symmetricKeySize, undefined);
            });

            it('export', () => {
                const publicKey = crypto.createPublicKey(publicPem);
                const privateKey = crypto.createPrivateKey(privatePem);
                const publicKeyFromJwk = crypto.createPublicKey({ key: publicJwk, format: 'jwk' });
                const privateKeyFromJwk = crypto.createPrivateKey({ key: jwk, format: 'jwk' });

                for (const keyObject of [publicKey, publicKeyFromJwk]) {
                    assert.deepEqual(
                        keyObject.export({ format: 'jwk' }),
                        { kty: 'RSA', n: jwk.n, e: jwk.e }
                    );
                }

                for (const keyObject of [privateKey, privateKeyFromJwk]) {
                    assert.deepEqual(
                        keyObject.export({ format: 'jwk' }),
                        jwk
                    );
                }

                assert.throws(() => {
                    privateKey.export({ format: 'jwk', passphrase: 'secret' });
                }, { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });

                const publicDER = publicKey.export({
                    format: 'der',
                    type: 'pkcs1'
                });

                const privateDER = privateKey.export({
                    format: 'der',
                    type: 'pkcs1'
                });

                assert(Buffer.isBuffer(publicDER));
                assert(Buffer.isBuffer(privateDER));

                // fibjs allows export() without options, Node.js requires options
                if (isFibjs) {
                    assert.equal(publicKey.export(), publicKey.export({
                        format: 'pem',
                        type: 'spki'
                    }));

                    assert.equal(privateKey.export(), privateKey.export({
                        format: 'pem',
                        type: 'pkcs8'
                    }));
                } else {
                    assert.equal(publicKey.export({ format: 'pem', type: 'spki' }), publicKey.export({
                        format: 'pem',
                        type: 'spki'
                    }));

                    assert.equal(privateKey.export({ format: 'pem', type: 'pkcs8' }), privateKey.export({
                        format: 'pem',
                        type: 'pkcs8'
                    }));
                }

                // toJSON() is fibjs-specific
                if (isFibjs) {
                    assert.deepEqual(privateKey.toJSON(), {
                        "kty": "RSA",
                        "e": "AQAB",
                        "n": "t9xYiIonscC3vz_A2ceR7KhZZlDu_5bye53nCVTcKnWd2seY6UAdKersX6njr83Dd5OVe1BW_wJvp5EjWTAGYbFswlNmeD44edEGM939B6Lq-_8iBkrTi8mGN4YCytivE24YI0D4XZMPfkLSpab2y_Hy4DjQKBq1ThZ0UBnK-9IhX37Ju_ZoGYSlTIGIhzyaiYBh7wrZBoPczIEu6et_kN2VnnbRUtkYTF97ggcv5h-hDpUQjQW0ZgOMcTc8n-RkGpIt0_iM_bTjI3Tz_gsFdi6hHcpZgbopPL630296iByyigQCPJVzdusFrQN5DeC-zT_nGypQkZanLb4ZspSx9Q",
                        "d": "ktnq2LvIMqBj4txP82IEOorIRQGVsw1khbm8A-cEpuEkgM71Yi_0WzupKktucUeevQ5i0Yh8w9e1SJiTLDRAlJz66kdky9uejiWWl6zR4dyNZVMFYRM43ijLC-P8rPne9Fz16IqHFW5VbJqA1xCBhKmuPMsD71RNxZ4Hrsa7Kt_xglQTYsLbdGIwDmcZihId9VGXRzvmCPsDRf2fCkAj7HDeRxpUdEiEDpajADc-PWikra3r3b40tVHKWm8wxJLivOIN7GiYXKQIW6RhZgH-Rk45JIRNKxNagxdeXUqqyhnwhbTo1Hite0iBDexN9tgoZk0XmdYWBn6ElXHRZ7VCDQ",
                        "p": "8UovlB4nrBm7xH-u7XXBMbqxADQm5vaEZxw9eluc-tP7cIAI4sglMIvL_FMpbd2pEeP_BkR76NTDzzDuPAZvUGRavgEjy0O9j2NAs_WPK4tZF-vFdunhnSh4EHAF4Ij9kbsUi90NOpbGfVqPdOaHqzgHKoR23Cuusk9wFQ2XTV8",
                        "q": "wxHdEYT9xrpfrHPqSBQPpO0dWGKJEkrWOb-76rSfuL8wGR4OBNmQdhLuU9zTIh22pog-XPnLPAecC-4yu_wtJ2SPCKiKDbJBre0CKPyRfGqzvA3njXwMxXazU4kGs-2Fg-xu_iKbaIjxXrclBLhkxhBtySrwAFhxxOk6fFcPLSs",
                        "dp": "qS_Mdr5CMRGGMH0bKhPUWEtAixUGZhJaunX5wY71Xoc_Gh4cnO-b7BNJ_-5L8WZog0vr6PgiLhrqBaCYm2wjpyoG2o2wDHm-NAlzN_wp3G2EFhrSxdOux-S1c0kpRcyoiAO2n29rNDa-jOzwBBcU8ACEPdLOCQl0IEFFJO33tl8",
                        "dq": "WAziKpxLKL7LnL4dzDcx8JIPIuwnTxh0plCDdCffyLaT8WJ9lXbXHFTjOvt8WfPrlDP_Ylxmfkw5BbGZOP1VLGjZn2DkH9aMiwNmbDXFPdG0G3hzQovx_9fajiRV4DWghLHeT9wzJfZabRRiI0VQR472300AVEeX4vgbrDBn600",
                        "qi": "k7czBCT9rHn_PNwCa17hlTy88C4vXkwbz83Oa-aX5L4e5gw5lhcR2ZuZHLb2r6oMt9rlD7EIDItSs-u21LOXWPTAlazdnpYUyw_CzogM_PN-qNwMRXn5uXFFhmlP2mVg2EdELTahXch8kWqHaCSX53yvqCtRKu_j76V31TfQZGM"
                    });
                }
            });

            if (isFibjs)
                it('sec1 round trip', () => {
                    [[crypto.generateKeyPair('ec', { namedCurve: 'prime256v1' }), 'ec'],
                    [crypto.generateKeyPair('sm2'), 'sm2']].forEach(([keys, type]) => {
                        const jwk = keys.privateKey.export({ format: 'jwk' });
                        const exports = [
                            { key: keys.privateKey.export({ type: 'sec1', format: 'pem' }), format: 'pem', type: 'sec1' },
                            { key: keys.privateKey.export({ type: 'sec1', format: 'der' }), format: 'der', type: 'sec1' }
                        ];

                        exports.forEach((options) => {
                            const keyObject = crypto.createPrivateKey(options);
                            assert.equal(keyObject.asymmetricKeyType, type);
                            assert.deepEqual(keyObject.export({ format: 'jwk' }), jwk);
                        });
                    });
                });

            describe('suite', () => {
                it('ed', () => {
                    [
                        {
                            private: readKey('ed25519_private.pem', 'ascii'),
                            public: readKey('ed25519_public.pem', 'ascii'),
                            keyType: 'ed25519',
                            jwk: {
                                crv: 'Ed25519',
                                x: 'K1wIouqnuiA04b3WrMa-xKIKIpfHetNZRv3h9fBf768',
                                d: 'wVK6M3SMhQh3NK-7GRrSV-BVWQx1FO5pW8hhQeu_NdA',
                                kty: 'OKP'
                            }
                        },
                        {
                            private: readKey('ed448_private.pem', 'ascii'),
                            public: readKey('ed448_public.pem', 'ascii'),
                            keyType: 'ed448',
                            jwk: {
                                crv: 'Ed448',
                                x: 'oX_ee5-jlcU53-BbGRsGIzly0V-SZtJ_oGXY0udf84q2hTW2RdstLktvwpkVJOoNb7o' +
                                    'Dgc2V5ZUA',
                                d: '060Ke71sN0GpIc01nnGgMDkp0sFNQ09woVo4AM1ffax1-mjnakK0-p-S7-Xf859QewX' +
                                    'jcR9mxppY',
                                kty: 'OKP'
                            }
                        },
                        {
                            private: readKey('x25519_private.pem', 'ascii'),
                            public: readKey('x25519_public.pem', 'ascii'),
                            keyType: 'x25519',
                            jwk: {
                                crv: 'X25519',
                                x: 'aSb8Q-RndwfNnPeOYGYPDUN3uhAPnMLzXyfi-mqfhig',
                                d: 'mL_IWm55RrALUGRfJYzw40gEYWMvtRkesP9mj8o8Omc',
                                kty: 'OKP'
                            }
                        },
                        {
                            private: readKey('x448_private.pem', 'ascii'),
                            public: readKey('x448_public.pem', 'ascii'),
                            keyType: 'x448',
                            jwk: {
                                crv: 'X448',
                                x: 'ioHSHVpTs6hMvghosEJDIR7ceFiE3-Xccxati64oOVJ7NWjfozE7ae31PXIUFq6cVYg' +
                                    'vSKsDFPA',
                                d: 'tMNtrO_q8dlY6Y4NDeSTxNQ5CACkHiPvmukidPnNIuX_EkcryLEXt_7i6j6YZMKsrWy' +
                                    'S0jlSYJk',
                                kty: 'OKP'
                            }
                        },
                    ].forEach((info) => {
                        const keyType = info.keyType;

                        {
                            const key = crypto.createPrivateKey(info.private);
                            assert.equal(key.type, 'private');
                            assert.equal(key.asymmetricKeyType, keyType);
                            assert.equal(key.symmetricKeySize, undefined);
                            assert.equal(
                                key.export({ type: 'pkcs8', format: 'pem' }), info.private);
                            assert.deepEqual(
                                key.export({ format: 'jwk' }), info.jwk);

                            // toJSON() is fibjs-specific
                            if (isFibjs) {
                                assert.deepEqual(key.toJSON(), info.jwk);
                            }
                        }

                        {
                            const key = crypto.createPrivateKey({ key: info.jwk, format: 'jwk' });
                            assert.equal(key.type, 'private');
                            assert.equal(key.asymmetricKeyType, keyType);
                            assert.equal(key.symmetricKeySize, undefined);
                            assert.equal(
                                key.export({ type: 'pkcs8', format: 'pem' }), info.private);
                            assert.deepEqual(
                                key.export({ format: 'jwk' }), info.jwk);

                            // raw format is fibjs-specific
                            if (isFibjs) {
                                assert.equal(key.export({ format: 'raw' }).toString("base64url"), info.jwk.d);
                            }
                        }

                        {
                            for (const input of [
                                info.private, info.public, { key: info.jwk, format: 'jwk' }]) {
                                const key = crypto.createPublicKey(input);
                                assert.equal(key.type, 'public');
                                assert.equal(key.asymmetricKeyType, keyType);
                                assert.equal(key.symmetricKeySize, undefined);
                                assert.equal(
                                    key.export({ type: 'spki', format: 'pem' }), info.public);
                                const jwk = { ...info.jwk };
                                delete jwk.d;
                                assert.deepEqual(
                                    key.export({ format: 'jwk' }), jwk);

                                // raw format is fibjs-specific
                                if (isFibjs) {
                                    assert.equal(key.export({ format: 'raw' }).toString("base64url"), info.jwk.x);
                                }
                            }
                        }
                    });
                });

                it('toX25519', { skip: !isFibjs }, () => {
                    var ed_jwk = {
                        "kty": "OKP",
                        "crv": "Ed25519",
                        "x": "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo",
                        "d": "nWGxne_9WmC6hEr0kuwsxERJxWl7MmkZcDusAxyuf2A"
                    };

                    var x_jwk = {
                        "kty": "OKP",
                        "crv": "X25519",
                        "x": "2F4H7CKwrYgVN8L0TWYtGhQ8-DDFespDBdhcepD2ti4",
                        "d": "MHyDhk8oM8tCei7xwAoBPP3_J2jZgMCjpSDwBpBN6U8"
                    };

                    var x_jwk_pub = {
                        "kty": "OKP",
                        "crv": "X25519",
                        "x": "2F4H7CKwrYgVN8L0TWYtGhQ8-DDFespDBdhcepD2ti4"
                    };

                    var ed_key = crypto.createPrivateKey({ key: ed_jwk, format: 'jwk' });

                    var x_key = crypto.createPrivateKey({ key: ed_jwk, format: 'jwk', toX25519: true });
                    assert.deepEqual(x_key.export({ format: 'jwk' }), x_jwk);
                    if (isFibjs) assert.deepEqual(x_key.toJSON(), x_jwk);

                    var x_key = crypto.createPrivateKey({ key: ed_key, toX25519: true });
                    assert.deepEqual(x_key.export({ format: 'jwk' }), x_jwk);

                    var ed_key = crypto.createPublicKey({ key: ed_jwk, format: 'jwk' });

                    var x_key = crypto.createPublicKey({ key: ed_jwk, format: 'jwk', toX25519: true });
                    assert.deepEqual(x_key.export({ format: 'jwk' }), x_jwk_pub);

                    var x_key = crypto.createPublicKey({ key: ed_key, toX25519: true });
                    assert.deepEqual(x_key.export({ format: 'jwk' }), x_jwk_pub);

                });

                it('ec', () => {
                    [
                        {
                            private: readKey('ec_p256_private.pem', 'ascii'),
                            public: readKey('ec_p256_public.pem', 'ascii'),
                            keyType: 'ec',
                            namedCurve: 'prime256v1',
                            jwk: {
                                crv: 'P-256',
                                d: 'DxBsPQPIgMuMyQbxzbb9toew6Ev6e9O6ZhpxLNgmAEo',
                                kty: 'EC',
                                x: 'X0mMYR_uleZSIPjNztIkAS3_ud5LhNpbiIFp6fNf2Gs',
                                y: 'UbJuPy2Xi0lW7UYTBxPK3yGgDu9EAKYIecjkHX5s2lI'
                            },
                            uncompressed: "045f498c611fee95e65220f8cdced224012dffb9de4b84da5b888169e9f35fd86b51b26e3f2d978b4956ed46130713cadf21a00eef4400a60879c8e41d7e6cda52",
                            compressed: "025f498c611fee95e65220f8cdced224012dffb9de4b84da5b888169e9f35fd86b",
                            hybrid: "065f498c611fee95e65220f8cdced224012dffb9de4b84da5b888169e9f35fd86b51b26e3f2d978b4956ed46130713cadf21a00eef4400a60879c8e41d7e6cda52"
                        },
                        {
                            private: readKey('ec_secp256k1_private.pem', 'ascii'),
                            public: readKey('ec_secp256k1_public.pem', 'ascii'),
                            keyType: 'ec',
                            namedCurve: 'secp256k1',
                            jwk: {
                                crv: 'secp256k1',
                                d: 'c34ocwTwpFa9NZZh3l88qXyrkoYSxvC0FEsU5v1v4IM',
                                kty: 'EC',
                                x: 'cOzhFSpWxhalCbWNdP2H_yUkdC81C9T2deDpfxK7owA',
                                y: '-A3DAZTk9IPppN-f03JydgHaFvL1fAHaoXf4SX4NXyo'
                            },
                            uncompressed: "0470ece1152a56c616a509b58d74fd87ff2524742f350bd4f675e0e97f12bba300f80dc30194e4f483e9a4df9fd372727601da16f2f57c01daa177f8497e0d5f2a",
                            compressed: "0270ece1152a56c616a509b58d74fd87ff2524742f350bd4f675e0e97f12bba300",
                            hybrid: "0670ece1152a56c616a509b58d74fd87ff2524742f350bd4f675e0e97f12bba300f80dc30194e4f483e9a4df9fd372727601da16f2f57c01daa177f8497e0d5f2a"
                        },
                        {
                            private: readKey('ec_p384_private.pem', 'ascii'),
                            public: readKey('ec_p384_public.pem', 'ascii'),
                            keyType: 'ec',
                            namedCurve: 'secp384r1',
                            jwk: {
                                crv: 'P-384',
                                d: 'dwfuHuAtTlMRn7ZBCBm_0grpc1D_4hPeNAgevgelljuC0--k_LDFosDgBlLLmZsi',
                                kty: 'EC',
                                x: 'hON3nzGJgv-08fdHpQxgRJFZzlK-GZDGa5f3KnvM31cvvjJmsj4UeOgIdy3rDAjV',
                                y: 'fidHhtecNCGCfLqmrLjDena1NSzWzWH1u_oUdMKGo5XSabxzD7-8JZxjpc8sR9cl'
                            },
                            uncompressed: "0484e3779f318982ffb4f1f747a50c60449159ce52be1990c66b97f72a7bccdf572fbe3266b23e1478e808772deb0c08d57e274786d79c3421827cbaa6acb8c37a76b5352cd6cd61f5bbfa1474c286a395d269bc730fbfbc259c63a5cf2c47d725",
                            compressed: "0384e3779f318982ffb4f1f747a50c60449159ce52be1990c66b97f72a7bccdf572fbe3266b23e1478e808772deb0c08d5",
                            hybrid: "0784e3779f318982ffb4f1f747a50c60449159ce52be1990c66b97f72a7bccdf572fbe3266b23e1478e808772deb0c08d57e274786d79c3421827cbaa6acb8c37a76b5352cd6cd61f5bbfa1474c286a395d269bc730fbfbc259c63a5cf2c47d725"
                        },
                        {
                            private: readKey('ec_p521_private.pem', 'ascii'),
                            public: readKey('ec_p521_public.pem', 'ascii'),
                            keyType: 'ec',
                            namedCurve: 'secp521r1',
                            jwk: {
                                crv: 'P-521',
                                d: 'ABIIbmn3Gm_Y11uIDkC3g2ijpRxIrJEBY4i_JJYo5OougzTl3BX2ifRluPJMaaHcNer' +
                                    'bQH_WdVkLLX86ShlHrRyJ',
                                kty: 'EC',
                                x: 'AaLFgjwZtznM3N7qsfb86awVXe6c6djUYOob1FN-kllekv0KEXV0bwcDjPGQz5f6MxL' +
                                    'CbhMeHRavUS6P10rsTtBn',
                                y: 'Ad3flexBeAfXceNzRBH128kFbOWD6W41NjwKRqqIF26vmgW_8COldGKZjFkOSEASxPB' +
                                    'cvA2iFJRUyQ3whC00j0Np'
                            },
                            uncompressed: "0401a2c5823c19b739ccdcdeeab1f6fce9ac155dee9ce9d8d460ea1bd4537e92595e92fd0a1175746f07038cf190cf97fa3312c26e131e1d16af512e8fd74aec4ed06701dddf95ec417807d771e3734411f5dbc9056ce583e96e35363c0a46aa88176eaf9a05bff023a57462998c590e484012c4f05cbc0da2149454c90df0842d348f4369",
                            compressed: "0301a2c5823c19b739ccdcdeeab1f6fce9ac155dee9ce9d8d460ea1bd4537e92595e92fd0a1175746f07038cf190cf97fa3312c26e131e1d16af512e8fd74aec4ed067",
                            hybrid: "0701a2c5823c19b739ccdcdeeab1f6fce9ac155dee9ce9d8d460ea1bd4537e92595e92fd0a1175746f07038cf190cf97fa3312c26e131e1d16af512e8fd74aec4ed06701dddf95ec417807d771e3734411f5dbc9056ce583e96e35363c0a46aa88176eaf9a05bff023a57462998c590e484012c4f05cbc0da2149454c90df0842d348f4369"
                        },
                    ].forEach((info) => {
                        const { keyType, namedCurve } = info;

                        {
                            const key = crypto.createPrivateKey(info.private);
                            assert.equal(key.type, 'private');
                            assert.equal(key.asymmetricKeyType, keyType);
                            assert.deepEqual(key.asymmetricKeyDetails, { namedCurve });
                            assert.equal(key.symmetricKeySize, undefined);
                            assert.equal(
                                key.export({ type: 'pkcs8', format: 'pem' }), info.private);
                            assert.deepEqual(key.export({ format: 'jwk' }), info.jwk);
                            // toJSON() is fibjs-specific
                            if (isFibjs) {
                                assert.deepEqual(key.toJSON(), info.jwk);
                            }
                        }

                        {
                            const key = crypto.createPrivateKey({ key: info.jwk, format: 'jwk' });
                            assert.equal(key.type, 'private');
                            assert.equal(key.asymmetricKeyType, keyType);
                            assert.deepEqual(key.asymmetricKeyDetails, { namedCurve });
                            assert.equal(key.symmetricKeySize, undefined);
                            assert.equal(
                                key.export({ type: 'pkcs8', format: 'pem' }), info.private);
                            assert.deepEqual(
                                key.export({ format: 'jwk' }), info.jwk);

                            if (isFibjs) {
                                assert.equal(key.export({ format: 'raw' }).toString("base64url"), info.jwk.d);
                            }
                        }

                        {
                            for (const input of [
                                info.private, info.public, { key: info.jwk, format: 'jwk' }]) {
                                const key = crypto.createPublicKey(input);
                                assert.equal(key.type, 'public');
                                assert.equal(key.asymmetricKeyType, keyType);
                                assert.deepEqual(key.asymmetricKeyDetails, { namedCurve });
                                assert.equal(key.symmetricKeySize, undefined);
                                assert.equal(
                                    key.export({ type: 'spki', format: 'pem' }), info.public);
                                const jwk = { ...info.jwk };
                                delete jwk.d;
                                assert.deepEqual(
                                    key.export({ format: 'jwk' }), jwk);

                                if (isFibjs) {
                                    assert.equal(key.export({ format: 'raw', type: "uncompressed" }).toString("hex"), info.uncompressed);
                                    assert.equal(key.export({ format: 'raw', type: "compressed" }).toString("hex"), info.compressed);
                                    assert.equal(key.export({ format: 'raw', type: "hybrid" }).toString("hex"), info.hybrid);
                                }
                            }
                        }
                    });
                });

                // Skip raw format tests on Node.js (not supported)
                if (isFibjs) {
                    describe("raw", () => {
                        [
                            {
                                type: "ec",
                                gen_curve: "P-224",
                                import_curve: "P-224",
                            },
                            {
                                type: "ec",
                                gen_curve: "P-256",
                                import_curve: "P-256",
                            },
                            {
                                type: "ec",
                                gen_curve: "P-384",
                                import_curve: "P-384",
                            },
                            {
                                type: "ec",
                                gen_curve: "P-521",
                                import_curve: "P-521",
                            },
                            {
                                type: "ec",
                                gen_curve: "secp256k1",
                                import_curve: "secp256k1",
                            },
                            {
                                type: "sm2",
                                import_curve: "SM2",
                            },
                            {
                                type: "ed25519",
                                import_curve: "ed25519"
                            },
                            {
                                type: "x25519",
                                import_curve: "x25519"
                            },
                            {
                                type: "x448",
                                import_curve: "x448"
                            },
                            {
                                type: "ed448",
                                import_curve: "ed448"
                            }
                        ].forEach((t) => {
                            it(t.import_curve, () => {

                                const key = crypto.generateKeyPairSync(t.type, {
                                    namedCurve: t.gen_curve
                                });

                                if (t.type === "ec" || t.type === "sm2") {
                                    ['compressed', 'uncompressed', 'hybrid'].forEach((type) => {
                                        var key1 = crypto.createPublicKey({
                                            key: key.publicKey.export({
                                                format: 'raw',
                                                type
                                            }),
                                            format: 'raw',
                                            namedCurve: t.import_curve
                                        });

                                        assert.deepEqual(key.publicKey.export({
                                            format: "jwk"
                                        }), key1.export({
                                            format: "jwk"
                                        }));
                                    });
                                } else {
                                    var key1 = crypto.createPublicKey({
                                        key: key.publicKey.export({
                                            format: 'raw'
                                        }),
                                        format: 'raw',
                                        namedCurve: t.import_curve
                                    });

                                    assert.deepEqual(key.publicKey.export({
                                        format: "jwk"
                                    }), key1.export({
                                        format: "jwk"
                                    }));
                                }

                                var key1 = crypto.createPrivateKey({
                                    key: key.privateKey.export({
                                        format: 'raw'
                                    }),
                                    format: 'raw',
                                    namedCurve: t.import_curve
                                });

                                assert.deepEqual(key.privateKey.export({
                                    format: "jwk"
                                }), key1.export({
                                    format: "jwk"
                                }));
                            });
                        });
                    });
                }

                describe('rsa', () => {
                    it('rsa_pss_public_2048', () => {
                        const publicPem = readKey('rsa_pss_public_2048.pem');
                        const privatePem = readKey('rsa_pss_private_2048.pem');

                        const publicKey = crypto.createPublicKey(publicPem);
                        const privateKey = crypto.createPrivateKey(privatePem);

                        const expectedKeyDetails = {
                            modulusLength: 2048,
                            publicExponent: 65537n
                        };

                        assert.equal(publicKey.type, 'public');
                        assert.equal(publicKey.asymmetricKeyType, 'rsa-pss');
                        assert.deepEqual(publicKey.asymmetricKeyDetails, expectedKeyDetails);

                        assert.equal(privateKey.type, 'private');
                        assert.equal(privateKey.asymmetricKeyType, 'rsa-pss');
                        assert.deepEqual(privateKey.asymmetricKeyDetails, expectedKeyDetails);

                        assert.throws(() => publicKey.export({ format: 'jwk' }), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });
                        assert.throws(() => privateKey.export({ format: 'jwk' }), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });

                        assert.throws(() => publicKey.export({ format: 'pem', type: 'pkcs1' }), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });
                    });

                    it('rsa_pss_public_2048_sha1_sha1_20', () => {
                        const publicPem = readKey('rsa_pss_public_2048_sha1_sha1_20.pem');
                        const privatePem = readKey('rsa_pss_private_2048_sha1_sha1_20.pem');

                        const publicKey = crypto.createPublicKey(publicPem);
                        const privateKey = crypto.createPrivateKey(privatePem);

                        const expectedKeyDetails = {
                            modulusLength: 2048,
                            publicExponent: 65537n,
                            hashAlgorithm: 'sha1',
                            mgf1HashAlgorithm: 'sha1',
                            saltLength: 20
                        };

                        assert.equal(publicKey.type, 'public');
                        assert.equal(publicKey.asymmetricKeyType, 'rsa-pss');
                        assert.deepEqual(publicKey.asymmetricKeyDetails, expectedKeyDetails);

                        assert.equal(privateKey.type, 'private');
                        assert.equal(privateKey.asymmetricKeyType, 'rsa-pss');
                        assert.deepEqual(privateKey.asymmetricKeyDetails, expectedKeyDetails);
                    });

                    it('rsa_pss_public_2048_sha256_sha256_16', () => {
                        // This key pair enforces sha256 as the message digest and the MGF1
                        // message digest and a salt length of at least 16 bytes.
                        const publicPem = readKey('rsa_pss_public_2048_sha256_sha256_16.pem');
                        const privatePem = readKey('rsa_pss_private_2048_sha256_sha256_16.pem');

                        const publicKey = crypto.createPublicKey(publicPem);
                        const privateKey = crypto.createPrivateKey(privatePem);

                        assert.equal(publicKey.type, 'public');
                        assert.equal(publicKey.asymmetricKeyType, 'rsa-pss');

                        assert.equal(privateKey.type, 'private');
                        assert.equal(privateKey.asymmetricKeyType, 'rsa-pss');
                    });

                    it('rsa_pss_public_2048_sha512_sha256_20', () => {
                        const publicPem = readKey('rsa_pss_public_2048_sha512_sha256_20.pem');
                        const privatePem = readKey('rsa_pss_private_2048_sha512_sha256_20.pem');

                        const publicKey = crypto.createPublicKey(publicPem);
                        const privateKey = crypto.createPrivateKey(privatePem);

                        const expectedKeyDetails = {
                            modulusLength: 2048,
                            publicExponent: 65537n,
                            hashAlgorithm: 'sha512',
                            mgf1HashAlgorithm: 'sha256',
                            saltLength: 20
                        };

                        assert.equal(publicKey.type, 'public');
                        assert.equal(publicKey.asymmetricKeyType, 'rsa-pss');
                        assert.deepEqual(publicKey.asymmetricKeyDetails, expectedKeyDetails);

                        assert.equal(privateKey.type, 'private');
                        assert.equal(privateKey.asymmetricKeyType, 'rsa-pss');
                        assert.deepEqual(privateKey.asymmetricKeyDetails, expectedKeyDetails);
                    });
                });
            });

            it('encrypted key', () => {
                assert.throws(() => crypto.createPrivateKey(privateDsa), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });

                assert.throws(() => crypto.createPrivateKey({
                    key: privateDsa,
                    format: 'pem',
                    passphrase: Buffer.alloc(1025, 'a')
                }), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });

                assert.throws(() => crypto.createPrivateKey({
                    key: privateDsa,
                    format: 'pem',
                    passphrase: Buffer.alloc(1024, 'a')
                }), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });

                const publicKey = crypto.createPublicKey(publicDsa);
                assert.equal(publicKey.type, 'public');
                assert.equal(publicKey.asymmetricKeyType, 'dsa');
                assert.equal(publicKey.symmetricKeySize, undefined);
                assert.throws(() => publicKey.export({ format: 'jwk' }), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });
                assert.deepEqual(publicKey.asymmetricKeyDetails, {
                    divisorLength: 160,
                    modulusLength: 1088
                });

                const privateKey = crypto.createPrivateKey({
                    key: privateDsa,
                    format: 'pem',
                    passphrase: 'secret'
                });
                assert.equal(privateKey.type, 'private');
                assert.equal(privateKey.asymmetricKeyType, 'dsa');
                assert.equal(privateKey.symmetricKeySize, undefined);
                assert.throws(() => privateKey.export({ format: 'jwk' }), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });
                assert.deepEqual(privateKey.asymmetricKeyDetails, {
                    divisorLength: 160,
                    modulusLength: 1088
                });
            });

            it('equals', () => {
                assert.ok(crypto.createPublicKey(publicPem).equals(crypto.createPublicKey(publicPem)));
                assert.ok(!crypto.createPublicKey(publicPem).equals(crypto.createPublicKey(publicDsa)));
            });

            if (isFibjs) {
                it("createPrivateKey({sm2}) issue", () => {
                    const key = crypto.generateKeyPair("sm2");
                    const key2 = crypto.createPrivateKey({
                        key: key.privateKey
                    });

                    assert.equal(key2.asymmetricKeyType, "sm2");
                    assert.ok(key.privateKey.equals(key2));
                });

                it("createPublicKey(pem) issue", () => {
                    const key = crypto.generateKeyPair("sm2");
                    const key2 = crypto.createPublicKey(key.publicKey.export());

                    assert.equal(key2.asymmetricKeyType, "sm2");
                    assert.ok(key.publicKey.equals(key2));
                });
            }

            it("BUGFIX: createPublicKey(sk) issue", () => {
                var k = crypto.createPrivateKey({
                    key: {
                        "kty": "EC",
                        "crv": "secp256k1",
                        "x": "rnh1Pdyngihl7H9lLo0LXrKaFt80xMP-47jH3v6MQSw",
                        "y": "NIYva2P56-m_BMyIR5syIxwNYrWej-B56r6UUNwYzaQ",
                        "d": "wHgJZW2jg20Y7_p3XD0Wt6r8dNSUIS4ur7f9A0G-tWI"
                    },
                    format: 'jwk'
                });

                var k1 = crypto.createPublicKey(k);
            });
        });


        describe('generateKeyPair', () => {
            it('rsa', () => {
                const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
                    publicExponent: 0x10001,
                    modulusLength: 512
                });

                assert.equal(publicKey.type, 'public');
                assert.equal(publicKey.asymmetricKeyType, 'rsa');
                assert.equal(publicKey.symmetricKeySize, undefined);
                assert.deepEqual(publicKey.asymmetricKeyDetails, {
                    modulusLength: 512,
                    publicExponent: 65537n
                });

                assert.equal(privateKey.type, 'private');
                assert.equal(privateKey.asymmetricKeyType, 'rsa');
                assert.equal(privateKey.symmetricKeySize, undefined);
                assert.deepEqual(privateKey.asymmetricKeyDetails, {
                    modulusLength: 512,
                    publicExponent: 65537n
                });
            });

            it('dsa', () => {
                const { publicKey, privateKey } = crypto.generateKeyPairSync('dsa', {
                    modulusLength: 1024,
                    divisorLength: 160
                });

                assert.equal(publicKey.type, 'public');
                assert.equal(publicKey.asymmetricKeyType, 'dsa');
                assert.equal(publicKey.symmetricKeySize, undefined);
                assert.throws(() => publicKey.export({ format: 'jwk' }), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });
                assert.deepEqual(publicKey.asymmetricKeyDetails, {
                    divisorLength: 160,
                    modulusLength: 1024
                });

                assert.equal(privateKey.type, 'private');
                assert.equal(privateKey.asymmetricKeyType, 'dsa');
                assert.equal(privateKey.symmetricKeySize, undefined);
                assert.throws(() => privateKey.export({ format: 'jwk' }), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });
                assert.deepEqual(privateKey.asymmetricKeyDetails, {
                    divisorLength: 160,
                    modulusLength: 1024
                });
            });

            it('ec', () => {
                const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
                    namedCurve: 'secp256k1'
                });

                assert.equal(publicKey.type, 'public');
                assert.equal(publicKey.asymmetricKeyType, 'ec');
                assert.equal(publicKey.symmetricKeySize, undefined);
                assert.deepEqual(publicKey.asymmetricKeyDetails, { namedCurve: 'secp256k1' });

                assert.equal(privateKey.type, 'private');
                assert.equal(privateKey.asymmetricKeyType, 'ec');
                assert.equal(privateKey.symmetricKeySize, undefined);
                assert.deepEqual(privateKey.asymmetricKeyDetails, { namedCurve: 'secp256k1' });
            });

            it('ed25519', () => {
                const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');

                assert.equal(publicKey.type, 'public');
                assert.equal(publicKey.asymmetricKeyType, 'ed25519');
                assert.equal(publicKey.symmetricKeySize, undefined);
                // Node.js returns {}, fibjs returns undefined
                if (isFibjs) {
                    assert.equal(publicKey.asymmetricKeyDetails, undefined);
                } else {
                    assert.deepEqual(publicKey.asymmetricKeyDetails, {});
                }

                assert.equal(privateKey.type, 'private');
                assert.equal(privateKey.asymmetricKeyType, 'ed25519');
                assert.equal(privateKey.symmetricKeySize, undefined);
                // Node.js returns {}, fibjs returns undefined
                if (isFibjs) {
                    assert.equal(privateKey.asymmetricKeyDetails, undefined);
                } else {
                    assert.deepEqual(privateKey.asymmetricKeyDetails, {});
                }
            });

            if (isFibjs) {
                it('sm2', () => {
                    const { publicKey, privateKey } = crypto.generateKeyPairSync('sm2');

                    assert.equal(publicKey.type, 'public');
                    assert.equal(publicKey.asymmetricKeyType, 'sm2');

                    assert.equal(privateKey.type, 'private');
                    assert.equal(privateKey.asymmetricKeyType, 'sm2');
                });
            }

            it('callback', (ctx, done) => {
                crypto.generateKeyPair('rsa', {
                    publicExponent: 0x10001,
                    modulusLength: 512,
                    publicKeyEncoding: { type: 'spki', format: 'pem' },
                    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
                }, (err, publicKey, privateKey) => {
                    done(() => {
                        assert.isString(publicKey);
                        assert.isString(privateKey);
                    });
                });
            });

            it('mixed export formats', () => {
                const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
                    publicExponent: 0x10001,
                    modulusLength: 512,
                    publicKeyEncoding: { type: 'spki', format: 'der' },
                    privateKeyEncoding: { type: 'pkcs8', format: 'jwk' }
                });

                assert.ok(Buffer.isBuffer(publicKey));
                assert.isObject(privateKey);
                assert.equal(privateKey.kty, 'RSA');
            });
        });


        describe('encrypt', () => {
            const certPem = readKey('rsa_cert.crt');
            const keyPem = readKey('rsa_private.pem');
            const rsaKeySize = 2048;
            const rsaPubPem = readKey('rsa_public.pem', 'ascii');
            const rsaKeyPem = readKey('rsa_private.pem', 'ascii');
            const rsaKeyPemEncrypted = readKey('rsa_private_encrypted.pem', 'ascii');
            const dsaPubPem = readKey('dsa_public.pem', 'ascii');
            const dsaKeyPem = readKey('dsa_private.pem', 'ascii');
            const dsaKeyPemEncrypted = readKey('dsa_private_encrypted.pem', 'ascii');
            const rsaPkcs8KeyPem = readKey('rsa_private_pkcs8.pem');
            const dsaPkcs8KeyPem = readKey('dsa_private_pkcs8.pem');

            const ec = new TextEncoder();

            function getBufferCopy(buf) {
                return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
            }

            describe('RSA encryption/decryption', () => {
                const input = 'I AM THE WALRUS';
                const bufferToEncrypt = Buffer.from(input);
                const bufferPassword = Buffer.from('password');
                var encryptedBuffer;
                var decryptedBuffer;
                var otherEncrypted;

                it('publicEncrypt/privateDecrypt', { skip: !isFibjs }, () => {
                    encryptedBuffer = crypto.publicEncrypt(rsaPubPem, bufferToEncrypt);

                    const ab = getBufferCopy(ec.encode(rsaPubPem));
                    const ab2enc = getBufferCopy(bufferToEncrypt);

                    crypto.publicEncrypt(ab, ab2enc);
                    crypto.publicEncrypt(new Uint8Array(ab), new Uint8Array(ab2enc));
                    crypto.publicEncrypt(new DataView(ab), new DataView(ab2enc));
                    otherEncrypted = crypto.publicEncrypt({
                        key: Buffer.from(ab).toString('hex'),
                        encoding: 'hex'
                    }, Buffer.from(ab2enc).toString('hex'));

                    decryptedBuffer = crypto.privateDecrypt(rsaKeyPem, encryptedBuffer);
                    const otherDecrypted = crypto.privateDecrypt(rsaKeyPem, otherEncrypted);
                    assert.equal(decryptedBuffer.toString(), input);
                    assert.equal(otherDecrypted.toString(), input);

                    decryptedBuffer = crypto.privateDecrypt(rsaPkcs8KeyPem, encryptedBuffer);
                    assert.equal(decryptedBuffer.toString(), input);

                    let decryptedBufferWithPassword = crypto.privateDecrypt({
                        key: rsaKeyPemEncrypted,
                        passphrase: 'password'
                    }, encryptedBuffer);

                    const otherDecryptedBufferWithPassword = crypto.privateDecrypt({
                        key: rsaKeyPemEncrypted,
                        passphrase: ec.encode('password')
                    }, encryptedBuffer);

                    assert.equal(
                        otherDecryptedBufferWithPassword.toString(),
                        decryptedBufferWithPassword.toString());

                    decryptedBufferWithPassword = crypto.privateDecrypt({
                        key: rsaKeyPemEncrypted,
                        passphrase: 'password'
                    }, encryptedBuffer);

                    assert.equal(decryptedBufferWithPassword.toString(), input);

                    encryptedBuffer = crypto.publicEncrypt({
                        key: rsaKeyPemEncrypted,
                        passphrase: 'password'
                    }, bufferToEncrypt);

                    decryptedBufferWithPassword = crypto.privateDecrypt({
                        key: rsaKeyPemEncrypted,
                        passphrase: 'password'
                    }, encryptedBuffer);
                    assert.equal(decryptedBufferWithPassword.toString(), input);
                });

                it('privateEncrypt/publicDecrypt', { skip: !isFibjs }, () => {
                    encryptedBuffer = crypto.privateEncrypt({
                        key: rsaKeyPemEncrypted,
                        passphrase: bufferPassword
                    }, bufferToEncrypt);

                    decryptedBufferWithPassword = crypto.publicDecrypt({
                        key: rsaKeyPemEncrypted,
                        passphrase: bufferPassword
                    }, encryptedBuffer);
                    assert.equal(decryptedBufferWithPassword.toString(), input);

                    // Now with explicit RSA_PKCS1_PADDING.
                    encryptedBuffer = crypto.privateEncrypt({
                        padding: crypto.constants.RSA_PKCS1_PADDING,
                        key: rsaKeyPemEncrypted,
                        passphrase: bufferPassword
                    }, bufferToEncrypt);

                    decryptedBufferWithPassword = crypto.publicDecrypt({
                        padding: crypto.constants.RSA_PKCS1_PADDING,
                        key: rsaKeyPemEncrypted,
                        passphrase: bufferPassword
                    }, encryptedBuffer);
                    assert.equal(decryptedBufferWithPassword.toString(), input);

                    // Omitting padding should be okay because RSA_PKCS1_PADDING is the default.
                    decryptedBufferWithPassword = crypto.publicDecrypt({
                        key: rsaKeyPemEncrypted,
                        passphrase: bufferPassword
                    }, encryptedBuffer);
                    assert.equal(decryptedBufferWithPassword.toString(), input);

                    {
                        const plaintext = 'x'.repeat(rsaKeySize / 8);
                        encryptedBuffer = crypto.privateEncrypt({
                            padding: crypto.constants.RSA_NO_PADDING,
                            key: rsaKeyPemEncrypted,
                            passphrase: bufferPassword
                        }, Buffer.from(plaintext));

                        decryptedBufferWithPassword = crypto.publicDecrypt({
                            padding: crypto.constants.RSA_NO_PADDING,
                            key: rsaKeyPemEncrypted,
                            passphrase: bufferPassword
                        }, encryptedBuffer);
                        assert.equal(decryptedBufferWithPassword.toString(), plaintext);
                    }

                    encryptedBuffer = crypto.publicEncrypt(certPem, bufferToEncrypt);

                    decryptedBuffer = crypto.privateDecrypt(keyPem, encryptedBuffer);
                    assert.equal(decryptedBuffer.toString(), input);

                    encryptedBuffer = crypto.publicEncrypt(keyPem, bufferToEncrypt);

                    decryptedBuffer = crypto.privateDecrypt(keyPem, encryptedBuffer);
                    assert.equal(decryptedBuffer.toString(), input);

                    encryptedBuffer = crypto.privateEncrypt(keyPem, bufferToEncrypt);

                    decryptedBuffer = crypto.publicDecrypt(keyPem, encryptedBuffer);
                    assert.equal(decryptedBuffer.toString(), input);
                });

                if (isFibjs) {
                    it('publicEncrypt/privateDecrypt with sm2', () => {
                        function encrypt_test(key, data) {
                            let encrypt_res = crypto.publicEncrypt(key.publicKey, Buffer.from(data)).toString("hex");
                            return encrypt_res;
                        }

                        function decrypt_test(key, encrypt_data) {
                            let decrypt_res = crypto.privateDecrypt(key.privateKey, Buffer.from(encrypt_data, "hex")).toString();
                            return decrypt_res;
                        }

                        let data = Buffer.from("aaa");

                        let sm2_key = crypto.generateKeyPairSync('sm2');
                        var sm2_encrypt = encrypt_test(sm2_key, data);
                        var sm2_decrypt = decrypt_test(sm2_key, sm2_encrypt);

                        assert.deepEqual("aaa", sm2_decrypt);
                    });
                }

                it('passphrase error', () => {
                    assert.throws(() => {
                        crypto.privateDecrypt({
                            key: rsaKeyPemEncrypted,
                            passphrase: 'wrong'
                        }, bufferToEncrypt);
                    }, { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });

                    assert.throws(() => {
                        crypto.publicEncrypt({
                            key: rsaKeyPemEncrypted,
                            passphrase: 'wrong'
                        }, encryptedBuffer);
                    }, { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });

                    encryptedBuffer = crypto.privateEncrypt({
                        key: rsaKeyPemEncrypted,
                        passphrase: Buffer.from('password')
                    }, bufferToEncrypt);

                    assert.throws(() => {
                        crypto.publicDecrypt({
                            key: rsaKeyPemEncrypted,
                            passphrase: Buffer.from('wrong')
                        }, encryptedBuffer);
                    }, { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });
                });
            });

            describe('rsa', () => {
                const constants = crypto.constants;

                function test_rsa(padding, encryptOaepHash, decryptOaepHash) {
                    it(`${padding}, ${encryptOaepHash}, ${decryptOaepHash}`, () => {
                        const size = (padding === 'RSA_NO_PADDING') ? rsaKeySize / 8 : 32;
                        const input = Buffer.allocUnsafe(size);
                        for (let i = 0; i < input.length; i++)
                            input[i] = (i * 7 + 11) & 0xff;
                        const bufferToEncrypt = Buffer.from(input);

                        padding = constants[padding];

                        const encryptedBuffer = crypto.publicEncrypt({
                            key: rsaPubPem,
                            padding: padding,
                            oaepHash: encryptOaepHash
                        }, bufferToEncrypt);

                        let decryptedBuffer = crypto.privateDecrypt({
                            key: rsaKeyPem,
                            padding: padding,
                            oaepHash: decryptOaepHash
                        }, encryptedBuffer);
                        assert.deepEqual(decryptedBuffer, input);

                        decryptedBuffer = crypto.privateDecrypt({
                            key: rsaPkcs8KeyPem,
                            padding: padding,
                            oaepHash: decryptOaepHash
                        }, encryptedBuffer);
                        assert.deepEqual(decryptedBuffer, input);
                    });
                }

                test_rsa('RSA_NO_PADDING');
                test_rsa('RSA_PKCS1_PADDING');
                test_rsa('RSA_PKCS1_OAEP_PADDING');

                // Test OAEP with different hash functions.
                test_rsa('RSA_PKCS1_OAEP_PADDING', undefined, 'sha1');
                test_rsa('RSA_PKCS1_OAEP_PADDING', 'sha1', undefined);
                test_rsa('RSA_PKCS1_OAEP_PADDING', 'sha256', 'sha256');
                test_rsa('RSA_PKCS1_OAEP_PADDING', 'sha512', 'sha512');
            });

            it('non-SHA1 hash', () => {
                const { decryptionTests } =
                    JSON.parse(readSync('rsa-oaep-test-vectors.js', 'utf8'));

                for (const { ct, oaepHash, oaepLabel } of decryptionTests) {
                    const label = oaepLabel ? Buffer.from(oaepLabel, 'hex') : undefined;
                    const copiedLabel = oaepLabel ? getBufferCopy(label) : undefined;

                    const decrypted = crypto.privateDecrypt({
                        key: rsaPkcs8KeyPem,
                        oaepHash,
                        oaepLabel: oaepLabel ? label : undefined
                    }, Buffer.from(ct, 'hex'));

                    assert.equal(decrypted.toString('utf8'), 'Hello Node.js');

                    const otherDecrypted = crypto.privateDecrypt({
                        key: rsaPkcs8KeyPem,
                        oaepHash,
                        oaepLabel: copiedLabel
                    }, Buffer.from(ct, 'hex'));

                    assert.equal(otherDecrypted.toString('utf8'), 'Hello Node.js');
                }
            });

            it('invalid oaepHash and oaepLabel options', () => {
                for (const fn of [crypto.publicEncrypt, crypto.privateDecrypt]) {
                    assert.throws(() => {
                        fn({
                            key: rsaPubPem,
                            oaepHash: 'Hello world'
                        }, Buffer.alloc(10));
                    }, { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });

                    for (const oaepHash of [0, false, Symbol(), () => { }]) {
                        assert.throws(() => {
                            fn({
                                key: rsaPubPem,
                                oaepHash
                            }, Buffer.alloc(10));
                        }, (err) => { assert.ok((err.name === 'TypeError' && err.number === 20005) || (err.name === 'TypeError' && err.number === 20011) || (err.name === 'Error' && err.number === 20011), 'unexpected: ' + err); return true; });
                    }

                    for (const oaepLabel of [0, false, Symbol(), () => { }, {}]) {
                        assert.throws(() => {
                            fn({
                                key: rsaPubPem,
                                oaepLabel
                            }, Buffer.alloc(10));
                        }, (err) => { assert.ok((err.name === 'TypeError' && err.number === 20005) || (err.name === 'TypeError' && err.number === 20011) || (err.name === 'Error' && err.number === 20011), 'unexpected: ' + err); return true; });
                    }
                }
            });
        });
    });

});
