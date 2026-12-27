/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "crypto.h"


namespace fibjs {
class Options_crypto_createHmac_options : public obj_base {
public:
    LOAD_OPTIONS(Options_crypto_createHmac_options, (encoding));

public:
    std::optional<exlib::string> encoding = "utf8";
};

class Options_crypto_getCipherInfo_options : public obj_base {
public:
    LOAD_OPTIONS(Options_crypto_getCipherInfo_options, (keyLength)(ivLength));

public:
    std::optional<int32_t> keyLength;
    std::optional<int32_t> ivLength;
};

class Options_crypto_createCipher_options : public obj_base {
public:
    LOAD_OPTIONS(Options_crypto_createCipher_options, (authTagLength));

public:
    std::optional<int32_t> authTagLength;
};

class Options_crypto_createCipheriv_options : public obj_base {
public:
    LOAD_OPTIONS(Options_crypto_createCipheriv_options, (authTagLength));

public:
    std::optional<int32_t> authTagLength;
};

class Options_crypto_createDecipher_options : public obj_base {
public:
    LOAD_OPTIONS(Options_crypto_createDecipher_options, (authTagLength));

public:
    std::optional<int32_t> authTagLength;
};

class Options_crypto_createDecipheriv_options : public obj_base {
public:
    LOAD_OPTIONS(Options_crypto_createDecipheriv_options, (authTagLength));

public:
    std::optional<int32_t> authTagLength;
};

class Options_crypto_randomUUID_options : public obj_base {
public:
    LOAD_OPTIONS(Options_crypto_randomUUID_options, (disableEntropyCache));

public:
    std::optional<bool> disableEntropyCache = false;
};

class Options_crypto_scrypt_options : public obj_base {
public:
    LOAD_OPTIONS(Options_crypto_scrypt_options, (N)(r)(p)(maxmem));

public:
    std::optional<int64_t> N = 16384LL;
    std::optional<int32_t> r = 8;
    std::optional<int32_t> p = 1;
    std::optional<int64_t> maxmem = 33554432LL;
};

inline ClassInfo& crypto_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "getHashes", s_static_getHashes, true, ClassData::ASYNC_SYNC },
        { "createECDH", s_static_createECDH, true, ClassData::ASYNC_SYNC },
        { "createHash", s_static_createHash, true, ClassData::ASYNC_SYNC },
        { "createHmac", s_static_createHmac, true, ClassData::ASYNC_SYNC },
        { "getCiphers", s_static_getCiphers, true, ClassData::ASYNC_SYNC },
        { "getCipherInfo", s_static_getCipherInfo, true, ClassData::ASYNC_SYNC },
        { "createCipher", s_static_createCipher, true, ClassData::ASYNC_SYNC },
        { "createCipheriv", s_static_createCipheriv, true, ClassData::ASYNC_SYNC },
        { "createDecipher", s_static_createDecipher, true, ClassData::ASYNC_SYNC },
        { "createDecipheriv", s_static_createDecipheriv, true, ClassData::ASYNC_SYNC },
        { "getCurves", s_static_getCurves, true, ClassData::ASYNC_SYNC },
        { "getKeyTypes", s_static_getKeyTypes, true, ClassData::ASYNC_SYNC },
        { "createPrivateKey", s_static_createPrivateKey, true, ClassData::ASYNC_SYNC },
        { "createPublicKey", s_static_createPublicKey, true, ClassData::ASYNC_SYNC },
        { "createSign", s_static_createSign, true, ClassData::ASYNC_SYNC },
        { "createVerify", s_static_createVerify, true, ClassData::ASYNC_SYNC },
        { "createSecretKey", s_static_createSecretKey, true, ClassData::ASYNC_SYNC },
        { "createCertificateRequest", s_static_createCertificateRequest, true, ClassData::ASYNC_SYNC },
        { "generateX509Certificate", s_static_generateX509Certificate, true, ClassData::ASYNC_ASYNC },
        { "diffieHellman", s_static_diffieHellman, true, ClassData::ASYNC_SYNC },
        { "hash", s_static_hash, true, ClassData::ASYNC_SYNC },
        { "randomBytes", s_static_randomBytes, true, ClassData::ASYNC_ASYNC },
        { "randomBytesSync", s_static_randomBytesSync, true, ClassData::ASYNC_SYNC },
        { "randomFill", s_static_randomFill, true, ClassData::ASYNC_ASYNC },
        { "getRandomValues", s_static_getRandomValues, true, ClassData::ASYNC_SYNC },
        { "randomUUID", s_static_randomUUID, true, ClassData::ASYNC_SYNC },
        { "randomInt", s_static_randomInt, true, ClassData::ASYNC_SYNC },
        { "getFips", s_static_getFips, true, ClassData::ASYNC_SYNC },
        { "generateKeyPair", s_static_generateKeyPair, true, ClassData::ASYNC_ASYNC },
        { "hkdf", s_static_hkdf, true, ClassData::ASYNC_ASYNC },
        { "pbkdf2", s_static_pbkdf2, true, ClassData::ASYNC_ASYNC },
        { "scrypt", s_static_scrypt, true, ClassData::ASYNC_ASYNC },
        { "privateDecrypt", s_static_privateDecrypt, true, ClassData::ASYNC_SYNC },
        { "privateEncrypt", s_static_privateEncrypt, true, ClassData::ASYNC_SYNC },
        { "publicDecrypt", s_static_publicDecrypt, true, ClassData::ASYNC_SYNC },
        { "publicEncrypt", s_static_publicEncrypt, true, ClassData::ASYNC_SYNC },
        { "encapsulate", s_static_encapsulate, true, ClassData::ASYNC_ASYNC },
        { "decapsulate", s_static_decapsulate, true, ClassData::ASYNC_ASYNC },
        { "sign", s_static_sign, true, ClassData::ASYNC_ASYNC },
        { "verify", s_static_verify, true, ClassData::ASYNC_ASYNC },
        { "timingSafeEqual", s_static_timingSafeEqual, true, ClassData::ASYNC_SYNC },
        { "bbsSign", s_static_bbsSign, true, ClassData::ASYNC_ASYNC },
        { "bbsVerify", s_static_bbsVerify, true, ClassData::ASYNC_ASYNC },
        { "proofGen", s_static_proofGen, true, ClassData::ASYNC_ASYNC },
        { "proofVerify", s_static_proofVerify, true, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "constants", crypto_constants_base::class_info },
        { "KeyObject", KeyObject_base::class_info },
        { "X509Certificate", X509Certificate_base::class_info },
        { "Hash", Digest_base::class_info },
        { "Hmac", Digest_base::class_info },
        { "Sign", Sign_base::class_info },
        { "Verify", Verify_base::class_info },
        { "ECDH", ECDH_base::class_info },
        { "webcrypto", webcrypto_base::class_info },
        { "subtle", subtle_base::class_info }
    };

    static ClassData s_cd = {
        "crypto", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void crypto_base::s_static_getHashes(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = getHashes(vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_createECDH(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ECDH_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "curve");

    ARG_NAMED(exlib::string, 0, "curve");

    hr = createECDH(v0, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_createHash(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Digest_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "algo");

    ARG_NAMED(exlib::string, 0, "algo");

    hr = createHash(v0, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_createHmac(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Digest_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "key");

    ARG_NAMED(exlib::string, 0, "algo");
    ARG(Union_createHmac_key, 1);
    OPT_ARG_NAMED(obj_ptr<Options_crypto_createHmac_options>, 2, new Options_crypto_createHmac_options(), "options");

    hr = createHmac(v0, v1, (Options_crypto_createHmac_options*)v2, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_getCiphers(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = getCiphers(vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_getCipherInfo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<GetCipherInfoType> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "nameOrNid");

    ARG(Union_getCipherInfo_nameOrNid, 0);
    OPT_ARG_NAMED(obj_ptr<Options_crypto_getCipherInfo_options>, 1, new Options_crypto_getCipherInfo_options(), "options");

    hr = getCipherInfo(v0, (Options_crypto_getCipherInfo_options*)v1, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_createCipher(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Cipher_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "key");

    ARG_NAMED(exlib::string, 0, "algorithm");
    ARG(Union_createCipher_key, 1);
    OPT_ARG_NAMED(obj_ptr<Options_crypto_createCipher_options>, 2, new Options_crypto_createCipher_options(), "options");

    hr = createCipher(v0, v1, (Options_crypto_createCipher_options*)v2, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_createCipheriv(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Cipher_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(4, 3, "iv");

    ARG_NAMED(exlib::string, 0, "algorithm");
    ARG(Union_createCipheriv_key, 1);
    ARG(Union_createCipheriv_iv, 2);
    OPT_ARG_NAMED(obj_ptr<Options_crypto_createCipheriv_options>, 3, new Options_crypto_createCipheriv_options(), "options");

    hr = createCipheriv(v0, v1, v2, (Options_crypto_createCipheriv_options*)v3, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_createDecipher(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Cipher_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "key");

    ARG_NAMED(exlib::string, 0, "algorithm");
    ARG(Union_createDecipher_key, 1);
    OPT_ARG_NAMED(obj_ptr<Options_crypto_createDecipher_options>, 2, new Options_crypto_createDecipher_options(), "options");

    hr = createDecipher(v0, v1, (Options_crypto_createDecipher_options*)v2, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_createDecipheriv(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Cipher_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(4, 3, "iv");

    ARG_NAMED(exlib::string, 0, "algorithm");
    ARG(Union_createDecipheriv_key, 1);
    ARG(Union_createDecipheriv_iv, 2);
    OPT_ARG_NAMED(obj_ptr<Options_crypto_createDecipheriv_options>, 3, new Options_crypto_createDecipheriv_options(), "options");

    hr = createDecipheriv(v0, v1, v2, (Options_crypto_createDecipheriv_options*)v3, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_getCurves(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = getCurves(vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_getKeyTypes(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = getKeyTypes(vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_createPrivateKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<KeyObject_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "key");

    ARG_NAMED(obj_ptr<KeyOptions>, 0, "key");

    hr = createPrivateKey((KeyOptions*)v0, vr);

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_createPrivateKey_key, 0);

    hr = createPrivateKey(v0, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_createPublicKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<KeyObject_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "key");

    ARG_NAMED(obj_ptr<KeyOptions>, 0, "key");

    hr = createPublicKey((KeyOptions*)v0, vr);

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_createPublicKey_key, 0);

    hr = createPublicKey(v0, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_createSign(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Sign_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "algorithm");

    ARG_NAMED(exlib::string, 0, "algorithm");
    OPT_ARG_NAMED(obj_ptr<SignCreateOptions>, 1, new SignCreateOptions(), "options");

    hr = createSign(v0, (SignCreateOptions*)v1, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_createVerify(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Verify_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "algorithm");

    ARG_NAMED(exlib::string, 0, "algorithm");
    OPT_ARG_NAMED(obj_ptr<SignCreateOptions>, 1, new SignCreateOptions(), "options");

    hr = createVerify(v0, (SignCreateOptions*)v1, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_createSecretKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<KeyObject_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "key");

    ARG(Union_createSecretKey_key, 0);
    OPT_ARG_NAMED(exlib::string, 1, "utf8", "encoding");

    hr = createSecretKey(v0, v1, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_createCertificateRequest(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<X509CertificateRequest_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "csr");

    ARG_NAMED(obj_ptr<CertificateRequestOptions>, 0, "csr");

    hr = createCertificateRequest((CertificateRequestOptions*)v0, vr);

    METHOD_OVER_NAMED(1, 1, "csr");

    ARG(Union_createCertificateRequest_csr, 0);

    hr = createCertificateRequest(v0, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_generateX509Certificate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<X509Certificate_base> vr;

    ASYNC_METHOD_ENTER("crypto.generateX509Certificate");

    METHOD_OVER_NAMED(1, 1, "options");

    ARG_NAMED(obj_ptr<GenerateX509CertificateOptions>, 0, "options");

    if (!cb.IsEmpty())
        hr = acb_generateX509Certificate(v0, cb, args);
    else
        hr = ac_generateX509Certificate(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void crypto_base::s_static_diffieHellman(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "options");

    ARG_NAMED(obj_ptr<DiffieHellmanOptions>, 0, "options");

    hr = diffieHellman((DiffieHellmanOptions*)v0, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_hash(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_hash_ret vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "data");

    ARG_NAMED(exlib::string, 0, "algorithm");
    ARG(Union_hash_data, 1);
    OPT_ARG_NAMED(exlib::string, 2, "hex", "outputEncoding");

    hr = hash(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_randomBytes(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("crypto.randomBytes");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 16, "size");

    if (!cb.IsEmpty())
        hr = acb_randomBytes(v0, cb, args);
    else
        hr = ac_randomBytes(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void crypto_base::s_static_randomBytesSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 16, "size");

    hr = randomBytesSync(v0, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_randomFill(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("crypto.randomFill");

    METHOD_OVER_NAMED(3, 1, "buffer");

    ARG(Union_randomFill_buffer, 0);
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");
    OPT_ARG_NAMED(int32_t, 2, -1, "size");

    if (!cb.IsEmpty())
        hr = acb_randomFill(v0, v1, v2, cb, args);
    else
        hr = ac_randomFill(v0, v1, v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void crypto_base::s_static_getRandomValues(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::TypedArray> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "data");

    ARG_NAMED(v8::Local<v8::TypedArray>, 0, "data");

    hr = getRandomValues(v0, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_randomUUID(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<Options_crypto_randomUUID_options>, 0, new Options_crypto_randomUUID_options(), "options");

    hr = randomUUID((Options_crypto_randomUUID_options*)v0, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_randomInt(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "max");

    ARG_NAMED(double, 0, "max");

    hr = randomInt(v0, vr);

    METHOD_OVER_NAMED(2, 2, "max");

    ARG_NAMED(double, 0, "min");
    ARG_NAMED(double, 1, "max");

    hr = randomInt(v0, v1, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_getFips(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = getFips(vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_generateKeyPair(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<GenerateKeyPairType> vr;

    ASYNC_METHOD_ENTER("crypto.generateKeyPair");

    METHOD_OVER_NAMED(2, 1, "type");

    ARG_NAMED(exlib::string, 0, "type");
    OPT_ARG_NAMED(obj_ptr<GenerateKeyPairOptions>, 1, new GenerateKeyPairOptions(), "options");

    if (!cb.IsEmpty())
        hr = acb_generateKeyPair(v0, v1, cb, args);
    else
        hr = ac_generateKeyPair(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void crypto_base::s_static_hkdf(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("crypto.hkdf");

    METHOD_OVER_NAMED(5, 5, "size");

    ARG_NAMED(exlib::string, 0, "algoName");
    ARG(Union_hkdf_password, 1);
    ARG(Union_hkdf_salt, 2);
    ARG(Union_hkdf_info, 3);
    ARG_NAMED(int32_t, 4, "size");

    if (!cb.IsEmpty())
        hr = acb_hkdf(v0, v1, v2, v3, v4, cb, args);
    else
        hr = ac_hkdf(v0, v1, v2, v3, v4, vr);

    ASYNC_METHOD_RETURN();
}

inline void crypto_base::s_static_pbkdf2(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("crypto.pbkdf2");

    METHOD_OVER_NAMED(5, 5, "algoName");

    ARG(Union_pbkdf2_password, 0);
    ARG(Union_pbkdf2_salt, 1);
    ARG_NAMED(int32_t, 2, "iterations");
    ARG_NAMED(int32_t, 3, "size");
    ARG_NAMED(exlib::string, 4, "algoName");

    if (!cb.IsEmpty())
        hr = acb_pbkdf2(v0, v1, v2, v3, v4, cb, args);
    else
        hr = ac_pbkdf2(v0, v1, v2, v3, v4, vr);

    ASYNC_METHOD_RETURN();
}

inline void crypto_base::s_static_scrypt(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("crypto.scrypt");

    METHOD_OVER_NAMED(4, 3, "keylen");

    ARG(Union_scrypt_password, 0);
    ARG(Union_scrypt_salt, 1);
    ARG_NAMED(int32_t, 2, "keylen");
    OPT_ARG_NAMED(obj_ptr<Options_crypto_scrypt_options>, 3, new Options_crypto_scrypt_options(), "options");

    if (!cb.IsEmpty())
        hr = acb_scrypt(v0, v1, v2, v3, cb, args);
    else
        hr = ac_scrypt(v0, v1, v2, v3, vr);

    ASYNC_METHOD_RETURN();
}

inline void crypto_base::s_static_privateDecrypt(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "buffer");

    ARG_NAMED(obj_ptr<EncryptOptions>, 0, "privateKey");
    ARG(Union_privateDecrypt_buffer, 1);

    hr = privateDecrypt((EncryptOptions*)v0, v1, vr);

    METHOD_OVER_NAMED(2, 2, "buffer");

    ARG(Union_privateDecrypt_privateKey, 0);
    ARG(Union_privateDecrypt_buffer, 1);

    hr = privateDecrypt(v0, v1, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_privateEncrypt(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "buffer");

    ARG_NAMED(obj_ptr<EncryptOptions>, 0, "privateKey");
    ARG(Union_privateEncrypt_buffer, 1);

    hr = privateEncrypt((EncryptOptions*)v0, v1, vr);

    METHOD_OVER_NAMED(2, 2, "buffer");

    ARG(Union_privateEncrypt_privateKey, 0);
    ARG(Union_privateEncrypt_buffer, 1);

    hr = privateEncrypt(v0, v1, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_publicDecrypt(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "buffer");

    ARG_NAMED(obj_ptr<EncryptOptions>, 0, "publicKey");
    ARG(Union_publicDecrypt_buffer, 1);

    hr = publicDecrypt((EncryptOptions*)v0, v1, vr);

    METHOD_OVER_NAMED(2, 2, "buffer");

    ARG(Union_publicDecrypt_publicKey, 0);
    ARG(Union_publicDecrypt_buffer, 1);

    hr = publicDecrypt(v0, v1, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_publicEncrypt(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "buffer");

    ARG_NAMED(obj_ptr<EncryptOptions>, 0, "publicKey");
    ARG(Union_publicEncrypt_buffer, 1);

    hr = publicEncrypt((EncryptOptions*)v0, v1, vr);

    METHOD_OVER_NAMED(2, 2, "buffer");

    ARG(Union_publicEncrypt_publicKey, 0);
    ARG(Union_publicEncrypt_buffer, 1);

    hr = publicEncrypt(v0, v1, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_encapsulate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<EncapsulateType> vr;

    ASYNC_METHOD_ENTER("crypto.encapsulate");

    METHOD_OVER_NAMED(1, 1, "key");

    ARG_NAMED(obj_ptr<KeyOptions>, 0, "key");

    if (!cb.IsEmpty())
        hr = acb_encapsulate(v0, cb, args);
    else
        hr = ac_encapsulate(v0, vr);

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_encapsulate_key, 0);

    if (!cb.IsEmpty())
        hr = acb_encapsulate(v0, cb, args);
    else
        hr = ac_encapsulate(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void crypto_base::s_static_decapsulate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("crypto.decapsulate");

    METHOD_OVER_NAMED(2, 2, "ciphertext");

    ARG_NAMED(obj_ptr<KeyOptions>, 0, "key");
    ARG_NAMED(obj_ptr<Buffer_base>, 1, "ciphertext");

    if (!cb.IsEmpty())
        hr = acb_decapsulate(v0, v1.get(), cb, args);
    else
        hr = ac_decapsulate(v0, v1.get(), vr);

    METHOD_OVER_NAMED(2, 2, "ciphertext");

    ARG(Union_decapsulate_key, 0);
    ARG_NAMED(obj_ptr<Buffer_base>, 1, "ciphertext");

    if (!cb.IsEmpty())
        hr = acb_decapsulate(v0, v1.get(), cb, args);
    else
        hr = ac_decapsulate(v0, v1.get(), vr);

    ASYNC_METHOD_RETURN();
}

inline void crypto_base::s_static_sign(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("crypto.sign");

    METHOD_OVER_NAMED(3, 3, "key");

    ARG_NAMED(v8::Local<v8::Value>, 0, "algorithm");
    ARG(Union_sign_data, 1);
    ARG_NAMED(obj_ptr<SignOptions>, 2, "key");

    if (!cb.IsEmpty())
        hr = acb_sign(v0, v1, v2, cb, args);
    else
        hr = ac_sign(v0, v1, v2, vr);

    METHOD_OVER_NAMED(3, 3, "key");

    ARG_NAMED(v8::Local<v8::Value>, 0, "algorithm");
    ARG(Union_sign_data, 1);
    ARG(Union_sign_key, 2);

    if (!cb.IsEmpty())
        hr = acb_sign(v0, v1, v2, cb, args);
    else
        hr = ac_sign(v0, v1, v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void crypto_base::s_static_verify(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    ASYNC_METHOD_ENTER("crypto.verify");

    METHOD_OVER_NAMED(4, 4, "signature");

    ARG_NAMED(v8::Local<v8::Value>, 0, "algorithm");
    ARG(Union_verify_data, 1);
    ARG_NAMED(obj_ptr<SignOptions>, 2, "key");
    ARG(Union_verify_signature, 3);

    if (!cb.IsEmpty())
        hr = acb_verify(v0, v1, v2, v3, cb, args);
    else
        hr = ac_verify(v0, v1, v2, v3, vr);

    METHOD_OVER_NAMED(4, 4, "signature");

    ARG_NAMED(v8::Local<v8::Value>, 0, "algorithm");
    ARG(Union_verify_data, 1);
    ARG(Union_verify_key, 2);
    ARG(Union_verify_signature, 3);

    if (!cb.IsEmpty())
        hr = acb_verify(v0, v1, v2, v3, cb, args);
    else
        hr = ac_verify(v0, v1, v2, v3, vr);

    ASYNC_METHOD_RETURN();
}

inline void crypto_base::s_static_timingSafeEqual(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "b");

    ARG(Union_timingSafeEqual_a, 0);
    ARG(Union_timingSafeEqual_b, 1);

    hr = timingSafeEqual(v0, v1, vr);

    METHOD_RETURN();
}

inline void crypto_base::s_static_bbsSign(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("crypto.bbsSign");

    METHOD_OVER_NAMED(2, 2, "privateKey");

    ARG(std::vector<Union_bbsSign_messages>, 0);
    ARG_NAMED(obj_ptr<BbsOptions>, 1, "privateKey");

    if (!cb.IsEmpty())
        hr = acb_bbsSign(v0, v1, cb, args);
    else
        hr = ac_bbsSign(v0, v1, vr);

    METHOD_OVER_NAMED(2, 2, "privateKey");

    ARG(std::vector<Union_bbsSign_messages>, 0);
    ARG(Union_bbsSign_privateKey, 1);

    if (!cb.IsEmpty())
        hr = acb_bbsSign(v0, v1, cb, args);
    else
        hr = ac_bbsSign(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void crypto_base::s_static_bbsVerify(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    ASYNC_METHOD_ENTER("crypto.bbsVerify");

    METHOD_OVER_NAMED(3, 3, "signature");

    ARG(std::vector<Union_bbsVerify_messages>, 0);
    ARG_NAMED(obj_ptr<BbsOptions>, 1, "publicKey");
    ARG(Union_bbsVerify_signature, 2);

    if (!cb.IsEmpty())
        hr = acb_bbsVerify(v0, v1, v2, cb, args);
    else
        hr = ac_bbsVerify(v0, v1, v2, vr);

    METHOD_OVER_NAMED(3, 3, "signature");

    ARG(std::vector<Union_bbsVerify_messages>, 0);
    ARG(Union_bbsVerify_publicKey, 1);
    ARG(Union_bbsVerify_signature, 2);

    if (!cb.IsEmpty())
        hr = acb_bbsVerify(v0, v1, v2, cb, args);
    else
        hr = ac_bbsVerify(v0, v1, v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void crypto_base::s_static_proofGen(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_ENTER("crypto.proofGen");

    METHOD_OVER_NAMED(4, 4, "publicKey");

    ARG(Union_proofGen_signature, 0);
    ARG(std::vector<Union_proofGen_messages>, 1);
    ARG_NAMED(std::vector<int32_t>, 2, "index");
    ARG_NAMED(obj_ptr<BbsOptions>, 3, "publicKey");

    if (!cb.IsEmpty())
        hr = acb_proofGen(v0, v1, v2, v3, cb, args);
    else
        hr = ac_proofGen(v0, v1, v2, v3, vr);

    METHOD_OVER_NAMED(4, 4, "publicKey");

    ARG(Union_proofGen_signature, 0);
    ARG(std::vector<Union_proofGen_messages>, 1);
    ARG_NAMED(std::vector<int32_t>, 2, "index");
    ARG(Union_proofGen_publicKey, 3);

    if (!cb.IsEmpty())
        hr = acb_proofGen(v0, v1, v2, v3, cb, args);
    else
        hr = ac_proofGen(v0, v1, v2, v3, vr);

    ASYNC_METHOD_RETURN();
}

inline void crypto_base::s_static_proofVerify(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    ASYNC_METHOD_ENTER("crypto.proofVerify");

    METHOD_OVER_NAMED(4, 4, "proof");

    ARG(std::vector<Union_proofVerify_messages>, 0);
    ARG_NAMED(std::vector<int32_t>, 1, "index");
    ARG_NAMED(obj_ptr<BbsOptions>, 2, "publicKey");
    ARG(Union_proofVerify_proof, 3);

    if (!cb.IsEmpty())
        hr = acb_proofVerify(v0, v1, v2, v3, cb, args);
    else
        hr = ac_proofVerify(v0, v1, v2, v3, vr);

    METHOD_OVER_NAMED(4, 4, "proof");

    ARG(std::vector<Union_proofVerify_messages>, 0);
    ARG_NAMED(std::vector<int32_t>, 1, "index");
    ARG(Union_proofVerify_publicKey, 2);
    ARG(Union_proofVerify_proof, 3);

    if (!cb.IsEmpty())
        hr = acb_proofVerify(v0, v1, v2, v3, cb, args);
    else
        hr = ac_proofVerify(v0, v1, v2, v3, vr);

    ASYNC_METHOD_RETURN();
}

}
