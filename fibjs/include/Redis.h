/*
 * Redis.h
 *
 *  Created on: Aug 2, 2014
 *      Author: lion
 */

#pragma once

#include "ifs/Redis.h"
#include "ifs/Socket.h"
#include "BufferedStream.h"
#include "EventScope.h"
#include "Variant.h"
#include "QuickArray.h"
#include "Buffer.h"
#include <unordered_map>
#include <inttypes.h>

namespace fibjs {

// The alternatives of a command argument (a key, a value, a channel, a
// message) reach the server as one bulk string: the string alternative is
// taken as-is and a Buffer renders its bytes as utf8.
inline void unionToString(exlib::string& v, exlib::string& out)
{
    out = v;
}

inline void unionToString(obj_ptr<Buffer_base>& v, exlib::string& out)
{
    v->toString(out);
}

template <typename... Ts>
void unionToString(std::variant<Ts...>& v, exlib::string& out)
{
    std::visit([&out](auto& val) { unionToString(val, out); }, v);
}

class Redis : public Redis_base {
public:
    ~Redis();
    // Redis_base. A key, a value, a channel or a message is a param-position
    // union (Buffer|String): the argument travels to the server as a bulk
    // string, so the string alternative is written as-is, and a Buffer renders
    // its bytes (plans/idl-union-types-2026-10-02.md).
    virtual result_t command(exlib::string cmd, OptArgs args, v8::Local<v8::Value>& retVal);
    virtual result_t set(Union_set_key key, Union_set_value value, int64_t ttl);
    virtual result_t setNX(Union_setNX_key key, Union_setNX_value value, int64_t ttl);
    virtual result_t setXX(Union_setXX_key key, Union_setXX_value value, int64_t ttl);
    virtual result_t mset(KVMap& kvs);
    virtual result_t mset(OptArgs kvs);
    virtual result_t msetNX(KVMap& kvs);
    virtual result_t msetNX(OptArgs kvs);
    virtual result_t append(Union_append_key key, Union_append_value value, int32_t& retVal);
    virtual result_t setRange(Union_setRange_key key, int32_t offset, Union_setRange_value value, int32_t& retVal);
    virtual result_t getRange(Union_getRange_key key, int32_t start, int32_t end, obj_ptr<Buffer_base>& retVal);
    virtual result_t strlen(Union_strlen_key key, int32_t& retVal);
    virtual result_t bitcount(Union_bitcount_key key, int32_t start, int32_t end, int32_t& retVal);
    virtual result_t get(Union_get_key key, obj_ptr<Buffer_base>& retVal);
    virtual result_t mget(v8::Local<v8::Array> keys, std::vector<obj_ptr<Buffer_base>>& retVal);
    virtual result_t mget(OptArgs keys, std::vector<obj_ptr<Buffer_base>>& retVal);
    virtual result_t getset(Union_getset_key key, Union_getset_value value, obj_ptr<Buffer_base>& retVal);
    virtual result_t decr(Union_decr_key key, int64_t num, int64_t& retVal);
    virtual result_t incr(Union_incr_key key, int64_t num, int64_t& retVal);
    virtual result_t setBit(Union_setBit_key key, int32_t offset, int32_t value, int32_t& retVal);
    virtual result_t getBit(Union_getBit_key key, int32_t offset, int32_t& retVal);
    virtual result_t exists(Union_exists_key key, bool& retVal);
    virtual result_t type(Union_type_key key, exlib::string& retVal);
    virtual result_t keys(exlib::string pattern, std::vector<obj_ptr<Buffer_base>>& retVal);
    virtual result_t del(v8::Local<v8::Array> keys, int32_t& retVal);
    virtual result_t del(OptArgs keys, int32_t& retVal);
    virtual result_t expire(Union_expire_key key, int64_t ttl, bool& retVal);
    virtual result_t ttl(Union_ttl_key key, int64_t& retVal);
    virtual result_t persist(Union_persist_key key, bool& retVal);
    virtual result_t rename(Union_rename_key key, Union_rename_newkey newkey);
    virtual result_t renameNX(Union_renameNX_key key, Union_renameNX_newkey newkey, bool& retVal);
    virtual result_t sub(Union_sub_channel channel, v8::Local<v8::Function> func);
    virtual result_t sub(EventMap& map);
    virtual result_t unsub(Union_unsub_channel channel);
    virtual result_t unsub(Union_unsub_channel channel, v8::Local<v8::Function> func);
    virtual result_t unsub(v8::Local<v8::Array> channels);
    virtual result_t unsub(EventMap& map);
    virtual result_t psub(exlib::string pattern, v8::Local<v8::Function> func);
    virtual result_t psub(EventMap& map);
    virtual result_t unpsub(exlib::string pattern);
    virtual result_t unpsub(exlib::string pattern, v8::Local<v8::Function> func);
    virtual result_t unpsub(v8::Local<v8::Array> patterns);
    virtual result_t unpsub(EventMap& map);
    virtual result_t pub(Union_pub_channel channel, Union_pub_message message, int32_t& retVal);
    virtual result_t getHash(Union_getHash_key key, obj_ptr<RedisHash_base>& retVal);
    virtual result_t getList(Union_getList_key key, obj_ptr<RedisList_base>& retVal);
    virtual result_t getSet(Union_getSet_key key, obj_ptr<RedisSet_base>& retVal);
    virtual result_t getSortedSet(Union_getSortedSet_key key, obj_ptr<RedisSortedSet_base>& retVal);
    virtual result_t dump(Union_dump_key key, obj_ptr<Buffer_base>& retVal);
    virtual result_t restore(Union_restore_key key, Union_restore_data data, int64_t ttl);
    virtual result_t close();

public:
    result_t connect(const char* host, int32_t port, AsyncHandle ac);
    result_t _command(exlib::string& req, Variant& retVal, AsyncHandle ac);
    ASYNC_MEMBERVALUE2_AC(Redis, _command, exlib::string, Variant);

