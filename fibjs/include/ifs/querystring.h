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
#include "../OrderedMap.h"
#include "ifs/MapTypes.h"

namespace fibjs {

class HttpCollection_base;
class QueryStringParseOptions;

class querystring_base : public object_base {
    DECLARE_CLASS(querystring_base);

public:
    // querystring_base
    static result_t escape(exlib::string str, exlib::string& retVal);
    static result_t unescape(exlib::string str, exlib::string& retVal);
    static result_t parse(exlib::string str, exlib::string sep, exlib::string eq, QueryStringParseOptions* opt, obj_ptr<HttpCollection_base>& retVal);
    static result_t stringify(ValueMap& obj, exlib::string sep, exlib::string eq, v8::Local<v8::Object> opt, exlib::string& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<querystring_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_escape(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_unescape(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_parse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_stringify(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/HttpCollection.h"
#include "ifs/QueryStringParseOptions.h"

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
