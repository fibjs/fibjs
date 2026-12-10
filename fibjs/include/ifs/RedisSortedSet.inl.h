/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "RedisSortedSet.h"


namespace fibjs {
inline ClassInfo& RedisSortedSet_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "add", s_add, false, ClassData::ASYNC_SYNC },
        { "score", s_score, false, ClassData::ASYNC_SYNC },
        { "incr", s_incr, false, ClassData::ASYNC_SYNC },
        { "remove", s_remove, false, ClassData::ASYNC_SYNC },
        { "len", s_len, false, ClassData::ASYNC_SYNC },
        { "count", s_count, false, ClassData::ASYNC_SYNC },
        { "range", s_range, false, ClassData::ASYNC_SYNC },
        { "rangeRev", s_rangeRev, false, ClassData::ASYNC_SYNC },
        { "rank", s_rank, false, ClassData::ASYNC_SYNC },
        { "rankRev", s_rankRev, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "RedisSortedSet", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void RedisSortedSet_base::s_add(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RedisSortedSet_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "sms");

    ARG_NAMED(RedisScoreMap, 0, "sms");

    hr = pInst->add(v0, vr);

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->add(v0, vr);

    METHOD_RETURN();
}

inline void RedisSortedSet_base::s_score(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(RedisSortedSet_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "member");

    ARG(Union_score_member, 0);

    hr = pInst->score(v0, vr);

    METHOD_RETURN();
}

inline void RedisSortedSet_base::s_incr(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(RedisSortedSet_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "member");

    ARG(Union_incr_member, 0);
    OPT_ARG_NAMED(int64_t, 1, 1, "num");

    hr = pInst->incr(v0, v1, vr);

    METHOD_RETURN();
}

inline void RedisSortedSet_base::s_remove(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RedisSortedSet_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "members");

    ARG_NAMED(v8::Local<v8::Array>, 0, "members");

    hr = pInst->remove(v0, vr);

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->remove(v0, vr);

    METHOD_RETURN();
}

inline void RedisSortedSet_base::s_len(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RedisSortedSet_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->len(vr);

    METHOD_RETURN();
}

inline void RedisSortedSet_base::s_count(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RedisSortedSet_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "max");

    ARG_NAMED(int32_t, 0, "min");
    ARG_NAMED(int32_t, 1, "max");

    hr = pInst->count(v0, v1, vr);

    METHOD_RETURN();
}

inline void RedisSortedSet_base::s_range(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<Buffer_base>> vr;

    METHOD_INSTANCE(RedisSortedSet_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "stop");

    ARG_NAMED(int32_t, 0, "start");
    ARG_NAMED(int32_t, 1, "stop");
    OPT_ARG_NAMED(bool, 2, false, "withScores");

    hr = pInst->range(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void RedisSortedSet_base::s_rangeRev(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<Buffer_base>> vr;

    METHOD_INSTANCE(RedisSortedSet_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "stop");

    ARG_NAMED(int32_t, 0, "start");
    ARG_NAMED(int32_t, 1, "stop");
    OPT_ARG_NAMED(bool, 2, false, "withScores");

    hr = pInst->rangeRev(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void RedisSortedSet_base::s_rank(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RedisSortedSet_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "member");

    ARG(Union_rank_member, 0);

    hr = pInst->rank(v0, vr);

    METHOD_RETURN();
}

inline void RedisSortedSet_base::s_rankRev(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RedisSortedSet_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "member");

    ARG(Union_rankRev_member, 0);

    hr = pInst->rankRev(v0, vr);

    METHOD_RETURN();
}

}
