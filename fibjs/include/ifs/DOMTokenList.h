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

class DOMTokenList_base : public object_base {
    DECLARE_CLASS(DOMTokenList_base);

public:
    using object_base::toString;

public:
    // DOMTokenList_base
    virtual result_t _indexed_getter(uint32_t index, exlib::string& retVal) = 0;
    virtual result_t get_length(int32_t& retVal) = 0;
    virtual result_t get_value(exlib::string& retVal) = 0;
    virtual result_t item(int32_t index, exlib::string& retVal) = 0;
    virtual result_t contains(exlib::string token, bool& retVal) = 0;
    virtual result_t add(OptArgs tokens) = 0;
    virtual result_t remove(OptArgs tokens) = 0;
    virtual result_t toggle(exlib::string token, OptArgs force, bool& retVal) = 0;
    virtual result_t replace(exlib::string oldToken, exlib::string newToken, bool& retVal) = 0;
    virtual result_t toString(exlib::string& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<DOMTokenList_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static v8::Intercepted i_IndexedGetter(uint32_t index, const v8::PropertyCallbackInfo<v8::Value>& args);
    static void s_get_length(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_value(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_item(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_contains(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_add(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_remove(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_toggle(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_replace(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_toString(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "DOMTokenList.inl.h"