    class _param {
    public:
        _param()
            : m_size(0)
        {
        }

    public:
        result_t add(exlib::string& str)
        {
            if (str.length() > (size_t)INT32_MAX)
                return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("Redis: argument is too large.");

            if (m_params.size() / 2 >= (size_t)INT32_MAX)
                return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("Redis: too many arguments.");

            char numStr[64];
            int hlen = snprintf(numStr, sizeof(numStr), "$%d", (int32_t)str.length());
            if (hlen <= 0 || (size_t)hlen >= sizeof(numStr))
                return result_t::make(CALL_E_INTERNAL).with_message("Redis: invalid argument header.");

            if (str.length() > SIZE_MAX - 4 - (size_t)hlen
                || (size_t)hlen + str.length() + 4 > SIZE_MAX - m_size)
                return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("Redis: command is too large.");

            m_size += (size_t)hlen + str.length() + 4;
            m_params.append(numStr);
            m_params.append(str);

            return result_t();
        }

        result_t add(Buffer_base* buf)
        {
            exlib::string str;

            buf->toString(str);
            return add(str);
        }

        result_t add(const char* v)
        {
            exlib::string str(v);
            return add(str);
        }

        result_t add(int64_t v)
        {
            char numStr[64];

            snprintf(numStr, sizeof(numStr), "%" PRId64, v);
            return add(numStr);
        }

        result_t add(v8::Local<v8::Array> keys)
        {
            v8::Local<v8::Context> context;
            if (!keys->GetCreationContext().ToLocal(&context))
                context = Isolate::current(keys)->context();

            result_t hr;
            int32_t i;

            for (i = 0; i < (int32_t)keys->Length(); i++) {
                hr = add(JSValue(keys->Get(context, i)));
                if (hr.failed())
                    return hr;
            }

            return result_t();
        }

        result_t add(KVMap& kvs)
        {
            for (auto& item : kvs) {
                result_t hr = add(item.first);
                if (hr.failed())
                    return hr;

                if (auto value = std::get_if<exlib::string>(&item.second))
                    hr = add(*value);
                else if (auto value = std::get_if<obj_ptr<Buffer_base>>(&item.second))
                    hr = add((*value).get());
                else
                    return result_t::bad_vartype();

                if (hr.failed())
                    return hr;
            }

            return result_t();
        }

        result_t add(OptArgs args)
        {
            result_t hr;
            int32_t i;

            for (i = 0; i < args.Length(); i++) {
                hr = add(args[i]);
                if (hr.failed())
                    return hr;
            }

            return result_t();
        }

        template <typename T>
        result_t add(std::vector<T>& args)
        {
            result_t hr;
            int32_t i;

            for (i = 0; i < (int32_t)args.size(); i++) {
                hr = add(args[i]);
                if (hr.failed())
                    return hr;
            }

            return result_t();
        }

        result_t add(v8::Local<v8::Value> v)
        {
            result_t hr;
            exlib::string str;

            // A Redis argument is bulk-string text and a score, an index or a
            // ttl is naturally written as a number (`ZADD key 5 member`,
            // `LINDEX key -1`): the number's own JavaScript string form is the
            // argument. The String parameter conversion below rejects
            // primitives on purpose (1 is not "1"), which is why the number is
            // taken here; null and undefined have no command form and stay
            // type errors.
            if (v->IsNumber() || v->IsNumberObject()) {
                hr = GetDOMStringValue(v, str);
                if (hr.failed())
                    return hr;
                return add(str);
            }

            hr = GetArgumentValue(Isolate::current(), v, str);
            if (hr.failed())
                return hr;
            return add(str);
        }

