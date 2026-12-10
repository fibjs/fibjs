/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Statement.h"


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
