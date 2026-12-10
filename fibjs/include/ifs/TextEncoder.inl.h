/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "TextEncoder.h"


namespace fibjs {
inline ClassInfo& TextEncoder_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "encode", s_encode, false, ClassData::ASYNC_SYNC },
        { "encodeInto", s_encodeInto, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "encoding", s_get_encoding, block_set, false }
    };

    static ClassData s_cd = {
        "TextEncoder", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void TextEncoder_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void TextEncoder_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<TextEncoder_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(exlib::string, 0, "utf8", "codec");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "opts");

    hr = _new(v0, v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t TextEncoder_base::load(v8::Local<v8::Value> v, obj_ptr<TextEncoder_base>& retVal)
{
    obj_ptr<TextEncoder_base> vr;

    LOAD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(exlib::string, 0, "utf8", "codec");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "opts");

    hr = _new(v0, v1, vr, args.This());

    LOAD_RETURN();
}

inline void TextEncoder_base::s_encode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(TextEncoder_base);
    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "data");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "opts");

    hr = pInst->encode(v0, v1, vr);

    METHOD_RETURN();
}

inline void TextEncoder_base::s_encodeInto(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<EncodeIntoType> vr;

    METHOD_INSTANCE(TextEncoder_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "destination");

    ARG_NAMED(exlib::string, 0, "source");
    ARG_NAMED(obj_ptr<Buffer_base>, 1, "destination");

    hr = pInst->encodeInto(v0, v1.get(), vr);

    METHOD_RETURN();
}

inline void TextEncoder_base::s_get_encoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(TextEncoder_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_encoding(vr);

    METHOD_RETURN();
}

}
