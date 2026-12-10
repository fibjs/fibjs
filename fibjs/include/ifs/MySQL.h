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

class MySQL_base : public DbConnection_base {
    DECLARE_CLASS(MySQL_base);

public:
    // MySQL_base
    virtual result_t get_rxBufferSize(int32_t& retVal) = 0;
    virtual result_t set_rxBufferSize(int32_t newVal) = 0;
    virtual result_t get_txBufferSize(int32_t& retVal) = 0;
    virtual result_t set_txBufferSize(int32_t newVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<MySQL_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_rxBufferSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_rxBufferSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_txBufferSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_txBufferSize(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "MySQL.inl.h"
