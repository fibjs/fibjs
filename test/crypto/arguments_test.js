// Cross-cutting argument handling: codecs, string forms and typed option records.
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
    it("timingSafeEqual", () => {
        assert.strictEqual(
            crypto.timingSafeEqual(Buffer.from('foo'), Buffer.from('foo')),
            true
        );

        assert.strictEqual(
            crypto.timingSafeEqual(Buffer.from('foo'), Buffer.from('bar')),
            false
        );

        {
            const buf = crypto.randomBytes(16).buffer;
            const a1 = new Uint8Array(buf);
            const a2 = new Uint16Array(buf);
            const a3 = new Uint32Array(buf);

            for (const left of [a1, a2, a3]) {
                for (const right of [a1, a2, a3]) {
                    assert.strictEqual(crypto.timingSafeEqual(left, right), true);
                }
            }
        }

        {
            const cmp = (fn) => (a, b) => a.every((x, i) => fn(x, b[i]));
            const eq = cmp((a, b) => a === b);
            const is = cmp(Object.is);

            function test(a, b, { equal, sameValue, timingSafeEqual }) {
                // assert.strictEqual(eq(a, b), equal);
                assert.strictEqual(is(a, b), sameValue);
                assert.strictEqual(crypto.timingSafeEqual(a, b), timingSafeEqual);
            }

            test(new Float32Array([NaN]), new Float32Array([NaN]), {
                equal: false,
                sameValue: true,
                timingSafeEqual: true
            });

            test(new Float64Array([0]), new Float64Array([-0]), {
                equal: true,
                sameValue: false,
                timingSafeEqual: false
            });

            const x = new BigInt64Array([0x7ff0000000000001n, 0xfff0000000000001n]);
            test(new Float64Array(x.buffer), new Float64Array([NaN, NaN]), {
                equal: false,
                sameValue: true,
                timingSafeEqual: false
            });
        }

        assert.throws(() => crypto.timingSafeEqual(Buffer.from([1, 2, 3]), Buffer.from([1, 2])), { name: 'RangeError', number: 20011, code: 'ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH' });
        assert.throws(() => crypto.timingSafeEqual('not a buffer', Buffer.from([1, 2])), { name: 'RangeError', number: 20011, code: 'ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH' });
        assert.throws(() => crypto.timingSafeEqual(Buffer.from([1, 2]), 'not a buffer'), { name: 'RangeError', number: 20011, code: 'ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH' });
    });

    describe('key/codec argument dispatch', () => {
        it('getCipherInfo takes a name or a nid', () => {
            const info = crypto.getCipherInfo('aes-256-cbc');
            assert.strictEqual(info.name, 'aes-256-cbc');

            const byNid = crypto.getCipherInfo(info.nid);
            assert.strictEqual(byNid.name, 'aes-256-cbc');
            assert.strictEqual(byNid.nid, info.nid);

            // the string alternative comes first: a numeric string is a name
            assert.strictEqual(crypto.getCipherInfo('419'), undefined);
            assert.strictEqual(crypto.getCipherInfo(419).name, 'aes-128-cbc');

            assert.strictEqual(crypto.getCipherInfo(-1), undefined);
            assert.strictEqual(crypto.getCipherInfo(987654), undefined);
        });

        it('binary key options accept Uint8Array, DataView and ArrayBuffer', () => {
            const der = crypto.createPrivateKey(privatePem).export({ type: 'pkcs8', format: 'der' });
            const keys = [
                new Uint8Array(der),
                new DataView(der.buffer, der.byteOffset, der.byteLength),
                der.buffer.slice(der.byteOffset, der.byteOffset + der.byteLength)
            ];

            for (const key of keys) {
                const imported = crypto.createPrivateKey({ key, format: 'der', type: 'pkcs8' });
                assert.strictEqual(
                    imported.export({ type: 'pkcs8', format: 'der' }).equals(der), true);

                const sig = crypto.sign('sha256', Buffer.from('abc'),
                    { key, format: 'der', type: 'pkcs8' });
                assert.strictEqual(crypto.verify('sha256', Buffer.from('abc'), imported, sig), true);
            }
        });

        it('update(Buffer, codec) uses the bytes of the buffer', () => {
            const md5abc = '900150983cd24fb0d6963f7d28e17f72';
            const sha256abc = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

            assert.strictEqual(
                crypto.createHash('md5').update(Buffer.from('abc'), 'hex').digest('hex'),
                md5abc);
            assert.strictEqual(
                crypto.createHash('md5').update('abc').digest('hex'), md5abc);

            assert.strictEqual(
                crypto.createHmac('sha256', 'k').update(Buffer.from('abc'), 'hex').digest('hex'),
                crypto.createHmac('sha256', 'k').update('abc').digest('hex'));

            // a string keeps being decoded through the codec
            assert.strictEqual(
                crypto.createHash('sha256').update('616263', 'hex').digest('hex'),
                sha256abc);
        });

        // Node's createHmac takes an options object whose `encoding` decodes a
        // string key, so hex or base64 key material need not be pre-converted.
        describe('createHmac options', () => {
            it('options.encoding decodes a string key', () => {
                const from_opts = crypto.createHmac('sha256', '0011223344556677',
                    { encoding: 'hex' }).update('m').digest('hex');
                const from_buffer = crypto.createHmac('sha256',
                    Buffer.from('0011223344556677', 'hex')).update('m').digest('hex');

                assert.equal(from_opts, from_buffer);
            });

            it('defaults to utf8', () => {
                assert.equal(
                    crypto.createHmac('sha256', 'secret').update('m').digest('hex'),
                    crypto.createHmac('sha256', 'secret', {}).update('m').digest('hex'));
                assert.equal(
                    crypto.createHmac('sha256', 'secret', { encoding: 'utf8' })
                        .update('m').digest('hex'),
                    crypto.createHmac('sha256', Buffer.from('secret', 'utf8'))
                        .update('m').digest('hex'));
            });

            it('a hex key differs from its utf8 text', () => {
                assert.notEqual(
                    crypto.createHmac('sha256', '00112233', { encoding: 'hex' })
                        .update('m').digest('hex'),
                    crypto.createHmac('sha256', '00112233').update('m').digest('hex'));
            });

            it('ignores the encoding for a Buffer key', () => {
                assert.equal(
                    crypto.createHmac('sha256', Buffer.from('k'), { encoding: 'hex' })
                        .update('m').digest('hex'),
                    crypto.createHmac('sha256', Buffer.from('k')).update('m').digest('hex'));
            });

            it('names the invalid encoding field', () => {
                assert.throws(() => crypto.createHmac('sha256', 'secret', { encoding: 1 }),
                    /"encoding" argument must be of type string/);
            });
        });

        it('Sign/Verify.update(Buffer, codec) signs the buffer bytes', () => {
            const key = readKey('rsa_private.pem', 'ascii');
            const sig = crypto.createSign('SHA256').update(Buffer.from('abc'), 'hex').sign(key);
            const sig2 = crypto.createSign('SHA256').update('abc').sign(key);

            assert.strictEqual(Buffer.compare(Buffer.from(sig), Buffer.from(sig2)), 0);
            assert.strictEqual(
                crypto.createVerify('SHA256').update(Buffer.from('abc'), 'hex').verify(key, sig),
                true);
        });

        it('a secret key cannot sign, verify or derive', () => {
            // used to dereference a null EVP_PKEY and crash
            const secret = crypto.createSecretKey('k');

            assert.throws(() => crypto.createSign('sha256').update('abc').sign(secret),
                (e) => e.number === 20011 && /private key/.test(e.message));
            assert.throws(() => crypto.createVerify('sha256').update('abc').verify(secret, Buffer.from('x')),
                (e) => e.number === 20011 && /public or private key/.test(e.message));
            assert.throws(() => crypto.sign('sha256', Buffer.from('abc'), secret),
                (e) => e.number === 20011 && /private key/.test(e.message));
            assert.throws(() => crypto.verify('sha256', Buffer.from('abc'), secret, Buffer.from('x')),
                (e) => e.number === 20011 && /public or private key/.test(e.message));
            assert.throws(() => crypto.diffieHellman({ privateKey: secret, publicKey: secret }),
                (e) => e.number === 20011 && /private key/.test(e.message));
        });
    });

    // The binary arguments of the crypto module are declared as Buffer|String:
    // a string is the utf8 form of the bytes, if an encoding parameter is
    // declared it is used to decode the string, and a Buffer argument always
    // contributes its bytes as they are.

    describe('string forms of binary arguments', () => {
        it('cipher keys and ivs accept strings', () => {
            const key = '0123456789abcdef';
            const iv = 'fedcba9876543210';
            const encrypt = (k, v) => {
                const c = crypto.createCipheriv('aes-128-cbc', k, v);
                return c.update('payload', 'utf8', 'hex') + c.final('hex');
            };

            const byString = encrypt(key, iv);
            assert.strictEqual(byString, encrypt(Buffer.from(key), Buffer.from(iv)));

            const decipher = crypto.createDecipheriv('aes-128-cbc', key, iv);
            assert.strictEqual(decipher.update(byString, 'hex', 'utf8') + decipher.final('utf8'), 'payload');
        });

        it('KDF arguments accept strings as their utf8 bytes', () => {
            assert.strictEqual(
                crypto.hkdfSync('sha256', 'password', 'salt', 'info', 16).toString('hex'),
                crypto.hkdfSync('sha256', Buffer.from('password'), Buffer.from('salt'), Buffer.from('info'), 16).toString('hex'));
            assert.strictEqual(
                crypto.pbkdf2Sync('password', 'salt', 10, 16, 'sha256').toString('hex'),
                crypto.pbkdf2Sync(Buffer.from('password'), Buffer.from('salt'), 10, 16, 'sha256').toString('hex'));
            assert.strictEqual(
                crypto.scryptSync('password', 'salt', 16).toString('hex'),
                crypto.scryptSync(Buffer.from('password'), Buffer.from('salt'), 16).toString('hex'));
        });

        it('createSecretKey decodes a string with the declared encoding', () => {
            assert.strictEqual(crypto.createSecretKey('616263', 'hex').export().toString(), 'abc');
            assert.strictEqual(crypto.createSecretKey('abc').export().toString(), 'abc');
        });

        it('setAuthTag and setAAD decode strings with the declared encoding', { skip: !isFibjs }, () => {
            const key = Buffer.alloc(16, 1);
            const iv = Buffer.alloc(12, 2);
            const aad = Buffer.from('aabbccdd', 'hex');

            const encrypt = crypto.createCipheriv('aes-128-gcm', key, iv);
            encrypt.setAAD(aad);
            const ciphertext = encrypt.update('payload');
            encrypt.final();
            const tag = encrypt.getAuthTag();

            const byBuffer = crypto.createDecipheriv('aes-128-gcm', key, iv);
            byBuffer.setAAD(aad);
            byBuffer.setAuthTag(tag);
            assert.strictEqual(byBuffer.update(ciphertext).toString(), 'payload');

            const byString = crypto.createDecipheriv('aes-128-gcm', key, iv);
            byString.setAAD(aad.toString('hex'), { encoding: 'hex' });
            byString.setAuthTag(tag.toString('hex'), 'hex');
            assert.strictEqual(byString.update(ciphertext).toString(), 'payload');
        });

        it('randomFill accepts a string buffer', { skip: !isFibjs }, () => {
            assert.strictEqual(crypto.randomFillSync('abc').length, 3);

            const buf = Buffer.alloc(4);
            crypto.randomFillSync(buf, 1, 2);
            assert.strictEqual(buf.length, 4);
        });

        it('timingSafeEqual accepts strings as their utf8 bytes', { skip: !isFibjs }, () => {
            // fibjs declares Buffer|String here, node only accepts buffers
            assert.strictEqual(crypto.timingSafeEqual('ab', 'ab'), true);
            assert.strictEqual(crypto.timingSafeEqual(Buffer.from('ab'), 'ab'), true);
            assert.strictEqual(crypto.timingSafeEqual('ab', 'ac'), false);
            assert.throws(() => crypto.timingSafeEqual('ab', 'abc'), { name: 'RangeError', number: 20011, code: 'ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH' });
        });

        it('privateDecrypt decodes a string buffer only with an options key', { skip: !isFibjs }, () => {
            const key = readKey('rsa_private.pem', 'ascii');
            const pub = readKey('rsa_public.pem', 'ascii');
            const ciphertext = crypto.publicEncrypt(pub, Buffer.from('hello'));

            assert.strictEqual(
                crypto.privateDecrypt({ key: crypto.createPrivateKey(key), encoding: 'base64' },
                    ciphertext.toString('base64')).toString(),
                'hello');
            assert.throws(() => crypto.privateDecrypt(crypto.createPrivateKey(key), ciphertext.toString('base64')),
                { name: 'TypeError', number: 20005 });
        });

        it('bbs key and message unions accept buffers, key objects and strings', { skip: !isFibjs }, () => {
            const kp = crypto.generateKeyPair('Bls12381G2');
            const decode64 = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
            const rawPrivate = decode64(kp.privateKey.export({ format: 'jwk' }).d);
            const rawPublic = decode64(kp.publicKey.export({ format: 'jwk' }).x);

            const sig = crypto.bbsSign(['m1'], kp.privateKey);
            assert.strictEqual(crypto.bbsVerify(['m1'], kp.publicKey, sig), true);

            const sigRaw = crypto.bbsSign(['m1'], rawPrivate);
            assert.strictEqual(crypto.bbsVerify(['m1'], rawPublic, sigRaw), true);
            assert.strictEqual(crypto.bbsVerify([Buffer.from('m1')], rawPublic, sigRaw), true);

            const rawOptions = { format: 'raw', namedCurve: 'Bls12381G2' };
            const sigView = crypto.bbsSign(['m1'],
                { key: new Uint8Array(rawPrivate), ...rawOptions });
            assert.strictEqual(crypto.bbsVerify(['m1'],
                { key: new Uint8Array(rawPublic), ...rawOptions }, sigView), true);

            const messages = ['m1', 'm2', 'm3'];
            const proof = crypto.proofGen(crypto.bbsSign(messages, rawPrivate), messages, [0], rawPublic);
            assert.strictEqual(crypto.proofVerify(['m1'], [0], rawPublic, proof), true);
        });
    });
});

// The typed key records declare `key` as required: the rejection happens at
// the record boundary, before the native code, and names the field.
describe('the crypto required option records', () => {
    function missing(number, field) {
        return (err) => {
            assert.equal(err.number, number);
            assert.ok(err.message.indexOf(field) >= 0, err.message);
            return true;
        };
    }

    it('rejects a missing key in the key records', () => {
        assert.throws(() => crypto.createPrivateKey({}), missing(20002, 'key'));
        assert.throws(() => crypto.createPublicKey({}), missing(20002, 'key'));
        assert.throws(() => crypto.sign('sha256', 'data', {}), missing(20002, 'key'));
        assert.throws(() => crypto.publicEncrypt({}, Buffer.from('x')), missing(20002, 'key'));
        assert.throws(() => crypto.createCertificateRequest({}), missing(20002, 'key'));
    });

    it('requires both keys in DiffieHellmanOptions', () => {
        assert.throws(() => crypto.diffieHellman({}), missing(20002, 'privateKey'));

        var key = crypto.createPrivateKey(privatePem);
        assert.throws(() => crypto.diffieHellman({ privateKey: key }), missing(20002, 'publicKey'));
    });
});
