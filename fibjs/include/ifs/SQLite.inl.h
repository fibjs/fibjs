/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "SQLite.h"


namespace fibjs {
inline ClassInfo& SQLite_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "backup", s_backup, false, ClassData::ASYNC_ASYNC },
        { "setKey", s_setKey, false, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "fileName", s_get_fileName, block_set, false },
        { "timeout", s_get_timeout, s_set_timeout, false }
    };

    static ClassData s_cd = {
        "SQLite", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &DbConnection_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void SQLite_base::s_get_fileName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(SQLite_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_fileName(vr);

    METHOD_RETURN();
}

inline void SQLite_base::s_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(SQLite_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_timeout(vr);

    METHOD_RETURN();
}

inline void SQLite_base::s_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(SQLite_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "timeout");

    hr = pInst->set_timeout(v0);

    METHOD_VOID();
}

inline void SQLite_base::s_backup(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(SQLite_base);
    ASYNC_METHOD_ENTER("SQLite.backup");

    METHOD_OVER_NAMED(1, 1, "fileName");

    ARG_NAMED(exlib::string, 0, "fileName");

    if (!cb.IsEmpty())
        hr = pInst->acb_backup(v0, cb, args);
    else
        hr = pInst->ac_backup(v0);

    ASYNC_METHOD_VOID();
}

inline void SQLite_base::s_setKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(SQLite_base);
    ASYNC_METHOD_ENTER("SQLite.setKey");

    METHOD_OVER_NAMED(1, 1, "key");

    ARG_NAMED(exlib::string, 0, "key");

    if (!cb.IsEmpty())
        hr = pInst->acb_setKey(v0, cb, args);
    else
        hr = pInst->ac_setKey(v0);

    ASYNC_METHOD_VOID();
}

}
