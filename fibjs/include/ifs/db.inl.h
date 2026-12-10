/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "db.h"


namespace fibjs {
inline ClassInfo& db_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "open", s_static_open, true, ClassData::ASYNC_ASYNC },
        { "openMySQL", s_static_openMySQL, true, ClassData::ASYNC_ASYNC },
        { "openSQLite", s_static_openSQLite, true, ClassData::ASYNC_ASYNC },
        { "openOdbc", s_static_openOdbc, true, ClassData::ASYNC_ASYNC },
        { "openMSSQL", s_static_openMSSQL, true, ClassData::ASYNC_ASYNC },
        { "openDM", s_static_openDM, true, ClassData::ASYNC_ASYNC },
        { "openKingbase", s_static_openKingbase, true, ClassData::ASYNC_ASYNC },
        { "openPSQL", s_static_openPSQL, true, ClassData::ASYNC_ASYNC },
        { "openLevelDB", s_static_openLevelDB, true, ClassData::ASYNC_ASYNC },
        { "openRedis", s_static_openRedis, true, ClassData::ASYNC_ASYNC }
    };

    static ClassData s_cd = {
        "db", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void db_base::s_static_open(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<DbConnection_base> vr;

    ASYNC_METHOD_ENTER("db.open");

    METHOD_OVER_NAMED(1, 1, "connString");

    ARG_NAMED(exlib::string, 0, "connString");

    if (!cb.IsEmpty())
        hr = acb_open(v0, cb, args);
    else
        hr = ac_open(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void db_base::s_static_openMySQL(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<MySQL_base> vr;

    ASYNC_METHOD_ENTER("db.openMySQL");

    METHOD_OVER_NAMED(1, 1, "connString");

    ARG_NAMED(exlib::string, 0, "connString");

    if (!cb.IsEmpty())
        hr = acb_openMySQL(v0, cb, args);
    else
        hr = ac_openMySQL(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void db_base::s_static_openSQLite(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SQLite_base> vr;

    ASYNC_METHOD_ENTER("db.openSQLite");

    METHOD_OVER_NAMED(1, 1, "connString");

    ARG_NAMED(exlib::string, 0, "connString");

    if (!cb.IsEmpty())
        hr = acb_openSQLite(v0, cb, args);
    else
        hr = ac_openSQLite(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void db_base::s_static_openOdbc(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<DbConnection_base> vr;

    ASYNC_METHOD_ENTER("db.openOdbc");

    METHOD_OVER_NAMED(1, 1, "connString");

    ARG_NAMED(exlib::string, 0, "connString");

    if (!cb.IsEmpty())
        hr = acb_openOdbc(v0, cb, args);
    else
        hr = ac_openOdbc(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void db_base::s_static_openMSSQL(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<DbConnection_base> vr;

    ASYNC_METHOD_ENTER("db.openMSSQL");

    METHOD_OVER_NAMED(1, 1, "connString");

    ARG_NAMED(exlib::string, 0, "connString");

    if (!cb.IsEmpty())
        hr = acb_openMSSQL(v0, cb, args);
    else
        hr = ac_openMSSQL(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void db_base::s_static_openDM(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<DbConnection_base> vr;

    ASYNC_METHOD_ENTER("db.openDM");

    METHOD_OVER_NAMED(1, 1, "connString");

    ARG_NAMED(exlib::string, 0, "connString");

    if (!cb.IsEmpty())
        hr = acb_openDM(v0, cb, args);
    else
        hr = ac_openDM(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void db_base::s_static_openKingbase(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<DbConnection_base> vr;

    ASYNC_METHOD_ENTER("db.openKingbase");

    METHOD_OVER_NAMED(1, 1, "connString");

    ARG_NAMED(exlib::string, 0, "connString");

    if (!cb.IsEmpty())
        hr = acb_openKingbase(v0, cb, args);
    else
        hr = ac_openKingbase(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void db_base::s_static_openPSQL(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<DbConnection_base> vr;

    ASYNC_METHOD_ENTER("db.openPSQL");

    METHOD_OVER_NAMED(1, 1, "connString");

    ARG_NAMED(exlib::string, 0, "connString");

    if (!cb.IsEmpty())
        hr = acb_openPSQL(v0, cb, args);
    else
        hr = ac_openPSQL(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void db_base::s_static_openLevelDB(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<LevelDB_base> vr;

    ASYNC_METHOD_ENTER("db.openLevelDB");

    METHOD_OVER_NAMED(1, 1, "connString");

    ARG_NAMED(exlib::string, 0, "connString");

    if (!cb.IsEmpty())
        hr = acb_openLevelDB(v0, cb, args);
    else
        hr = ac_openLevelDB(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void db_base::s_static_openRedis(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Redis_base> vr;

    ASYNC_METHOD_ENTER("db.openRedis");

    METHOD_OVER_NAMED(1, 1, "connString");

    ARG_NAMED(exlib::string, 0, "connString");

    if (!cb.IsEmpty())
        hr = acb_openRedis(v0, cb, args);
    else
        hr = ac_openRedis(v0, vr);

    ASYNC_METHOD_RETURN();
}

}
