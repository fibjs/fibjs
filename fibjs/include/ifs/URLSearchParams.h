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
    using Union_get_ret = std::variant<exlib::string, std::nullptr_t>;
    using Union_first_ret = std::variant<exlib::string, std::nullptr_t>;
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
    virtual result_t get(exlib::string name, Union_get_ret& retVal) = 0;
    virtual result_t first(exlib::string name, Union_first_ret& retVal) = 0;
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

namespace fibjs {
inline ClassInfo& URLSearchParams_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "get", s_get, false, ClassData::ASYNC_SYNC },
        { "first", s_first, false, ClassData::ASYNC_SYNC },
        { "getAll", s_getAll, false, ClassData::ASYNC_SYNC },
        { "all", s_all, false, ClassData::ASYNC_SYNC },
        { "keys", s_keys, false, ClassData::ASYNC_SYNC },
        { "values", s_values, false, ClassData::ASYNC_SYNC },
        { "entries", s_entries, false, ClassData::ASYNC_SYNC },
        { "@iterator", s_symbol_iterator, false, ClassData::ASYNC_SYNC },
        { "has", s_has, false, ClassData::ASYNC_SYNC },
        { "delete", s__delete, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "size", s_get_size, block_set, false }
    };

    static ClassData s_cd = {
        "URLSearchParams", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &HttpCollection_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void URLSearchParams_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void URLSearchParams_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<URLSearchParams_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    METHOD_OVER_NAMED(1, 1, "init");

    ARG(Union_URLSearchParams_init, 0);

    hr = _new(v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t URLSearchParams_base::load(v8::Local<v8::Value> v, obj_ptr<URLSearchParams_base>& retVal)
{
    obj_ptr<URLSearchParams_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "init");

    ARG(Union_URLSearchParams_init_load, 0);

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void URLSearchParams_base::s_get_size(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(URLSearchParams_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_size(vr);

    METHOD_RETURN();
}

inline void URLSearchParams_base::s_get(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_ret vr;

    METHOD_INSTANCE(URLSearchParams_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->get(v0, vr);

    METHOD_RETURN();
}

inline void URLSearchParams_base::s_first(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_first_ret vr;

    METHOD_INSTANCE(URLSearchParams_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->first(v0, vr);

    METHOD_RETURN();
}

inline void URLSearchParams_base::s_getAll(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_INSTANCE(URLSearchParams_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->getAll(v0, vr);

    METHOD_RETURN();
}

inline void URLSearchParams_base::s_all(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_all_ret vr;

    METHOD_INSTANCE(URLSearchParams_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "name");

    hr = pInst->all(v0, vr);

    METHOD_RETURN();
}

inline void URLSearchParams_base::s_keys(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    METHOD_INSTANCE(URLSearchParams_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->keys(vr);

    METHOD_OVER(0, 0);

    hr = pInst->keys(vr);

    METHOD_RETURN();
}

inline void URLSearchParams_base::s_values(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    METHOD_INSTANCE(URLSearchParams_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->values(vr);

    METHOD_OVER(0, 0);

    hr = pInst->values(vr);

    METHOD_RETURN();
}

inline void URLSearchParams_base::s_entries(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    METHOD_INSTANCE(URLSearchParams_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->entries(vr);

    METHOD_OVER(0, 0);

    hr = pInst->entries(vr);

    METHOD_RETURN();
}

inline void URLSearchParams_base::s_symbol_iterator(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    METHOD_INSTANCE(URLSearchParams_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->symbol_iterator(vr);

    METHOD_OVER(0, 0);

    hr = pInst->symbol_iterator(vr);

    METHOD_RETURN();
}

inline void URLSearchParams_base::s_has(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(URLSearchParams_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");
    OPT_ARG_NAMED(v8::Local<v8::Value>, 1, v8::Undefined(isolate->m_isolate), "value");

    hr = pInst->has(v0, v1, vr);

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->has(v0, vr);

    METHOD_RETURN();
}

inline void URLSearchParams_base::s__delete(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(URLSearchParams_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");
    OPT_ARG_NAMED(v8::Local<v8::Value>, 1, v8::Undefined(isolate->m_isolate), "value");

    hr = pInst->_delete(v0, v1);

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->_delete(v0);

    METHOD_VOID();
}
}
