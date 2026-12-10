/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Iterator.h"


namespace fibjs {
inline ClassInfo& Iterator_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "@iterator", s_symbol_iterator, false, ClassData::ASYNC_SYNC },
        { "@asyncIterator", s_symbol_asyncIterator, false, ClassData::ASYNC_SYNC },
        { "next", s_next, false, ClassData::ASYNC_ASYNC },
        { "return", s__return, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "Iterator", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Iterator_base::s_symbol_iterator(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    METHOD_INSTANCE(Iterator_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->symbol_iterator(vr);

    METHOD_RETURN();
}

inline void Iterator_base::s_symbol_asyncIterator(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Iterator_base> vr;

    METHOD_INSTANCE(Iterator_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->symbol_asyncIterator(vr);

    METHOD_RETURN();
}

inline void Iterator_base::s_next(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<NextType> vr;

    ASYNC_METHOD_INSTANCE(Iterator_base);
    ASYNC_METHOD_ENTER("Iterator.next");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_next(cb, args);
    else
        hr = pInst->ac_next(vr);

    ASYNC_METHOD_RETURN();
}

inline void Iterator_base::s__return(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ReturnType> vr;

    METHOD_INSTANCE(Iterator_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(v8::Local<v8::Value>, 0, v8::Undefined(isolate->m_isolate), "value");

    hr = pInst->_return(v0, vr);

    METHOD_RETURN();
}

}