        template <typename... Ts>
        result_t add(std::variant<Ts...>& v)
        {
            result_t hr;

            std::visit([&hr, this](auto& val) {
                if (hr.ok())
                    hr = add(val);
            }, v);

            return hr;
        }

        exlib::string str()
        {
            exlib::string str;
            char numStr[64];
            int32_t sz;
            char* p;

            sz = snprintf(numStr, sizeof(numStr), "*%d\r\n", (int32_t)(m_params.size() / 2));
            if (sz <= 0 || (size_t)sz > SIZE_MAX - m_size)
                return exlib::string();

            str.resize((size_t)sz + m_size);
            p = str.data();

            memcpy(p, numStr, sz);
            p += sz;

            for (size_t i = 0; i < m_params.size(); i++) {
                exlib::string& str = m_params[i];
                memcpy(p, str.c_str(), str.length());
                p += str.length();
                *p++ = '\r';
                *p++ = '\n';
            }

            return str;
        }

        QuickArray<exlib::string> m_params;
        size_t m_size;
    };

public:
    static result_t retValue(Variant& v, obj_ptr<Buffer_base>& retVal)
    {
        retVal = Buffer_base::getInstance(v.object());
        return retVal ? result_t() : result_t::invalid_call();
    }

    static result_t retValue(Variant& v, exlib::string& retVal)
    {
        obj_ptr<Buffer_base> v1 = Buffer_base::getInstance(v.object());
        if (v1)
            v1->toString(retVal);
        return result_t();
    }

    static result_t retValue(Variant& v, obj_ptr<NArray>& retVal)
    {
        retVal = (NArray*)v.object();
        return retVal ? result_t() : result_t::invalid_call();
    }

    // Replies that are an array of bulk strings (KEYS, HKEYS, ZRANGE, MGET,
    // HMGET) keep their Buffers in a typed vector. MGET and HMGET place a nil
    // per key/field, so a null Buffer keeps that position instead of failing
    // the whole call (the caller's `(Buffer|Null)[]`).
    static result_t retValue(Variant& v, std::vector<obj_ptr<Buffer_base>>& retVal)
    {
        obj_ptr<NArray> list = (NArray*)v.object();
        if (!list)
            return result_t::invalid_call();

        int32_t n = list->length();
        retVal.reserve(n);

        for (int32_t i = 0; i < n; i++) {
            Variant item;
            list->_indexed_getter(i, item);

            if (item.type() == Variant::VT_Null) {
                retVal.push_back(obj_ptr<Buffer_base>());
                continue;
            }

            obj_ptr<Buffer_base> buf = Buffer_base::getInstance(item.object());
            if (!buf)
                return result_t::invalid_call();

            retVal.push_back(buf);
        }

        return result_t();
    }

    static result_t retValue(Variant& v, bool& retVal)
    {
        retVal = !!v.intVal();
        return result_t();
    }

    static result_t retValue(Variant& v, int32_t& retVal)
    {
        retVal = v.intVal();
        return result_t();
    }

    static result_t retValue(Variant& v, int64_t& retVal)
    {
        retVal = v.longVal();
        return result_t();
    }

    template <typename T>
    static result_t retValue(Variant& v, T& retVal)
    {
        retVal = v;
        return result_t();
    }

    result_t chkCommand(exlib::string cmd)
    {
        if (!m_sock)
            return result_t::invalid_call();

        if (m_subMode) {
            if (qstricmp(cmd.c_str(), "SUBSCRIBE") && qstricmp(cmd.c_str(), "UNSUBSCRIBE")
                && qstricmp(cmd.c_str(), "PSUBSCRIBE") && qstricmp(cmd.c_str(), "PUNSUBSCRIBE")
                && qstricmp(cmd.c_str(), "CLOSE"))
                return result_t::invalid_call();
        }

        return result_t();
    }

    template <typename T>
    result_t doCommand(exlib::string cmd, T& retVal)
    {
        result_t hr;

        hr = chkCommand(cmd);
        if (hr.failed())
            return hr;

        _param ps;
        Variant v;

        hr = ps.add(cmd);
        if (hr.failed())
            return hr;

        hr = ac__command(ps.str(), v);
        if (hr.failed() || hr.is_return_null())
            return hr;

        return retValue(v, retVal);
    }

