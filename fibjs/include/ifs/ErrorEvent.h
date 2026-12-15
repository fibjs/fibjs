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
class ErrorEventInit;

class ErrorEvent_base : public DOMEvent_base {
    DECLARE_CLASS(ErrorEvent_base);

public:
    // ErrorEvent_base
    static result_t _new(exlib::string type, ErrorEventInit* eventInitDict, obj_ptr<ErrorEvent_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_message(exlib::string& retVal) = 0;
    virtual result_t get_filename(exlib::string& retVal) = 0;
    virtual result_t get_lineno(int32_t& retVal) = 0;
    virtual result_t get_colno(int32_t& retVal) = 0;
    virtual result_t get_error(v8::Local<v8::Value>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<ErrorEvent_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_message(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_filename(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_lineno(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_colno(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_error(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/ErrorEventInit.h"
#include "ErrorEvent.inl.h"
