/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "DOMParser.h"


namespace fibjs {
inline ClassInfo& DOMParser_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "parseFromString", s_parseFromString, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "DOMParser", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void DOMParser_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void DOMParser_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<DOMParser_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t DOMParser_base::load(v8::Local<v8::Value> v, obj_ptr<DOMParser_base>& retVal)
{
    return result_t::type_mismatch();
}

inline void DOMParser_base::s_parseFromString(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlDocument_base> vr;

    METHOD_INSTANCE(DOMParser_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "mimeType");

    ARG_NAMED(exlib::string, 0, "string");
    ARG_NAMED(exlib::string, 1, "mimeType");
    OPT_ARG_NAMED(obj_ptr<XmlParseOptions>, 2, new XmlParseOptions(), "options");

    hr = pInst->parseFromString(v0, v1, (XmlParseOptions*)v2, vr);

    METHOD_RETURN();
}

}
