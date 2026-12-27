/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

/**
 @author Leo Hoo <lion@9465.net>
 */

#include "../object.h"
#include "../OrderedMap.h"
#include "ifs/MapTypes.h"
#include <boost/preprocessor.hpp>

namespace fibjs {

class crypto_constants_base;
class KeyObject_base;
class X509Certificate_base;
class Digest_base;
class Sign_base;
class Verify_base;
class ECDH_base;
class Buffer_base;
class Cipher_base;
class KeyOptions;
class SignCreateOptions;
class X509CertificateRequest_base;
class CertificateRequestOptions;
class GenerateX509CertificateOptions;
class DiffieHellmanOptions;
class GenerateKeyPairOptions;
class EncryptOptions;
class SignOptions;
class BbsOptions;
class webcrypto_base;
class subtle_base;
class Options_crypto_createHmac_options;
class Options_crypto_getCipherInfo_options;
class Options_crypto_createCipher_options;
class Options_crypto_createCipheriv_options;
class Options_crypto_createDecipher_options;
class Options_crypto_createDecipheriv_options;
class Options_crypto_randomUUID_options;
class Options_crypto_scrypt_options;

class crypto_base : public object_base {
    DECLARE_CLASS(crypto_base);

public:
    using Union_createHmac_key = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;
    using Union_getCipherInfo_nameOrNid = std::variant<exlib::string, int32_t>;
    using Union_createCipher_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_createCipheriv_key = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;
    using Union_createCipheriv_iv = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_createDecipher_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_createDecipheriv_key = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;
    using Union_createDecipheriv_iv = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_createPrivateKey_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_createPublicKey_key = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;
    using Union_createSecretKey_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_createCertificateRequest_csr = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_hash_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_hash_ret = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_randomFill_buffer = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_hkdf_password = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_hkdf_salt = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_hkdf_info = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_pbkdf2_password = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_pbkdf2_salt = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_scrypt_password = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_scrypt_salt = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_privateDecrypt_buffer = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_privateDecrypt_privateKey = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;
    using Union_privateEncrypt_buffer = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_privateEncrypt_privateKey = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;
    using Union_publicDecrypt_buffer = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_publicDecrypt_publicKey = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;
    using Union_publicEncrypt_buffer = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_publicEncrypt_publicKey = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;
    using Union_encapsulate_key = std::variant<obj_ptr<KeyObject_base>, obj_ptr<Buffer_base>, exlib::string>;
    using Union_decapsulate_key = std::variant<obj_ptr<KeyObject_base>, obj_ptr<Buffer_base>, exlib::string>;
    using Union_sign_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_sign_key = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;
    using Union_verify_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_verify_signature = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_verify_key = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;
    using Union_timingSafeEqual_a = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_timingSafeEqual_b = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_bbsSign_messages = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_bbsSign_privateKey = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;
    using Union_bbsVerify_messages = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_bbsVerify_signature = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_bbsVerify_publicKey = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;
    using Union_proofGen_signature = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_proofGen_messages = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_proofGen_publicKey = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;
    using Union_proofVerify_messages = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_proofVerify_proof = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_proofVerify_publicKey = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;

public:
    class GetCipherInfoType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("name"), GetReturnValue(isolate, name)).Check();
            retVal->Set(context, isolate->NewStringLiteral("nid"), GetReturnValue(isolate, nid)).Check();
            retVal->Set(context, isolate->NewStringLiteral("blockSize"), GetReturnValue(isolate, blockSize)).Check();
            retVal->Set(context, isolate->NewStringLiteral("ivLength"), GetReturnValue(isolate, ivLength)).Check();
            retVal->Set(context, isolate->NewStringLiteral("keyLength"), GetReturnValue(isolate, keyLength)).Check();
            retVal->Set(context, isolate->NewStringLiteral("mode"), GetReturnValue(isolate, mode)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, name));
            args.push_back(GetReturnValue(isolate, nid));
            args.push_back(GetReturnValue(isolate, blockSize));
            args.push_back(GetReturnValue(isolate, ivLength));
            args.push_back(GetReturnValue(isolate, keyLength));
            args.push_back(GetReturnValue(isolate, mode));
        }

    public:
        exlib::string name;
        int32_t nid;
        int32_t blockSize;
        int32_t ivLength;
        int32_t keyLength;
        exlib::string mode;
    };
    class GenerateKeyPairType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("publicKey"), GetReturnValue(isolate, publicKey)).Check();
            retVal->Set(context, isolate->NewStringLiteral("privateKey"), GetReturnValue(isolate, privateKey)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, publicKey));
            args.push_back(GetReturnValue(isolate, privateKey));
        }

    public:
        std::variant<obj_ptr<KeyObject_base>, obj_ptr<Buffer_base>, exlib::string, StringMap> publicKey;
        std::variant<obj_ptr<KeyObject_base>, obj_ptr<Buffer_base>, exlib::string, StringMap> privateKey;
    };
    class EncapsulateType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("sharedKey"), GetReturnValue(isolate, sharedKey)).Check();
            retVal->Set(context, isolate->NewStringLiteral("ciphertext"), GetReturnValue(isolate, ciphertext)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, sharedKey));
            args.push_back(GetReturnValue(isolate, ciphertext));
        }

    public:
        obj_ptr<Buffer_base> sharedKey;
        obj_ptr<Buffer_base> ciphertext;
    };

