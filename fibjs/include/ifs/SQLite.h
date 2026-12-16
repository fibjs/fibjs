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
#include "ifs/DbConnection.h"

namespace fibjs {

class DbConnection_base;

class SQLite_base : public DbConnection_base {
    DECLARE_CLASS(SQLite_base);

public:
    // SQLite_base
    virtual result_t get_fileName(exlib::string& retVal) = 0;
    virtual result_t get_timeout(int32_t& retVal) = 0;
    virtual result_t set_timeout(int32_t newVal) = 0;
    virtual result_t backup(exlib::string fileName, AsyncHandle ac) = 0;
    virtual result_t setKey(exlib::string key, AsyncHandle ac) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<SQLite_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_fileName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_backup(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setKey(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBER1(SQLite_base, backup, exlib::string);
    ASYNC_MEMBER1(SQLite_base, setKey, exlib::string);
};
}
#include "SQLite.inl.h"
