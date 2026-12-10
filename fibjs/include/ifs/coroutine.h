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

class Lock_base;
class Semaphore_base;
class Condition_base;
class Event_base;
class Fiber_base;

class coroutine_base : public object_base {
    DECLARE_CLASS(coroutine_base);

public:
    // coroutine_base
    static result_t start(v8::Local<v8::Function> func, OptArgs args, obj_ptr<Fiber_base>& retVal);
    static result_t parallel(v8::Local<v8::Array> funcs, int32_t fibers, v8::Local<v8::Array>& retVal);
    static result_t parallel(v8::Local<v8::Array> datas, v8::Local<v8::Function> func, int32_t fibers, v8::Local<v8::Array>& retVal);
    static result_t parallel(v8::Local<v8::Function> func, int32_t num, int32_t fibers, v8::Local<v8::Array>& retVal);
    static result_t parallel(OptArgs funcs, v8::Local<v8::Array>& retVal);
    static result_t current(obj_ptr<Fiber_base>& retVal);
    static result_t sleep(int32_t ms, AsyncHandle ac);
    static result_t get_fibers(std::vector<obj_ptr<Fiber_base>>& retVal);
    static result_t get_spareFibers(int32_t& retVal);
    static result_t set_spareFibers(int32_t newVal);
    static result_t get_vmid(int32_t& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<coroutine_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_start(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_parallel(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_current(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_sleep(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_fibers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_spareFibers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_spareFibers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_vmid(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATIC1(coroutine_base, sleep, int32_t);
};
}

#include "ifs/Lock.h"
#include "ifs/Semaphore.h"
#include "ifs/Condition.h"
#include "ifs/Event.h"
#include "ifs/Fiber.h"
#include "coroutine.inl.h"