    template <typename T, typename T1>
    result_t doCommand(exlib::string cmd, T1& a1, T& retVal)
    {
        result_t hr;

        hr = chkCommand(cmd);
        if (hr.failed())
            return hr;

        _param ps;
        Variant v;

        hr = ps.add(cmd);
        if (hr.failed())
            return hr;

        hr = ps.add(a1);
        if (hr.failed())
            return hr;

        hr = ac__command(ps.str(), v);
        if (hr.failed() || hr.is_return_null())
            return hr;

        return retValue(v, retVal);
    }

    template <typename T, typename T1, typename T2>
    result_t doCommand(exlib::string cmd, T1& a1, T2& a2, T& retVal)
    {
        result_t hr;

        hr = chkCommand(cmd);
        if (hr.failed())
            return hr;

        _param ps;
        Variant v;

        hr = ps.add(cmd);
        if (hr.failed())
            return hr;

        hr = ps.add(a1);
        if (hr.failed())
            return hr;

        hr = ps.add(a2);
        if (hr.failed())
            return hr;

        hr = ac__command(ps.str(), v);
        if (hr.failed() || hr.is_return_null())
            return hr;

        return retValue(v, retVal);
    }

    template <typename T, typename T1, typename T2, typename T3>
    result_t doCommand(exlib::string cmd, T1& a1, T2& a2, T3& a3, T& retVal)
    {
        result_t hr;

        hr = chkCommand(cmd);
        if (hr.failed())
            return hr;

        _param ps;
        Variant v;

        hr = ps.add(cmd);
        if (hr.failed())
            return hr;

        hr = ps.add(a1);
        if (hr.failed())
            return hr;

        hr = ps.add(a2);
        if (hr.failed())
            return hr;

        hr = ps.add(a3);
        if (hr.failed())
            return hr;

        hr = ac__command(ps.str(), v);
        if (hr.failed() || hr.is_return_null())
            return hr;

        return retValue(v, retVal);
    }

    template <typename T, typename T1, typename T2, typename T3, typename T4>
    result_t doCommand(exlib::string cmd, T1& a1, T2& a2, T3& a3, T4& a4, T& retVal)
    {
        result_t hr;

        hr = chkCommand(cmd);
        if (hr.failed())
            return hr;

        _param ps;
        Variant v;

        hr = ps.add(cmd);
        if (hr.failed())
            return hr;

        hr = ps.add(a1);
        if (hr.failed())
            return hr;

        hr = ps.add(a2);
        if (hr.failed())
            return hr;

        hr = ps.add(a3);
        if (hr.failed())
            return hr;

        hr = ps.add(a4);
        if (hr.failed())
            return hr;

        hr = ac__command(ps.str(), v);
        if (hr.failed() || hr.is_return_null())
            return hr;

        return retValue(v, retVal);
    }

    template <typename T, typename T1, typename T2, typename T3, typename T4, typename T5>
    result_t doCommand(exlib::string cmd, T1& a1, T2& a2, T3& a3, T4& a4, T5& a5, T& retVal)
    {
        result_t hr;

        hr = chkCommand(cmd);
        if (hr.failed())
            return hr;

        _param ps;
        Variant v;

        hr = ps.add(cmd);
        if (hr.failed())
            return hr;

        hr = ps.add(a1);
        if (hr.failed())
            return hr;

        hr = ps.add(a2);
        if (hr.failed())
            return hr;

        hr = ps.add(a3);
        if (hr.failed())
            return hr;

        hr = ps.add(a4);
        if (hr.failed())
            return hr;

        hr = ps.add(a5);
        if (hr.failed())
            return hr;

        hr = ac__command(ps.str(), v);
        if (hr.failed() || hr.is_return_null())
            return hr;

        return retValue(v, retVal);
    }

public:
    result_t _single(exlib::string key, v8::Local<v8::Function> func, int32_t cmd);
    result_t _map(EventMap& map, int32_t cmd);
    result_t unsub(v8::Local<v8::Array>& channels, int32_t cmd);
    result_t unsub(exlib::string key, int32_t cmd);

    bool regsub(exlib::string& key, v8::Local<v8::Function> func);
    bool unregsub(exlib::string& key, v8::Local<v8::Function> func);

    bool ensureEventScope();
    void postEvent(exlib::string ev, Variant* args = nullptr, int32_t argCount = 0);
    void finishEventScope();
    void cancelEventScope();

public:
    std::unordered_map<exlib::string, int32_t> m_funcs;
    obj_ptr<Socket_base> m_sock;
    obj_ptr<BufferedStream_base> m_stmBuffered;
    int32_t m_subMode = 0;
    shared_ptr<EventScope> m_scope;
};

} /* namespace fibjs */
