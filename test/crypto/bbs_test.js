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
                    fs.readdir(path.join(__dirname, '..', 'bbs_files', suite, 'signature')).forEach(function (file) {
                        var _case = require(path.join(__dirname, '..', 'bbs_files', suite, 'signature', file));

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
                    fs.readdir(path.join(__dirname, '..', 'bbs_files', suite, 'proof')).forEach(function (file) {
                        var _case = require(path.join(__dirname, '..', 'bbs_files', suite, 'proof', file));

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
        });
    }

    add_suite("Bls12381Sha256");
    add_suite("Bls12381Shake256");
});
