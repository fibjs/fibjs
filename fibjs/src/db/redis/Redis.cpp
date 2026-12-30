/*
 * Redis.cpp
 *
 *  Created on: Aug 2, 2014
 *      Author: lion
 */

#include "object.h"
#include "Redis.h"
#include "ifs/db.h"
#include "Url.h"
#include "Buffer.h"
#include "RedisHash.h"
#include "RedisList.h"
#include "RedisSet.h"
#include "RedisSortedSet.h"
#include "errhelp.h"
#include "Isolate.h"
#include <errno.h>
#include <stdlib.h>

namespace fibjs {

static result_t redis_invalid_response()
{
    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_REDIS_INVALID_RESPONSE").with_message("Redis: Invalid response.");
}

static bool parse_resp_length(const char* s, int64_t& out)
{
    if (!s || !*s)
        return false;

    char* end = NULL;
    errno = 0;
    long long v = strtoll(s, &end, 10);
    if (errno == ERANGE || end == s || *end != '\0')
        return false;

    out = v;
    return true;
}

// The handle has been released: one helper so the call sites cannot drift
// apart, and so the code string is stated once.
static result_t db_closed()
{
    return errhelp::closed("ERR_INVALID_STATE", "Redis: connection is closed.");
}

Redis::~Redis()
{
    cancelEventScope();
}

bool Redis::ensureEventScope()
{
    obj_ptr<EventScope> current = m_scope.load();
    if (current && !current->closed())
        return true;

    Isolate* isolate = holder();
    if (!isolate || !isolate->m_isolate || Isolate::safe_current() != isolate)
        return false;

    wrap();
    obj_ptr<EventScope> scope = EventScope::start(this);
    if (!scope)
        return false;

    m_scope = scope;
    return true;
}

void Redis::postEvent(exlib::string ev, Variant* args, int32_t argCount)
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->post(std::move(ev), args, argCount);
}

void Redis::finishEventScope()
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->finish();
}

void Redis::cancelEventScope()
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->cancel();
}

result_t db_base::openRedis(exlib::string connString,
    obj_ptr<Redis_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    const char* c_str = connString.c_str();

    exlib::string host;
    int32_t nPort = 6379;

    if (!qstrcmp(c_str, "redis:", 6)) {
        obj_ptr<Url> u = new Url();

        result_t hr = u->parse(c_str);
        if (hr.failed())
            return hr;

        host = u->hostname();
        c_str = host.c_str();

        exlib::string port = u->port();
        if (port.length() > 0)
            nPort = atoi(port.c_str());
    }

    obj_ptr<Redis> conn = new Redis();
    retVal = conn;

    return conn->connect(c_str, nPort, std::move(ac));
}

result_t Redis::connect(const char* host, int32_t port, AsyncHandle ac)
{
    result_t hr;

    hr = Socket_base::_new(net_base::C_AF_INET, m_sock);
    if (hr.failed())
        return hr;

    m_stmBuffered = new BufferedStream(m_sock);
    m_stmBuffered->set_EOL("\r\n");

    m_subMode = 0;

    obj_ptr<Stream_base> stream = m_sock;
    return m_sock->connect(port, host, 0, stream, std::move(ac));
}

