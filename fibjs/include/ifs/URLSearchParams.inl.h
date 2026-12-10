/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "URLSearchParams.h"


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
    exlib::string vr;

    METHOD_INSTANCE(URLSearchParams_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->get(v0, vr);

    METHOD_RETURN();
}

inline void URLSearchParams_base::s_first(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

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

    METHOD_RETURN();
}

inline void URLSearchParams_base::s_values(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    METHOD_INSTANCE(URLSearchParams_base);
    METHOD_ENTER();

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

    METHOD_RETURN();
}

inline void URLSearchParams_base::s_symbol_iterator(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    METHOD_INSTANCE(URLSearchParams_base);
    METHOD_ENTER();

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
