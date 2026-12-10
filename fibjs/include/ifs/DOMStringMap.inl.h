/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "DOMStringMap.h"


namespace fibjs {
inline ClassInfo& DOMStringMap_base::class_info()
{
    static ClassData::ClassIndexed s_indexed = {
        i_IndexedGetter, i_IndexedSetter
    };

    static ClassData::ClassNamed s_named = {
        i_NamedGetter, i_NamedSetter, i_NamedDeleter, i_NamedEnumerator
    };

    static ClassData s_cd = {
        "DOMStringMap", false, s__new, NULL,
        0, NULL, 0, NULL, 0, NULL, 0, NULL, &s_indexed, &s_named,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline v8::Intercepted DOMStringMap_base::i_NamedGetter(v8::Local<v8::Name> property, const v8::PropertyCallbackInfo<v8::Value>& args)
{
    Variant vr;

    NAMED_METHOD_INSTANCE(DOMStringMap_base);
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

inline void DOMStringMap_base::i_NamedEnumerator(const v8::PropertyCallbackInfo<v8::Array>& args)
{
    v8::Local<v8::Array> vr;

    METHOD_INSTANCE(DOMStringMap_base);
    PROPERTY_ENTER();

    hr = pInst->_named_enumerator(vr);

    METHOD_RETURN1();
}

inline v8::Intercepted DOMStringMap_base::i_NamedSetter(v8::Local<v8::Name> property, v8::Local<v8::Value> value, const v8::PropertyCallbackInfo<void>& args)
{
    NAMED_METHOD_INSTANCE(DOMStringMap_base);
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

inline v8::Intercepted DOMStringMap_base::i_NamedDeleter(v8::Local<v8::Name> property, const v8::PropertyCallbackInfo<v8::Boolean>& args)
{
    v8::Local<v8::Boolean> vr;

    NAMED_METHOD_INSTANCE(DOMStringMap_base);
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

inline v8::Intercepted DOMStringMap_base::i_IndexedGetter(uint32_t index, const v8::PropertyCallbackInfo<v8::Value>& args)
{
    Variant vr;

    NAMED_METHOD_INSTANCE(DOMStringMap_base);
    PROPERTY_ENTER();

    hr = pInst->_indexed_getter(index, vr);
    if (hr.is_return_null())
        return v8::Intercepted::kNo;

    NAMED_METHOD_RETURN();
}

}
