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

class base58_base : public object_base {
    DECLARE_CLASS(base58_base);

public:
    using Union_encode_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // base58_base
    static result_t encode(Union_encode_data data, exlib::string& retVal);
    static result_t encode(Union_encode_data data, int32_t chk_ver, exlib::string& retVal);
    static result_t decode(exlib::string data, obj_ptr<Buffer_base>& retVal);
    static result_t decode(exlib::string data, int32_t chk_ver, obj_ptr<Buffer_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<base58_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_encode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_decode(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "base58.inl.h"
