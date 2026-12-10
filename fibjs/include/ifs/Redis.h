/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

/**
 @author Leo Hoo <lion@9465.net>
 */

#include "../object.h"
#include "../OrderedMap.h"
#include "ifs/MapTypes.h"

namespace fibjs {

class Buffer_base;
class RedisHash_base;
class RedisList_base;
class RedisSet_base;
class RedisSortedSet_base;

class Redis_base : public object_base {
    DECLARE_CLASS(Redis_base);

public:
    using Union_set_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_set_value = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_setNX_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_setNX_value = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_setXX_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_setXX_value = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_append_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_append_value = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_setRange_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_setRange_value = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_getRange_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_strlen_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_bitcount_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_get_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_getset_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_getset_value = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_decr_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_incr_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_setBit_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_getBit_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_exists_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_type_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_expire_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_ttl_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_persist_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_rename_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_rename_newkey = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_renameNX_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_renameNX_newkey = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_sub_channel = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_unsub_channel = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_pub_channel = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_pub_message = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_getHash_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_getList_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_getSet_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_getSortedSet_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_dump_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_restore_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_restore_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // Redis_base
    virtual result_t command(exlib::string cmd, OptArgs args, v8::Local<v8::Value>& retVal) = 0;
    virtual result_t set(Union_set_key key, Union_set_value value, int64_t ttl) = 0;
    virtual result_t setNX(Union_setNX_key key, Union_setNX_value value, int64_t ttl) = 0;
    virtual result_t setXX(Union_setXX_key key, Union_setXX_value value, int64_t ttl) = 0;
    virtual result_t mset(KVMap& kvs) = 0;
    virtual result_t mset(OptArgs kvs) = 0;
    virtual result_t msetNX(KVMap& kvs) = 0;
    virtual result_t msetNX(OptArgs kvs) = 0;
    virtual result_t append(Union_append_key key, Union_append_value value, int32_t& retVal) = 0;
    virtual result_t setRange(Union_setRange_key key, int32_t offset, Union_setRange_value value, int32_t& retVal) = 0;
    virtual result_t getRange(Union_getRange_key key, int32_t start, int32_t end, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t strlen(Union_strlen_key key, int32_t& retVal) = 0;
    virtual result_t bitcount(Union_bitcount_key key, int32_t start, int32_t end, int32_t& retVal) = 0;
    virtual result_t get(Union_get_key key, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t mget(v8::Local<v8::Array> keys, std::vector<obj_ptr<Buffer_base>>& retVal) = 0;
    virtual result_t mget(OptArgs keys, std::vector<obj_ptr<Buffer_base>>& retVal) = 0;
    virtual result_t getset(Union_getset_key key, Union_getset_value value, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t decr(Union_decr_key key, int64_t num, int64_t& retVal) = 0;
    virtual result_t incr(Union_incr_key key, int64_t num, int64_t& retVal) = 0;
    virtual result_t setBit(Union_setBit_key key, int32_t offset, int32_t value, int32_t& retVal) = 0;
    virtual result_t getBit(Union_getBit_key key, int32_t offset, int32_t& retVal) = 0;
    virtual result_t exists(Union_exists_key key, bool& retVal) = 0;
    virtual result_t type(Union_type_key key, exlib::string& retVal) = 0;
    virtual result_t keys(exlib::string pattern, std::vector<obj_ptr<Buffer_base>>& retVal) = 0;
    virtual result_t del(v8::Local<v8::Array> keys, int32_t& retVal) = 0;
    virtual result_t del(OptArgs keys, int32_t& retVal) = 0;
    virtual result_t expire(Union_expire_key key, int64_t ttl, bool& retVal) = 0;
    virtual result_t ttl(Union_ttl_key key, int64_t& retVal) = 0;
    virtual result_t persist(Union_persist_key key, bool& retVal) = 0;
    virtual result_t rename(Union_rename_key key, Union_rename_newkey newkey) = 0;
    virtual result_t renameNX(Union_renameNX_key key, Union_renameNX_newkey newkey, bool& retVal) = 0;
    virtual result_t sub(Union_sub_channel channel, v8::Local<v8::Function> func) = 0;
    virtual result_t sub(EventMap& map) = 0;
    virtual result_t unsub(Union_unsub_channel channel) = 0;
    virtual result_t unsub(Union_unsub_channel channel, v8::Local<v8::Function> func) = 0;
    virtual result_t unsub(v8::Local<v8::Array> channels) = 0;
    virtual result_t unsub(EventMap& map) = 0;
    virtual result_t psub(exlib::string pattern, v8::Local<v8::Function> func) = 0;
    virtual result_t psub(EventMap& map) = 0;
    virtual result_t unpsub(exlib::string pattern) = 0;
    virtual result_t unpsub(exlib::string pattern, v8::Local<v8::Function> func) = 0;
    virtual result_t unpsub(v8::Local<v8::Array> patterns) = 0;
    virtual result_t unpsub(EventMap& map) = 0;
    virtual result_t pub(Union_pub_channel channel, Union_pub_message message, int32_t& retVal) = 0;
    virtual result_t getHash(Union_getHash_key key, obj_ptr<RedisHash_base>& retVal) = 0;
    virtual result_t getList(Union_getList_key key, obj_ptr<RedisList_base>& retVal) = 0;
    virtual result_t getSet(Union_getSet_key key, obj_ptr<RedisSet_base>& retVal) = 0;
    virtual result_t getSortedSet(Union_getSortedSet_key key, obj_ptr<RedisSortedSet_base>& retVal) = 0;
    virtual result_t dump(Union_dump_key key, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t restore(Union_restore_key key, Union_restore_data data, int64_t ttl) = 0;
    virtual result_t close() = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<Redis_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_command(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setNX(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setXX(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_mset(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_msetNX(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_append(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setRange(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getRange(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_strlen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_bitcount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_mget(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getset(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_decr(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_incr(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setBit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getBit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_exists(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_keys(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_del(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_expire(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_ttl(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_persist(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_rename(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_renameNX(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_sub(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_unsub(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_psub(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_unpsub(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onsuberror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onsuberror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_pub(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getHash(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getList(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getSet(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getSortedSet(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_dump(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_restore(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "ifs/RedisHash.h"
#include "ifs/RedisList.h"
#include "ifs/RedisSet.h"
#include "ifs/RedisSortedSet.h"
#include "Redis.inl.h"
