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

namespace fibjs {

class CSSStyleDeclaration_base : public object_base {
    DECLARE_CLASS(CSSStyleDeclaration_base);

public:
    // CSSStyleDeclaration_base
    virtual result_t get_cssText(exlib::string& retVal) = 0;
    virtual result_t set_cssText(exlib::string newVal) = 0;
    virtual result_t get_length(int32_t& retVal) = 0;
    virtual result_t item(int32_t index, exlib::string& retVal) = 0;
    virtual result_t getPropertyValue(exlib::string property, exlib::string& retVal) = 0;
    virtual result_t getPropertyPriority(exlib::string property, exlib::string& retVal) = 0;
    virtual result_t setProperty(exlib::string property, exlib::string value, exlib::string priority) = 0;
    virtual result_t removeProperty(exlib::string property, exlib::string& retVal) = 0;
    virtual result_t _named_getter(exlib::string property, Variant& retVal) = 0;
    virtual result_t _named_enumerator(v8::Local<v8::Array>& retVal) = 0;
    virtual result_t _named_setter(exlib::string property, Variant newVal) = 0;
    virtual result_t _named_deleter(exlib::string property, v8::Local<v8::Boolean>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<CSSStyleDeclaration_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_cssText(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_cssText(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_length(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_item(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getPropertyValue(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getPropertyPriority(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setProperty(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_removeProperty(const v8::FunctionCallbackInfo<v8::Value>& args);
    static v8::Intercepted i_NamedGetter(v8::Local<v8::Name> property, const v8::PropertyCallbackInfo<v8::Value>& args);
    static void i_NamedEnumerator(const v8::PropertyCallbackInfo<v8::Array>& args);
    static v8::Intercepted i_NamedSetter(v8::Local<v8::Name> property, v8::Local<v8::Value> value, const v8::PropertyCallbackInfo<void>& args);
    static v8::Intercepted i_NamedDeleter(v8::Local<v8::Name> property, const v8::PropertyCallbackInfo<v8::Boolean>& args);
};
}
#include "CSSStyleDeclaration.inl.h"
