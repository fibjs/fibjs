// BBS signature and proof suites.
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

describe('bbs signature', () => {
    function add_suite(suite) {
        describe(suite, () => {
            describe('signature', () => {
                it("sign/verify", () => {
                    var messages = ["message1", "message2"];
                    var keys = crypto.generateKeyPair("Bls12381G2");

                    var sig = crypto.bbsSign(messages, {
                        key: keys.privateKey,
                        suite: suite
                    });

                    assert.isTrue(crypto.bbsVerify(messages, {
                        key: keys.publicKey,
                        suite: suite
                    }, sig));

                    // CoreSign is deterministic
                    var sig2 = crypto.bbsSign(messages, {
                        key: keys.privateKey,
                        suite: suite
                    });
                    assert.equal(sig.hex(), sig2.hex());
                });

                it("with header", () => {
                    var messages = ["message1", "message2"];
                    var keys = crypto.generateKeyPair("Bls12381G2");

                    var sig = crypto.bbsSign(messages, {
                        key: keys.privateKey,
                        suite: suite,
                        header: Buffer.from("aabbccdd")
                    });

                    assert.isFalse(crypto.bbsVerify(messages, {
                        key: keys.publicKey,
                        suite: suite
                    }, sig));

                    assert.isTrue(crypto.bbsVerify(messages, {
                        key: keys.publicKey,
                        suite: suite,
                        header: Buffer.from("aabbccdd")
                    }, sig));

                    assert.isTrue(crypto.bbsVerify(messages, {
                        key: keys.publicKey,
                        suite: suite,
                        header: "aabbccdd"
                    }, sig));

                    var sig = crypto.bbsSign(messages, {
                        key: keys.privateKey,
                        suite: suite,
                        header: "aabbccdd"
                    });

                    assert.isFalse(crypto.bbsVerify(messages, {
                        key: keys.publicKey,
                        suite: suite
                    }, sig));

                    assert.isTrue(crypto.bbsVerify(messages, {
                        key: keys.publicKey,
                        suite: suite,
                        header: Buffer.from("aabbccdd")
                    }, sig));

                    assert.isTrue(crypto.bbsVerify(messages, {
                        key: keys.publicKey,
                        suite: suite,
                        header: "aabbccdd"
                    }, sig));
                });

                describe('test suites', () => {
                    fs.readdir(path.join(__dirname, 'bbs_files', suite, 'signature')).forEach(function (file) {
                        var _case = require(path.join(__dirname, 'bbs_files', suite, 'signature', file));

                        it(_case.caseName, () => {
                            var sk = crypto.createPrivateKey({
                                key: hex.decode(_case.signerKeyPair.secretKey),
                                format: "raw",
                                namedCurve: "Bls12381G2"
                            });

                            var pk = crypto.createPublicKey({
                                key: hex.decode(_case.signerKeyPair.publicKey),
                                format: "raw",
                                namedCurve: "Bls12381G2"
                            });

                            if (_case.result.valid) {
                                var json_key = sk.export({
                                    format: "jwk"
                                });
                                assert.equal(base64.decode(json_key.x).hex(), _case.signerKeyPair.publicKey);
                            }

                            var sig = crypto.bbsSign(_case.messages.map(m => hex.decode(m)), {
                                key: sk,
                                suite: suite,
                                header: hex.decode(_case.header)
                            });

                            if (_case.result.valid)
                                assert.equal(sig.hex(), _case.signature);

                            assert.isTrue(crypto.bbsVerify(_case.messages.map(m => hex.decode(m)), {
                                key: sk,
                                suite: suite,
                                header: hex.decode(_case.header)
                            }, sig));

                            var result = crypto.bbsVerify(_case.messages.map(m => hex.decode(m)), {
                                key: pk,
                                suite: suite,
                                header: hex.decode(_case.header)
                            }, hex.decode(_case.signature));

                            assert.equal(result, _case.result.valid);
                        });
                    });
                });
            });

            describe('proof', () => {
                it("sign/verify", () => {
                    for (var i = 0; i < 10; i++) {
                        var messages = [];
                        var num = Math.floor(Math.random() * 50) + 1;
                        const idx = Array(num).fill(0).map((v, i, a) => i).filter(v => { return Math.random() > 0.5; });

                        for (var j = 0; j < num; j++)
                            messages.push("message_" + j);

                        var revealedMessages = idx.map(i => messages[i]);

                        var keys = crypto.generateKeyPair("Bls12381G2");

                        var sig = crypto.bbsSign(messages, {
                            key: keys.privateKey,
                            suite: suite
                        });

                        var proof = crypto.proofGen(sig, messages, idx, {
                            key: keys.publicKey,
                            suite: suite
                        });

                        assert.isTrue(crypto.proofVerify(revealedMessages, idx, {
                            key: keys.publicKey,
                            suite: suite
                        }, proof));
                    }
                });

                it("with proof_header", () => {
                    var messages = ["message1", "message2", "message3"];
                    var idx = [0, 2];
                    var revealedMessages = idx.map(i => messages[i]);

                    var keys = crypto.generateKeyPair("Bls12381G2");

                    var sig = crypto.bbsSign(messages, {
                        key: keys.privateKey,
                        suite: suite
                    });

                    var proof = crypto.proofGen(sig, messages, idx, {
                        key: keys.publicKey,
                        suite: suite,
                        proof_header: Buffer.from("aabbccdd")
                    });

                    assert.isFalse(crypto.proofVerify(revealedMessages, idx, {
                        key: keys.publicKey,
                        suite: suite
                    }, proof));

                    assert.isTrue(crypto.proofVerify(revealedMessages, idx, {
                        key: keys.publicKey,
                        suite: suite,
                        proof_header: Buffer.from("aabbccdd")
                    }, proof));

                    assert.isTrue(crypto.proofVerify(revealedMessages, idx, {
                        key: keys.publicKey,
                        suite: suite,
                        proof_header: "aabbccdd"
                    }, proof));

                    var proof = crypto.proofGen(sig, messages, idx, {
                        key: keys.publicKey,
                        suite: suite,
                        proof_header: "aabbccdd"
                    });

                    assert.isFalse(crypto.proofVerify(revealedMessages, idx, {
                        key: keys.publicKey,
                        suite: suite
                    }, proof));

                    assert.isTrue(crypto.proofVerify(revealedMessages, idx, {
                        key: keys.publicKey,
                        suite: suite,
                        proof_header: "aabbccdd"
                    }, proof));
                });

                describe('test suites', () => {
                    fs.readdir(path.join(__dirname, 'bbs_files', suite, 'proof')).forEach(function (file) {
                        var _case = require(path.join(__dirname, 'bbs_files', suite, 'proof', file));

                        it(_case.caseName, () => {
                            var pk = crypto.createPublicKey({
                                key: hex.decode(_case.signerPublicKey),
                                format: "raw",
                                namedCurve: "Bls12381G2"
                            });

                            var result = crypto.proofVerify(_case.disclosedIndexes.map(m => hex.decode(_case.messages[m])), _case.disclosedIndexes, {
                                key: pk,
                                suite: suite,
                                header: hex.decode(_case.header),
                                proof_header: hex.decode(_case.presentationHeader)
                            }, hex.decode(_case.proof));

                            assert.equal(result, _case.result.valid);
                        });
                    });
                });
            });

            describe('validation', () => {
                it('supports an empty message list', () => {
                    var keys = crypto.generateKeyPair("Bls12381G2");
                    var opts = {
                        key: keys.publicKey,
                        suite: suite
                    };

                    var sig = crypto.bbsSign([], {
                        key: keys.privateKey,
                        suite: suite
                    });
                    assert.equal(sig.length, 80);
                    assert.isTrue(crypto.bbsVerify([], opts, sig));

                    var proof = crypto.proofGen(sig, [], [], opts);
                    assert.equal(proof.length, 272);
                    assert.isTrue(crypto.proofVerify([], [], opts, proof));
                });

                it('rejects invalid public key points', () => {
                    var keys = crypto.generateKeyPair("Bls12381G2");
                    var messages = ["message1"];
                    var sig = crypto.bbsSign(messages, {
                        key: keys.privateKey,
                        suite: suite
                    });
                    var proof = crypto.proofGen(sig, messages, [0], {
                        key: keys.publicKey,
                        suite: suite
                    });

                    var identity = Buffer.alloc(96);
                    identity[0] = 0xc0;

                    for (var point of [identity, Buffer.alloc(96), Buffer.alloc(96, 0xff)]) {
                        var badKey = crypto.createPublicKey({
                            key: point,
                            format: "raw",
                            namedCurve: "Bls12381G2"
                        });

                        assert.isFalse(crypto.bbsVerify(messages, {
                            key: badKey,
                            suite: suite
                        }, sig));
                        assert.isFalse(crypto.proofVerify(messages, [0], {
                            key: badKey,
                            suite: suite
                        }, proof));
                    }
                });

                it('rejects malformed signatures', () => {
                    var keys = crypto.generateKeyPair("Bls12381G2");
                    var messages = ["message1"];
                    var opts = {
                        key: keys.publicKey,
                        suite: suite
                    };
                    var sig = crypto.bbsSign(messages, {
                        key: keys.privateKey,
                        suite: suite
                    });

                    assert.isTrue(crypto.bbsVerify(messages, opts, sig));

                    // exact length: no trailing byte and no truncation
                    assert.isFalse(crypto.bbsVerify(messages, opts, Buffer.concat([sig, Buffer.from([0])])));
                    assert.isFalse(crypto.bbsVerify(messages, opts, sig.slice(0, sig.length - 1)));

                    // e must be in [1, r - 1]
                    var zeroScalar = Buffer.from(sig);
                    zeroScalar.fill(0, 48, 80);
                    assert.isFalse(crypto.bbsVerify(messages, opts, zeroScalar));

                    // A must not be the identity point
                    var identity = Buffer.alloc(80);
                    identity[0] = 0xc0;
                    sig.copy(identity, 48, 48, 80);
                    assert.isFalse(crypto.bbsVerify(messages, opts, identity));
                });

                it('rejects malformed proofs', () => {
                    var keys = crypto.generateKeyPair("Bls12381G2");
                    var messages = ["message1", "message2", "message3"];
                    var opts = {
                        key: keys.publicKey,
                        suite: suite
                    };
                    var sig = crypto.bbsSign(messages, {
                        key: keys.privateKey,
                        suite: suite
                    });
                    var proof = crypto.proofGen(sig, messages, [0, 2], opts);

                    assert.isTrue(crypto.proofVerify(["message1", "message3"], [0, 2], opts, proof));

                    // proof length must be a multiple of the scalar size
                    assert.isFalse(crypto.proofVerify(["message1", "message3"], [0, 2], opts, Buffer.concat([proof, Buffer.from([0])])));

                    // zero scalars are rejected
                    var zeroScalar = Buffer.from(proof);
                    zeroScalar.fill(0, 144, 176);
                    assert.isFalse(crypto.proofVerify(["message1", "message3"], [0, 2], opts, zeroScalar));

                    // invalid point encoding
                    var badPoint = Buffer.from(proof);
                    badPoint[0] = 0x00;
                    assert.isFalse(crypto.proofVerify(["message1", "message3"], [0, 2], opts, badPoint));
                });

                it('rejects invalid disclosed indexes', () => {
                    var keys = crypto.generateKeyPair("Bls12381G2");
                    var messages = ["message1", "message2", "message3"];
                    var opts = {
                        key: keys.publicKey,
                        suite: suite
                    };
                    var sig = crypto.bbsSign(messages, {
                        key: keys.privateKey,
                        suite: suite
                    });
                    var proof = crypto.proofGen(sig, messages, [0, 2], opts);

                    for (var index of [[0, 0], [2, 0], [-1], [3]]) {
                        assert.throws(() => crypto.proofGen(sig, messages, index, opts), {
                            code: 'ERR_INVALID_ARG_VALUE'
                        });
                        assert.isFalse(crypto.proofVerify(index.map(() => "message1"), index, opts, proof));
                    }

                    // more disclosed indexes than messages
                    assert.throws(() => crypto.proofGen(sig, messages, [0, 1, 2, 3], opts), {
                        code: 'ERR_INVALID_ARG_VALUE'
                    });
                });

                it('requires a valid signature before proof generation', () => {
                    var keys = crypto.generateKeyPair("Bls12381G2");
                    var messages = ["message1", "message2", "message3"];
                    var sig = crypto.bbsSign(messages, {
                        key: keys.privateKey,
                        suite: suite
                    });

                    assert.throws(() => crypto.proofGen(sig, ["message1", "message2"], [0], {
                        key: keys.publicKey,
                        suite: suite
                    }), { code: 'ERR_CRYPTO_INVALID_SIGNATURE' });
                });

                it('rejects the removed SHAKE-256 suite', () => {
                    var keys = crypto.generateKeyPair("Bls12381G2");

                    assert.throws(() => crypto.bbsSign(["message1"], {
                        key: keys.privateKey,
                        suite: "Bls12381Shake256"
                    }), { code: 'ERR_INVALID_ARG_VALUE' });
                });

                it('rejects an invalid private key scalar', () => {
                    var zeroKey = crypto.createPrivateKey({
                        key: Buffer.alloc(32),
                        format: "raw",
                        namedCurve: "Bls12381G2"
                    });

                    assert.throws(() => crypto.bbsSign(["message1"], {
                        key: zeroKey,
                        suite: suite
                    }), { code: 'ERR_CRYPTO_INVALID_KEY' });
                });
            });
        });
    }

    add_suite("Bls12381Sha256");
});
