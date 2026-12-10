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
#include "ifs/HttpCollection.h"

namespace fibjs {

class HttpCollection_base;
class Iterator_base;

class Headers_base : public HttpCollection_base {
    DECLARE_CLASS(Headers_base);

public:
    using Union_Headers_init = std::variant<HeaderMap, v8::Local<v8::Array>, obj_ptr<Headers_base>>;
    using Union_Headers_init_load = std::variant<HeaderMap, v8::Local<v8::Array>>;
    static result_t _new(Union_Headers_init_load init, obj_ptr<Headers_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>())
    {
        return std::visit([&](auto&& v) -> result_t { return _new(Union_Headers_init(v), retVal, This); }, init);
    }
    using Union_all_ret = std::variant<std::vector<exlib::string>, HeaderMap>;

public:
    using HttpCollection_base::first;
    using HttpCollection_base::get;
    using HttpCollection_base::all;
    using HttpCollection_base::getAll;
    using HttpCollection_base::keys;
    using HttpCollection_base::values;
    using HttpCollection_base::entries;
    using HttpCollection_base::symbol_iterator;

public:
    // Headers_base
    static result_t _new(obj_ptr<Headers_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(Union_Headers_init init, obj_ptr<Headers_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get(exlib::string name, exlib::string& retVal) = 0;
    virtual result_t first(exlib::string name, exlib::string& retVal) = 0;
    virtual result_t getAll(exlib::string name, std::vector<exlib::string>& retVal) = 0;
    virtual result_t all(exlib::string name, Union_all_ret& retVal) = 0;
    virtual result_t keys(obj_ptr<Iterator_base>& retVal) = 0;
    virtual result_t values(obj_ptr<Iterator_base>& retVal) = 0;
    virtual result_t entries(obj_ptr<Iterator_base>& retVal) = 0;
    virtual result_t symbol_iterator(obj_ptr<Iterator_base>& retVal) = 0;
    virtual result_t getSetCookie(std::vector<exlib::string>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Headers_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_first(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getAll(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_all(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_keys(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_values(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_entries(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_symbol_iterator(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getSetCookie(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Iterator.h"
#include "Headers.inl.h"
