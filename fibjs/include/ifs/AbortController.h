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

class AbortSignal_base;

class AbortController_base : public object_base {
    DECLARE_CLASS(AbortController_base);

public:
    using Union_abort_reason = std::variant<exlib::string, v8::Local<v8::Value>>;

public:
    // AbortController_base
    static result_t _new(obj_ptr<AbortController_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_signal(obj_ptr<AbortSignal_base>& retVal) = 0;
    virtual result_t abort(Union_abort_reason reason) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<AbortController_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_signal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_abort(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/AbortSignal.h"
#include "AbortController.inl.h"
