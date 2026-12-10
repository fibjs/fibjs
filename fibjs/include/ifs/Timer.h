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

class Timer_base : public object_base {
    DECLARE_CLASS(Timer_base);

public:
    // Timer_base
    virtual result_t ref(obj_ptr<Timer_base>& retVal) = 0;
    virtual result_t unref(obj_ptr<Timer_base>& retVal) = 0;
    virtual result_t clear() = 0;
    virtual result_t get_stopped(bool& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<Timer_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_ref(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_unref(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_clear(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_stopped(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "Timer.inl.h"
