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

namespace fibjs {

class Buffer_base;

class ECDH_base : public object_base {
    DECLARE_CLASS(ECDH_base);

public:
    using Union_convertKey_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_convertKey_ret = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_computeSecret_otherPublicKey = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_computeSecret_ret = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_generateKeys_ret = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_getPrivateKey_ret = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_getPublicKey_ret = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_setPrivateKey_privateKey = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_setPublicKey_publicKey = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // ECDH_base
    static result_t convertKey(Union_convertKey_key key, exlib::string curve, exlib::string inputEncoding, exlib::string outputEncoding, exlib::string format, Union_convertKey_ret& retVal);
    virtual result_t computeSecret(Union_computeSecret_otherPublicKey otherPublicKey, exlib::string inputEncoding, exlib::string outputEncoding, Union_computeSecret_ret& retVal) = 0;
    virtual result_t generateKeys(exlib::string outputEncoding, exlib::string format, Union_generateKeys_ret& retVal) = 0;
    virtual result_t get_curveName(exlib::string& retVal) = 0;
    virtual result_t getPrivateKey(exlib::string encoding, Union_getPrivateKey_ret& retVal) = 0;
    virtual result_t getPublicKey(exlib::string encoding, exlib::string format, Union_getPublicKey_ret& retVal) = 0;
    virtual result_t setPrivateKey(Union_setPrivateKey_privateKey privateKey, exlib::string encoding) = 0;
    virtual result_t setPublicKey(Union_setPublicKey_publicKey publicKey, exlib::string encoding) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<ECDH_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_convertKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_computeSecret(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_generateKeys(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_curveName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getPrivateKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getPublicKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setPrivateKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setPublicKey(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"

namespace fibjs {
inline ClassInfo& ECDH_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "convertKey", s_static_convertKey, true, ClassData::ASYNC_SYNC },
        { "computeSecret", s_computeSecret, false, ClassData::ASYNC_SYNC },
        { "generateKeys", s_generateKeys, false, ClassData::ASYNC_SYNC },
        { "getPrivateKey", s_getPrivateKey, false, ClassData::ASYNC_SYNC },
        { "getPublicKey", s_getPublicKey, false, ClassData::ASYNC_SYNC },
        { "setPrivateKey", s_setPrivateKey, false, ClassData::ASYNC_SYNC },
        { "setPublicKey", s_setPublicKey, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "curveName", s_get_curveName, block_set, false }
    };

    static ClassData s_cd = {
        "ECDH", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void ECDH_base::s_static_convertKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_convertKey_ret vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(5, 2, "curve");

    ARG(Union_convertKey_key, 0);
    ARG_NAMED(exlib::string, 1, "curve");
    OPT_ARG_NAMED(exlib::string, 2, "hex", "inputEncoding");
    OPT_ARG_NAMED(exlib::string, 3, "hex", "outputEncoding");
    OPT_ARG_NAMED(exlib::string, 4, "uncompressed", "format");

    hr = convertKey(v0, v1, v2, v3, v4, vr);

    METHOD_RETURN();
}

inline void ECDH_base::s_computeSecret(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_computeSecret_ret vr;

    METHOD_INSTANCE(ECDH_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 1, "otherPublicKey");

    ARG(Union_computeSecret_otherPublicKey, 0);
    OPT_ARG_NAMED(exlib::string, 1, "hex", "inputEncoding");
    OPT_ARG_NAMED(exlib::string, 2, "buffer", "outputEncoding");

    hr = pInst->computeSecret(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void ECDH_base::s_generateKeys(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_generateKeys_ret vr;

    METHOD_INSTANCE(ECDH_base);
    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(exlib::string, 0, "buffer", "outputEncoding");
    OPT_ARG_NAMED(exlib::string, 1, "uncompressed", "format");

    hr = pInst->generateKeys(v0, v1, vr);

    METHOD_RETURN();
}

inline void ECDH_base::s_get_curveName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(ECDH_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_curveName(vr);

    METHOD_RETURN();
}

inline void ECDH_base::s_getPrivateKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_getPrivateKey_ret vr;

    METHOD_INSTANCE(ECDH_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "buffer", "encoding");

    hr = pInst->getPrivateKey(v0, vr);

    METHOD_RETURN();
}

inline void ECDH_base::s_getPublicKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_getPublicKey_ret vr;

    METHOD_INSTANCE(ECDH_base);
    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(exlib::string, 0, "buffer", "encoding");
    OPT_ARG_NAMED(exlib::string, 1, "uncompressed", "format");

    hr = pInst->getPublicKey(v0, v1, vr);

    METHOD_RETURN();
}

inline void ECDH_base::s_setPrivateKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ECDH_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "privateKey");

    ARG(Union_setPrivateKey_privateKey, 0);
    OPT_ARG_NAMED(exlib::string, 1, "hex", "encoding");

    hr = pInst->setPrivateKey(v0, v1);

    METHOD_VOID();
}

inline void ECDH_base::s_setPublicKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ECDH_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "publicKey");

    ARG(Union_setPublicKey_publicKey, 0);
    OPT_ARG_NAMED(exlib::string, 1, "hex", "encoding");

    hr = pInst->setPublicKey(v0, v1);

    METHOD_VOID();
}
}
