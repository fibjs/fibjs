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

class Iterator_base;

class HttpCollection_base : public object_base {
    DECLARE_CLASS(HttpCollection_base);

public:
    using Union_append_value = std::variant<v8::Local<v8::Array>, Variant>;
    using Union_set_value = std::variant<v8::Local<v8::Array>, Variant>;

public:
    // HttpCollection_base
    virtual result_t clear() = 0;
    virtual result_t has(exlib::string name, bool& retVal) = 0;
    virtual result_t first(exlib::string name, Variant& retVal) = 0;
    virtual result_t get(exlib::string name, Variant& retVal) = 0;
    virtual result_t all(exlib::string name, obj_ptr<NObject>& retVal) = 0;
    virtual result_t getAll(exlib::string name, obj_ptr<NArray>& retVal) = 0;
    virtual result_t append(ValueMap& map) = 0;
    virtual result_t append(exlib::string name, Union_append_value value) = 0;
    virtual result_t append(v8::Local<v8::Array> entries) = 0;
    virtual result_t set(ValueMap& map) = 0;
    virtual result_t set(exlib::string name, Union_set_value value) = 0;
    virtual result_t remove(exlib::string name) = 0;
    virtual result_t _delete(exlib::string name) = 0;
    virtual result_t sort() = 0;
    virtual result_t forEach(v8::Local<v8::Function> callback) = 0;
    virtual result_t forEach(v8::Local<v8::Function> callback, v8::Local<v8::Value> thisArg) = 0;
    virtual result_t keys(obj_ptr<Iterator_base>& retVal) = 0;
    virtual result_t values(obj_ptr<Iterator_base>& retVal) = 0;
    virtual result_t entries(obj_ptr<Iterator_base>& retVal) = 0;
    virtual result_t _named_getter(exlib::string property, Variant& retVal) = 0;
    virtual result_t _named_enumerator(v8::Local<v8::Array>& retVal) = 0;
    virtual result_t _named_setter(exlib::string property, Variant newVal) = 0;
    virtual result_t _named_deleter(exlib::string property, v8::Local<v8::Boolean>& retVal) = 0;
    virtual result_t symbol_iterator(obj_ptr<Iterator_base>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<HttpCollection_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_clear(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_has(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_first(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_all(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getAll(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_append(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_remove(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s__delete(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_sort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_forEach(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_keys(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_values(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_entries(const v8::FunctionCallbackInfo<v8::Value>& args);
    static v8::Intercepted i_NamedGetter(v8::Local<v8::Name> property, const v8::PropertyCallbackInfo<v8::Value>& args);
    static void i_NamedEnumerator(const v8::PropertyCallbackInfo<v8::Array>& args);
    static v8::Intercepted i_NamedSetter(v8::Local<v8::Name> property, v8::Local<v8::Value> value, const v8::PropertyCallbackInfo<void>& args);
    static v8::Intercepted i_NamedDeleter(v8::Local<v8::Name> property, const v8::PropertyCallbackInfo<v8::Boolean>& args);
    static void s_symbol_iterator(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Iterator.h"
#include "HttpCollection.inl.h"
