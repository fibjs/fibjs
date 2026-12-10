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

namespace fibjs {

class DbConnection_base;
class MySQL_base;
class SQLite_base;
class LevelDB_base;
class Redis_base;

class db_base : public object_base {
    DECLARE_CLASS(db_base);

public:
    // db_base
    static result_t open(exlib::string connString, obj_ptr<DbConnection_base>& retVal, AsyncHandle ac);
    static result_t openMySQL(exlib::string connString, obj_ptr<MySQL_base>& retVal, AsyncHandle ac);
    static result_t openSQLite(exlib::string connString, obj_ptr<SQLite_base>& retVal, AsyncHandle ac);
    static result_t openOdbc(exlib::string connString, obj_ptr<DbConnection_base>& retVal, AsyncHandle ac);
    static result_t openMSSQL(exlib::string connString, obj_ptr<DbConnection_base>& retVal, AsyncHandle ac);
    static result_t openDM(exlib::string connString, obj_ptr<DbConnection_base>& retVal, AsyncHandle ac);
    static result_t openKingbase(exlib::string connString, obj_ptr<DbConnection_base>& retVal, AsyncHandle ac);
    static result_t openPSQL(exlib::string connString, obj_ptr<DbConnection_base>& retVal, AsyncHandle ac);
    static result_t openLevelDB(exlib::string connString, obj_ptr<LevelDB_base>& retVal, AsyncHandle ac);
    static result_t openRedis(exlib::string connString, obj_ptr<Redis_base>& retVal, AsyncHandle ac);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<db_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_open(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_openMySQL(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_openSQLite(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_openOdbc(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_openMSSQL(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_openDM(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_openKingbase(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_openPSQL(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_openLevelDB(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_openRedis(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE2(db_base, open, exlib::string, obj_ptr<DbConnection_base>);
    ASYNC_STATICVALUE2(db_base, openMySQL, exlib::string, obj_ptr<MySQL_base>);
    ASYNC_STATICVALUE2(db_base, openSQLite, exlib::string, obj_ptr<SQLite_base>);
    ASYNC_STATICVALUE2(db_base, openOdbc, exlib::string, obj_ptr<DbConnection_base>);
    ASYNC_STATICVALUE2(db_base, openMSSQL, exlib::string, obj_ptr<DbConnection_base>);
    ASYNC_STATICVALUE2(db_base, openDM, exlib::string, obj_ptr<DbConnection_base>);
    ASYNC_STATICVALUE2(db_base, openKingbase, exlib::string, obj_ptr<DbConnection_base>);
    ASYNC_STATICVALUE2(db_base, openPSQL, exlib::string, obj_ptr<DbConnection_base>);
    ASYNC_STATICVALUE2(db_base, openLevelDB, exlib::string, obj_ptr<LevelDB_base>);
    ASYNC_STATICVALUE2(db_base, openRedis, exlib::string, obj_ptr<Redis_base>);
};
}

#include "ifs/DbConnection.h"
#include "ifs/MySQL.h"
#include "ifs/SQLite.h"
#include "ifs/LevelDB.h"
#include "ifs/Redis.h"
#include "db.inl.h"
