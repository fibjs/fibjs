/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "HttpCollection.h"


namespace fibjs {
inline ClassInfo& HttpCollection_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "clear", s_clear, false, ClassData::ASYNC_SYNC },
        { "has", s_has, false, ClassData::ASYNC_SYNC },
        { "first", s_first, false, ClassData::ASYNC_SYNC },
        { "get", s_get, false, ClassData::ASYNC_SYNC },
        { "all", s_all, false, ClassData::ASYNC_SYNC },
        { "getAll", s_getAll, false, ClassData::ASYNC_SYNC },
        { "append", s_append, false, ClassData::ASYNC_SYNC },
        { "set", s_set, false, ClassData::ASYNC_SYNC },
        { "remove", s_remove, false, ClassData::ASYNC_SYNC },
        { "delete", s__delete, false, ClassData::ASYNC_SYNC },
        { "sort", s_sort, false, ClassData::ASYNC_SYNC },
        { "forEach", s_forEach, false, ClassData::ASYNC_SYNC },
        { "keys", s_keys, false, ClassData::ASYNC_SYNC },
        { "values", s_values, false, ClassData::ASYNC_SYNC },
        { "entries", s_entries, false, ClassData::ASYNC_SYNC },
        { "@iterator", s_symbol_iterator, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassNamed s_named = {
        i_NamedGetter, i_NamedSetter, i_NamedDeleter, i_NamedEnumerator
    };

    static ClassData s_cd = {
        "HttpCollection", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, &s_named,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void HttpCollection_base::s_clear(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->clear();

    METHOD_VOID();
}

inline void HttpCollection_base::s_has(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->has(v0, vr);

    METHOD_RETURN();
}

inline void HttpCollection_base::s_first(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Variant vr;

    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->first(v0, vr);

    METHOD_RETURN();
}

inline void HttpCollection_base::s_get(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Variant vr;

    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->get(v0, vr);

    METHOD_RETURN();
}

inline void HttpCollection_base::s_all(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<NObject> vr;

    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "name");

    hr = pInst->all(v0, vr);

    METHOD_RETURN();
}

inline void HttpCollection_base::s_getAll(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<NArray> vr;

    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->getAll(v0, vr);

    METHOD_RETURN();
}

inline void HttpCollection_base::s_append(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(ValueMap, 0, "map");

    hr = pInst->append(v0);

    METHOD_OVER_NAMED(2, 2, "value");

    ARG_NAMED(exlib::string, 0, "name");
    ARG(Union_append_value, 1);

    hr = pInst->append(v0, v1);

    METHOD_OVER_NAMED(1, 1, "entries");

    ARG_NAMED(v8::Local<v8::Array>, 0, "entries");

    hr = pInst->append(v0);

    METHOD_VOID();
}

inline void HttpCollection_base::s_set(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(ValueMap, 0, "map");

    hr = pInst->set(v0);

    METHOD_OVER_NAMED(2, 2, "value");

    ARG_NAMED(exlib::string, 0, "name");
    ARG(Union_set_value, 1);

    hr = pInst->set(v0, v1);

    METHOD_VOID();
}

inline void HttpCollection_base::s_remove(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->remove(v0);

    METHOD_VOID();
}

inline void HttpCollection_base::s__delete(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->_delete(v0);

    METHOD_VOID();
}

inline void HttpCollection_base::s_sort(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->sort();

    METHOD_VOID();
}

inline void HttpCollection_base::s_forEach(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "callback");

    ARG_NAMED(v8::Local<v8::Function>, 0, "callback");

    hr = pInst->forEach(v0);

    METHOD_OVER_NAMED(2, 2, "thisArg");

    ARG_NAMED(v8::Local<v8::Function>, 0, "callback");
    ARG_NAMED(v8::Local<v8::Value>, 1, "thisArg");

    hr = pInst->forEach(v0, v1);

    METHOD_VOID();
}

inline void HttpCollection_base::s_keys(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->keys(vr);

    METHOD_RETURN();
}

inline void HttpCollection_base::s_values(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->values(vr);

    METHOD_RETURN();
}

inline void HttpCollection_base::s_entries(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->entries(vr);

    METHOD_RETURN();
}

inline v8::Intercepted HttpCollection_base::i_NamedGetter(v8::Local<v8::Name> property, const v8::PropertyCallbackInfo<v8::Value>& args)
{
    Variant vr;

    NAMED_METHOD_INSTANCE(HttpCollection_base);
    PROPERTY_ENTER();

    exlib::string k;
    GetArgumentValue(isolate, property, k);
    if (class_info().has(k.c_str()))
        return v8::Intercepted::kNo;

    hr = pInst->_named_getter(k, vr);
    if (hr.is_return_null())
        return v8::Intercepted::kNo;

    NAMED_METHOD_RETURN();
}

inline void HttpCollection_base::i_NamedEnumerator(const v8::PropertyCallbackInfo<v8::Array>& args)
{
    v8::Local<v8::Array> vr;

    METHOD_INSTANCE(HttpCollection_base);
    PROPERTY_ENTER();

    hr = pInst->_named_enumerator(vr);

    METHOD_RETURN1();
}

inline v8::Intercepted HttpCollection_base::i_NamedSetter(v8::Local<v8::Name> property, v8::Local<v8::Value> value, const v8::PropertyCallbackInfo<void>& args)
{
    NAMED_METHOD_INSTANCE(HttpCollection_base);
    PROPERTY_ENTER();

    PROPERTY_VAL(Variant);
    exlib::string k;
    GetArgumentValue(isolate, property, k);
    if (class_info().has(k.c_str()))
        return v8::Intercepted::kNo;

    hr = pInst->_named_setter(k, v0);
    if (hr.is_return_null())
        return v8::Intercepted::kNo;

    NAMED_METHOD_VOID();
}

inline v8::Intercepted HttpCollection_base::i_NamedDeleter(v8::Local<v8::Name> property, const v8::PropertyCallbackInfo<v8::Boolean>& args)
{
    v8::Local<v8::Boolean> vr;

    NAMED_METHOD_INSTANCE(HttpCollection_base);
    PROPERTY_ENTER();

    exlib::string k;
    GetArgumentValue(isolate, property, k);
    if (class_info().has(k.c_str())) {
        args.GetReturnValue().Set(v8::False(isolate->m_isolate));
        return v8::Intercepted::kYes;
    }

    hr = pInst->_named_deleter(k, vr);
    METHOD_RETURN2();
}

inline void HttpCollection_base::s_symbol_iterator(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    METHOD_INSTANCE(HttpCollection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->symbol_iterator(vr);

    METHOD_RETURN();
}

}
