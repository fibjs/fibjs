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
#include "ifs/EventEmitter.h"

namespace fibjs {

class EventEmitter_base;

class AbortSignal_base : public EventEmitter_base {
    DECLARE_CLASS(AbortSignal_base);
    EVENT_SUPPORT();

public:
    using Union_abort_reason = std::variant<exlib::string, v8::Local<v8::Value>>;

public:
    // AbortSignal_base
    static result_t abort(Union_abort_reason reason, obj_ptr<AbortSignal_base>& retVal);
    static result_t timeout(double ms, obj_ptr<AbortSignal_base>& retVal);
    static result_t any(std::vector<obj_ptr<AbortSignal_base>>& signals, obj_ptr<AbortSignal_base>& retVal);
    virtual result_t throwIfAborted() = 0;
    virtual result_t get_aborted(bool& retVal) = 0;
    virtual result_t get_reason(v8::Local<v8::Value>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<AbortSignal_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_abort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_any(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_throwIfAborted(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_aborted(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_reason(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onabort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onabort(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "AbortSignal.inl.h"
