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

class Fiber_base : public object_base {
    DECLARE_CLASS(Fiber_base);

public:
    // Fiber_base
    virtual result_t join() = 0;
    virtual result_t get_id(int64_t& retVal) = 0;
    virtual result_t get_stack(exlib::string& retVal) = 0;
    virtual result_t get_stack_usage(int32_t& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<Fiber_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_join(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_id(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_stack(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_stack_usage(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "Fiber.inl.h"
