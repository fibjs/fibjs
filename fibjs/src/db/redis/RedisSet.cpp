/*
 * RedisSet.cpp
 *
 *  Created on: Aug 5, 2014
 *      Author: lion
 */

#include "object.h"
#include "RedisSet.h"

namespace fibjs {

result_t RedisSet::add(v8::Local<v8::Array> members, int32_t& retVal)
{
    return m_rdb->doCommand("SADD", m_key, members, retVal);
}

result_t RedisSet::add(OptArgs members, int32_t& retVal)
{
    return m_rdb->doCommand("SADD", m_key, members, retVal);
}

result_t RedisSet::remove(v8::Local<v8::Array> members, int32_t& retVal)
{
    return m_rdb->doCommand("SREM", m_key, members, retVal);
}

result_t RedisSet::remove(OptArgs members, int32_t& retVal)
{
    return m_rdb->doCommand("SREM", m_key, members, retVal);
}

result_t RedisSet::len(int32_t& retVal)
{
    return m_rdb->doCommand("SCARD", m_key, retVal);
}

result_t RedisSet::exists(Union_exists_member member, bool& retVal)
{
    return m_rdb->doCommand("SISMEMBER", m_key, member, retVal);
}

result_t RedisSet::members(std::vector<obj_ptr<Buffer_base>>& retVal)
{
    return m_rdb->doCommand("SMEMBERS", m_key, retVal);
}

result_t RedisSet::pop(obj_ptr<Buffer_base>& retVal)
{
    return m_rdb->doCommand("SPOP", m_key, retVal);
}

result_t RedisSet::randMember(obj_ptr<Buffer_base>& retVal)
{
    return m_rdb->doCommand("SRANDMEMBER", m_key, retVal);
}

result_t RedisSet::randMember(int32_t count, std::vector<obj_ptr<Buffer_base>>& retVal)
{
    obj_ptr<NArray> v;
    result_t hr;

    hr = m_rdb->doCommand("SRANDMEMBER", m_key, count, v);
    if (hr.failed())
        return hr;

    // the reply array holds the members as Buffers, one Variant per member
    for (auto& item : v->m_array) {
        if (item.type() != Variant::VT_Object)
            return result_t::type_mismatch();

        obj_ptr<Buffer_base> member = Buffer_base::getInstance(item.object());
        if (!member)
            return result_t::type_mismatch();

        retVal.push_back(member);
    }

    return result_t();
}

}
