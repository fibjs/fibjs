/*
 * RedisSortedSet.cpp
 *
 *  Created on: Aug 6, 2014
 *      Author: lion
 */

#include "object.h"
#include "RedisSortedSet.h"

namespace fibjs {

result_t RedisSortedSet::add(RedisScoreMap& sms, int32_t& retVal)
{
    Isolate* isolate = holder();
    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Array> mss = v8::Array::New(isolate->m_isolate);

    // The scores travel as the values they were given (a number, a string or a
    // Buffer): the command builder renders each one in its JavaScript string
    // form, so add({ alice: 3 }) and add({ alice: '3' }) are the same ZADD.
    int32_t n = 0;
    for (auto& item : sms) {
        mss->Set(context, n++, GetReturnValue(isolate, item.second)).IsJust();
        mss->Set(context, n++, isolate->NewString(item.first)).IsJust();
    }

    return m_rdb->doCommand("ZADD", m_key, mss, retVal);
}

result_t RedisSortedSet::add(OptArgs sms, int32_t& retVal)
{
    if (sms.Length() & 1)
        return result_t::invalid_arg();

    std::vector<v8::Local<v8::Value>> mss;
    sms.GetData(mss);

    int32_t i;
    for (i = 0; i < (int32_t)mss.size(); i += 2) {
        v8::Local<v8::Value> v = mss[i];
        mss[i] = mss[i + 1];
        mss[i + 1] = v;
    }

    return m_rdb->doCommand("ZADD", m_key, mss, retVal);
}

result_t RedisSortedSet::score(Union_score_member member, obj_ptr<Buffer_base>& retVal)
{
    return m_rdb->doCommand("ZSCORE", m_key, member, retVal);
}

result_t RedisSortedSet::incr(Union_incr_member member, int64_t num, obj_ptr<Buffer_base>& retVal)
{
    return m_rdb->doCommand("ZINCRBY", m_key, num, member, retVal);
}

result_t RedisSortedSet::remove(v8::Local<v8::Array> members, int32_t& retVal)
{
    return m_rdb->doCommand("ZREM", m_key, members, retVal);
}

result_t RedisSortedSet::remove(OptArgs members, int32_t& retVal)
{
    return m_rdb->doCommand("ZREM", m_key, members, retVal);
}

result_t RedisSortedSet::len(int32_t& retVal)
{
    return m_rdb->doCommand("ZCARD", m_key, retVal);
}

result_t RedisSortedSet::count(int32_t min, int32_t max, int32_t& retVal)
{
    return m_rdb->doCommand("ZCOUNT", m_key, min, max, retVal);
}

result_t RedisSortedSet::range(int32_t start, int32_t stop, bool withScores,
    std::vector<obj_ptr<Buffer_base>>& retVal)
{
    if (withScores)
        return m_rdb->doCommand("ZRANGE", m_key, start, stop, "WITHSCORES", retVal);
    else
        return m_rdb->doCommand("ZRANGE", m_key, start, stop, retVal);
}

result_t RedisSortedSet::rangeRev(int32_t start, int32_t stop, bool withScores,
    std::vector<obj_ptr<Buffer_base>>& retVal)
{
    if (withScores)
        return m_rdb->doCommand("ZREVRANGE", m_key, start, stop, "WITHSCORES", retVal);
    else
        return m_rdb->doCommand("ZREVRANGE", m_key, start, stop, retVal);
}

result_t RedisSortedSet::rank(Union_rank_member member, int32_t& retVal)
{
    return m_rdb->doCommand("ZRANK", m_key, member, retVal);
}

result_t RedisSortedSet::rankRev(Union_rankRev_member member, int32_t& retVal)
{
    return m_rdb->doCommand("ZREVRANK", m_key, member, retVal);
}

}
