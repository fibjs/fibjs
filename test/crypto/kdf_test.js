// Key derivation: hkdf, pbkdf1/pbkdf2 and scrypt.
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
    it('hkdf', () => {
        const kDerivedKeys = {
            short: '5040737377307264',
            long: '55736572732073686f756c64207069636b206c6f6e6720706173737068726' +
                '173657320286e6f74207573652073686f72742070617373776f7264732921',
            empty: ''
        };

        const kSalts = {
            normal: '536f6469756d2043686c6f7269646520636f6d706f756e64',
            empty: ''
        };

        const kInfos = {
            normal: '484b444620657874726120696e666f',
            empty: ''
        };

        const kDerivations = {
            short: {
                normal: {
                    'sha384': {
                        normal: '19ba74368e6b993390f27fe9a7d02bc338173f72be71a19fc744fcdb3fd4b84b',
                        empty: '97601f4e0c53a5d3f3a2810099bc6820ec50083434769b59fc24a417a9543734'
                    },
                    'sha512': {
                        normal: '4bbd6db2435fb696157f6089c977c3c73f3eac5ef3dd6baae604cb53bfbb153e',
                        empty: '2f3157e7fe0c10b01298c8f0886a90edcf80abdef5dbc1df2b1482532b52b934'
                    },
                    'sha1': {
                        normal: '05ad22ed2138c9600e4d9e2725ded301f5d287fbfb5702f999bc6536d3edef98',
                        empty: 'd51b6fb7e599ca30c5ee264593e4b85f2220c7c3ab003157bff8cb4f369c7560'
                    },
                    'sha256': {
                        normal: '2af5901e28849c28443857386aa1ac3bb127e92631c1c051482d6690941772b4',
                        empty: '9e4b719033742101e90f1ad61e2ff3b4256863667296d74389f1f02af2c4e6a6'
                    }
                },
                empty: {
                    'sha384': {
                        normal: 'fb482ff22c4f8d466c4dfe6e29f2cc2ecdabf5884328fbf08a738fd945f166cb',
                        empty: '1e023c17b340533ceaef39230cb8b3bbdbf663a13d6075d0dd326c049478fba5'
                    },
                    'sha512': {
                        normal: 'f17b5bdcd8d7d3d4601036a19436317d1644f9a4e0956efc0e372b83acdacfdb',
                        empty: 'c7b474942f31f83faf5d14731802b1bd49478549cb3a8f3dbfedc4d3209cf5b6'
                    },
                    'sha1': {
                        normal: 'c126f1e6f25a9de42cf7d427059a52ed9601f29a5815cbfbc64bc7f668c6a341',
                        empty: '3215c3f08de70549b051b7033745a8184f8cbaa6b1735330d2bcb6b16f4642ef'
                    },
                    'sha256': {
                        normal: '733c8b6bcfac875c7f08982a6e3ffb560acea6f165476eb83460b9353ed41dfe',
                        empty: 'c8e12774135305c9147f2cc4766e5ead25d8f457b9a1953d52677361ced558fb'
                    }
                }
            },
            long: {
                normal: {
                    'sha384': {
                        normal: 'f91571b521f7eef13e573aa46378659ef3b7f36ffdd1bb055db2cd77d260c467',
                        empty: '68af1c2cf6b9370d2054344798bdbb1847ccf407b7652b793dd136d4640e0348'
                    },
                    'sha512': {
                        normal: '710aae2fdf889e45fe0fb995b2c26b33eb988650ec0faef167028a7a6ccb3638',
                        empty: 'e5de568081c71e562750829871c342758104765ed6f306f0613c9d4bb336f2aa'
                    },
                    'sha1': {
                        normal: '7f957edcbce3cb0b70566e1eb60efd1e405a13304c661d3663778109bf06899c',
                        empty: '3062f3cf1a730b9cef51f02c1dfac85ed91e4b0065eb50ca9fd8b0107e728733'
                    },
                    'sha256': {
                        normal: '31b7d68530a863e717c081ca6917b68650b3dd9a29f30606e2cad199bec14d13',
                        empty: 'e579d1f9e7f08e6f990ffcfcce1ed201c5e37e62cdf606f0ba4aca80427fbc44'
                    }
                },
                empty: {
                    'sha384': {
                        normal: '619eb6f9287395bbd5ed6a67c968465ad82b6c559f3c38b604bbb08f58320b03',
                        empty: 'ff447b423d83fe76836c32337228b56b5bd9bf68d58e7dca4b7cca842a45e11a'
                    },
                    'sha512': {
                        normal: '133e8a7f7ff433690cc88432c2a338c277e5c13756ff878f46753fe6a564e3e5',
                        empty: 'de54f7eec80c9cc66d349fc987f80d461db2ef4ff4e18505d28bd80cb42c7d76'
                    },
                    'sha1': {
                        normal: 'adb93cdbce79b7d51159b6c0131a2b62f23828d26acd685e34c06535e6f77496',
                        empty: '47710d2a7507e05a1ddcc87a7c2f906177a266efb9e622510cccb3713cd08d58'
                    },
                    'sha256': {
                        normal: 'a401d7c9158a29e5c7193ab9730f0748851cc5baadb42cad024b6290fe213436',
                        empty: 'b4f7e7557674d501cbfbc0148ad800c0750189fe295a2aca5e1bf4122c85edf9'
                    }
                }
            },
            empty: {
                normal: {
                    'sha384': {
                        normal: '6a8632e486899dc264f1a1f920593f2880804e0e1adacf94eb4ed5e5f83d0d12',
                        empty: 'ea5012feb58751d5bc8eb64e0deacd597ed710c9f35258ae6b9a087aed0725ae'
                    },
                    'sha512': {
                        normal: 'c797e1d1f2cab7f28a5f43455c10597f943385edfb428cfe2b98bed4a955d7a1',
                        empty: 'e08cdcc4c5a6aa799d86bc03a95475276ebb801d9ade016e14a8fa5b64051651'
                    },
                    'sha1': {
                        normal: 'ab679e67bcb4305fee42ef940e509cddd406e3498f857418a979ab39cf315f51',
                        empty: 'fe422187188c8636d36daad58ef28431a433bf0fef72d1cae735a04bdbbeb9d3'
                    },
                    'sha256': {
                        normal: 'df92b9a9fa9c01b898ceeaa13134832e31cb1c081d16a5235c69d85651e317ac',
                        empty: 'e60d432b06ee889dfab7299a20ec23697531d119fcf766d0988d0acb0c00c7f7'
                    }
                },
                empty: {
                    'sha384': {
                        normal: 'eacb9d6670ff3b1904779a419101b1ffaabd6d6510bd50856801746a871f7b31',
                        empty: '470cc65387ca4a10c7a68a3b5148c8e513daa63101000739c4c6659b86118884'
                    },
                    'sha512': {
                        normal: '57039174f16f5418a86856daeb77f69d4b4d5000334b6dd1f4f4b3e7b3dcb9d3',
                        empty: '9d73c98e791e80ebe5b4cb45693aa32fdd44b5fa3edab3ec82f9d0f4d66905e2'
                    },
                    'sha1': {
                        normal: 'a1bdd8c332c6464a4bb6a2f231aec9a444237eabe04d2f55f2ab25d40c54ebee',
                        empty: '885fc029b3224b896e09e0bbe5eb347ec59e6827c8e857b394f54ff49b88a8f6'
                    },
                    'sha256': {
                        normal: 'b7b86e422ad1c8a571fda528da16a066f42486dd4056792fd93362088e5dd4c2',
                        empty: 'eb70f01dede9afafa449eee1b1286504e1f62388b3f7dd4f956697b0e828fe18'
                    }
                }
            }
        };

        for (var key in kDerivedKeys) {
            for (var salt in kSalts) {
                for (var digest in kDerivations[key][salt]) {
                    for (var info in kInfos) {
                        const rawResult = crypto.hkdfSync(digest, Buffer.from(kDerivedKeys[key], 'hex'), Buffer.from(kSalts[salt], 'hex'), Buffer.from(kInfos[info], 'hex'), 32);
                        // Node.js returns ArrayBuffer, fibjs returns Buffer
                        const result = (rawResult instanceof ArrayBuffer) ? Buffer.from(rawResult).toString('hex') : rawResult.toString('hex');
                        assert.equal(result, kDerivations[key][salt][digest][info]);
                    }
                }
            }
        }
    });

    it('pbkdf2', () => {
        var tests = [
            ["password", "salt", 1, 20,
                new Buffer([
                    0x0c, 0x60, 0xc8, 0x0f, 0x96, 0x1f, 0x0e, 0x71,
                    0xf3, 0xa9, 0xb5, 0x24, 0xaf, 0x60, 0x12, 0x06,
                    0x2f, 0xe0, 0x37, 0xa6
                ])
            ],
            ["password", "salt", 2, 20,
                new Buffer([
                    0xea, 0x6c, 0x01, 0x4d, 0xc7, 0x2d, 0x6f, 0x8c,
                    0xcd, 0x1e, 0xd9, 0x2a, 0xce, 0x1d, 0x41, 0xf0,
                    0xd8, 0xde, 0x89, 0x57
                ])
            ],
            ["password", "salt", 4096, 20,
                new Buffer([
                    0x4b, 0x00, 0x79, 0x01, 0xb7, 0x65, 0x48, 0x9a,
                    0xbe, 0xad, 0x49, 0xd9, 0x26, 0xf7, 0x21, 0xd0,
                    0x65, 0xa4, 0x29, 0xc1
                ])
            ],
            ["passwordPASSWORDpassword", "saltSALTsaltSALTsaltSALTsaltSALTsalt", 4096, 25,
                new Buffer([
                    0x3d, 0x2e, 0xec, 0x4f, 0xe4, 0x1c, 0x84, 0x9b,
                    0x80, 0xc8, 0xd8, 0x36, 0x62, 0xc0, 0xe4, 0x4a,
                    0x8b, 0x29, 0x1a, 0x96, 0x4c, 0xf2, 0xf0, 0x70,
                    0x38
                ])
            ]
        ];

        tests.forEach((t) => {
            assert.deepEqual(crypto.pbkdf2Sync(t[0], t[1], t[2], t[3], 'sha1'), t[4]);
        });
    });

    describe('scryptSync', () => {
        it('basic usage with different key lengths', () => {
            const key16 = crypto.scryptSync('password', 'salt', 16);
            const key24 = crypto.scryptSync('password', 'salt', 24);
            const key32 = crypto.scryptSync('password', 'salt', 32);
            const key64 = crypto.scryptSync('password', 'salt', 64);

            assert.ok(Buffer.isBuffer(key16));
            assert.equal(key16.length, 16);
            assert.equal(key24.length, 24);
            assert.equal(key32.length, 32);
            assert.equal(key64.length, 64);

            // Verify known test vectors
            assert.equal(key16.toString('hex'), '745731af4484f323968969eda289aeee');
            assert.equal(key24.toString('hex'), '745731af4484f323968969eda289aeee005b5903ac561e64');
            assert.equal(key32.toString('hex'), '745731af4484f323968969eda289aeee005b5903ac561e64a5aca121797bf773');
            assert.equal(key64.toString('hex'), '745731af4484f323968969eda289aeee005b5903ac561e64a5aca121797bf7734ef9fd58422e2e22183bcacba9ec87ba0c83b7a2e788f03ce0da06463433cda6');
        });

        it('deterministic output', () => {
            const keyA = crypto.scryptSync('password', 'salt', 32);
            const keyB = crypto.scryptSync('password', 'salt', 32);
            assert.deepEqual(keyA, keyB);
            assert.equal(keyA.toString('hex'), '745731af4484f323968969eda289aeee005b5903ac561e64a5aca121797bf773');
        });

        it('different passwords produce different outputs', () => {
            const key_pass1 = crypto.scryptSync('password1', 'salt', 32);
            const key_pass2 = crypto.scryptSync('password2', 'salt', 32);
            assert.notDeepEqual(key_pass1, key_pass2);
            assert.equal(key_pass1.toString('hex'), 'fa946df94699efccaa2c8ddb754b410fc289e4874d2047cfe138d031302c5b28');
            assert.equal(key_pass2.toString('hex'), '0e2018dd372be24a7f16e71656b772923809ff426995edb7b7826935042af1b8');
        });

        it('different salts produce different outputs', () => {
            const key_salt1 = crypto.scryptSync('password', 'salt1', 32);
            const key_salt2 = crypto.scryptSync('password', 'salt2', 32);
            assert.notDeepEqual(key_salt1, key_salt2);
            assert.equal(key_salt1.toString('hex'), '02df9dae2c387878dadc5f11604f2f66df697f215f083955edc0408bb50f7f14');
            assert.equal(key_salt2.toString('hex'), 'b84442ae3b96ad17e4f35ddaff4ee73ad537271ea3a57918ff257196b6e2a75a');
        });

        it('Buffer inputs', () => {
            const keyFromBuffer = crypto.scryptSync(Buffer.from('password'), Buffer.from('salt'), 32);
            const keyFromString = crypto.scryptSync('password', 'salt', 32);
            assert.deepEqual(keyFromBuffer, keyFromString);
        });

        it('known test vectors', () => {
            const key_secret = crypto.scryptSync('secret', 'salt', 32);
            assert.equal(key_secret.toString('hex'), '05ffaebcca41770af425d4ba9b4e7bcdff532237dca931c192a36d94db7307d4');

            const key_digits = crypto.scryptSync('0123456789', 'salt', 32);
            assert.equal(key_digits.toString('hex'), '6aa56b9e08ad5347ddc9b7c5e2ec586db53ebdfe980144145c75b69d20d6cf24');
        });

        it('custom options (N, r, p)', () => {
            const keyDefault = crypto.scryptSync('password', 'salt', 32);
            const keyCustom = crypto.scryptSync('password', 'salt', 32, { N: 1024, r: 8, p: 1 });
            assert.notDeepEqual(keyDefault, keyCustom);
            assert.equal(keyCustom.toString('hex'), '16dbc8906763c7f048977a68f9d305f7710e068ca2cd95dab372125bb3f19608');
        });

        it('maxmem option', () => {
            const keyWithMaxmem = crypto.scryptSync('password', 'salt', 32, { N: 1024, r: 8, p: 1, maxmem: 32 * 1024 * 1024 });
            assert.equal(keyWithMaxmem.length, 32);
            assert.equal(keyWithMaxmem.toString('hex'), '16dbc8906763c7f048977a68f9d305f7710e068ca2cd95dab372125bb3f19608');
        });

        it('UTF-8 encoding', () => {
            const keyUTF8 = crypto.scryptSync('密码', '盐', 32);
            assert.equal(keyUTF8.length, 32);
            assert.equal(keyUTF8.toString('hex'), 'b76d9153be458fd3ba8adc8f5a724763c5939a8297cd7b849dc1849886bfbf11');
        });

        it('error handling - invalid keylen', () => {
            assert.throws(() => {
                crypto.scryptSync('password', 'salt', -1);
            }, { name: 'RangeError', number: 20013, code: 'ERR_CRYPTO_INVALID_SCRYPT_PARAMS' });
        });

        it('error handling - invalid N', () => {
            // N not power of 2
            assert.throws(() => {
                crypto.scryptSync('password', 'salt', 32, { N: 1000 });
            }, { name: 'RangeError', number: 20013, code: 'ERR_CRYPTO_INVALID_SCRYPT_PARAMS' });
        });
    });

    it("getHashes", () => {
        var hashes = crypto.getHashes();
        assert.ok(Array.isArray(hashes));

        assert.ok(hashes.length > 1);

        assert.ok(hashes.includes('md5'));
        assert.ok(hashes.includes('sha384'));
    });


    it("FIX: Illegal iterations and size parameters will cause crypto.pbkdf1 to crash", () => {
        assert.throws(() => {
            crypto.pbkdf1(null, null, 0, -1, 1);
        }, { name: 'TypeError' })
    });

    it("FIX: Illegal iterations and size parameters will cause crypto.pbkdf2 to crash", () => {
        assert.throws(() => {
            crypto.pbkdf2(null, null, 0, -1, 1);
        }, { name: 'TypeError', number: 20005 })
    });

});
