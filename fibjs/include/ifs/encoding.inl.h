/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "encoding.h"


namespace fibjs {
inline ClassInfo& encoding_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "isEncoding", s_static_isEncoding, true, ClassData::ASYNC_SYNC },
        { "encode", s_static_encode, true, ClassData::ASYNC_SYNC },
        { "decode", s_static_decode, true, ClassData::ASYNC_SYNC },
        { "jsstr", s_static_jsstr, true, ClassData::ASYNC_SYNC },
        { "encodeURI", s_static_encodeURI, true, ClassData::ASYNC_SYNC },
        { "encodeURIComponent", s_static_encodeURIComponent, true, ClassData::ASYNC_SYNC },
        { "decodeURI", s_static_decodeURI, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "base32", base32_base::class_info },
        { "base64", base64_base::class_info },
        { "base58", base58_base::class_info },
        { "hex", hex_base::class_info },
        { "multibase", multibase_base::class_info },
        { "json", json_base::class_info },
        { "msgpack", msgpack_base::class_info }
    };

    static ClassData s_cd = {
        "encoding", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void encoding_base::s_static_isEncoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "codec");

    ARG_NAMED(exlib::string, 0, "codec");

    hr = isEncoding(v0, vr);

    METHOD_RETURN();
}

inline void encoding_base::s_static_encode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_encode_data, 0);
    OPT_ARG_NAMED(exlib::string, 1, "utf8", "codec");

    hr = encode(v0, v1, vr);

    METHOD_RETURN();
}

inline void encoding_base::s_static_decode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "str");

    ARG_NAMED(exlib::string, 0, "str");
    OPT_ARG_NAMED(exlib::string, 1, "utf8", "codec");

    hr = decode(v0, v1, vr);

    METHOD_RETURN();
}

inline void encoding_base::s_static_jsstr(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "str");

    ARG_NAMED(exlib::string, 0, "str");
    OPT_ARG_NAMED(bool, 1, false, "json");

    hr = jsstr(v0, v1, vr);

    METHOD_RETURN();
}

inline void encoding_base::s_static_encodeURI(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");

    hr = encodeURI(v0, vr);

    METHOD_RETURN();
}

inline void encoding_base::s_static_encodeURIComponent(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(bool, 1, false, "formEncoded");

    hr = encodeURIComponent(v0, v1, vr);

    METHOD_RETURN();
}

inline void encoding_base::s_static_decodeURI(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");

    hr = decodeURI(v0, vr);

    METHOD_RETURN();
}

}
