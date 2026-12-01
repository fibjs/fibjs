// X509Certificate: parsing, inspection, verification and CSR generation.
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
    describe('X509Certificate', () => {
        const cert = readKey('agent1-cert.pem');
        const key = readKey('agent1-key.pem');
        const ca = readKey('ca1-cert.pem');

        const privateKey = crypto.createPrivateKey(key);

        const subjectCheck = `C=US\nST=CA\nL=SF\nO=Joyent\nOU=Node.js\nCN=agent1\nemailAddress=ry@tinyclouds.org`;
        const issuerCheck = `C=US\nST=CA\nL=SF\nO=Joyent\nOU=Node.js\nCN=ca1\nemailAddress=ry@tinyclouds.org`;
        let infoAccessCheck = `OCSP - URI:http://ocsp.nodejs.org/\nCA Issuers - URI:http://ca.nodejs.org/ca.cert`;

        const der = Buffer.from(
            '308203e8308202d0a0030201020214147d36c1c2f74206de9fab5f2226d78adb00a42630' +
            '0d06092a864886f70d01010b0500307a310b3009060355040613025553310b3009060355' +
            '04080c024341310b300906035504070c025346310f300d060355040a0c064a6f79656e74' +
            '3110300e060355040b0c074e6f64652e6a73310c300a06035504030c036361313120301e' +
            '06092a864886f70d010901161172794074696e79636c6f7564732e6f72673020170d3232' +
            '303930333231343033375a180f32323936303631373231343033375a307d310b30090603' +
            '55040613025553310b300906035504080c024341310b300906035504070c025346310f30' +
            '0d060355040a0c064a6f79656e743110300e060355040b0c074e6f64652e6a73310f300d' +
            '06035504030c066167656e74313120301e06092a864886f70d010901161172794074696e' +
            '79636c6f7564732e6f726730820122300d06092a864886f70d01010105000382010f0030' +
            '82010a0282010100d456320afb20d3827093dc2c4284ed04dfbabd56e1ddae529e28b790' +
            'cd4256db273349f3735ffd337c7a6363ecca5a27b7f73dc7089a96c6d886db0c62388f1c' +
            'dd6a963afcd599d5800e587a11f908960f84ed50ba25a28303ecda6e684fbe7baedc9ce8' +
            '801327b1697af25097cee3f175e400984c0db6a8eb87be03b4cf94774ba56fffc8c63c68' +
            'd6adeb60abbe69a7b14ab6a6b9e7baa89b5adab8eb07897c07f6d4fa3d660dff574107d2' +
            '8e8f63467a788624c574197693e959cea1362ffae1bba10c8c0d88840abfef103631b2e8' +
            'f5c39b5548a7ea57e8a39f89291813f45a76c448033a2b7ed8403f4baa147cf35e2d2554' +
            'aa65ce49695797095bf4dc6b0203010001a361305f305d06082b06010505070101045130' +
            '4f302306082b060105050730018617687474703a2f2f6f6373702e6e6f64656a732e6f72' +
            '672f302806082b06010505073002861c687474703a2f2f63612e6e6f64656a732e6f7267' +
            '2f63612e63657274300d06092a864886f70d01010b05000382010100c3349810632ccb7d' +
            'a585de3ed51e34ed154f0f7215608cf2701c00eda444dc2427072c8aca4da6472c1d9e68' +
            'f177f99a90a8b5dbf3884586d61cb1c14ea7016c8d38b70d1b46b42947db30edc1e9961e' +
            'd46c0f0e35da427bfbe52900771817e733b371adf19e12137235141a34347db0dfc05579' +
            '8b1f269f3bdf5e30ce35d1339d56bb3c570de9096215433047f87ca42447b44e7e6b5d0e' +
            '48f7894ab186f85b6b1a74561b520952fea888617f32f582afce1111581cd63efcc68986' +
            '00d248bb684dedb9c3d6710c38de9e9bc21f9c3394b729d5f707d64ea890603e5989f8fa' +
            '59c19ad1a00732e7adc851b89487cc00799dde068aa64b3b8fd976e8bc113ef2',
            'hex');

        var x509;
        var ca_cert;

        it('new X509Certificate', () => {
            x509 = new crypto.X509Certificate(cert);
            ca_cert = new crypto.X509Certificate(ca);
        });

        if (isFibjs) it('chain', () => {
            const pems = cert + ca + ca1 + ca2 + ca3;

            var chain = new crypto.X509Certificate(pems);
            assert.equal(chain.pem, pems);

            var chain = new crypto.X509Certificate([cert + ca, ca1 + ca2 + ca3]);
            assert.equal(chain.pem, pems);

            var chain = new crypto.X509Certificate([cert, ca, ca1 + ca2 + ca3]);
            assert.equal(chain.pem, pems);

            var chain = new crypto.X509Certificate([cert, ca, "", ca1 + ca2 + ca3]);
            assert.equal(chain.pem, pems);

            var chain = new crypto.X509Certificate(["", cert, ca, ca1 + ca2 + ca3]);
            assert.equal(chain.pem, pems);
            assert.equal(chain.toString(), pems);

            assert.throws(() => {
                new crypto.X509Certificate("");
            }, { code: 'ERR_OSSL_NO_START_LINE' });

            assert.throws(() => {
                new crypto.X509Certificate([]);
            }, { code: 'ERR_OSSL_NO_START_LINE' });
        });

        it('accepts the PEM bytes', () => {
            const fromText = new crypto.X509Certificate(cert);
            const fromBuffer = new crypto.X509Certificate(Buffer.from(cert));
            assert.equal(fromBuffer.subject, fromText.subject);

            // the array form takes Buffer elements as well
            const chain = new crypto.X509Certificate([Buffer.from(cert), Buffer.from(ca), ca1 + ca2 + ca3]);
            assert.equal(chain.pem, cert + ca + ca1 + ca2 + ca3);
        });

        it('ca', () => {
            assert(!x509.ca);
        });

        it('subject', () => {
            assert.equal(x509.subject, subjectCheck);
        });

        it('issuer', () => {
            assert.equal(x509.issuer, issuerCheck);
        });

        it('infoAccess', () => {
            assert.equal(x509.infoAccess, infoAccessCheck);
        });

        it('validFrom/validTo', () => {
            assert.equal(x509.validFrom, 'Sep  3 21:40:37 2022 GMT');
            assert.equal(x509.validTo, 'Jun 17 21:40:37 2296 GMT');
        });

        it('serialNumber', () => {
            assert.equal(x509.serialNumber, '147D36C1C2F74206DE9FAB5F2226D78ADB00A426');
        });

        it('fingerprints', () => {
            assert.equal(x509.fingerprint,
                '8B:89:16:C4:99:87:D2:13:1A:64:94:36:38:A5:32:01:F0:95:3B:53');
            assert.equal(x509.fingerprint256,
                '2C:62:59:16:91:89:AB:90:6A:3E:98:88:A6:D3:C5:58:58:6C:AE:FF:9C:33:' +
                '22:7C:B6:77:D3:34:E7:53:4B:05'
            );
            assert.equal(x509.fingerprint512,
                '0B:6F:D0:4D:6B:22:53:99:66:62:51:2D:2C:96:F2:58:3F:95:1C:CC:4C:44:' +
                '9D:B5:59:AA:AD:A8:F6:2A:24:8A:BB:06:A5:26:42:52:30:A3:37:61:30:A9:' +
                '5A:42:63:E0:21:2F:D6:70:63:07:96:6F:27:A7:78:12:08:02:7A:8B'
            );
        });

        it('publicKey', () => {
            assert(x509.publicKey);
            assert.equal(x509.publicKey.type, 'public');
        });

        it('raw', () => {
            assert.deepEqual(x509.raw, der);
        });

        it('toString', () => {
            assert.equal(x509.toString().replaceAll('\r\n', '\n'),
                cert.toString().replaceAll('\r\n', '\n'));
        });

        it('checkPrivateKey', () => {
            assert(x509.checkPrivateKey(privateKey));
            assert.throws(() => x509.checkPrivateKey(x509.publicKey), { name: 'TypeError', number: 20004 });
        });

        it('checkIP', () => {
            assert.equal(x509.checkIP('127.0.0.1'), undefined);
            assert.equal(x509.checkIP('::'), undefined);

            assert.throws(() => x509.checkIP('[::]'), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });
        });

        it('checkHost', () => {
            assert.equal(x509.checkHost('agent1'), 'agent1');
            assert.equal(x509.checkHost('agent2'), undefined);

            assert.throws(() => x509.checkHost('agent\x001'), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });

            [
                'wildcards',
                'partialWildcards',
                'multiLabelWildcards',
                'singleLabelSubdomains',
            ].forEach((key) => {
                [1, '', {}].forEach((i) => {
                    assert.throws(() => x509.checkHost('agent1', { [key]: i }), { name: 'TypeError', number: 20005 });
                });
            });
        });

        it('checkEmail', () => {
            assert.equal(x509.checkEmail('ry@tinyclouds.org'), 'ry@tinyclouds.org');
            assert.equal(x509.checkEmail('sally@example.com'), undefined);

            assert.throws(() => x509.checkEmail('not\x00hing'), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });
        });

        if (isFibjs)
            it('checkHost/checkEmail fall back to the subject DN', () => {
                const key = crypto.createPrivateKey(rsa4096_pem);
                const crt = crypto.createCertificateRequest({
                    key,
                    subject: {
                        CN: 'cn.only.example',
                        emailAddress: 'user@example.com'
                    }
                }).issue({ key, days: 1 });

                assert.equal(crt.subjectAltName, undefined);
                assert.equal(crt.checkHost('cn.only.example'), 'cn.only.example');
                assert.equal(crt.checkHost('other.example'), undefined);
                assert.equal(crt.checkEmail('user@example.com'), 'user@example.com');
                assert.equal(crt.checkEmail('other@example.com'), undefined);
            });

        it('checkIssued/verify', () => {
            assert(x509.verify(ca_cert.publicKey));
            assert(!x509.verify(x509.publicKey));
        });

        it('verify', () => {
            assert(x509.verify(ca_cert.publicKey));
            assert(!x509.verify(x509.publicKey));
        });

        it('subjectAltName', () => {
            const expectedSANs = [
                'DNS:"good.example.com\\u002c DNS:evil.example.com"',
                'URI:http://example.com/',
                'URI:http://example.com/?a=b&c=d',
                'URI:"http://example.com/a\\u002cb"',
                'URI:http://example.com/a%2Cb',
                'URI:"http://example.com/a\\u002c DNS:good.example.com"',
                'DNS:"ex\\u00e4mple.com"',
                'DNS:"\\"evil.example.com\\""',
                'IP Address:8.8.8.8',
                'IP Address:8.8.4.4',
                'IP Address:<invalid length=5>',
                'IP Address:<invalid length=6>',
                'IP Address:A0B:C0D:E0F:0:0:0:7A7B:7C7D',
                'email:foo@example.com',
                'email:"foo@example.com\\u002c DNS:good.example.com"',
                'DirName:"L=Hannover\\u002cC=DE"',
                'DirName:"L=München\\u002cC=DE"',
                'DirName:"L=Berlin\\\\\\u002c DNS:good.example.com\\u002cC=DE"',
                'DirName:"L=Berlin\\\\\\u002c DNS:good.example.com\\u0000' +
                'evil.example.com\\u002cC=DE"',
                'DirName:"L=Berlin\\\\\\u002c DNS:good.example.com\\\\\\\\\\u0000' +
                'evil.example.com\\u002cC=DE"',
                'DirName:"L=Berlin\\u000d\\u000a\\u002cC=DE"',
                'DirName:"L=Berlin/CN=good.example.com\\u002cC=DE"',
                'Registered ID:1.2.840.113549.1.1.11',
                'Registered ID:1.3.9999.12.34',
                'othername:XmppAddr:abc123',
                'othername:"XmppAddr:abc123\\u002c DNS:good.example.com"',
                'othername:"XmppAddr:good.example.com\\u0000abc123"',
                'othername:<unsupported>',
                'othername:SRVName:abc123',
                'othername:<unsupported>',
                'othername:"SRVName:abc\\u0000def"',
            ];

            for (let i = 0; i < expectedSANs.length; i++) {
                const pem = readSync(`x509-escaping/alt-${i}-cert.pem`, 'utf8');
                const cert = new crypto.X509Certificate(pem);
                assert.equal(cert.subjectAltName, expectedSANs[i]);
            }
        });

        it('infoAccess', () => {
            const expectedInfoAccess = [
                'OCSP - URI:"http://good.example.com/\\u000a' +
                'OCSP - URI:http://evil.example.com/"',
                'CA Issuers - URI:"http://ca.example.com/\\u000a' +
                'OCSP - URI:http://evil.example.com"\n' +
                'OCSP - DNS:"good.example.com\\u000a' +
                'OCSP - URI:http://ca.nodejs.org/ca.cert"',
                '1.3.9999.12.34 - URI:http://ca.example.com/',
                'OCSP - othername:XmppAddr:good.example.com\n' +
                'OCSP - othername:<unsupported>\n' +
                'OCSP - othername:SRVName:abc123',
                'OCSP - othername:"XmppAddr:good.example.com\\u0000abc123"'
            ];

            for (let i = 0; i < expectedInfoAccess.length; i++) {
                const pem = readSync(`x509-escaping/info-${i}-cert.pem`, 'utf8');
                const expected = expectedInfoAccess[i];

                const cert = new crypto.X509Certificate(pem);
                assert.equal(cert.infoAccess, expected);
            }
        });

        if (isFibjs)
            describe("X509CertificateRequest", () => {
                it("create rsa", () => {
                    var pk = crypto.createPrivateKey(rsa4096_pem);
                    var req = crypto.createCertificateRequest({
                        key: pk,
                        subject: {
                            C: "CN",
                            O: "baoz.cn",
                            CN: "baoz.me"
                        }
                    });
                    assert.equal(req.pem, req2);
                    assert.equal(req.toString(), req2);
                })

                it("create sm2", () => {
                    var pk = crypto.createPrivateKey(sm2_pem);
                    var req = crypto.createCertificateRequest({
                        key: pk,
                        subject: {
                            C: "CN",
                            O: "baoz.cn",
                            CN: "baoz.me"
                        }
                    });
                })

                it("info", () => {
                    var req = crypto.createCertificateRequest(req2);
                    assert.equal(req.subject, "C=CN\nO=baoz.cn\nCN=baoz.me");
                    assert.equal(req.publicKey.export({ type: 'spki', format: 'pem' }), pub_rsa4096_pem);
                });

                it("sm2 info", () => {
                    var req = crypto.createCertificateRequest(sm2_req);
                    assert.equal(req.subject, "C=CN\nO=baoz.cn\nCN=baoz.me");
                    assert.equal(req.publicKey.export({ type: 'spki', format: 'pem' }), pub_sm2_pem);
                });

                it("issue", () => {
                    var pk = crypto.createPrivateKey(rsa4096_pem);
                    var req = crypto.createCertificateRequest({
                        key: pk,
                        subject: {
                            C: "CN",
                            O: "baoz.cn",
                            CN: "baoz.me"
                        }
                    });

                    var cert = req.issue({
                        key: pk,
                        issuer: {
                            commonName: 'ca.com',
                            countryName: 'US',
                            localityName: 'CA',
                            organizationName: 'example',
                            stateOrProvinceName: 'CA',
                        }
                    });

                    assert.equal(cert.issuer, "CN=ca.com\nC=US\nL=CA\nO=example\nST=CA");
                });

                it("ca", () => {
                    var pk = crypto.createPrivateKey(rsa4096_pem);
                    var req = crypto.createCertificateRequest({ key: pk });

                    assert.deepEqual(req.issue({
                        key: pk,
                        ca: true
                    }).ca, true);

                    assert.deepEqual(req.issue({ key: pk }).ca, false);
                });

                it("pathlen", () => {
                    var pk = crypto.createPrivateKey(rsa4096_pem);
                    var req = crypto.createCertificateRequest({ key: pk });

                    assert.deepEqual(req.issue({
                        key: pk,
                        pathlen: 100
                    }).pathlen, 100);

                    assert.deepEqual(req.issue({ key: pk }).pathlen, -1);
                });

                it("days", () => {
                    var pk = crypto.createPrivateKey(rsa4096_pem);
                    var req = crypto.createCertificateRequest({ key: pk });

                    var cert = req.issue({
                        key: pk,
                        days: 100
                    });

                    assert.equal(new Date(cert.validTo) - new Date(cert.validFrom), 100 * 24 * 60 * 60 * 1000);
                });

                it("KeyUsage", () => {
                    var pk = crypto.createPrivateKey(rsa4096_pem);
                    var req = crypto.createCertificateRequest({
                        key: pk,
                        subject: {
                            C: "CN",
                            O: "baoz.cn",
                            CN: "baoz.me"
                        }
                    });

                    [
                        "digitalSignature",
                        "nonRepudiation",
                        "keyEncipherment",
                        "dataEncipherment",
                        "keyAgreement",
                        "keyCertSign",
                        "cRLSign",
                        "encipherOnly"
                    ].forEach((k) => {
                        var cert = req.issue({
                            key: pk,
                            keyUsage: [k]
                        });

                        assert.deepEqual(cert.keyUsage, [k]);
                    });
                });

                it("type", () => {
                    var pk = crypto.createPrivateKey(rsa4096_pem);
                    var req = crypto.createCertificateRequest({
                        key: pk,
                        subject: {
                            C: "CN",
                            O: "baoz.cn",
                            CN: "baoz.me"
                        }
                    });

                    [
                        "client",
                        "server",
                        "email",
                        "objsign",
                        "reserved",
                        "sslCA",
                        "emailCA",
                        "objCA"
                    ].forEach((k) => {
                        var cert = req.issue({
                            key: pk,
                            type: [k]
                        });

                        assert.deepEqual(cert.type, [k]);
                    });
                });

                describe("suites", () => {
                    var fl = fs.readdirSync(path.join(__dirname, 'req_files'));
                    fl.forEach((s) => {
                        if (s.match(/\.req/)) {
                            describe(s, () => {
                                var req;
                                it('load', () => {
                                    req = crypto.createCertificateRequest(fs.readFileSync(path.join(__dirname, 'req_files', s)));
                                });

                                it('pem', () => {
                                    assert.equal(req.pem, req);
                                });

                                it("import/export pem", () => {
                                    var s = req.pem;

                                    var req1 = crypto.createCertificateRequest(s);

                                    assert.equal(req1.pem, s);
                                    assert.equal(crypto.createCertificateRequest(s).pem, s);
                                });
                            });
                        }
                    });
                });
            });
    });
});

// The X509Certificate issuer union (X509Certificate|Buffer|String).
describe('the X509 parameter unions', () => {
    it('checkIssued accepts a certificate, a PEM string and a Buffer', () => {
        var caPem = fs.readFile(path.join(__dirname, 'cert_files', 'test-ca.crt'));
        var leafPem = fs.readFile(path.join(__dirname, 'cert_files', 'cert_example_multi.crt'));

        var ca = new crypto.X509Certificate(caPem);
        var leaf = new crypto.X509Certificate(leafPem);

        assert.isTrue(leaf.checkIssued(ca));
        assert.isTrue(leaf.checkIssued(caPem.toString()));
        assert.isTrue(leaf.checkIssued(caPem));
        assert.isFalse(leaf.checkIssued(leafPem));
    });
});
