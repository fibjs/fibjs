/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Lock.h"


namespace fibjs {
inline ClassInfo& Lock_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "acquire", s_acquire, false, ClassData::ASYNC_ASYNC },
        { "release", s_release, false, ClassData::ASYNC_SYNC },
        { "count", s_count, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "Lock", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Lock_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void Lock_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Lock_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t Lock_base::load(v8::Local<v8::Value> v, obj_ptr<Lock_base>& retVal)
{
    return result_t::type_mismatch();
}

inline void Lock_base::s_acquire(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    ASYNC_METHOD_INSTANCE(Lock_base);
    ASYNC_METHOD_ENTER("Lock.acquire");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(bool, 0, true, "blocking");

    if (!cb.IsEmpty())
        hr = pInst->acb_acquire(v0, cb, args);
    else
        hr = pInst->ac_acquire(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Lock_base::s_release(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Lock_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->release();

    METHOD_VOID();
}

inline void Lock_base::s_count(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Lock_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->count(vr);

    METHOD_RETURN();
}

}
