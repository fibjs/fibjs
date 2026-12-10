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

namespace fibjs {

class Buffer_base;
class JwkOtherPrime;
class CryptoKey_base;
class CryptoKeyPair;
class EncapsulatedBits;
class MlKemParams;
class EncapsulatedKey;
class SharedKeyParams;
class SupportedAlgorithm;

class subtle_base : public object_base {
    DECLARE_CLASS(subtle_base);

public:
    using Union_digest_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_digest_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_exportKey_ret = std::variant<Jwk, std::shared_ptr<v8::BackingStore>>;
    using Union_generateKey_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_generateKey_ret = std::variant<obj_ptr<CryptoKey_base>, obj_ptr<CryptoKeyPair>>;
    using Union_importKey_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_sign_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_sign_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_verify_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_verify_signature = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_verify_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_encrypt_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_encrypt_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_decrypt_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_decrypt_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_wrapKey_wrapAlgorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_unwrapKey_wrappedKey = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_unwrapKey_unwrapAlgorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_unwrapKey_unwrappedKeyAlgorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_deriveKey_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_deriveKey_derivedKeyType = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_deriveBits_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_encapsulateBits_algorithm = std::variant<obj_ptr<MlKemParams>, exlib::string>;
    using Union_decapsulateBits_algorithm = std::variant<obj_ptr<MlKemParams>, exlib::string>;
    using Union_decapsulateBits_ciphertext = std::variant<obj_ptr<Buffer_base>, std::shared_ptr<v8::BackingStore>>;
    using Union_encapsulateKey_algorithm = std::variant<obj_ptr<MlKemParams>, exlib::string>;
    using Union_encapsulateKey_sharedKeyAlgorithm = std::variant<obj_ptr<SharedKeyParams>, exlib::string>;
    using Union_decapsulateKey_algorithm = std::variant<obj_ptr<MlKemParams>, exlib::string>;
    using Union_decapsulateKey_ciphertext = std::variant<obj_ptr<Buffer_base>, std::shared_ptr<v8::BackingStore>>;
    using Union_decapsulateKey_sharedKeyAlgorithm = std::variant<obj_ptr<SharedKeyParams>, exlib::string>;
    using Union_supports_algorithm = std::variant<obj_ptr<SupportedAlgorithm>, exlib::string>;

public:
    // subtle_base
    static result_t digest(Union_digest_algorithm algorithm, Union_digest_data data, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac);
    static result_t exportKey(exlib::string format, CryptoKey_base* key, Union_exportKey_ret& retVal, AsyncHandle ac);
    static result_t generateKey(Union_generateKey_algorithm algorithm, bool extractable, std::vector<exlib::string>& usages, Union_generateKey_ret& retVal, AsyncHandle ac);
    static result_t importKey(exlib::string format, v8::Local<v8::Value> keyData, Union_importKey_algorithm algorithm, bool extractable, std::vector<exlib::string>& usages, obj_ptr<CryptoKey_base>& retVal, AsyncHandle ac);
    static result_t sign(Union_sign_algorithm algorithm, CryptoKey_base* key, Union_sign_data data, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac);
    static result_t verify(Union_verify_algorithm algorithm, CryptoKey_base* key, Union_verify_signature signature, Union_verify_data data, bool& retVal, AsyncHandle ac);
    static result_t encrypt(Union_encrypt_algorithm algorithm, CryptoKey_base* key, Union_encrypt_data data, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac);
    static result_t decrypt(Union_decrypt_algorithm algorithm, CryptoKey_base* key, Union_decrypt_data data, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac);
    static result_t wrapKey(exlib::string format, CryptoKey_base* key, CryptoKey_base* wrappingKey, Union_wrapKey_wrapAlgorithm wrapAlgorithm, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac);
    static result_t unwrapKey(exlib::string format, Union_unwrapKey_wrappedKey wrappedKey, CryptoKey_base* unwrappingKey, Union_unwrapKey_unwrapAlgorithm unwrapAlgorithm, Union_unwrapKey_unwrappedKeyAlgorithm unwrappedKeyAlgorithm, bool extractable, std::vector<exlib::string>& usages, obj_ptr<CryptoKey_base>& retVal, AsyncHandle ac);
    static result_t deriveKey(Union_deriveKey_algorithm algorithm, CryptoKey_base* baseKey, Union_deriveKey_derivedKeyType derivedKeyType, bool extractable, std::vector<exlib::string>& usages, obj_ptr<CryptoKey_base>& retVal, AsyncHandle ac);
    static result_t deriveBits(Union_deriveBits_algorithm algorithm, CryptoKey_base* baseKey, int32_t length, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac);
    static result_t encapsulateBits(Union_encapsulateBits_algorithm algorithm, CryptoKey_base* key, obj_ptr<EncapsulatedBits>& retVal, AsyncHandle ac);
    static result_t decapsulateBits(Union_decapsulateBits_algorithm algorithm, CryptoKey_base* key, Union_decapsulateBits_ciphertext ciphertext, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac);
    static result_t encapsulateKey(Union_encapsulateKey_algorithm algorithm, CryptoKey_base* key, Union_encapsulateKey_sharedKeyAlgorithm sharedKeyAlgorithm, bool extractable, std::vector<exlib::string>& usages, obj_ptr<EncapsulatedKey>& retVal, AsyncHandle ac);
    static result_t decapsulateKey(Union_decapsulateKey_algorithm algorithm, CryptoKey_base* key, Union_decapsulateKey_ciphertext ciphertext, Union_decapsulateKey_sharedKeyAlgorithm sharedKeyAlgorithm, bool extractable, std::vector<exlib::string>& usages, obj_ptr<CryptoKey_base>& retVal, AsyncHandle ac);
    static result_t getPublicKey(CryptoKey_base* key, std::vector<exlib::string>& usages, obj_ptr<CryptoKey_base>& retVal, AsyncHandle ac);
    static result_t supports(exlib::string operation, Union_supports_algorithm algorithm, bool& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<subtle_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_digest(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_exportKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_generateKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_importKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_sign(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_verify(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_encrypt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_decrypt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_wrapKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_unwrapKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_deriveKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_deriveBits(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_encapsulateBits(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_decapsulateBits(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_encapsulateKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_decapsulateKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getPublicKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_supports(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE3(subtle_base, digest, Union_digest_algorithm, Union_digest_data, std::shared_ptr<v8::BackingStore>);
    ASYNC_STATICVALUE3(subtle_base, exportKey, exlib::string, CryptoKey_base*, Union_exportKey_ret);
    ASYNC_STATICVALUE4(subtle_base, generateKey, Union_generateKey_algorithm, bool, std::vector<exlib::string>, Union_generateKey_ret);
    ASYNC_STATICVALUE6(subtle_base, importKey, exlib::string, v8::Local<v8::Value>, Union_importKey_algorithm, bool, std::vector<exlib::string>, obj_ptr<CryptoKey_base>);
    ASYNC_STATICVALUE4(subtle_base, sign, Union_sign_algorithm, CryptoKey_base*, Union_sign_data, std::shared_ptr<v8::BackingStore>);
    ASYNC_STATICVALUE5(subtle_base, verify, Union_verify_algorithm, CryptoKey_base*, Union_verify_signature, Union_verify_data, bool);
    ASYNC_STATICVALUE4(subtle_base, encrypt, Union_encrypt_algorithm, CryptoKey_base*, Union_encrypt_data, std::shared_ptr<v8::BackingStore>);
    ASYNC_STATICVALUE4(subtle_base, decrypt, Union_decrypt_algorithm, CryptoKey_base*, Union_decrypt_data, std::shared_ptr<v8::BackingStore>);
    ASYNC_STATICVALUE5(subtle_base, wrapKey, exlib::string, CryptoKey_base*, CryptoKey_base*, Union_wrapKey_wrapAlgorithm, std::shared_ptr<v8::BackingStore>);
    ASYNC_STATICVALUE8(subtle_base, unwrapKey, exlib::string, Union_unwrapKey_wrappedKey, CryptoKey_base*, Union_unwrapKey_unwrapAlgorithm, Union_unwrapKey_unwrappedKeyAlgorithm, bool, std::vector<exlib::string>, obj_ptr<CryptoKey_base>);
    ASYNC_STATICVALUE6(subtle_base, deriveKey, Union_deriveKey_algorithm, CryptoKey_base*, Union_deriveKey_derivedKeyType, bool, std::vector<exlib::string>, obj_ptr<CryptoKey_base>);
    ASYNC_STATICVALUE4(subtle_base, deriveBits, Union_deriveBits_algorithm, CryptoKey_base*, int32_t, std::shared_ptr<v8::BackingStore>);
    ASYNC_STATICVALUE3(subtle_base, encapsulateBits, Union_encapsulateBits_algorithm, CryptoKey_base*, obj_ptr<EncapsulatedBits>);
    ASYNC_STATICVALUE4(subtle_base, decapsulateBits, Union_decapsulateBits_algorithm, CryptoKey_base*, Union_decapsulateBits_ciphertext, std::shared_ptr<v8::BackingStore>);
    ASYNC_STATICVALUE6(subtle_base, encapsulateKey, Union_encapsulateKey_algorithm, CryptoKey_base*, Union_encapsulateKey_sharedKeyAlgorithm, bool, std::vector<exlib::string>, obj_ptr<EncapsulatedKey>);
    ASYNC_STATICVALUE7(subtle_base, decapsulateKey, Union_decapsulateKey_algorithm, CryptoKey_base*, Union_decapsulateKey_ciphertext, Union_decapsulateKey_sharedKeyAlgorithm, bool, std::vector<exlib::string>, obj_ptr<CryptoKey_base>);
    ASYNC_STATICVALUE3(subtle_base, getPublicKey, CryptoKey_base*, std::vector<exlib::string>, obj_ptr<CryptoKey_base>);
};
}

#include "ifs/Buffer.h"
#include "ifs/JwkOtherPrime.h"
#include "ifs/CryptoKey.h"
#include "ifs/CryptoKeyPair.h"
#include "ifs/EncapsulatedBits.h"
#include "ifs/MlKemParams.h"
#include "ifs/EncapsulatedKey.h"
#include "ifs/SharedKeyParams.h"
#include "ifs/SupportedAlgorithm.h"
#include "subtle.inl.h"
