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

class DOMEventInit;

class DOMEvent_base : public object_base {
    DECLARE_CLASS(DOMEvent_base);

public:
    // DOMEvent_base
    static result_t _new(exlib::string type, DOMEventInit* eventInitDict, obj_ptr<DOMEvent_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_type(exlib::string& retVal) = 0;
    virtual result_t get_bubbles(bool& retVal) = 0;
    virtual result_t get_cancelable(bool& retVal) = 0;
    virtual result_t get_composed(bool& retVal) = 0;
    virtual result_t get_defaultPrevented(bool& retVal) = 0;
    virtual result_t get_target(v8::Local<v8::Value>& retVal) = 0;
    virtual result_t get_currentTarget(v8::Local<v8::Value>& retVal) = 0;
    virtual result_t get_timeStamp(double& retVal) = 0;
    virtual result_t stopPropagation() = 0;
    virtual result_t stopImmediatePropagation() = 0;
    virtual result_t preventDefault() = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<DOMEvent_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_bubbles(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_cancelable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_composed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_defaultPrevented(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_target(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_currentTarget(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_timeStamp(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_stopPropagation(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_stopImmediatePropagation(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_preventDefault(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/DOMEventInit.h"
#include "DOMEvent.inl.h"
