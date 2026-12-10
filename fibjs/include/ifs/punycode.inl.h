/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "punycode.h"


namespace fibjs {
inline ClassInfo& punycode_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "encode", s_static_encode, true, ClassData::ASYNC_SYNC },
        { "decode", s_static_decode, true, ClassData::ASYNC_SYNC },
        { "toASCII", s_static_toASCII, true, ClassData::ASYNC_SYNC },
        { "toUnicode", s_static_toUnicode, true, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "punycode", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void punycode_base::s_static_encode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "domain");

    ARG_NAMED(exlib::string, 0, "domain");

    hr = encode(v0, vr);

    METHOD_RETURN();
}

inline void punycode_base::s_static_decode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "domain");

    ARG_NAMED(exlib::string, 0, "domain");

    hr = decode(v0, vr);

    METHOD_RETURN();
}

inline void punycode_base::s_static_toASCII(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "domain");

    ARG_NAMED(exlib::string, 0, "domain");

    hr = toASCII(v0, vr);

    METHOD_RETURN();
}

inline void punycode_base::s_static_toUnicode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "domain");

    ARG_NAMED(exlib::string, 0, "domain");

    hr = toUnicode(v0, vr);

    METHOD_RETURN();
}

}
