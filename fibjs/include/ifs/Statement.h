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

namespace fibjs {
inline ClassInfo& Statement_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "get", s_get, false, ClassData::ASYNC_ASYNC },
        { "rawGet", s_rawGet, false, ClassData::ASYNC_ASYNC },
        { "all", s_all, false, ClassData::ASYNC_ASYNC },
        { "rawAll", s_rawAll, false, ClassData::ASYNC_ASYNC },
        { "run", s_run, false, ClassData::ASYNC_ASYNC },
        { "iterate", s_iterate, false, ClassData::ASYNC_ASYNC },
        { "rawIterate", s_rawIterate, false, ClassData::ASYNC_ASYNC },
        { "columns", s_columns, false, ClassData::ASYNC_ASYNC },
        { "close", s_close, false, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "sourceSQL", s_get_sourceSQL, block_set, false }
    };

    static ClassData s_cd = {
        "Statement", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Statement_base::s_get(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<NObject> vr;

    ASYNC_METHOD_INSTANCE(Statement_base);
    ASYNC_METHOD_ENTER("Statement.get");

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    if (!cb.IsEmpty())
        hr = pInst->acb_get(v0, cb, args);
    else
        hr = pInst->ac_get(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Statement_base::s_rawGet(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<NArray> vr;

    ASYNC_METHOD_INSTANCE(Statement_base);
    ASYNC_METHOD_ENTER("Statement.rawGet");

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    if (!cb.IsEmpty())
        hr = pInst->acb_rawGet(v0, cb, args);
    else
        hr = pInst->ac_rawGet(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Statement_base::s_all(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<NObject>> vr;

    ASYNC_METHOD_INSTANCE(Statement_base);
    ASYNC_METHOD_ENTER("Statement.all");

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    if (!cb.IsEmpty())
        hr = pInst->acb_all(v0, cb, args);
    else
        hr = pInst->ac_all(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Statement_base::s_rawAll(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<NArray> vr;

    ASYNC_METHOD_INSTANCE(Statement_base);
    ASYNC_METHOD_ENTER("Statement.rawAll");

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    if (!cb.IsEmpty())
        hr = pInst->acb_rawAll(v0, cb, args);
    else
        hr = pInst->ac_rawAll(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Statement_base::s_run(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<RunType> vr;

    ASYNC_METHOD_INSTANCE(Statement_base);
    ASYNC_METHOD_ENTER("Statement.run");

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    if (!cb.IsEmpty())
        hr = pInst->acb_run(v0, cb, args);
    else
        hr = pInst->ac_run(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Statement_base::s_iterate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    ASYNC_METHOD_INSTANCE(Statement_base);
    ASYNC_METHOD_ENTER("Statement.iterate");

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    if (!cb.IsEmpty())
        hr = pInst->acb_iterate(v0, cb, args);
    else
        hr = pInst->ac_iterate(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Statement_base::s_rawIterate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    ASYNC_METHOD_INSTANCE(Statement_base);
    ASYNC_METHOD_ENTER("Statement.rawIterate");

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    if (!cb.IsEmpty())
        hr = pInst->acb_rawIterate(v0, cb, args);
    else
        hr = pInst->ac_rawIterate(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Statement_base::s_columns(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<ColumnsType>> vr;

    ASYNC_METHOD_INSTANCE(Statement_base);
    ASYNC_METHOD_ENTER("Statement.columns");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_columns(cb, args);
    else
        hr = pInst->ac_columns(vr);

    ASYNC_METHOD_RETURN();
}

inline void Statement_base::s_get_sourceSQL(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(Statement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_sourceSQL(vr);

    METHOD_RETURN();
}

inline void Statement_base::s_close(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Statement_base);
    ASYNC_METHOD_ENTER("Statement.close");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_close(cb, args);
    else
        hr = pInst->ac_close();

    ASYNC_METHOD_VOID();
}
}
