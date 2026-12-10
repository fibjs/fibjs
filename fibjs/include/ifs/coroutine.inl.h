/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "coroutine.h"


namespace fibjs {
inline ClassInfo& coroutine_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "start", s_static_start, true, ClassData::ASYNC_SYNC },
        { "parallel", s_static_parallel, true, ClassData::ASYNC_SYNC },
        { "current", s_static_current, true, ClassData::ASYNC_SYNC },
        { "sleep", s_static_sleep, true, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "Lock", Lock_base::class_info },
        { "Semaphore", Semaphore_base::class_info },
        { "Condition", Condition_base::class_info },
        { "Event", Event_base::class_info }
    };

    static ClassData::ClassProperty s_property[] = {
        { "fibers", s_static_get_fibers, block_set, true },
        { "spareFibers", s_static_get_spareFibers, s_static_set_spareFibers, true },
        { "vmid", s_static_get_vmid, block_set, true }
    };

    static ClassData s_cd = {
        "coroutine", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void coroutine_base::s_static_start(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Fiber_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(-1, 1, "func");

    ARG_NAMED(v8::Local<v8::Function>, 0, "func");
    ARG_LIST(1);

    hr = start(v0, v1, vr);

    METHOD_RETURN();
}

inline void coroutine_base::s_static_parallel(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Array> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "funcs");

    ARG_NAMED(v8::Local<v8::Array>, 0, "funcs");
    OPT_ARG_NAMED(int32_t, 1, -1, "fibers");

    hr = parallel(v0, v1, vr);

    METHOD_OVER_NAMED(3, 2, "func");

    ARG_NAMED(v8::Local<v8::Array>, 0, "datas");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");
    OPT_ARG_NAMED(int32_t, 2, -1, "fibers");

    hr = parallel(v0, v1, v2, vr);

    METHOD_OVER_NAMED(3, 2, "num");

    ARG_NAMED(v8::Local<v8::Function>, 0, "func");
    ARG_NAMED(int32_t, 1, "num");
    OPT_ARG_NAMED(int32_t, 2, -1, "fibers");

    hr = parallel(v0, v1, v2, vr);

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = parallel(v0, vr);

    METHOD_RETURN();
}

inline void coroutine_base::s_static_current(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Fiber_base> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = current(vr);

    METHOD_RETURN();
}

inline void coroutine_base::s_static_sleep(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("coroutine.sleep");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "ms");

    if (!cb.IsEmpty())
        hr = acb_sleep(v0, cb, args);
    else
        hr = ac_sleep(v0);

    ASYNC_METHOD_VOID();
}

inline void coroutine_base::s_static_get_fibers(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<Fiber_base>> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_fibers(vr);

    METHOD_RETURN();
}

inline void coroutine_base::s_static_get_spareFibers(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_spareFibers(vr);

    METHOD_RETURN();
}

inline void coroutine_base::s_static_set_spareFibers(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "spareFibers");

    hr = set_spareFibers(v0);

    METHOD_VOID();
}

inline void coroutine_base::s_static_get_vmid(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_vmid(vr);

    METHOD_RETURN();
}

}
