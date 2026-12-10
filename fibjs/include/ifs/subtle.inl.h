/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "subtle.h"


namespace fibjs {
inline ClassInfo& subtle_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "digest", s_static_digest, true, ClassData::ASYNC_PROMISE },
        { "exportKey", s_static_exportKey, true, ClassData::ASYNC_PROMISE },
        { "generateKey", s_static_generateKey, true, ClassData::ASYNC_PROMISE },
        { "importKey", s_static_importKey, true, ClassData::ASYNC_PROMISE },
        { "sign", s_static_sign, true, ClassData::ASYNC_PROMISE },
        { "verify", s_static_verify, true, ClassData::ASYNC_PROMISE },
        { "encrypt", s_static_encrypt, true, ClassData::ASYNC_PROMISE },
        { "decrypt", s_static_decrypt, true, ClassData::ASYNC_PROMISE },
        { "wrapKey", s_static_wrapKey, true, ClassData::ASYNC_PROMISE },
        { "unwrapKey", s_static_unwrapKey, true, ClassData::ASYNC_PROMISE },
        { "deriveKey", s_static_deriveKey, true, ClassData::ASYNC_PROMISE },
        { "deriveBits", s_static_deriveBits, true, ClassData::ASYNC_PROMISE },
        { "encapsulateBits", s_static_encapsulateBits, true, ClassData::ASYNC_PROMISE },
        { "decapsulateBits", s_static_decapsulateBits, true, ClassData::ASYNC_PROMISE },
        { "encapsulateKey", s_static_encapsulateKey, true, ClassData::ASYNC_PROMISE },
        { "decapsulateKey", s_static_decapsulateKey, true, ClassData::ASYNC_PROMISE },
        { "getPublicKey", s_static_getPublicKey, true, ClassData::ASYNC_PROMISE },
        { "supports", s_static_supports, true, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "subtle", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void subtle_base::s_static_digest(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::shared_ptr<v8::BackingStore> vr;

    ASYNC_METHOD_ENTER("subtle.digest");

    METHOD_OVER_NAMED(2, 2, "data");

    ARG(Union_digest_algorithm, 0);
    ARG(Union_digest_data, 1);

    if (!cb.IsEmpty())
        hr = acb_digest(v0, v1, cb, args);
    else
        hr = ac_digest(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_exportKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_exportKey_ret vr;

    ASYNC_METHOD_ENTER("subtle.exportKey");

    METHOD_OVER_NAMED(2, 2, "key");

    ARG_NAMED(exlib::string, 0, "format");
    ARG_NAMED(obj_ptr<CryptoKey_base>, 1, "key");

    if (!cb.IsEmpty())
        hr = acb_exportKey(v0, v1.get(), cb, args);
    else
        hr = ac_exportKey(v0, v1.get(), vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_generateKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_generateKey_ret vr;

    ASYNC_METHOD_ENTER("subtle.generateKey");

    METHOD_OVER_NAMED(3, 3, "usages");

    ARG(Union_generateKey_algorithm, 0);
    ARG_NAMED(bool, 1, "extractable");
    ARG_NAMED(std::vector<exlib::string>, 2, "usages");

    if (!cb.IsEmpty())
        hr = acb_generateKey(v0, v1, v2, cb, args);
    else
        hr = ac_generateKey(v0, v1, v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_importKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<CryptoKey_base> vr;

    ASYNC_METHOD_ENTER("subtle.importKey");

    METHOD_OVER_NAMED(5, 5, "usages");

    ARG_NAMED(exlib::string, 0, "format");
    ARG_NAMED(v8::Local<v8::Value>, 1, "keyData");
    ARG(Union_importKey_algorithm, 2);
    ARG_NAMED(bool, 3, "extractable");
    ARG_NAMED(std::vector<exlib::string>, 4, "usages");

    if (!cb.IsEmpty())
        hr = acb_importKey(v0, v1, v2, v3, v4, cb, args);
    else
        hr = ac_importKey(v0, v1, v2, v3, v4, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_sign(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::shared_ptr<v8::BackingStore> vr;

    ASYNC_METHOD_ENTER("subtle.sign");

    METHOD_OVER_NAMED(3, 3, "data");

    ARG(Union_sign_algorithm, 0);
    ARG_NAMED(obj_ptr<CryptoKey_base>, 1, "key");
    ARG(Union_sign_data, 2);

    if (!cb.IsEmpty())
        hr = acb_sign(v0, v1.get(), v2, cb, args);
    else
        hr = ac_sign(v0, v1.get(), v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_verify(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    ASYNC_METHOD_ENTER("subtle.verify");

    METHOD_OVER_NAMED(4, 4, "data");

    ARG(Union_verify_algorithm, 0);
    ARG_NAMED(obj_ptr<CryptoKey_base>, 1, "key");
    ARG(Union_verify_signature, 2);
    ARG(Union_verify_data, 3);

    if (!cb.IsEmpty())
        hr = acb_verify(v0, v1.get(), v2, v3, cb, args);
    else
        hr = ac_verify(v0, v1.get(), v2, v3, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_encrypt(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::shared_ptr<v8::BackingStore> vr;

    ASYNC_METHOD_ENTER("subtle.encrypt");

    METHOD_OVER_NAMED(3, 3, "data");

    ARG(Union_encrypt_algorithm, 0);
    ARG_NAMED(obj_ptr<CryptoKey_base>, 1, "key");
    ARG(Union_encrypt_data, 2);

    if (!cb.IsEmpty())
        hr = acb_encrypt(v0, v1.get(), v2, cb, args);
    else
        hr = ac_encrypt(v0, v1.get(), v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_decrypt(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::shared_ptr<v8::BackingStore> vr;

    ASYNC_METHOD_ENTER("subtle.decrypt");

    METHOD_OVER_NAMED(3, 3, "data");

    ARG(Union_decrypt_algorithm, 0);
    ARG_NAMED(obj_ptr<CryptoKey_base>, 1, "key");
    ARG(Union_decrypt_data, 2);

    if (!cb.IsEmpty())
        hr = acb_decrypt(v0, v1.get(), v2, cb, args);
    else
        hr = ac_decrypt(v0, v1.get(), v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_wrapKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::shared_ptr<v8::BackingStore> vr;

    ASYNC_METHOD_ENTER("subtle.wrapKey");

    METHOD_OVER_NAMED(4, 4, "wrapAlgorithm");

    ARG_NAMED(exlib::string, 0, "format");
    ARG_NAMED(obj_ptr<CryptoKey_base>, 1, "key");
    ARG_NAMED(obj_ptr<CryptoKey_base>, 2, "wrappingKey");
    ARG(Union_wrapKey_wrapAlgorithm, 3);

    if (!cb.IsEmpty())
        hr = acb_wrapKey(v0, v1.get(), v2.get(), v3, cb, args);
    else
        hr = ac_wrapKey(v0, v1.get(), v2.get(), v3, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_unwrapKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<CryptoKey_base> vr;

    ASYNC_METHOD_ENTER("subtle.unwrapKey");

    METHOD_OVER_NAMED(7, 7, "usages");

    ARG_NAMED(exlib::string, 0, "format");
    ARG(Union_unwrapKey_wrappedKey, 1);
    ARG_NAMED(obj_ptr<CryptoKey_base>, 2, "unwrappingKey");
    ARG(Union_unwrapKey_unwrapAlgorithm, 3);
    ARG(Union_unwrapKey_unwrappedKeyAlgorithm, 4);
    ARG_NAMED(bool, 5, "extractable");
    ARG_NAMED(std::vector<exlib::string>, 6, "usages");

    if (!cb.IsEmpty())
        hr = acb_unwrapKey(v0, v1, v2.get(), v3, v4, v5, v6, cb, args);
    else
        hr = ac_unwrapKey(v0, v1, v2.get(), v3, v4, v5, v6, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_deriveKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<CryptoKey_base> vr;

    ASYNC_METHOD_ENTER("subtle.deriveKey");

    METHOD_OVER_NAMED(5, 5, "usages");

    ARG(Union_deriveKey_algorithm, 0);
    ARG_NAMED(obj_ptr<CryptoKey_base>, 1, "baseKey");
    ARG(Union_deriveKey_derivedKeyType, 2);
    ARG_NAMED(bool, 3, "extractable");
    ARG_NAMED(std::vector<exlib::string>, 4, "usages");

    if (!cb.IsEmpty())
        hr = acb_deriveKey(v0, v1.get(), v2, v3, v4, cb, args);
    else
        hr = ac_deriveKey(v0, v1.get(), v2, v3, v4, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_deriveBits(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::shared_ptr<v8::BackingStore> vr;

    ASYNC_METHOD_ENTER("subtle.deriveBits");

    METHOD_OVER_NAMED(3, 2, "baseKey");

    ARG(Union_deriveBits_algorithm, 0);
    ARG_NAMED(obj_ptr<CryptoKey_base>, 1, "baseKey");
    OPT_ARG_NAMED(int32_t, 2, -1, "length");

    if (!cb.IsEmpty())
        hr = acb_deriveBits(v0, v1.get(), v2, cb, args);
    else
        hr = ac_deriveBits(v0, v1.get(), v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_encapsulateBits(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<EncapsulatedBits> vr;

    ASYNC_METHOD_ENTER("subtle.encapsulateBits");

    METHOD_OVER_NAMED(2, 2, "key");

    ARG(Union_encapsulateBits_algorithm, 0);
    ARG_NAMED(obj_ptr<CryptoKey_base>, 1, "key");

    if (!cb.IsEmpty())
        hr = acb_encapsulateBits(v0, v1.get(), cb, args);
    else
        hr = ac_encapsulateBits(v0, v1.get(), vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_decapsulateBits(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::shared_ptr<v8::BackingStore> vr;

    ASYNC_METHOD_ENTER("subtle.decapsulateBits");

    METHOD_OVER_NAMED(3, 3, "ciphertext");

    ARG(Union_decapsulateBits_algorithm, 0);
    ARG_NAMED(obj_ptr<CryptoKey_base>, 1, "key");
    ARG(Union_decapsulateBits_ciphertext, 2);

    if (!cb.IsEmpty())
        hr = acb_decapsulateBits(v0, v1.get(), v2, cb, args);
    else
        hr = ac_decapsulateBits(v0, v1.get(), v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_encapsulateKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<EncapsulatedKey> vr;

    ASYNC_METHOD_ENTER("subtle.encapsulateKey");

    METHOD_OVER_NAMED(5, 5, "usages");

    ARG(Union_encapsulateKey_algorithm, 0);
    ARG_NAMED(obj_ptr<CryptoKey_base>, 1, "key");
    ARG(Union_encapsulateKey_sharedKeyAlgorithm, 2);
    ARG_NAMED(bool, 3, "extractable");
    ARG_NAMED(std::vector<exlib::string>, 4, "usages");

    if (!cb.IsEmpty())
        hr = acb_encapsulateKey(v0, v1.get(), v2, v3, v4, cb, args);
    else
        hr = ac_encapsulateKey(v0, v1.get(), v2, v3, v4, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_decapsulateKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<CryptoKey_base> vr;

    ASYNC_METHOD_ENTER("subtle.decapsulateKey");

    METHOD_OVER_NAMED(6, 6, "usages");

    ARG(Union_decapsulateKey_algorithm, 0);
    ARG_NAMED(obj_ptr<CryptoKey_base>, 1, "key");
    ARG(Union_decapsulateKey_ciphertext, 2);
    ARG(Union_decapsulateKey_sharedKeyAlgorithm, 3);
    ARG_NAMED(bool, 4, "extractable");
    ARG_NAMED(std::vector<exlib::string>, 5, "usages");

    if (!cb.IsEmpty())
        hr = acb_decapsulateKey(v0, v1.get(), v2, v3, v4, v5, cb, args);
    else
        hr = ac_decapsulateKey(v0, v1.get(), v2, v3, v4, v5, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_getPublicKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<CryptoKey_base> vr;

    ASYNC_METHOD_ENTER("subtle.getPublicKey");

    METHOD_OVER_NAMED(2, 2, "usages");

    ARG_NAMED(obj_ptr<CryptoKey_base>, 0, "key");
    ARG_NAMED(std::vector<exlib::string>, 1, "usages");

    if (!cb.IsEmpty())
        hr = acb_getPublicKey(v0.get(), v1, cb, args);
    else
        hr = ac_getPublicKey(v0.get(), v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void subtle_base::s_static_supports(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "algorithm");

    ARG_NAMED(exlib::string, 0, "operation");
    ARG(Union_supports_algorithm, 1);

    hr = supports(v0, v1, vr);

    METHOD_RETURN();
}

}
