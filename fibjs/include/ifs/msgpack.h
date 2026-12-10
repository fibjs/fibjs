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

class msgpack_base : public object_base {
    DECLARE_CLASS(msgpack_base);

public:
    using Union_decode_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // msgpack_base
    static result_t encode(v8::Local<v8::Value> data, obj_ptr<Buffer_base>& retVal);
    static result_t decode(Union_decode_data data, v8::Local<v8::Value>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<msgpack_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_encode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_decode(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "msgpack.inl.h"
