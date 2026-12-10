/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "PerformanceObserver.h"


namespace fibjs {
inline ClassInfo& PerformanceObserver_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "observe", s_observe, false, ClassData::ASYNC_SYNC },
        { "disconnect", s_disconnect, false, ClassData::ASYNC_SYNC },
        { "takeRecords", s_takeRecords, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "PerformanceObserver", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void PerformanceObserver_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void PerformanceObserver_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<PerformanceObserver_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(1, 1, "callback");

    ARG_NAMED(v8::Local<v8::Function>, 0, "callback");

    hr = _new(v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t PerformanceObserver_base::load(v8::Local<v8::Value> v, obj_ptr<PerformanceObserver_base>& retVal)
{
    obj_ptr<PerformanceObserver_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "callback");

    ARG_NAMED(v8::Local<v8::Function>, 0, "callback");

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void PerformanceObserver_base::s_observe(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(PerformanceObserver_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "options");

    ARG_NAMED(obj_ptr<PerformanceObserverOptions>, 0, "options");

    hr = pInst->observe((PerformanceObserverOptions*)v0);

    METHOD_VOID();
}

inline void PerformanceObserver_base::s_disconnect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(PerformanceObserver_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->disconnect();

    METHOD_VOID();
}

inline void PerformanceObserver_base::s_takeRecords(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<PerformanceEntry_base>> vr;

    METHOD_INSTANCE(PerformanceObserver_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->takeRecords(vr);

    METHOD_RETURN();
}

}
