/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "base58.h"


namespace fibjs {
inline ClassInfo& base58_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "encode", s_static_encode, true, ClassData::ASYNC_SYNC },
        { "decode", s_static_decode, true, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "base58", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void base58_base::s_static_encode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "data");

    ARG(Union_encode_data, 0);

    hr = encode(v0, vr);

    METHOD_OVER_NAMED(2, 2, "chk_ver");

    ARG(Union_encode_data, 0);
    ARG_NAMED(int32_t, 1, "chk_ver");

    hr = encode(v0, v1, vr);

    METHOD_RETURN();
}

inline void base58_base::s_static_decode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "data");

    ARG_NAMED(exlib::string, 0, "data");

    hr = decode(v0, vr);

    METHOD_OVER_NAMED(2, 2, "chk_ver");

    ARG_NAMED(exlib::string, 0, "data");
    ARG_NAMED(int32_t, 1, "chk_ver");

    hr = decode(v0, v1, vr);

    METHOD_RETURN();
}

}
