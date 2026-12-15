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
class ProgressEventInit;

class ProgressEvent_base : public DOMEvent_base {
    DECLARE_CLASS(ProgressEvent_base);

public:
    // ProgressEvent_base
    static result_t _new(exlib::string type, ProgressEventInit* eventInitDict, obj_ptr<ProgressEvent_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_lengthComputable(bool& retVal) = 0;
    virtual result_t get_loaded(int64_t& retVal) = 0;
    virtual result_t get_total(int64_t& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<ProgressEvent_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_lengthComputable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_loaded(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_total(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/ProgressEventInit.h"
#include "ProgressEvent.inl.h"
