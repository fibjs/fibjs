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

class URLSearchParams_base : public HttpCollection_base {
    DECLARE_CLASS(URLSearchParams_base);

public:
    using Union_URLSearchParams_init = std::variant<ValueMap, v8::Local<v8::Array>, obj_ptr<URLSearchParams_base>, exlib::string, Variant>;
    using Union_URLSearchParams_init_load = std::variant<ValueMap, v8::Local<v8::Array>, exlib::string, Variant>;
    static result_t _new(Union_URLSearchParams_init_load init, obj_ptr<URLSearchParams_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>())
    {
        return std::visit([&](auto&& v) -> result_t { return _new(Union_URLSearchParams_init(v), retVal, This); }, init);
    }
    using Union_all_ret = std::variant<std::vector<exlib::string>, HeaderMap>;

public:
    using HttpCollection_base::has;
    using HttpCollection_base::first;
    using HttpCollection_base::get;
    using HttpCollection_base::all;
    using HttpCollection_base::getAll;
    using HttpCollection_base::_delete;
    using HttpCollection_base::keys;
    using HttpCollection_base::values;
    using HttpCollection_base::entries;
    using HttpCollection_base::symbol_iterator;

public:
    // URLSearchParams_base
    static result_t _new(obj_ptr<URLSearchParams_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(Union_URLSearchParams_init init, obj_ptr<URLSearchParams_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_size(int32_t& retVal) = 0;
    virtual result_t get(exlib::string name, exlib::string& retVal) = 0;
    virtual result_t first(exlib::string name, exlib::string& retVal) = 0;
    virtual result_t getAll(exlib::string name, std::vector<exlib::string>& retVal) = 0;
    virtual result_t all(exlib::string name, Union_all_ret& retVal) = 0;
    virtual result_t keys(obj_ptr<Iterator_base>& retVal) = 0;
    virtual result_t values(obj_ptr<Iterator_base>& retVal) = 0;
    virtual result_t entries(obj_ptr<Iterator_base>& retVal) = 0;
    virtual result_t symbol_iterator(obj_ptr<Iterator_base>& retVal) = 0;
    virtual result_t has(exlib::string name, v8::Local<v8::Value> value, bool& retVal) = 0;
    virtual result_t _delete(exlib::string name, v8::Local<v8::Value> value) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<URLSearchParams_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_size(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_first(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getAll(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_all(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_keys(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_values(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_entries(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_symbol_iterator(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_has(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s__delete(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Iterator.h"
#include "URLSearchParams.inl.h"
