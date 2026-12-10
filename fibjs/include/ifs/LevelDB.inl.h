/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "LevelDB.h"


namespace fibjs {
class Options_LevelDB_forEach_opt : public obj_base {
public:
    LOAD_OPTIONS(Options_LevelDB_forEach_opt, (skip)(limit)(reverse));

public:
    std::optional<int32_t> skip = 0;
    std::optional<int32_t> limit = -1;
    std::optional<bool> reverse = false;
};

inline ClassInfo& LevelDB_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "has", s_has, false, ClassData::ASYNC_ASYNC },
        { "get", s_get, false, ClassData::ASYNC_ASYNC },
        { "mget", s_mget, false, ClassData::ASYNC_SYNC },
        { "set", s_set, false, ClassData::ASYNC_ASYNC },
        { "mset", s_mset, false, ClassData::ASYNC_SYNC },
        { "mremove", s_mremove, false, ClassData::ASYNC_SYNC },
        { "remove", s_remove, false, ClassData::ASYNC_ASYNC },
        { "firstKey", s_firstKey, false, ClassData::ASYNC_ASYNC },
        { "lastKey", s_lastKey, false, ClassData::ASYNC_ASYNC },
        { "forEach", s_forEach, false, ClassData::ASYNC_SYNC },
        { "begin", s_begin, false, ClassData::ASYNC_SYNC },
        { "commit", s_commit, false, ClassData::ASYNC_SYNC },
        { "close", s_close, false, ClassData::ASYNC_ASYNC }
    };

    static ClassData s_cd = {
        "LevelDB", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void LevelDB_base::s_has(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    ASYNC_METHOD_INSTANCE(LevelDB_base);
    ASYNC_METHOD_ENTER("LevelDB.has");

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_has_key, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_has(v0, cb, args);
    else
        hr = pInst->ac_has(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void LevelDB_base::s_get(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_INSTANCE(LevelDB_base);
    ASYNC_METHOD_ENTER("LevelDB.get");

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_get_key, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_get(v0, cb, args);
    else
        hr = pInst->ac_get(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void LevelDB_base::s_mget(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<Buffer_base>> vr;

    METHOD_INSTANCE(LevelDB_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "keys");

    ARG_NAMED(v8::Local<v8::Array>, 0, "keys");

    hr = pInst->mget(v0, vr);

    METHOD_RETURN();
}

inline void LevelDB_base::s_set(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(LevelDB_base);
    ASYNC_METHOD_ENTER("LevelDB.set");

    METHOD_OVER_NAMED(2, 2, "value");

    ARG(Union_set_key, 0);
    ARG(Union_set_value, 1);

    if (!cb.IsEmpty())
        hr = pInst->acb_set(v0, v1, cb, args);
    else
        hr = pInst->ac_set(v0, v1);

    ASYNC_METHOD_VOID();
}

inline void LevelDB_base::s_mset(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(LevelDB_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(KVMap, 0, "map");

    hr = pInst->mset(v0);

    METHOD_VOID();
}

inline void LevelDB_base::s_mremove(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(LevelDB_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "keys");

    ARG_NAMED(v8::Local<v8::Array>, 0, "keys");

    hr = pInst->mremove(v0);

    METHOD_VOID();
}

inline void LevelDB_base::s_remove(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(LevelDB_base);
    ASYNC_METHOD_ENTER("LevelDB.remove");

    METHOD_OVER_NAMED(1, 1, "key");

    ARG(Union_remove_key, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_remove(v0, cb, args);
    else
        hr = pInst->ac_remove(v0);

    ASYNC_METHOD_VOID();
}

inline void LevelDB_base::s_firstKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_INSTANCE(LevelDB_base);
    ASYNC_METHOD_ENTER("LevelDB.firstKey");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_firstKey(cb, args);
    else
        hr = pInst->ac_firstKey(vr);

    ASYNC_METHOD_RETURN();
}

inline void LevelDB_base::s_lastKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_INSTANCE(LevelDB_base);
    ASYNC_METHOD_ENTER("LevelDB.lastKey");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_lastKey(cb, args);
    else
        hr = pInst->ac_lastKey(vr);

    ASYNC_METHOD_RETURN();
}

inline void LevelDB_base::s_forEach(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(LevelDB_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "func");

    ARG_NAMED(v8::Local<v8::Function>, 0, "func");

    hr = pInst->forEach(v0);

    METHOD_OVER_NAMED(2, 2, "func");

    ARG(Union_forEach_from, 0);
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");

    hr = pInst->forEach(v0, v1);

    METHOD_OVER_NAMED(2, 2, "func");

    ARG_NAMED(obj_ptr<Options_LevelDB_forEach_opt>, 0, "opt");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");

    hr = pInst->forEach((Options_LevelDB_forEach_opt*)v0, v1);

    METHOD_OVER_NAMED(3, 3, "func");

    ARG(Union_forEach_from, 0);
    ARG_NAMED(obj_ptr<Options_LevelDB_forEach_opt>, 1, "opt");
    ARG_NAMED(v8::Local<v8::Function>, 2, "func");

    hr = pInst->forEach(v0, (Options_LevelDB_forEach_opt*)v1, v2);

    METHOD_OVER_NAMED(3, 3, "func");

    ARG(Union_forEach_from, 0);
    ARG(Union_forEach_to, 1);
    ARG_NAMED(v8::Local<v8::Function>, 2, "func");

    hr = pInst->forEach(v0, v1, v2);

    METHOD_OVER_NAMED(4, 4, "func");

    ARG(Union_forEach_from, 0);
    ARG(Union_forEach_to, 1);
    ARG_NAMED(obj_ptr<Options_LevelDB_forEach_opt>, 2, "opt");
    ARG_NAMED(v8::Local<v8::Function>, 3, "func");

    hr = pInst->forEach(v0, v1, (Options_LevelDB_forEach_opt*)v2, v3);

    METHOD_VOID();
}

inline void LevelDB_base::s_begin(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<LevelDB_base> vr;

    METHOD_INSTANCE(LevelDB_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->begin(vr);

    METHOD_RETURN();
}

inline void LevelDB_base::s_commit(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(LevelDB_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->commit();

    METHOD_VOID();
}

inline void LevelDB_base::s_close(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(LevelDB_base);
    ASYNC_METHOD_ENTER("LevelDB.close");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_close(cb, args);
    else
        hr = pInst->ac_close();

    ASYNC_METHOD_VOID();
}

}
