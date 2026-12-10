/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "DbConnection.h"


namespace fibjs {
inline ClassInfo& DbConnection_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "close", s_close, false, ClassData::ASYNC_ASYNC },
        { "use", s_use, false, ClassData::ASYNC_ASYNC },
        { "getTables", s_getTables, false, ClassData::ASYNC_ASYNC },
        { "getTableInfo", s_getTableInfo, false, ClassData::ASYNC_ASYNC },
        { "begin", s_begin, false, ClassData::ASYNC_ASYNC },
        { "commit", s_commit, false, ClassData::ASYNC_ASYNC },
        { "rollback", s_rollback, false, ClassData::ASYNC_ASYNC },
        { "trans", s_trans, false, ClassData::ASYNC_SYNC },
        { "execute", s_execute, false, ClassData::ASYNC_ASYNC },
        { "format", s_format, false, ClassData::ASYNC_SYNC },
        { "prepare", s_prepare, false, ClassData::ASYNC_ASYNC },
        { "iterate", s_iterate, false, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "type", s_get_type, block_set, false }
    };

    static ClassData s_cd = {
        "DbConnection", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void DbConnection_base::s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(DbConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_type(vr);

    METHOD_RETURN();
}

inline void DbConnection_base::s_close(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(DbConnection_base);
    ASYNC_METHOD_ENTER("DbConnection.close");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_close(cb, args);
    else
        hr = pInst->ac_close();

    ASYNC_METHOD_VOID();
}

inline void DbConnection_base::s_use(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(DbConnection_base);
    ASYNC_METHOD_ENTER("DbConnection.use");

    METHOD_OVER_NAMED(1, 1, "dbName");

    ARG_NAMED(exlib::string, 0, "dbName");

    if (!cb.IsEmpty())
        hr = pInst->acb_use(v0, cb, args);
    else
        hr = pInst->ac_use(v0);

    ASYNC_METHOD_VOID();
}

inline void DbConnection_base::s_getTables(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<NObject>> vr;

    ASYNC_METHOD_INSTANCE(DbConnection_base);
    ASYNC_METHOD_ENTER("DbConnection.getTables");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_getTables(cb, args);
    else
        hr = pInst->ac_getTables(vr);

    ASYNC_METHOD_RETURN();
}

inline void DbConnection_base::s_getTableInfo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<NObject>> vr;

    ASYNC_METHOD_INSTANCE(DbConnection_base);
    ASYNC_METHOD_ENTER("DbConnection.getTableInfo");

    METHOD_OVER_NAMED(1, 1, "tableName");

    ARG_NAMED(exlib::string, 0, "tableName");

    if (!cb.IsEmpty())
        hr = pInst->acb_getTableInfo(v0, cb, args);
    else
        hr = pInst->ac_getTableInfo(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void DbConnection_base::s_begin(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(DbConnection_base);
    ASYNC_METHOD_ENTER("DbConnection.begin");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "point");

    if (!cb.IsEmpty())
        hr = pInst->acb_begin(v0, cb, args);
    else
        hr = pInst->ac_begin(v0);

    ASYNC_METHOD_VOID();
}

inline void DbConnection_base::s_commit(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(DbConnection_base);
    ASYNC_METHOD_ENTER("DbConnection.commit");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "point");

    if (!cb.IsEmpty())
        hr = pInst->acb_commit(v0, cb, args);
    else
        hr = pInst->ac_commit(v0);

    ASYNC_METHOD_VOID();
}

inline void DbConnection_base::s_rollback(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(DbConnection_base);
    ASYNC_METHOD_ENTER("DbConnection.rollback");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "point");

    if (!cb.IsEmpty())
        hr = pInst->acb_rollback(v0, cb, args);
    else
        hr = pInst->ac_rollback(v0);

    ASYNC_METHOD_VOID();
}

inline void DbConnection_base::s_trans(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Variant vr;

    METHOD_INSTANCE(DbConnection_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "func");

    ARG_NAMED(v8::Local<v8::Function>, 0, "func");
    OPT_ARG_NAMED(obj_ptr<TransactionOptions>, 1, new TransactionOptions(), "options");

    hr = pInst->trans(v0, (TransactionOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 2, "func");

    ARG_NAMED(exlib::string, 0, "point");
    ARG_NAMED(v8::Local<v8::Function>, 1, "func");
    OPT_ARG_NAMED(obj_ptr<TransactionOptions>, 2, new TransactionOptions(), "options");

    hr = pInst->trans(v0, v1, (TransactionOptions*)v2, vr);

    METHOD_RETURN();
}

inline void DbConnection_base::s_execute(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<NArray> vr;

    ASYNC_METHOD_INSTANCE(DbConnection_base);
    ASYNC_METHOD_ENTER("DbConnection.execute");

    METHOD_OVER_NAMED(1, 1, "sql");

    ARG_NAMED(exlib::string, 0, "sql");

    if (!cb.IsEmpty())
        hr = pInst->acb_execute(v0, cb, args);
    else
        hr = pInst->ac_execute(v0, vr);

    METHOD_OVER_NAMED(-1, 1, "sql");

    ARG_NAMED(exlib::string, 0, "sql");
    ARG_LIST(1);

    if (!cb.IsEmpty())
        hr = pInst->acb_execute(v0, v1, cb, args);
    else
        hr = pInst->ac_execute(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void DbConnection_base::s_format(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(DbConnection_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(-1, 1, "sql");

    ARG_NAMED(exlib::string, 0, "sql");
    ARG_LIST(1);

    hr = pInst->format(v0, v1, vr);

    METHOD_RETURN();
}

inline void DbConnection_base::s_prepare(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Statement_base> vr;

    ASYNC_METHOD_INSTANCE(DbConnection_base);
    ASYNC_METHOD_ENTER("DbConnection.prepare");

    METHOD_OVER_NAMED(1, 1, "sql");

    ARG_NAMED(exlib::string, 0, "sql");

    if (!cb.IsEmpty())
        hr = pInst->acb_prepare(v0, cb, args);
    else
        hr = pInst->ac_prepare(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void DbConnection_base::s_iterate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    ASYNC_METHOD_INSTANCE(DbConnection_base);
    ASYNC_METHOD_ENTER("DbConnection.iterate");

    METHOD_OVER_NAMED(-1, 1, "sql");

    ARG_NAMED(exlib::string, 0, "sql");
    ARG_LIST(1);

    if (!cb.IsEmpty())
        hr = pInst->acb_iterate(v0, v1, cb, args);
    else
        hr = pInst->ac_iterate(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

}
