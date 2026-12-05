/*
 * LevelDB.h
 *
 *  Created on: Jul 10, 2014
 *      Author: lion
 */

#pragma once

#include "ifs/LevelDB.h"
#include <leveldb/db.h>
#include <leveldb/write_batch.h>

namespace fibjs {

// The reply list of `mget`: one Buffer or null per key; an empty key list
// returns an empty list (the IDL narrows the outer type to `(Buffer|Null)[]`).
using Array_mget_ret = std::vector<std::variant<obj_ptr<Buffer_base>, std::nullptr_t>>;

class LevelDB : public LevelDB_base {
    FIBER_FREE();

public:
    LevelDB()
        : m_db(NULL)
        , m_batch(NULL)
    {
    }

    ~LevelDB();

public:
    // LevelDB_base
    virtual result_t has(Union_has_key key, bool& retVal, AsyncHandle ac);
    virtual result_t get(Union_get_key key, Union_get_ret& retVal, AsyncHandle ac);
    virtual result_t mget(v8::Local<v8::Array> keys, Array_mget_ret& retVal);
    virtual result_t set(Union_set_key key, Union_set_value value, AsyncHandle ac);
    virtual result_t mset(KVMap& map);
    virtual result_t mremove(v8::Local<v8::Array> keys);
    virtual result_t remove(Union_remove_key key, AsyncHandle ac);
    virtual result_t firstKey(Union_firstKey_ret& retVal, AsyncHandle ac);
    virtual result_t lastKey(Union_lastKey_ret& retVal, AsyncHandle ac);
    virtual result_t forEach(v8::Local<v8::Function> func);
    virtual result_t forEach(Union_forEach_from from, v8::Local<v8::Function> func);
    virtual result_t forEach(Union_forEach_from from, Union_forEach_to to, v8::Local<v8::Function> func);
    virtual result_t forEach(Options_LevelDB_forEach_opt* opt, v8::Local<v8::Function> func);
    virtual result_t forEach(Union_forEach_from from, Options_LevelDB_forEach_opt* opt, v8::Local<v8::Function> func);
    virtual result_t forEach(Union_forEach_from from, Union_forEach_to to, Options_LevelDB_forEach_opt* opt, v8::Local<v8::Function> func);
    virtual result_t begin(obj_ptr<LevelDB_base>& retVal);
    virtual result_t commit();
    virtual result_t close(AsyncHandle ac);

public:
    result_t open(const char* connString);

    result_t getValue(v8::Local<v8::Value> v, exlib::string& out)
    {
        obj_ptr<Buffer_base> bKey = Buffer_base::getInstance(v);
        if (bKey)
            return bKey->toString(out);

        return GetArgumentValue(holder(), v, out);
    }

private:
    // Shared body of the merged forEach overloads: `from` / `to` are NULL when
    // the overload does not pass a bound, and `opt` is NULL for the plain forms.
    result_t forEachCore(Buffer_base* from, Buffer_base* to, Options_LevelDB_forEach_opt* opt, v8::Local<v8::Function> func);

    result_t _commit(leveldb::WriteBatch* batch, AsyncHandle ac);
    ASYNC_MEMBER1_AC(LevelDB, _commit, leveldb::WriteBatch*);

    result_t _mget(std::vector<exlib::string>* keys, Array_mget_ret& retVal, AsyncHandle ac);
    ASYNC_MEMBERVALUE2_AC(LevelDB, _mget, std::vector<exlib::string>*, Array_mget_ret);

    leveldb::DB* db()
    {
        if (m_base)
            return m_base->m_db;
        return m_db;
    }

    leveldb::Status Set(const leveldb::Slice& key, const leveldb::Slice& value)
    {
        if (m_batch) {
            m_batch->Put(key, value);
            return leveldb::Status::OK();
        }

        return m_db->Put(leveldb::WriteOptions(), key, value);
    }

    leveldb::Status Delete(const leveldb::Slice& key)
    {
        if (m_batch) {
            m_batch->Delete(key);
            return leveldb::Status::OK();
        }

        return m_db->Delete(leveldb::WriteOptions(), key);
    }

    result_t error(leveldb::Status& s)
    {
#ifdef WIN32
        std::string str = s.ToString();

        int wchars_num = (int)MultiByteToWideChar(CP_ACP, 0, str.c_str(), (int)str.length(), NULL, 0);
        char16_t* wstr = new char16_t[wchars_num + 1];
        MultiByteToWideChar(CP_ACP, 0, str.c_str(), (int)str.length(), (wchar_t*)wstr, wchars_num + 1);

        result_t hr = result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_LEVELDB_ERROR").with_message(utf16to8String(wstr, wchars_num));
        delete[] wstr;

        return hr;
#else
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_LEVELDB_ERROR").with_message(s.ToString());
#endif
    }

#define ITER_BLOCK_SIZE 32

    class Iter : public object_base {
    public:
        Iter(leveldb::DB* db)
        {
            m_it = db->NewIterator(leveldb::ReadOptions());
        }

        ~Iter()
        {
            delete m_it;
        }

        result_t _iter(AsyncHandle ac);
        ASYNC_MEMBER0_AC(LevelDB::Iter, _iter);

        result_t iter(Isolate* isolate, v8::Local<v8::Function> func);

        result_t getValue(Buffer_base* from, Buffer_base* to = NULL)
        {
            if (from)
                from->toString(m_from);
            if (to)
                to->toString(m_to);
            return result_t();
        }

    public:
        obj_ptr<Buffer_base> m_kvs[ITER_BLOCK_SIZE * 2];
        leveldb::Iterator* m_it;
        bool m_reverse = false;
        int32_t m_skip = 0;
        int32_t m_limit = -1;
        exlib::string m_from, m_to;

        int32_t m_count = 0;
        bool m_first = true;
        bool m_end = false;
    };

private:
    leveldb::DB* m_db;
    obj_ptr<LevelDB> m_base;
    leveldb::WriteBatch* m_batch;
};

} /* namespace fibjs */
