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
#include "querystring.inl.h"
