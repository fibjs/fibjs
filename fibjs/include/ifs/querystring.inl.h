/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "querystring.h"


namespace fibjs {
inline ClassInfo& querystring_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "escape", s_static_escape, true, ClassData::ASYNC_SYNC },
        { "unescape", s_static_unescape, true, ClassData::ASYNC_SYNC },
        { "parse", s_static_parse, true, ClassData::ASYNC_SYNC },
        { "stringify", s_static_stringify, true, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "querystring", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void querystring_base::s_static_escape(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "str");

    ARG_NAMED(exlib::string, 0, "str");

    hr = escape(v0, vr);

    METHOD_RETURN();
}

inline void querystring_base::s_static_unescape(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "str");

    ARG_NAMED(exlib::string, 0, "str");

    hr = unescape(v0, vr);

    METHOD_RETURN();
}

inline void querystring_base::s_static_parse(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpCollection_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(4, 1, "str");

    ARG_NAMED(exlib::string, 0, "str");
    OPT_ARG_NAMED(exlib::string, 1, "&", "sep");
    OPT_ARG_NAMED(exlib::string, 2, "=", "eq");
    OPT_ARG_NAMED(obj_ptr<QueryStringParseOptions>, 3, new QueryStringParseOptions(), "opt");

    hr = parse(v0, v1, v2, (QueryStringParseOptions*)v3, vr);

    METHOD_RETURN();
}

inline void querystring_base::s_static_stringify(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(4, 1, "obj");

    ARG_NAMED(ValueMap, 0, "obj");
    OPT_ARG_NAMED(exlib::string, 1, "&", "sep");
    OPT_ARG_NAMED(exlib::string, 2, "=", "eq");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 3, v8::Object::New(isolate->m_isolate), "opt");

    hr = stringify(v0, v1, v2, v3, vr);

    METHOD_RETURN();
}

}
