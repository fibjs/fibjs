/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "msgpack.h"


namespace fibjs {
inline ClassInfo& msgpack_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "encode", s_static_encode, true, ClassData::ASYNC_SYNC },
        { "decode", s_static_decode, true, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "msgpack", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void msgpack_base::s_static_encode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "data");

    ARG_NAMED(v8::Local<v8::Value>, 0, "data");

    hr = encode(v0, vr);

    METHOD_RETURN();
}

inline void msgpack_base::s_static_decode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "data");

    ARG(Union_decode_data, 0);

    hr = decode(v0, vr);

    METHOD_RETURN();
}

}
