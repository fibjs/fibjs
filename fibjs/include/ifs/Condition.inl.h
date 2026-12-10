/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Condition.h"


namespace fibjs {
inline ClassInfo& Condition_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "wait", s_wait, false, ClassData::ASYNC_ASYNC },
        { "notify", s_notify, false, ClassData::ASYNC_SYNC },
        { "notifyAll", s_notifyAll, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "Condition", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &Lock_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Condition_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void Condition_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Condition_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    METHOD_OVER_NAMED(1, 1, "lock");

    ARG_NAMED(obj_ptr<Lock_base>, 0, "lock");

    hr = _new(v0.get(), vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t Condition_base::load(v8::Local<v8::Value> v, obj_ptr<Condition_base>& retVal)
{
    obj_ptr<Condition_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "lock");

    ARG_NAMED(obj_ptr<Lock_base>, 0, "lock");

    hr = _new(v0.get(), vr, args.This());

    LOAD_RETURN();
}

inline void Condition_base::s_wait(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    ASYNC_METHOD_INSTANCE(Condition_base);
    ASYNC_METHOD_ENTER("Condition.wait");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, -1, "timeout");

    if (!cb.IsEmpty())
        hr = pInst->acb_wait(v0, cb, args);
    else
        hr = pInst->ac_wait(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Condition_base::s_notify(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Condition_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->notify();

    METHOD_VOID();
}

inline void Condition_base::s_notifyAll(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Condition_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->notifyAll();

    METHOD_VOID();
}

}
