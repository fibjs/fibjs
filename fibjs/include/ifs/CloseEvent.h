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
#include "ifs/DOMEvent.h"

namespace fibjs {

class DOMEvent_base;
class CloseEventInit;

class CloseEvent_base : public DOMEvent_base {
    DECLARE_CLASS(CloseEvent_base);

public:
    // CloseEvent_base
    static result_t _new(exlib::string type, CloseEventInit* eventInitDict, obj_ptr<CloseEvent_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_code(int32_t& retVal) = 0;
    virtual result_t get_reason(exlib::string& retVal) = 0;
    virtual result_t get_wasClean(bool& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<CloseEvent_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_code(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_reason(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_wasClean(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/CloseEventInit.h"
#include "CloseEvent.inl.h"
