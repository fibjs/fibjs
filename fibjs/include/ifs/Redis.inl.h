/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Redis.h"


namespace fibjs {
inline ClassInfo& Redis_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "command", s_command, false, ClassData::ASYNC_SYNC },
        { "set", s_set, false, ClassData::ASYNC_SYNC },
        { "setNX", s_setNX, false, ClassData::ASYNC_SYNC },
        { "setXX", s_setXX, false, ClassData::ASYNC_SYNC },
        { "mset", s_mset, false, ClassData::ASYNC_SYNC },
        { "msetNX", s_msetNX, false, ClassData::ASYNC_SYNC },
        { "append", s_append, false, ClassData::ASYNC_SYNC },
        { "setRange", s_setRange, false, ClassData::ASYNC_SYNC },
        { "getRange", s_getRange, false, ClassData::ASYNC_SYNC },
        { "strlen", s_strlen, false, ClassData::ASYNC_SYNC },
        { "bitcount", s_bitcount, false, ClassData::ASYNC_SYNC },
        { "get", s_get, false, ClassData::ASYNC_SYNC },
        { "mget", s_mget, false, ClassData::ASYNC_SYNC },
        { "getset", s_getset, false, ClassData::ASYNC_SYNC },
        { "decr", s_decr, false, ClassData::ASYNC_SYNC },
        { "incr", s_incr, false, ClassData::ASYNC_SYNC },
        { "setBit", s_setBit, false, ClassData::ASYNC_SYNC },
        { "getBit", s_getBit, false, ClassData::ASYNC_SYNC },
        { "exists", s_exists, false, ClassData::ASYNC_SYNC },
        { "type", s_type, false, ClassData::ASYNC_SYNC },
        { "keys", s_keys, false, ClassData::ASYNC_SYNC },
        { "del", s_del, false, ClassData::ASYNC_SYNC },
        { "expire", s_expire, false, ClassData::ASYNC_SYNC },
        { "ttl", s_ttl, false, ClassData::ASYNC_SYNC },
        { "persist", s_persist, false, ClassData::ASYNC_SYNC },
        { "rename", s_rename, false, ClassData::ASYNC_SYNC },
        { "renameNX", s_renameNX, false, ClassData::ASYNC_SYNC },
        { "sub", s_sub, false, ClassData::ASYNC_SYNC },
        { "unsub", s_unsub, false, ClassData::ASYNC_SYNC },
        { "psub", s_psub, false, ClassData::ASYNC_SYNC },
        { "unpsub", s_unpsub, false, ClassData::ASYNC_SYNC },
        { "pub", s_pub, false, ClassData::ASYNC_SYNC },
        { "getHash", s_getHash, false, ClassData::ASYNC_SYNC },
        { "getList", s_getList, false, ClassData::ASYNC_SYNC },
        { "getSet", s_getSet, false, ClassData::ASYNC_SYNC },
        { "getSortedSet", s_getSortedSet, false, ClassData::ASYNC_SYNC },
        { "dump", s_dump, false, ClassData::ASYNC_SYNC },
        { "restore", s_restore, false, ClassData::ASYNC_SYNC },
        { "close", s_close, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "onsuberror", s_get_onsuberror, s_set_onsuberror, false }
    };

    static ClassData s_cd = {
        "Redis", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Redis_base::s_command(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(-1, 1, "cmd");

    ARG_NAMED(exlib::string, 0, "cmd");
    ARG_LIST(1);

    hr = pInst->command(v0, v1, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_set(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "value");

    ARG(Union_set_key, 0);
    ARG(Union_set_value, 1);
    OPT_ARG_NAMED(int64_t, 2, 0, "ttl");

    hr = pInst->set(v0, v1, v2);

    METHOD_VOID();
}

inline void Redis_base::s_setNX(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "value");

    ARG(Union_setNX_key, 0);
    ARG(Union_setNX_value, 1);
    OPT_ARG_NAMED(int64_t, 2, 0, "ttl");

    hr = pInst->setNX(v0, v1, v2);

    METHOD_VOID();
}

inline void Redis_base::s_setXX(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "value");

    ARG(Union_setXX_key, 0);
    ARG(Union_setXX_value, 1);
    OPT_ARG_NAMED(int64_t, 2, 0, "ttl");

    hr = pInst->setXX(v0, v1, v2);

    METHOD_VOID();
}

inline void Redis_base::s_mset(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "kvs");

    ARG_NAMED(KVMap, 0, "kvs");

    hr = pInst->mset(v0);

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->mset(v0);

    METHOD_VOID();
}

inline void Redis_base::s_msetNX(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "kvs");

    ARG_NAMED(KVMap, 0, "kvs");

    hr = pInst->msetNX(v0);

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->msetNX(v0);

    METHOD_VOID();
}

