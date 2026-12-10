/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "TTYOutputStream.h"


namespace fibjs {
inline ClassInfo& TTYOutputStream_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "clearLine", s_clearLine, false, ClassData::ASYNC_SYNC },
        { "clearScreenDown", s_clearScreenDown, false, ClassData::ASYNC_SYNC },
        { "cursorTo", s_cursorTo, false, ClassData::ASYNC_ASYNC },
        { "moveCursor", s_moveCursor, false, ClassData::ASYNC_ASYNC },
        { "getWindowSize", s_getWindowSize, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "isTTY", s_get_isTTY, block_set, false },
        { "columns", s_get_columns, block_set, false },
        { "rows", s_get_rows, block_set, false },
        { "onresize", s_get_onresize, s_set_onresize, false }
    };

    static ClassData s_cd = {
        "TTYOutputStream", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &Stream_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void TTYOutputStream_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void TTYOutputStream_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<TTYOutputStream_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(2, 1, "fd");

    ARG(Union_TTYOutputStream_fd, 0);
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "opts");

    hr = _new(v0, v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t TTYOutputStream_base::load(v8::Local<v8::Value> v, obj_ptr<TTYOutputStream_base>& retVal)
{
    obj_ptr<TTYOutputStream_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(2, 1, "fd");

    ARG(Union_TTYOutputStream_fd, 0);
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "opts");

    hr = _new(v0, v1, vr, args.This());

    LOAD_RETURN();
}

inline void TTYOutputStream_base::s_get_isTTY(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(TTYOutputStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_isTTY(vr);

    METHOD_RETURN();
}

inline void TTYOutputStream_base::s_get_columns(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(TTYOutputStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_columns(vr);

    METHOD_RETURN();
}

inline void TTYOutputStream_base::s_get_rows(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(TTYOutputStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_rows(vr);

    METHOD_RETURN();
}

inline void TTYOutputStream_base::s_clearLine(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(TTYOutputStream_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "dir");

    hr = pInst->clearLine(v0);

    METHOD_VOID();
}

inline void TTYOutputStream_base::s_clearScreenDown(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(TTYOutputStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->clearScreenDown();

    METHOD_VOID();
}

inline void TTYOutputStream_base::s_cursorTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(TTYOutputStream_base);
    ASYNC_METHOD_ENTER("TTYOutputStream.cursorTo");

    METHOD_OVER_NAMED(2, 1, "x");

    ARG_NAMED(int32_t, 0, "x");
    OPT_ARG_NAMED(int32_t, 1, -1, "y");

    if (!cb.IsEmpty())
        hr = pInst->acb_cursorTo(v0, v1, cb, args);
    else
        hr = pInst->ac_cursorTo(v0, v1);

    ASYNC_METHOD_VOID();
}

inline void TTYOutputStream_base::s_moveCursor(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(TTYOutputStream_base);
    ASYNC_METHOD_ENTER("TTYOutputStream.moveCursor");

    METHOD_OVER_NAMED(2, 2, "dy");

    ARG_NAMED(int32_t, 0, "dx");
    ARG_NAMED(int32_t, 1, "dy");

    if (!cb.IsEmpty())
        hr = pInst->acb_moveCursor(v0, v1, cb, args);
    else
        hr = pInst->ac_moveCursor(v0, v1);

    ASYNC_METHOD_VOID();
}

inline void TTYOutputStream_base::s_getWindowSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<double> vr;

    METHOD_INSTANCE(TTYOutputStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getWindowSize(vr);

    METHOD_RETURN();
}

inline void TTYOutputStream_base::s_get_onresize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(TTYOutputStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("resize", vr);

    METHOD_RETURN();
}

inline void TTYOutputStream_base::s_set_onresize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(TTYOutputStream_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onresize");

    hr = pInst->setListener("resize", v0);

    METHOD_VOID();
}

}
