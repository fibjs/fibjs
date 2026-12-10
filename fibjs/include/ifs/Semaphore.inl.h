/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Semaphore.h"


namespace fibjs {
inline ClassInfo& Semaphore_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "wait", s_wait, false, ClassData::ASYNC_ASYNC },
        { "post", s_post, false, ClassData::ASYNC_SYNC },
        { "trywait", s_trywait, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "Semaphore", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &Lock_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Semaphore_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void Semaphore_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Semaphore_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 1, "value");

    hr = _new(v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t Semaphore_base::load(v8::Local<v8::Value> v, obj_ptr<Semaphore_base>& retVal)
{
    obj_ptr<Semaphore_base> vr;

    LOAD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 1, "value");

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void Semaphore_base::s_wait(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    ASYNC_METHOD_INSTANCE(Semaphore_base);
    ASYNC_METHOD_ENTER("Semaphore.wait");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, -1, "timeout");

    if (!cb.IsEmpty())
        hr = pInst->acb_wait(v0, cb, args);
    else
        hr = pInst->ac_wait(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Semaphore_base::s_post(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Semaphore_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->post();

    METHOD_VOID();
}

inline void Semaphore_base::s_trywait(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Semaphore_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->trywait(vr);

    METHOD_RETURN();
}

}
