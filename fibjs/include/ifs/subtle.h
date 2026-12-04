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
class CryptoKey_base;
class CryptoKeyPair;

class subtle_base : public object_base {
    DECLARE_CLASS(subtle_base);

public:
    using Union_digest_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_digest_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_exportKey_ret = std::variant<std::shared_ptr<v8::BackingStore>, StringMap>;
    using Union_generateKey_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_generateKey_ret = std::variant<obj_ptr<CryptoKey_base>, obj_ptr<CryptoKeyPair>>;
    using Union_importKey_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_sign_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_sign_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_verify_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;
    using Union_verify_signature = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_verify_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_deriveBits_algorithm = std::variant<v8::Local<v8::Object>, exlib::string>;

public:
    // subtle_base
    static result_t digest(Union_digest_algorithm algorithm, Union_digest_data data, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac);
    static result_t exportKey(exlib::string format, CryptoKey_base* key, Union_exportKey_ret& retVal, AsyncHandle ac);
    static result_t generateKey(Union_generateKey_algorithm algorithm, bool extractable, std::vector<exlib::string>& usages, Union_generateKey_ret& retVal, AsyncHandle ac);
    static result_t importKey(exlib::string format, v8::Local<v8::Value> keyData, Union_importKey_algorithm algorithm, bool extractable, std::vector<exlib::string>& usages, obj_ptr<CryptoKey_base>& retVal, AsyncHandle ac);
    static result_t sign(Union_sign_algorithm algorithm, CryptoKey_base* key, Union_sign_data data, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac);
    static result_t verify(Union_verify_algorithm algorithm, CryptoKey_base* key, Union_verify_signature signature, Union_verify_data data, bool& retVal, AsyncHandle ac);
    static result_t deriveBits(Union_deriveBits_algorithm algorithm, CryptoKey_base* baseKey, int32_t length, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac);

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
    static void s_static_deriveBits(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE3(subtle_base, digest, Union_digest_algorithm, Union_digest_data, std::shared_ptr<v8::BackingStore>);
    ASYNC_STATICVALUE3(subtle_base, exportKey, exlib::string, CryptoKey_base*, Union_exportKey_ret);
    ASYNC_STATICVALUE4(subtle_base, generateKey, Union_generateKey_algorithm, bool, std::vector<exlib::string>, Union_generateKey_ret);
    ASYNC_STATICVALUE6(subtle_base, importKey, exlib::string, v8::Local<v8::Value>, Union_importKey_algorithm, bool, std::vector<exlib::string>, obj_ptr<CryptoKey_base>);
    ASYNC_STATICVALUE4(subtle_base, sign, Union_sign_algorithm, CryptoKey_base*, Union_sign_data, std::shared_ptr<v8::BackingStore>);
    ASYNC_STATICVALUE5(subtle_base, verify, Union_verify_algorithm, CryptoKey_base*, Union_verify_signature, Union_verify_data, bool);
    ASYNC_STATICVALUE4(subtle_base, deriveBits, Union_deriveBits_algorithm, CryptoKey_base*, int32_t, std::shared_ptr<v8::BackingStore>);
};
}

#include "ifs/Buffer.h"
#include "ifs/CryptoKey.h"
#include "ifs/CryptoKeyPair.h"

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
        { "deriveBits", s_static_deriveBits, true, ClassData::ASYNC_PROMISE }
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
}
