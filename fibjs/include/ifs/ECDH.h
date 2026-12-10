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
#include "ECDH.inl.h"