#define REDIS_MAX_LINE 1024
result_t Redis::_command(exlib::string& req, Variant& retVal, AsyncHandle ac)
{
    class asyncCommand : public AsyncState {
    public:
        asyncCommand(Redis* pThis, exlib::string& req, Variant& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_req(req)
            , m_retVal(retVal)
        {
            m_subMode = pThis->m_subMode;
            m_stmBuffered = pThis->m_stmBuffered;
            init(send);
        }

        asyncCommand(Redis* pThis)
            : AsyncState(NULL)
            , m_pThis(pThis)
            , m_retVal(m_val)
        {
            m_subMode = pThis->m_subMode;
            m_stmBuffered = pThis->m_stmBuffered;
            init(read);
        }

        ~asyncCommand()
        {
            // The background subscription read loop owns the event stream
            // lifetime after a subscribe command returns. Finishing here lets
            // the final suberror event drain and releases the wrapper root.
            if (m_subMode == 1)
                m_pThis->finishEventScope();
        }

        ON_STATE(asyncCommand, send)
        {
            m_buffer = new Buffer(m_req.c_str(), m_req.length());
            return m_stmBuffered->writeBuffer(m_buffer, next(read));
        }

        ON_STATE(asyncCommand, read)
        {
            if (m_subMode == 2)
                return next(n);

            return m_stmBuffered->readLine(REDIS_MAX_LINE, m_strLine, next(read_ok));
        }

        void emitMessage()
        {
            obj_ptr<NArray> list = (NArray*)m_val.object();

            if (list) {
                Variant vs[3];
                list->_indexed_getter(0, vs[0]);
                obj_ptr<Buffer_base> buf = Buffer_base::getInstance(vs[0].object());

                if (!buf)
                    return;

                exlib::string s;
                buf->toString(s);

                int32_t sz;

                if (!qstricmp(s.c_str(), "MESSAGE")) {
                    s = "s_";
                    sz = 2;
                } else if (!qstricmp(s.c_str(), "PMESSAGE")) {
                    s = "p_";
                    sz = 3;
                } else
                    return;

                vs[0].clear();
                list->_indexed_getter(1, vs[0]);
                obj_ptr<Buffer_base> buf1 = Buffer_base::getInstance(vs[0].object());

                if (!buf1)
                    return;

                exlib::string s1;
                buf1->toString(s1);

                s += s1;

                if (sz == 3) {
                    vs[2] = vs[0];
                    list->_indexed_getter(2, vs[0]);
                    list->_indexed_getter(3, vs[1]);
                } else
                    list->_indexed_getter(2, vs[1]);

                m_pThis->postEvent(std::move(s), vs, sz);
            }
        }

        result_t setResult(result_t hr = result_t())
        {
            while (m_lists.size()) {
                int32_t idx = (int32_t)m_lists.size() - 1;
                m_lists[idx]->append(m_val);
                m_counts[idx]--;

                if (m_counts[idx]) {
                    m_val.clear();
                    return next(read);
                }

                m_val = m_lists[idx];
                m_lists.pop();
                m_counts.pop();

                hr = result_t();
            }

            if (hr.failed())
                return next(hr);

            if (m_subMode == 0) {
                m_retVal = m_val;
                return next(hr);
            }

            emitMessage();

            m_val.clear();
            return next(read);
        }

        ON_STATE(asyncCommand, read_ok)
        {
            if (m_strLine.length() == 0)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_REDIS_INVALID_RESPONSE").with_message("Redis: Invalid response.");

            char ch = m_strLine[0];

            if (ch == '+') {
                m_val = new Buffer(m_strLine.c_str() + 1, m_strLine.length() - 1);
                return setResult();
            }

            if (ch == '-')
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_REDIS_REPLY").with_message(m_strLine.substr(1));

            if (ch == ':') {
                m_val.parseInt(m_strLine.c_str() + 1);
                return setResult();
            }

            if (ch == '$') {
                int64_t sz = 0;
                if (!parse_resp_length(m_strLine.c_str() + 1, sz))
                    return redis_invalid_response();

                if (sz < 0) {
                    m_val.setNull();
                    return setResult(result_t::return_null());
                }

                if (sz > (int64_t)INT32_MAX - 2)
                    return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("Redis: reply is too large.");

                return m_stmBuffered->readBuffer((int32_t)(sz + 2), m_readBuf, next(bulk_ok));
            }

            if (ch == '*') {
                int64_t sz = 0;
                if (!parse_resp_length(m_strLine.c_str() + 1, sz))
                    return redis_invalid_response();

                if (sz < 0) {
                    m_val.setNull();
                    return setResult(result_t::return_null());
                }

                if (sz > (int64_t)INT32_MAX)
                    return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("Redis: reply is too large.");

                if (sz == 0) {
                    m_val = new NArray();
                    return setResult();
                }

                m_lists.append(new NArray());
                m_counts.append((int32_t)sz);

                return next(read);
            }

            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_REDIS_INVALID_RESPONSE").with_message("Redis: Invalid response.");
        }

        ON_STATE(asyncCommand, bulk_ok)
        {
            if (n.is_return_null())
                return setResult(result_t::return_null());

            int32_t sz = (int32_t)Buffer::Cast(m_readBuf)->length();
            if (sz < 2)
                return redis_invalid_response();
            obj_ptr<Buffer_base> buf;
            m_readBuf->slice(0, sz - 2, buf);
            m_readBuf = obj_ptr<Buffer_base>();

            m_val = buf;

            return setResult();
        }

        virtual result_t error(result_t v)
        {
            if (m_subMode == 1)
                m_pThis->postEvent("suberror");

            return v;
        }

    protected:
        obj_ptr<Redis> m_pThis;
        exlib::string m_req;
        Variant& m_retVal;
        Variant m_val;
        obj_ptr<BufferedStream_base> m_stmBuffered;
        obj_ptr<Buffer_base> m_buffer;
        obj_ptr<Buffer_base> m_readBuf;
        QuickArray<obj_ptr<NArray>> m_lists;
        QuickArray<int32_t> m_counts;
        exlib::string m_strLine;
        int32_t m_subMode;
    };

    if (ac.isSync())
        return result_t::nosync();

    if (m_subMode == 1) {
        (new asyncCommand(this))->post(result_t());
        m_subMode = 2;
    }

    return (new asyncCommand(this, req, retVal, std::move(ac)))->post(result_t());
}

result_t Redis::command(exlib::string cmd, OptArgs args,
    v8::Local<v8::Value>& retVal)
{
    return doCommand(cmd, args, retVal);
}

result_t Redis::set(Union_set_key key, Union_set_value value, int64_t ttl)
{
    Variant v;

    if (ttl)
        return doCommand("SET", key, value, "PX", ttl, v);
    else
        return doCommand("SET", key, value, v);
}

result_t Redis::setNX(Union_setNX_key key, Union_setNX_value value, int64_t ttl)
{
    Variant v;

    if (ttl)
        return doCommand("SET", key, value, "PX", ttl, "NX", v);
    else
        return doCommand("SET", key, value, "NX", v);
}

result_t Redis::setXX(Union_setXX_key key, Union_setXX_value value, int64_t ttl)
{
    Variant v;

    if (ttl)
        return doCommand("SET", key, value, "PX", ttl, "XX", v);
    else
        return doCommand("SET", key, value, "XX", v);
}

result_t Redis::mset(KVMap& kvs)
{
    Variant v;
    return doCommand("MSET", kvs, v);
}

result_t Redis::mset(OptArgs kvs)
{
    Variant v;
    return doCommand("MSET", kvs, v);
}

result_t Redis::msetNX(KVMap& kvs)
{
    Variant v;
    return doCommand("MSETNX", kvs, v);
}

result_t Redis::msetNX(OptArgs kvs)
{
    Variant v;
    return doCommand("MSETNX", kvs, v);
}

result_t Redis::append(Union_append_key key, Union_append_value value, int32_t& retVal)
{
    return doCommand("APPEND", key, value, retVal);
}

result_t Redis::setRange(Union_setRange_key key, int32_t offset, Union_setRange_value value, int32_t& retVal)
{
    return doCommand("SETRANGE", key, offset, value, retVal);
}

result_t Redis::getRange(Union_getRange_key key, int32_t start, int32_t end, obj_ptr<Buffer_base>& retVal)
{
    return doCommand("GETRANGE", key, start, end, retVal);
}

result_t Redis::strlen(Union_strlen_key key, int32_t& retVal)
{
    return doCommand("STRLEN", key, retVal);
}

result_t Redis::bitcount(Union_bitcount_key key, int32_t start, int32_t end, int32_t& retVal)
{
    return doCommand("BITCOUNT", key, start, end, retVal);
}

result_t Redis::get(Union_get_key key, obj_ptr<Buffer_base>& retVal)
{
    return doCommand("GET", key, retVal);
}

result_t Redis::mget(v8::Local<v8::Array> keys, std::vector<obj_ptr<Buffer_base>>& retVal)
{
    return doCommand("MGET", keys, retVal);
}

result_t Redis::mget(OptArgs keys, std::vector<obj_ptr<Buffer_base>>& retVal)
{
    return doCommand("MGET", keys, retVal);
}

result_t Redis::getset(Union_getset_key key, Union_getset_value value, obj_ptr<Buffer_base>& retVal)
{
    return doCommand("GETSET", key, value, retVal);
}

result_t Redis::decr(Union_decr_key key, int64_t num, int64_t& retVal)
{
    if (num == 1)
        return doCommand("DECR", key, retVal);
    else
        return doCommand("DECRBY", key, num, retVal);
}

result_t Redis::incr(Union_incr_key key, int64_t num, int64_t& retVal)
{
    if (num == 1)
        return doCommand("INCR", key, retVal);
    else
        return doCommand("INCRBY", key, num, retVal);
}

result_t Redis::setBit(Union_setBit_key key, int32_t offset, int32_t value, int32_t& retVal)
{
    return doCommand("SETBIT", key, offset, value, retVal);
}

result_t Redis::getBit(Union_getBit_key key, int32_t offset, int32_t& retVal)
{
    return doCommand("GETBIT", key, offset, retVal);
}

result_t Redis::exists(Union_exists_key key, bool& retVal)
{
    return doCommand("EXISTS", key, retVal);
}

result_t Redis::type(Union_type_key key, exlib::string& retVal)
{
    return doCommand("TYPE", key, retVal);
}

result_t Redis::keys(exlib::string pattern, std::vector<obj_ptr<Buffer_base>>& retVal)
{
    return doCommand("KEYS", pattern, retVal);
}

result_t Redis::del(v8::Local<v8::Array> keys, int32_t& retVal)
{
    return doCommand("DEL", keys, retVal);
}

result_t Redis::del(OptArgs keys, int32_t& retVal)
{
    return doCommand("DEL", keys, retVal);
}

result_t Redis::expire(Union_expire_key key, int64_t ttl, bool& retVal)
{
    return doCommand("PEXPIRE", key, ttl, retVal);
}

result_t Redis::ttl(Union_ttl_key key, int64_t& retVal)
{
    return doCommand("PTTL", key, retVal);
}

result_t Redis::persist(Union_persist_key key, bool& retVal)
{
    return doCommand("PERSIST", key, retVal);
}

result_t Redis::rename(Union_rename_key key, Union_rename_newkey newkey)
{
    Variant v;
    return doCommand("RENAME", key, newkey, v);
}

result_t Redis::renameNX(Union_renameNX_key key, Union_renameNX_newkey newkey, bool& retVal)
{
    return doCommand("RENAMENX", key, newkey, retVal);
}

result_t Redis::getHash(Union_getHash_key key, obj_ptr<RedisHash_base>& retVal)
{
    exlib::string k;

    unionToString(key, k);
    retVal = new RedisHash(k, this);
    return result_t();
}

result_t Redis::getList(Union_getList_key key, obj_ptr<RedisList_base>& retVal)
{
    exlib::string k;

    unionToString(key, k);
    retVal = new RedisList(k, this);
    return result_t();
}

result_t Redis::getSet(Union_getSet_key key, obj_ptr<RedisSet_base>& retVal)
{
    exlib::string k;

    unionToString(key, k);
    retVal = new RedisSet(k, this);
    return result_t();
}

result_t Redis::getSortedSet(Union_getSortedSet_key key, obj_ptr<RedisSortedSet_base>& retVal)
{
    exlib::string k;

    unionToString(key, k);
    retVal = new RedisSortedSet(k, this);
    return result_t();
}

result_t Redis::dump(Union_dump_key key, obj_ptr<Buffer_base>& retVal)
{
    return doCommand("DUMP", key, retVal);
}

result_t Redis::restore(Union_restore_key key, Union_restore_data data, int64_t ttl)
{
    Variant v;

    return doCommand("RESTORE", key, ttl, data, v);
}

result_t Redis::close()
{
    if (!m_sock)
        return db_closed();

    // A subscription command that failed before starting the background read
    // loop has a scope but no event owner left; release it here. When the loop
    // is active (m_subMode == 2), its destructor posts the terminal suberror
    // and finishes the scope after the socket closes.
    if (m_subMode == 1)
        finishEventScope();

    m_sock->ac_close();

    m_sock.Release();
    m_stmBuffered.Release();

    return result_t();
}

}
