/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "ErrorEvent.h"


namespace fibjs {
inline ClassInfo& ErrorEvent_base::class_info()
{
    static ClassData::ClassProperty s_property[] = {
        { "message", s_get_message, block_set, false },
        { "filename", s_get_filename, block_set, false },
        { "lineno", s_get_lineno, block_set, false },
        { "colno", s_get_colno, block_set, false },
        { "error", s_get_error, block_set, false }
    };

    static ClassData s_cd = {
        "ErrorEvent", false, s__new, NULL,
        0, NULL, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &DOMEvent_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void ErrorEvent_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void ErrorEvent_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ErrorEvent_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(2, 1, "type");

    ARG_NAMED(exlib::string, 0, "type");
    OPT_ARG_NAMED(obj_ptr<ErrorEventInit>, 1, new ErrorEventInit(), "eventInitDict");

    hr = _new(v0, (ErrorEventInit*)v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t ErrorEvent_base::load(v8::Local<v8::Value> v, obj_ptr<ErrorEvent_base>& retVal)
{
    obj_ptr<ErrorEvent_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(2, 1, "type");

    ARG_NAMED(exlib::string, 0, "type");
    OPT_ARG_NAMED(obj_ptr<ErrorEventInit>, 1, new ErrorEventInit(), "eventInitDict");

    hr = _new(v0, (ErrorEventInit*)v1, vr, args.This());

    LOAD_RETURN();
}

inline void ErrorEvent_base::s_get_message(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(ErrorEvent_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_message(vr);

    METHOD_RETURN();
}

inline void ErrorEvent_base::s_get_filename(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(ErrorEvent_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_filename(vr);

    METHOD_RETURN();
}

inline void ErrorEvent_base::s_get_lineno(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(ErrorEvent_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_lineno(vr);

    METHOD_RETURN();
}

inline void ErrorEvent_base::s_get_colno(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(ErrorEvent_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_colno(vr);

    METHOD_RETURN();
}

inline void ErrorEvent_base::s_get_error(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(ErrorEvent_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_error(vr);

    METHOD_RETURN();
}

}
