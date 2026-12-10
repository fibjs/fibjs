/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "RedisList.h"


namespace fibjs {
inline ClassInfo& RedisList_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "push", s_push, false, ClassData::ASYNC_SYNC },
        { "pop", s_pop, false, ClassData::ASYNC_SYNC },
        { "rpush", s_rpush, false, ClassData::ASYNC_SYNC },
        { "rpop", s_rpop, false, ClassData::ASYNC_SYNC },
        { "set", s_set, false, ClassData::ASYNC_SYNC },
        { "get", s_get, false, ClassData::ASYNC_SYNC },
        { "insertBefore", s_insertBefore, false, ClassData::ASYNC_SYNC },
        { "insertAfter", s_insertAfter, false, ClassData::ASYNC_SYNC },
        { "remove", s_remove, false, ClassData::ASYNC_SYNC },
        { "trim", s_trim, false, ClassData::ASYNC_SYNC },
        { "len", s_len, false, ClassData::ASYNC_SYNC },
        { "range", s_range, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "RedisList", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void RedisList_base::s_push(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RedisList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "values");

    ARG_NAMED(v8::Local<v8::Array>, 0, "values");

    hr = pInst->push(v0, vr);

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->push(v0, vr);

    METHOD_RETURN();
}

inline void RedisList_base::s_pop(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(RedisList_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->pop(vr);

    METHOD_RETURN();
}

inline void RedisList_base::s_rpush(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RedisList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "values");

    ARG_NAMED(v8::Local<v8::Array>, 0, "values");

    hr = pInst->rpush(v0, vr);

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->rpush(v0, vr);

    METHOD_RETURN();
}

inline void RedisList_base::s_rpop(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(RedisList_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->rpop(vr);

    METHOD_RETURN();
}

inline void RedisList_base::s_set(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RedisList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "value");

    ARG_NAMED(int32_t, 0, "index");
    ARG(Union_set_value, 1);

    hr = pInst->set(v0, v1);

    METHOD_VOID();
}

inline void RedisList_base::s_get(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(RedisList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "index");

    ARG_NAMED(int32_t, 0, "index");

    hr = pInst->get(v0, vr);

    METHOD_RETURN();
}

inline void RedisList_base::s_insertBefore(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RedisList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "value");

    ARG(Union_insertBefore_pivot, 0);
    ARG(Union_insertBefore_value, 1);

    hr = pInst->insertBefore(v0, v1, vr);

    METHOD_RETURN();
}

inline void RedisList_base::s_insertAfter(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RedisList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "value");

    ARG(Union_insertAfter_pivot, 0);
    ARG(Union_insertAfter_value, 1);

    hr = pInst->insertAfter(v0, v1, vr);

    METHOD_RETURN();
}

inline void RedisList_base::s_remove(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RedisList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "value");

    ARG_NAMED(int32_t, 0, "count");
    ARG(Union_remove_value, 1);

    hr = pInst->remove(v0, v1, vr);

    METHOD_RETURN();
}

inline void RedisList_base::s_trim(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RedisList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "stop");

    ARG_NAMED(int32_t, 0, "start");
    ARG_NAMED(int32_t, 1, "stop");

    hr = pInst->trim(v0, v1);

    METHOD_VOID();
}

inline void RedisList_base::s_len(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RedisList_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->len(vr);

    METHOD_RETURN();
}

inline void RedisList_base::s_range(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<Buffer_base>> vr;

    METHOD_INSTANCE(RedisList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "stop");

    ARG_NAMED(int32_t, 0, "start");
    ARG_NAMED(int32_t, 1, "stop");

    hr = pInst->range(v0, v1, vr);

    METHOD_RETURN();
}

}
