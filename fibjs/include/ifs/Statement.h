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

class Iterator_base;

class Statement_base : public object_base {
    DECLARE_CLASS(Statement_base);

public:
    class RunType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("changes"), GetReturnValue(isolate, changes)).Check();
            retVal->Set(context, isolate->NewStringLiteral("lastInsertRowid"), GetReturnValue(isolate, lastInsertRowid)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, changes));
            args.push_back(GetReturnValue(isolate, lastInsertRowid));
        }

    public:
        UInt64 changes;
        Int64 lastInsertRowid;
    };
    class ColumnsType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("name"), GetReturnValue(isolate, name)).Check();
            retVal->Set(context, isolate->NewStringLiteral("type"), GetReturnValue(isolate, type)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, name));
            args.push_back(GetReturnValue(isolate, type));
        }

    public:
        exlib::string name;
        exlib::string type;
    };

public:
    // Statement_base
    virtual result_t get(OptArgs args, obj_ptr<NObject>& retVal, AsyncHandle ac) = 0;
    virtual result_t rawGet(OptArgs args, obj_ptr<NArray>& retVal, AsyncHandle ac) = 0;
    virtual result_t all(OptArgs args, std::vector<obj_ptr<NObject>>& retVal, AsyncHandle ac) = 0;
    virtual result_t rawAll(OptArgs args, obj_ptr<NArray>& retVal, AsyncHandle ac) = 0;
    virtual result_t run(OptArgs args, obj_ptr<RunType>& retVal, AsyncHandle ac) = 0;
    virtual result_t iterate(OptArgs args, obj_ptr<Iterator_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t rawIterate(OptArgs args, obj_ptr<Iterator_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t columns(std::vector<obj_ptr<ColumnsType>>& retVal, AsyncHandle ac) = 0;
    virtual result_t get_sourceSQL(exlib::string& retVal) = 0;
    virtual result_t close(AsyncHandle ac) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<Statement_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_rawGet(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_all(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_rawAll(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_run(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_iterate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_rawIterate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_columns(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_sourceSQL(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE2(Statement_base, get, OptArgs, obj_ptr<NObject>);
    ASYNC_MEMBERVALUE2(Statement_base, rawGet, OptArgs, obj_ptr<NArray>);
    ASYNC_MEMBERVALUE2(Statement_base, all, OptArgs, std::vector<obj_ptr<NObject>>);
    ASYNC_MEMBERVALUE2(Statement_base, rawAll, OptArgs, obj_ptr<NArray>);
    ASYNC_MEMBERVALUE2(Statement_base, run, OptArgs, obj_ptr<RunType>);
    ASYNC_MEMBERVALUE2(Statement_base, iterate, OptArgs, obj_ptr<Iterator_base>);
    ASYNC_MEMBERVALUE2(Statement_base, rawIterate, OptArgs, obj_ptr<Iterator_base>);
    ASYNC_MEMBERVALUE1(Statement_base, columns, std::vector<obj_ptr<ColumnsType>>);
    ASYNC_MEMBER0(Statement_base, close);
};
}

#include "ifs/Iterator.h"
#include "Statement.inl.h"