inline void Redis_base::s_append(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "value");

    ARG(Union_append_key, 0);
    ARG(Union_append_value, 1);

    hr = pInst->append(v0, v1, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_setRange(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 3, "value");

    ARG(Union_setRange_key, 0);
    ARG_NAMED(int32_t, 1, "offset");
    ARG(Union_setRange_value, 2);

    hr = pInst->setRange(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_getRange(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 3, "end");

    ARG(Union_getRange_key, 0);
    ARG_NAMED(int32_t, 1, "start");
    ARG_NAMED(int32_t, 2, "end");

    hr = pInst->getRange(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_strlen(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_strlen_key, 0);

    hr = pInst->strlen(v0, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_bitcount(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 1, "key");

    ARG(Union_bitcount_key, 0);
    OPT_ARG_NAMED(int32_t, 1, 0, "start");
    OPT_ARG_NAMED(int32_t, 2, -1, "end");

    hr = pInst->bitcount(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_get(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_get_key, 0);

    hr = pInst->get(v0, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_mget(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<Buffer_base>> vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "keys");

    ARG_NAMED(v8::Local<v8::Array>, 0, "keys");

    hr = pInst->mget(v0, vr);

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->mget(v0, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_getset(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "value");

    ARG(Union_getset_key, 0);
    ARG(Union_getset_value, 1);

    hr = pInst->getset(v0, v1, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_decr(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "key");

    ARG(Union_decr_key, 0);
    OPT_ARG_NAMED(int64_t, 1, 1, "num");

    hr = pInst->decr(v0, v1, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_incr(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "key");

    ARG(Union_incr_key, 0);
    OPT_ARG_NAMED(int64_t, 1, 1, "num");

    hr = pInst->incr(v0, v1, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_setBit(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 3, "value");

    ARG(Union_setBit_key, 0);
    ARG_NAMED(int32_t, 1, "offset");
    ARG_NAMED(int32_t, 2, "value");

    hr = pInst->setBit(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_getBit(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "offset");

    ARG(Union_getBit_key, 0);
    ARG_NAMED(int32_t, 1, "offset");

    hr = pInst->getBit(v0, v1, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_exists(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_exists_key, 0);

    hr = pInst->exists(v0, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_type(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_type_key, 0);

    hr = pInst->type(v0, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_keys(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<Buffer_base>> vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "pattern");

    ARG_NAMED(exlib::string, 0, "pattern");

    hr = pInst->keys(v0, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_del(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "keys");

    ARG_NAMED(v8::Local<v8::Array>, 0, "keys");

    hr = pInst->del(v0, vr);

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->del(v0, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_expire(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "ttl");

    ARG(Union_expire_key, 0);
    ARG_NAMED(int64_t, 1, "ttl");

    hr = pInst->expire(v0, v1, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_ttl(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_ttl_key, 0);

    hr = pInst->ttl(v0, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_persist(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_persist_key, 0);

    hr = pInst->persist(v0, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_rename(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "newkey");

    ARG(Union_rename_key, 0);
    ARG(Union_rename_newkey, 1);

    hr = pInst->rename(v0, v1);

    METHOD_VOID();
}

inline void Redis_base::s_renameNX(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "newkey");

    ARG(Union_renameNX_key, 0);
    ARG(Union_renameNX_newkey, 1);

    hr = pInst->renameNX(v0, v1, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_sub(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "func");

    ARG(Union_sub_channel, 0);
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");

    hr = pInst->sub(v0, v1);

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(EventMap, 0, "map");

    hr = pInst->sub(v0);

    METHOD_VOID();
}

inline void Redis_base::s_unsub(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "channel");

    ARG(Union_unsub_channel, 0);

    hr = pInst->unsub(v0);

    METHOD_OVER_NAMED(2, 2, "func");

    ARG(Union_unsub_channel, 0);
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");

    hr = pInst->unsub(v0, v1);

    METHOD_OVER_NAMED(1, 1, "channels");

    ARG_NAMED(v8::Local<v8::Array>, 0, "channels");

    hr = pInst->unsub(v0);

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(EventMap, 0, "map");

    hr = pInst->unsub(v0);

    METHOD_VOID();
}

inline void Redis_base::s_psub(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "func");

    ARG_NAMED(exlib::string, 0, "pattern");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");

    hr = pInst->psub(v0, v1);

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(EventMap, 0, "map");

    hr = pInst->psub(v0);

    METHOD_VOID();
}

inline void Redis_base::s_unpsub(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "pattern");

    ARG_NAMED(exlib::string, 0, "pattern");

    hr = pInst->unpsub(v0);

    METHOD_OVER_NAMED(2, 2, "func");

    ARG_NAMED(exlib::string, 0, "pattern");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");

    hr = pInst->unpsub(v0, v1);

    METHOD_OVER_NAMED(1, 1, "patterns");

    ARG_NAMED(v8::Local<v8::Array>, 0, "patterns");

    hr = pInst->unpsub(v0);

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(EventMap, 0, "map");

    hr = pInst->unpsub(v0);

    METHOD_VOID();
}

inline void Redis_base::s_get_onsuberror(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("suberror", vr);

    METHOD_RETURN();
}

inline void Redis_base::s_set_onsuberror(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onsuberror");

    hr = pInst->setListener("suberror", v0);

    METHOD_VOID();
}

inline void Redis_base::s_pub(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "message");

    ARG(Union_pub_channel, 0);
    ARG(Union_pub_message, 1);

    hr = pInst->pub(v0, v1, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_getHash(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<RedisHash_base> vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_getHash_key, 0);

    hr = pInst->getHash(v0, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_getList(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<RedisList_base> vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_getList_key, 0);

    hr = pInst->getList(v0, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_getSet(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<RedisSet_base> vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_getSet_key, 0);

    hr = pInst->getSet(v0, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_getSortedSet(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<RedisSortedSet_base> vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_getSortedSet_key, 0);

    hr = pInst->getSortedSet(v0, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_dump(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_dump_key, 0);

    hr = pInst->dump(v0, vr);

    METHOD_RETURN();
}

inline void Redis_base::s_restore(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "data");

    ARG(Union_restore_key, 0);
    ARG(Union_restore_data, 1);
    OPT_ARG_NAMED(int64_t, 2, 0, "ttl");

    hr = pInst->restore(v0, v1, v2);

    METHOD_VOID();
}

inline void Redis_base::s_close(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Redis_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->close();

    METHOD_VOID();
}

}
