/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "RedisHash.h"


namespace fibjs {
inline ClassInfo& RedisHash_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "set", s_set, false, ClassData::ASYNC_SYNC },
        { "setNX", s_setNX, false, ClassData::ASYNC_SYNC },
        { "mset", s_mset, false, ClassData::ASYNC_SYNC },
        { "get", s_get, false, ClassData::ASYNC_SYNC },
        { "mget", s_mget, false, ClassData::ASYNC_SYNC },
        { "incr", s_incr, false, ClassData::ASYNC_SYNC },
        { "getAll", s_getAll, false, ClassData::ASYNC_SYNC },
        { "keys", s_keys, false, ClassData::ASYNC_SYNC },
        { "len", s_len, false, ClassData::ASYNC_SYNC },
        { "exists", s_exists, false, ClassData::ASYNC_SYNC },
        { "del", s_del, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "RedisHash", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void RedisHash_base::s_set(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RedisHash_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "value");

    ARG(Union_set_field, 0);
    ARG(Union_set_value, 1);

    hr = pInst->set(v0, v1);

    METHOD_VOID();
}

inline void RedisHash_base::s_setNX(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RedisHash_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "value");

    ARG(Union_setNX_field, 0);
    ARG(Union_setNX_value, 1);

    hr = pInst->setNX(v0, v1);

    METHOD_VOID();
}

inline void RedisHash_base::s_mset(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RedisHash_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "kvs");

    ARG_NAMED(KVMap, 0, "kvs");

    hr = pInst->mset(v0);

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->mset(v0);

    METHOD_VOID();
}

inline void RedisHash_base::s_get(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(RedisHash_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "field");

    ARG(Union_get_field, 0);

    hr = pInst->get(v0, vr);

    METHOD_RETURN();
}

inline void RedisHash_base::s_mget(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<Buffer_base>> vr;

    METHOD_INSTANCE(RedisHash_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "fields");

    ARG_NAMED(v8::Local<v8::Array>, 0, "fields");

    hr = pInst->mget(v0, vr);

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->mget(v0, vr);

    METHOD_RETURN();
}

inline void RedisHash_base::s_incr(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_INSTANCE(RedisHash_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "field");

    ARG(Union_incr_field, 0);
    OPT_ARG_NAMED(int64_t, 1, 1, "num");

    hr = pInst->incr(v0, v1, vr);

    METHOD_RETURN();
}

inline void RedisHash_base::s_getAll(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<Buffer_base>> vr;

    METHOD_INSTANCE(RedisHash_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getAll(vr);

    METHOD_RETURN();
}

inline void RedisHash_base::s_keys(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<Buffer_base>> vr;

    METHOD_INSTANCE(RedisHash_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->keys(vr);

    METHOD_RETURN();
}

inline void RedisHash_base::s_len(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RedisHash_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->len(vr);

    METHOD_RETURN();
}

inline void RedisHash_base::s_exists(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(RedisHash_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "field");

    ARG(Union_exists_field, 0);

    hr = pInst->exists(v0, vr);

    METHOD_RETURN();
}

inline void RedisHash_base::s_del(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RedisHash_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "fields");

    ARG_NAMED(v8::Local<v8::Array>, 0, "fields");

    hr = pInst->del(v0, vr);

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->del(v0, vr);

    METHOD_RETURN();
}

}
