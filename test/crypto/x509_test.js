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
var signCertificate = require('../_helpers/certificate').signCertificate;
var openssl = require('./_openssl_fixtures');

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

        it('multi-certificate PEM uses only the first certificate', { skip: !isFibjs }, () => {
            const pems = cert + ca + ca1 + ca2 + ca3;

            var chain = new crypto.X509Certificate(pems);
            assert.equal(chain.subject, x509.subject);
            assert.equal(chain.issuerCertificate, undefined);
            assert.equal(chain.toString().replaceAll('\r\n', '\n'),
                cert.toString().replaceAll('\r\n', '\n'));

            assert.throws(() => {
                new crypto.X509Certificate("");
            }, { code: 'ERR_OSSL_NO_START_LINE' });
        });

        it('accepts the PEM bytes', () => {
            const fromText = new crypto.X509Certificate(cert);
            const fromBuffer = new crypto.X509Certificate(Buffer.from(cert));
            assert.equal(fromBuffer.subject, fromText.subject);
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
            assert.strictEqual(x509.raw, x509.raw);
            assert.equal(new crypto.X509Certificate(der).subject, x509.subject);
        });

        it('subjectName/issuerName', () => {
            assert(Buffer.isBuffer(x509.subjectName.raw));
            assert(Buffer.isBuffer(x509.issuerName.raw));
            assert.equal(x509.subjectName.rdns[0][0].oid, '2.5.4.6');
            assert.equal(x509.subjectName.rdns[0][0].value, 'US');
            assert.equal(x509.subjectName.rdns[5][0].oid, '2.5.4.3');
            assert.equal(x509.subjectName.rdns[5][0].value, 'agent1');
            assert.equal(x509.issuerName.rdns[5][0].value, 'ca1');
        });

        it('version and valid dates', () => {
            assert.equal(x509.version, 3);
            assert(x509.validFromDate instanceof Date);
            assert.equal(x509.validFromDate.toISOString(), '2022-09-03T21:40:37.000Z');
            assert.equal(x509.validToDate.toISOString(), '2296-06-17T21:40:37.000Z');
        });

        it('signature', () => {
            assert.equal(x509.signature.algorithm.oid, '1.2.840.113549.1.1.11');
            assert.equal(x509.signature.algorithm.parameters.toString('hex'), '0500');
            assert.equal(x509.signature.value.length, 256);
            assert.equal(x509.signatureAlgorithm, 'sha256WithRSAEncryption');
            assert.equal(x509.signatureAlgorithmOid, '1.2.840.113549.1.1.11');

            const ecKey = crypto.createPrivateKey(ec256_pem);
            const ecCert = signCertificate(crypto.createCertificateRequest({
                key: ecKey,
                subject: { CN: 'ec.example.com' }
            }), { key: ecKey, issuer: { CN: 'ec.example.com' } });
            assert.equal('parameters' in ecCert.signature.algorithm, false);
        });

        it('extensions and tbs', () => {
            assert(Array.isArray(x509.extensions));
            const infoAccess = x509.extensions.find(ext => ext.oid === '1.3.6.1.5.5.7.1.1');
            assert(infoAccess);
            assert.equal(infoAccess.critical, false);
            assert(Buffer.isBuffer(infoAccess.value));
            assert.equal(x509.raw.subarray(0, x509.tbs.length).equals(x509.tbs), true);
        });

        it('toString', () => {
            assert.equal(x509.toString().replaceAll('\r\n', '\n'),
                cert.toString().replaceAll('\r\n', '\n'));
        });

        it('checkPrivateKey', () => {
            assert(x509.checkPrivateKey(privateKey));
            assert.throws(() => x509.checkPrivateKey(x509.publicKey), {
                name: 'TypeError',
                number: 20004,
                code: 'ERR_INVALID_ARG_VALUE',
                message: "The argument 'pkey' is invalid. Received PublicKeyObject [KeyObject] {}"
            });
        });

        it('checkIP', () => {
            assert.equal(x509.checkIP('127.0.0.1'), undefined);
            assert.equal(x509.checkIP('::'), undefined);

            assert.throws(() => x509.checkIP('[::]'), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE' });
        });

        it('checkHost', () => {
            assert.equal(x509.checkHost('agent1'), undefined);
            assert.equal(x509.checkHost('agent1', { subject: 'always' }), 'agent1');
            assert.equal(x509.checkHost('agent2'), undefined);

            const wildcard = new crypto.X509Certificate(
                fs.readFileSync(path.join(__dirname, 'cert_files', 'cert_example_wildcard.crt')));
            assert.equal(wildcard.checkHost('a.example.com', { subject: 'always' }), '*.example.com');
            // Underscores are accepted in the label matched by the wildcard.
            if (isFibjs)
                assert.equal(wildcard.checkHost('a_b.example.com', { subject: 'always' }), '*.example.com');
            assert.equal(wildcard.checkHost('a_b.example.com', { subject: 'always' }), '*.example.com');
            assert.equal(wildcard.checkHost('a.b.example.com', { subject: 'always' }), undefined);
            assert.equal(wildcard.checkHost('a.b.example.com', { subject: 'always', multiLabelWildcards: true }), '*.example.com');

            assert.throws(() => x509.checkHost('agent\x001'), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE', message: 'Invalid name' });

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

        it('keyUsage reads extended key usage OIDs', () => {
            const cert4 = new crypto.X509Certificate(readKey('agent4-cert.pem'));
            assert.deepEqual(cert4.keyUsage, ['1.3.6.1.5.5.7.3.2']);
            assert.equal(cert4.keyUsageBits, undefined);
        });

        it('checkEmail', () => {
            assert.equal(x509.checkEmail('ry@tinyclouds.org'), undefined);
            assert.equal(x509.checkEmail('ry@tinyclouds.org', { subject: 'always' }), 'ry@tinyclouds.org');
            assert.equal(x509.checkEmail('sally@example.com'), undefined);

            assert.throws(() => x509.checkEmail('not\x00hing'), { name: 'TypeError', number: 20011, code: 'ERR_INVALID_ARG_VALUE', message: 'Invalid name' });
        });

        if (isFibjs)
            it('checkHost/checkEmail only fall back to the subject DN on demand', () => {
                const key = crypto.createPrivateKey(rsa4096_pem);
                const crt = signCertificate(crypto.createCertificateRequest({
                    key,
                    subject: {
                        CN: 'cn.only.example',
                        emailAddress: 'user@example.com'
                    }
                }), { key, days: 1 });

                assert.equal(crt.subjectAltName, undefined);
                assert.equal(crt.checkHost('cn.only.example'), undefined);
                assert.equal(crt.checkHost('cn.only.example', { subject: 'always' }), 'cn.only.example');
                assert.equal(crt.checkHost('other.example'), undefined);
                assert.equal(crt.checkEmail('user@example.com'), undefined);
                assert.equal(crt.checkEmail('user@example.com', { subject: 'always' }), 'user@example.com');
                assert.equal(crt.checkEmail('other@example.com'), undefined);
            });

        it('checkIssued/verify', () => {
            assert(x509.verify(ca_cert.publicKey));
            assert(!x509.verify(x509.publicKey));
        });

        it('verify', () => {
            assert(x509.verify(ca_cert.publicKey));
            assert(!x509.verify(x509.publicKey));
            assert.throws(() => x509.verify(privateKey), {
                name: 'TypeError',
                number: 20004,
                code: 'ERR_INVALID_ARG_VALUE',
                message: "The argument 'pkey' is invalid. Received PrivateKeyObject [KeyObject] {}"
            });
        });

        it('toLegacyObject', () => {
            const legacy = x509.toLegacyObject();
            assert.deepEqual(legacy.subject, {
                C: 'US',
                ST: 'CA',
                L: 'SF',
                O: 'Joyent',
                OU: 'Node.js',
                CN: 'agent1',
                emailAddress: 'ry@tinyclouds.org'
            });
            assert.deepEqual(legacy.issuer, {
                C: 'US',
                ST: 'CA',
                L: 'SF',
                O: 'Joyent',
                OU: 'Node.js',
                CN: 'ca1',
                emailAddress: 'ry@tinyclouds.org'
            });
            assert.equal(legacy.ca, false);
            assert.equal(legacy.modulus.length, 512);
            assert.equal(legacy.exponent, '0x10001');
            assert.equal(Buffer.isBuffer(legacy.pubkey), true);
            assert.equal(legacy.pubkey.length, 294);
            assert.equal(legacy.bits, 2048);
            assert.equal(legacy.valid_from, x509.validFrom);
            assert.equal(legacy.valid_to, x509.validTo);
            assert.equal(legacy.fingerprint, x509.fingerprint);
            assert.equal(legacy.fingerprint256, x509.fingerprint256);
            assert.equal(legacy.fingerprint512, x509.fingerprint512);
            assert.equal(legacy.ext_key_usage, undefined);
            assert.equal(legacy.serialNumber, x509.serialNumber);
            assert.equal(legacy.raw.equals(x509.raw), true);
            assert.equal(legacy.asn1Curve, undefined);
            assert.equal(legacy.nistCurve, undefined);

            const { privateKey: ecKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
            const ecCert = signCertificate(crypto.createCertificateRequest({
                key: ecKey,
                subject: { CN: 'ec.example.com' }
            }), { key: ecKey, issuer: { CN: 'ec.example.com' } });
            const ecLegacy = ecCert.toLegacyObject();
            assert.equal(ecLegacy.modulus, undefined);
            assert.equal(ecLegacy.pubkey.length, 65);
            assert.equal(ecLegacy.bits, 256);
            assert.equal(ecLegacy.asn1Curve, 'prime256v1');
            assert.equal(ecLegacy.nistCurve, 'P-256');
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

                it("does not expose legacy members", () => {
                    var req = crypto.createCertificateRequest(req2);
                    assert.equal(req.pem, undefined);
                    assert.equal(req.issue, undefined);
                });

                it("inspection fields", () => {
                    var req = crypto.createCertificateRequest(req2);

                    assert.equal(req.version, 1);
                    assert.equal(Buffer.isBuffer(req.subjectName.raw), true);
                    assert.equal(req.subjectName.raw.length > 0, true);
                    assert.equal(req.subjectName.rdns[0][0].oid, '2.5.4.6');
                    assert.equal(req.subjectName.rdns[0][0].value, 'CN');
                    assert.equal(req.signature.algorithm.oid, '1.2.840.113549.1.1.11');
                    assert.equal(req.signatureAlgorithm, 'sha256WithRSAEncryption');
                    assert.equal(req.signatureAlgorithmOid, '1.2.840.113549.1.1.11');
                    assert.deepEqual(req.extensions, []);
                    assert(req.tbs.length < req.raw.length);
                    assert.equal(req.raw, req.raw);

                    var parsed = crypto.createCertificateRequest(req.raw);
                    assert.equal(parsed.subject, req.subject);
                    assert.equal(parsed.raw.equals(req.raw), true);
                });

                it("empty subject", () => {
                    var pk = crypto.createPrivateKey(rsa4096_pem);
                    var req = crypto.createCertificateRequest({ key: pk, subject: {} });

                    assert.equal(req.subject, '');
                    assert.deepEqual(req.subjectName.rdns, []);
                    assert.equal(req.raw.length > 0, true);
                });

                it("signs a certificate request", () => {
                    var pk = crypto.createPrivateKey(rsa4096_pem);
                    var req = crypto.createCertificateRequest({
                        key: pk,
                        subject: {
                            C: "CN",
                            O: "baoz.cn",
                            CN: "baoz.me"
                        }
                    });

                    var cert = signCertificate(req, {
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

                    assert.deepEqual(signCertificate(req, {
                        key: pk,
                        ca: true
                    }).ca, true);

                    assert.deepEqual(signCertificate(req, { key: pk }).ca, false);
                });

                it("pathlen", () => {
                    var pk = crypto.createPrivateKey(rsa4096_pem);
                    var req = crypto.createCertificateRequest({ key: pk });

                    assert.deepEqual(signCertificate(req, {
                        key: pk,
                        pathlen: 100
                    }).pathlen, 100);

                    assert.deepEqual(signCertificate(req, { key: pk }).pathlen, -1);
                });

                it("days", () => {
                    var pk = crypto.createPrivateKey(rsa4096_pem);
                    var req = crypto.createCertificateRequest({ key: pk });

                    var cert = signCertificate(req, {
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
                        var cert = signCertificate(req, {
                            key: pk,
                            keyUsage: [k]
                        });

                        assert.deepEqual(cert.keyUsageBits, [k]);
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
                        var cert = signCertificate(req, {
                            key: pk,
                            type: [k]
                        });

                        assert.deepEqual(cert.type, [k]);
                    });
                });

                describe("generateX509Certificate", () => {
                    function makeCA() {
                        var keys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
                        var ca = crypto.generateX509CertificateSync({
                            subject: [{ name: 'CN', value: 'Test CA' }],
                            publicKey: keys.publicKey,
                            serialNumber: 1n,
                            notBefore: new Date(new Date() - 1000),
                            notAfter: new Date(Date.now() + 86400000),
                            signature: { digest: 'sha256', key: keys.privateKey },
                            extensions: [
                                { type: 'basicConstraints', critical: true, ca: true },
                                { type: 'keyUsage', critical: true, usages: ['keyCertSign', 'crlSign'] },
                                { type: 'subjectKeyIdentifier', value: 'auto' },
                            ],
                        });
                        return { keys, ca };
                    }

                    it("direct self-signed CA", () => {
                        var { keys, ca } = makeCA();
                        assert.equal(ca.subject, 'CN=Test CA');
                        assert.equal(ca.issuer, 'CN=Test CA');
                        assert.equal(ca.ca, true);
                        assert.deepEqual(ca.keyUsageBits, ['keyCertSign', 'cRLSign']);
                        assert.equal(ca.checkPrivateKey(keys.privateKey), true);
                    });

                    it("signs a CSR object, PEM and DER", () => {
                        var { keys, ca } = makeCA();
                        var leafKeys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
                        var req = crypto.createCertificateRequest({
                            key: leafKeys.privateKey,
                            subject: { CN: 'example.com' },
                        });

                        function sign(csr) {
                            return crypto.generateX509CertificateSync({
                                csr,
                                extensions: [
                                    { type: 'basicConstraints', critical: true, ca: false },
                                    { type: 'keyUsage', critical: true, usages: ['digitalSignature'] },
                                    { type: 'extendedKeyUsage', usages: ['serverAuth'] },
                                    { type: 'subjectAltName', names: [{ type: 'dns', value: 'example.com' }] },
                                    { type: 'subjectKeyIdentifier', value: 'auto' },
                                    { type: 'authorityKeyIdentifier', value: 'auto' },
                                ],
                                serialNumber: 2n,
                                notBefore: new Date(new Date() - 1000),
                                notAfter: new Date(Date.now() + 86400000),
                                signature: { digest: 'sha256', key: keys.privateKey },
                                issuer: ca,
                            });
                        }

                        var fromObject = sign(req);
                        var fromPem = sign(req.toString());
                        var fromDer = sign(req.raw);

                        for (var cert of [fromObject, fromPem, fromDer]) {
                            assert.equal(cert.subject, 'CN=example.com');
                            assert.equal(cert.issuer, 'CN=Test CA');
                            assert.equal(cert.verify(keys.publicKey), true);
                            assert.equal(cert.checkPrivateKey(leafKeys.privateKey), true);
                            assert.equal(cert.subjectAltName, 'DNS:example.com');
                        }
                    });

                    it("does not copy CSR extensions by default", () => {
                        var { keys, ca } = makeCA();
                        var leafKeys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
                        var req = crypto.createCertificateRequest({
                            key: leafKeys.privateKey,
                            subject: { CN: 'no-ext.example.com' },
                        });
                        var cert = crypto.generateX509CertificateSync({
                            csr: req,
                            extensions: [],
                            serialNumber: 3n,
                            notBefore: new Date(new Date() - 1000),
                            notAfter: new Date(Date.now() + 86400000),
                            signature: { digest: 'sha256', key: keys.privateKey },
                            issuer: ca,
                        });
                        assert.deepEqual(cert.extensions, []);
                    });

                    it("supports all generated async forms", async () => {
                        var keys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
                        var options = {
                            subject: [{ name: 'CN', value: 'async.example.com' }],
                            publicKey: keys.publicKey,
                            serialNumber: 4n,
                            notBefore: new Date(),
                            notAfter: new Date(Date.now() + 86400000),
                            signature: { digest: 'sha256', key: keys.privateKey },
                        };

                        assert.equal(crypto.generateX509CertificateSync(options).subject,
                            'CN=async.example.com');
                        assert.equal((await crypto.generateX509CertificateAsync(options)).subject,
                            'CN=async.example.com');
                        assert.equal((await crypto.promises.generateX509Certificate(options)).subject,
                            'CN=async.example.com');

                        await new Promise((resolve, reject) => {
                            crypto.generateX509Certificate(options, (err, cert) => {
                                try {
                                    assert.ifError(err);
                                    assert.equal(cert.subject, 'CN=async.example.com');
                                    resolve();
                                } catch (e) {
                                    reject(e);
                                }
                            });
                        });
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
                                    assert.equal(req.toString(), req);
                                });

                                it("import/export pem", () => {
                                    var s = req.toString();

                                    var req1 = crypto.createCertificateRequest(s);

                                    assert.equal(req1.toString(), s);
                                    assert.equal(crypto.createCertificateRequest(s).toString(), s);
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

// Constants generated once with the OpenSSL command line. No test here runs
// the openssl executable; the CLI interop check remains a manual step.
describe('OpenSSL-generated X509 constants', () => {
    const ca = new crypto.X509Certificate(openssl.CA_CERT_PEM);
    const leaf = new crypto.X509Certificate(openssl.LEAF_CERT_PEM);
    const leafKey = crypto.createPrivateKey(openssl.LEAF_KEY_PEM);

    it('parses the OpenSSL CA and leaf', () => {
        assert.equal(ca.ca, true);
        assert.equal(ca.pathlen, -1);
        assert.ok(ca.subject.includes('CN=fibjs OpenSSL CA'));
        assert.ok(leaf.subject.includes('CN=localhost'));
        assert.ok(leaf.issuer.includes('CN=fibjs OpenSSL CA'));
        assert.ok(leaf.subjectAltName.includes('DNS:localhost'));
        assert.ok(leaf.subjectAltName.includes('IP Address:127.0.0.1'));
        assert.equal(leaf.checkIssued(ca), true);
        assert.equal(leaf.verify(ca.publicKey), true);
        assert.equal(leaf.checkPrivateKey(leafKey), true);
        assert.equal(leaf.checkHost('localhost'), 'localhost');
        assert.equal(leaf.checkIP('127.0.0.1'), '127.0.0.1');
    });

    it('parses the OpenSSL DER certificate and CSR', () => {
        const leafFromDer = new crypto.X509Certificate(openssl.LEAF_CERT_DER);
        assert.deepEqual(leafFromDer.raw, leaf.raw);

        const reqPem = crypto.createCertificateRequest(openssl.LEAF_CSR_PEM);
        const reqDer = crypto.createCertificateRequest(openssl.LEAF_CSR_DER);
        assert.deepEqual(reqDer.raw, reqPem.raw);
        assert.ok(reqPem.subject.includes('CN=localhost'));
        assert.equal(reqPem.checkPrivateKey(leafKey), true);
    });

    it('signs the OpenSSL CSR with the OpenSSL CA key', () => {
        const caKey = crypto.createPrivateKey(openssl.CA_KEY_PEM);
        const req = crypto.createCertificateRequest(openssl.LEAF_CSR_PEM);
        const issued = crypto.generateX509CertificateSync({
            csr: req,
            issuer: ca,
            serialNumber: 3n,
            notBefore: new Date(Date.now() - 1000),
            notAfter: new Date(Date.now() + 86400000),
            signature: { digest: 'sha256', key: caKey },
            extensions: [
                { type: 'basicConstraints', critical: true, ca: false },
                { type: 'keyUsage', critical: true, usages: ['digitalSignature', 'keyEncipherment'] },
                { type: 'extendedKeyUsage', usages: ['serverAuth'] },
                { type: 'subjectAltName', names: [
                    { type: 'dns', value: 'localhost' },
                    { type: 'ip', value: '127.0.0.1' },
                ] },
                { type: 'subjectKeyIdentifier', value: 'auto' },
                { type: 'authorityKeyIdentifier', value: 'auto' },
            ],
        });

        assert.ok(issued.subject.includes('CN=localhost'));
        assert.ok(issued.issuer.includes('CN=fibjs OpenSSL CA'));
        assert.equal(issued.checkIssued(ca), true);
        assert.equal(issued.verify(ca.publicKey), true);
        assert.equal(issued.checkPrivateKey(leafKey), true);
        assert.equal(issued.checkHost('localhost'), 'localhost');
        assert.equal(issued.checkIP('127.0.0.1'), '127.0.0.1');
        assert.equal(new crypto.X509Certificate(issued.toString()).raw.equals(issued.raw), true);
    });
});
