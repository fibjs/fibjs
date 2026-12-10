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

class TransactionOptions;
class Statement_base;
class Iterator_base;

class DbConnection_base : public object_base {
    DECLARE_CLASS(DbConnection_base);

public:
    // DbConnection_base
    virtual result_t get_type(exlib::string& retVal) = 0;
    virtual result_t close(AsyncHandle ac) = 0;
    virtual result_t use(exlib::string dbName, AsyncHandle ac) = 0;
    virtual result_t getTables(std::vector<obj_ptr<NObject>>& retVal, AsyncHandle ac) = 0;
    virtual result_t getTableInfo(exlib::string tableName, std::vector<obj_ptr<NObject>>& retVal, AsyncHandle ac) = 0;
    virtual result_t begin(exlib::string point, AsyncHandle ac) = 0;
    virtual result_t commit(exlib::string point, AsyncHandle ac) = 0;
    virtual result_t rollback(exlib::string point, AsyncHandle ac) = 0;
    virtual result_t trans(v8::Local<v8::Function> func, TransactionOptions* options, Variant& retVal) = 0;
    virtual result_t trans(exlib::string point, v8::Local<v8::Function> func, TransactionOptions* options, Variant& retVal) = 0;
    virtual result_t execute(exlib::string sql, obj_ptr<NArray>& retVal, AsyncHandle ac) = 0;
    virtual result_t execute(exlib::string sql, OptArgs args, obj_ptr<NArray>& retVal, AsyncHandle ac) = 0;
    virtual result_t format(exlib::string sql, OptArgs args, exlib::string& retVal) = 0;
    virtual result_t prepare(exlib::string sql, obj_ptr<Statement_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t iterate(exlib::string sql, OptArgs args, obj_ptr<Iterator_base>& retVal, AsyncHandle ac) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<DbConnection_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_use(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getTables(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getTableInfo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_begin(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_commit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_rollback(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_trans(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_execute(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_format(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_prepare(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_iterate(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBER0(DbConnection_base, close);
    ASYNC_MEMBER1(DbConnection_base, use, exlib::string);
    ASYNC_MEMBERVALUE1(DbConnection_base, getTables, std::vector<obj_ptr<NObject>>);
    ASYNC_MEMBERVALUE2(DbConnection_base, getTableInfo, exlib::string, std::vector<obj_ptr<NObject>>);
    ASYNC_MEMBER1(DbConnection_base, begin, exlib::string);
    ASYNC_MEMBER1(DbConnection_base, commit, exlib::string);
    ASYNC_MEMBER1(DbConnection_base, rollback, exlib::string);
    ASYNC_MEMBERVALUE2(DbConnection_base, execute, exlib::string, obj_ptr<NArray>);
    ASYNC_MEMBERVALUE3(DbConnection_base, execute, exlib::string, OptArgs, obj_ptr<NArray>);
    ASYNC_MEMBERVALUE2(DbConnection_base, prepare, exlib::string, obj_ptr<Statement_base>);
    ASYNC_MEMBERVALUE3(DbConnection_base, iterate, exlib::string, OptArgs, obj_ptr<Iterator_base>);
};
}

#include "ifs/TransactionOptions.h"
#include "ifs/Statement.h"
#include "ifs/Iterator.h"
#include "DbConnection.inl.h"