public:
    // crypto_base
    static result_t getHashes(std::vector<exlib::string>& retVal);
    static result_t createECDH(exlib::string curve, obj_ptr<ECDH_base>& retVal);
    static result_t createHash(exlib::string algo, obj_ptr<Digest_base>& retVal);
    static result_t createHmac(exlib::string algo, Union_createHmac_key key, Options_crypto_createHmac_options* options, obj_ptr<Digest_base>& retVal);
    static result_t getCiphers(std::vector<exlib::string>& retVal);
    static result_t getCipherInfo(Union_getCipherInfo_nameOrNid nameOrNid, Options_crypto_getCipherInfo_options* options, obj_ptr<GetCipherInfoType>& retVal);
    static result_t createCipher(exlib::string algorithm, Union_createCipher_key key, Options_crypto_createCipher_options* options, obj_ptr<Cipher_base>& retVal);
    static result_t createCipheriv(exlib::string algorithm, Union_createCipheriv_key key, Union_createCipheriv_iv iv, Options_crypto_createCipheriv_options* options, obj_ptr<Cipher_base>& retVal);
    static result_t createDecipher(exlib::string algorithm, Union_createDecipher_key key, Options_crypto_createDecipher_options* options, obj_ptr<Cipher_base>& retVal);
    static result_t createDecipheriv(exlib::string algorithm, Union_createDecipheriv_key key, Union_createDecipheriv_iv iv, Options_crypto_createDecipheriv_options* options, obj_ptr<Cipher_base>& retVal);
    static result_t getCurves(std::vector<exlib::string>& retVal);
    static result_t getKeyTypes(std::vector<exlib::string>& retVal);
    static result_t createPrivateKey(KeyOptions* key, obj_ptr<KeyObject_base>& retVal);
    static result_t createPrivateKey(Union_createPrivateKey_key key, obj_ptr<KeyObject_base>& retVal);
    static result_t createPublicKey(KeyOptions* key, obj_ptr<KeyObject_base>& retVal);
    static result_t createPublicKey(Union_createPublicKey_key key, obj_ptr<KeyObject_base>& retVal);
    static result_t createSign(exlib::string algorithm, SignCreateOptions* options, obj_ptr<Sign_base>& retVal);
    static result_t createVerify(exlib::string algorithm, SignCreateOptions* options, obj_ptr<Verify_base>& retVal);
    static result_t createSecretKey(Union_createSecretKey_key key, exlib::string encoding, obj_ptr<KeyObject_base>& retVal);
    static result_t createCertificateRequest(CertificateRequestOptions* csr, obj_ptr<X509CertificateRequest_base>& retVal);
    static result_t createCertificateRequest(Union_createCertificateRequest_csr csr, obj_ptr<X509CertificateRequest_base>& retVal);
    static result_t generateX509Certificate(GenerateX509CertificateOptions* options, obj_ptr<X509Certificate_base>& retVal, AsyncHandle ac);
    static result_t diffieHellman(DiffieHellmanOptions* options, obj_ptr<Buffer_base>& retVal);
    static result_t hash(exlib::string algorithm, Union_hash_data data, exlib::string outputEncoding, Union_hash_ret& retVal);
    static result_t randomBytes(int32_t size, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t randomBytesSync(int32_t size, obj_ptr<Buffer_base>& retVal);
    static result_t randomFill(Union_randomFill_buffer buffer, int32_t offset, int32_t size, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t getRandomValues(v8::Local<v8::TypedArray> data, v8::Local<v8::TypedArray>& retVal);
    static result_t randomUUID(Options_crypto_randomUUID_options* options, exlib::string& retVal);
    static result_t randomInt(double max, double& retVal);
    static result_t randomInt(double min, double max, double& retVal);
    static result_t getFips(int32_t& retVal);
    static result_t generateKeyPair(exlib::string type, GenerateKeyPairOptions* options, obj_ptr<GenerateKeyPairType>& retVal, AsyncHandle ac);
    static result_t hkdf(exlib::string algoName, Union_hkdf_password password, Union_hkdf_salt salt, Union_hkdf_info info, int32_t size, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t pbkdf2(Union_pbkdf2_password password, Union_pbkdf2_salt salt, int32_t iterations, int32_t size, exlib::string algoName, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t scrypt(Union_scrypt_password password, Union_scrypt_salt salt, int32_t keylen, Options_crypto_scrypt_options* options, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t privateDecrypt(EncryptOptions* privateKey, Union_privateDecrypt_buffer buffer, obj_ptr<Buffer_base>& retVal);
    static result_t privateDecrypt(Union_privateDecrypt_privateKey privateKey, Union_privateDecrypt_buffer buffer, obj_ptr<Buffer_base>& retVal);
    static result_t privateEncrypt(EncryptOptions* privateKey, Union_privateEncrypt_buffer buffer, obj_ptr<Buffer_base>& retVal);
    static result_t privateEncrypt(Union_privateEncrypt_privateKey privateKey, Union_privateEncrypt_buffer buffer, obj_ptr<Buffer_base>& retVal);
    static result_t publicDecrypt(EncryptOptions* publicKey, Union_publicDecrypt_buffer buffer, obj_ptr<Buffer_base>& retVal);
    static result_t publicDecrypt(Union_publicDecrypt_publicKey publicKey, Union_publicDecrypt_buffer buffer, obj_ptr<Buffer_base>& retVal);
    static result_t publicEncrypt(EncryptOptions* publicKey, Union_publicEncrypt_buffer buffer, obj_ptr<Buffer_base>& retVal);
    static result_t publicEncrypt(Union_publicEncrypt_publicKey publicKey, Union_publicEncrypt_buffer buffer, obj_ptr<Buffer_base>& retVal);
    static result_t encapsulate(KeyOptions* key, obj_ptr<EncapsulateType>& retVal, AsyncHandle ac);
    static result_t encapsulate(Union_encapsulate_key key, obj_ptr<EncapsulateType>& retVal, AsyncHandle ac);
    static result_t decapsulate(KeyOptions* key, Buffer_base* ciphertext, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t decapsulate(Union_decapsulate_key key, Buffer_base* ciphertext, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t sign(v8::Local<v8::Value> algorithm, Union_sign_data data, SignOptions* key, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t sign(v8::Local<v8::Value> algorithm, Union_sign_data data, Union_sign_key key, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t verify(v8::Local<v8::Value> algorithm, Union_verify_data data, SignOptions* key, Union_verify_signature signature, bool& retVal, AsyncHandle ac);
    static result_t verify(v8::Local<v8::Value> algorithm, Union_verify_data data, Union_verify_key key, Union_verify_signature signature, bool& retVal, AsyncHandle ac);
    static result_t timingSafeEqual(Union_timingSafeEqual_a a, Union_timingSafeEqual_b b, bool& retVal);
    static result_t bbsSign(std::vector<Union_bbsSign_messages>& messages, BbsOptions* privateKey, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t bbsSign(std::vector<Union_bbsSign_messages>& messages, Union_bbsSign_privateKey privateKey, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t bbsVerify(std::vector<Union_bbsVerify_messages>& messages, BbsOptions* publicKey, Union_bbsVerify_signature signature, bool& retVal, AsyncHandle ac);
    static result_t bbsVerify(std::vector<Union_bbsVerify_messages>& messages, Union_bbsVerify_publicKey publicKey, Union_bbsVerify_signature signature, bool& retVal, AsyncHandle ac);
    static result_t proofGen(Union_proofGen_signature signature, std::vector<Union_proofGen_messages>& messages, std::vector<int32_t>& index, BbsOptions* publicKey, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t proofGen(Union_proofGen_signature signature, std::vector<Union_proofGen_messages>& messages, std::vector<int32_t>& index, Union_proofGen_publicKey publicKey, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    static result_t proofVerify(std::vector<Union_proofVerify_messages>& messages, std::vector<int32_t>& index, BbsOptions* publicKey, Union_proofVerify_proof proof, bool& retVal, AsyncHandle ac);
    static result_t proofVerify(std::vector<Union_proofVerify_messages>& messages, std::vector<int32_t>& index, Union_proofVerify_publicKey publicKey, Union_proofVerify_proof proof, bool& retVal, AsyncHandle ac);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<crypto_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_getHashes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createECDH(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createHash(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createHmac(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getCiphers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getCipherInfo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createCipher(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createCipheriv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createDecipher(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createDecipheriv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getCurves(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getKeyTypes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createPrivateKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createPublicKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createSign(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createVerify(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createSecretKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createCertificateRequest(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_generateX509Certificate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_diffieHellman(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_hash(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_randomBytes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_randomBytesSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_randomFill(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getRandomValues(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_randomUUID(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_randomInt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getFips(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_generateKeyPair(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_hkdf(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_pbkdf2(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_scrypt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_privateDecrypt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_privateEncrypt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_publicDecrypt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_publicEncrypt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_encapsulate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_decapsulate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_sign(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_verify(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_timingSafeEqual(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_bbsSign(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_bbsVerify(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_proofGen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_proofVerify(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE2(crypto_base, generateX509Certificate, obj_ptr<GenerateX509CertificateOptions>, obj_ptr<X509Certificate_base>);
    ASYNC_STATICVALUE2(crypto_base, randomBytes, int32_t, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE4(crypto_base, randomFill, Union_randomFill_buffer, int32_t, int32_t, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE3(crypto_base, generateKeyPair, exlib::string, obj_ptr<GenerateKeyPairOptions>, obj_ptr<GenerateKeyPairType>);
    ASYNC_STATICVALUE6(crypto_base, hkdf, exlib::string, Union_hkdf_password, Union_hkdf_salt, Union_hkdf_info, int32_t, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE6(crypto_base, pbkdf2, Union_pbkdf2_password, Union_pbkdf2_salt, int32_t, int32_t, exlib::string, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE5(crypto_base, scrypt, Union_scrypt_password, Union_scrypt_salt, int32_t, obj_ptr<Options_crypto_scrypt_options>, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE2(crypto_base, encapsulate, obj_ptr<KeyOptions>, obj_ptr<EncapsulateType>);
    ASYNC_STATICVALUE2(crypto_base, encapsulate, Union_encapsulate_key, obj_ptr<EncapsulateType>);
    ASYNC_STATICVALUE3(crypto_base, decapsulate, obj_ptr<KeyOptions>, Buffer_base*, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE3(crypto_base, decapsulate, Union_decapsulate_key, Buffer_base*, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE4(crypto_base, sign, v8::Local<v8::Value>, Union_sign_data, obj_ptr<SignOptions>, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE4(crypto_base, sign, v8::Local<v8::Value>, Union_sign_data, Union_sign_key, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE5(crypto_base, verify, v8::Local<v8::Value>, Union_verify_data, obj_ptr<SignOptions>, Union_verify_signature, bool);
    ASYNC_STATICVALUE5(crypto_base, verify, v8::Local<v8::Value>, Union_verify_data, Union_verify_key, Union_verify_signature, bool);
    ASYNC_STATICVALUE3(crypto_base, bbsSign, std::vector<Union_bbsSign_messages>, obj_ptr<BbsOptions>, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE3(crypto_base, bbsSign, std::vector<Union_bbsSign_messages>, Union_bbsSign_privateKey, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE4(crypto_base, bbsVerify, std::vector<Union_bbsVerify_messages>, obj_ptr<BbsOptions>, Union_bbsVerify_signature, bool);
    ASYNC_STATICVALUE4(crypto_base, bbsVerify, std::vector<Union_bbsVerify_messages>, Union_bbsVerify_publicKey, Union_bbsVerify_signature, bool);
    ASYNC_STATICVALUE5(crypto_base, proofGen, Union_proofGen_signature, std::vector<Union_proofGen_messages>, std::vector<int32_t>, obj_ptr<BbsOptions>, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE5(crypto_base, proofGen, Union_proofGen_signature, std::vector<Union_proofGen_messages>, std::vector<int32_t>, Union_proofGen_publicKey, obj_ptr<Buffer_base>);
    ASYNC_STATICVALUE5(crypto_base, proofVerify, std::vector<Union_proofVerify_messages>, std::vector<int32_t>, obj_ptr<BbsOptions>, Union_proofVerify_proof, bool);
    ASYNC_STATICVALUE5(crypto_base, proofVerify, std::vector<Union_proofVerify_messages>, std::vector<int32_t>, Union_proofVerify_publicKey, Union_proofVerify_proof, bool);
};
}

#include "ifs/crypto_constants.h"
#include "ifs/KeyObject.h"
#include "ifs/X509Certificate.h"
#include "ifs/Digest.h"
#include "ifs/Sign.h"
#include "ifs/Verify.h"
#include "ifs/ECDH.h"
#include "ifs/Buffer.h"
#include "ifs/Cipher.h"
#include "ifs/KeyOptions.h"
#include "ifs/SignCreateOptions.h"
#include "ifs/X509CertificateRequest.h"
#include "ifs/CertificateRequestOptions.h"
#include "ifs/GenerateX509CertificateOptions.h"
#include "ifs/DiffieHellmanOptions.h"
#include "ifs/GenerateKeyPairOptions.h"
#include "ifs/EncryptOptions.h"
#include "ifs/SignOptions.h"
#include "ifs/BbsOptions.h"
#include "ifs/webcrypto.h"
#include "ifs/subtle.h"
#include "crypto.inl.h"
