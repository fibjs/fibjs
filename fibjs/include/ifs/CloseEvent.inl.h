/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "CloseEvent.h"


namespace fibjs {
inline ClassInfo& CloseEvent_base::class_info()
{
    static ClassData::ClassProperty s_property[] = {
        { "code", s_get_code, block_set, false },
        { "reason", s_get_reason, block_set, false },
        { "wasClean", s_get_wasClean, block_set, false }
    };

    static ClassData s_cd = {
        "CloseEvent", false, s__new, NULL,
        0, NULL, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &DOMEvent_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void CloseEvent_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void CloseEvent_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<CloseEvent_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(2, 1, "type");

    ARG_NAMED(exlib::string, 0, "type");
    OPT_ARG_NAMED(obj_ptr<CloseEventInit>, 1, new CloseEventInit(), "eventInitDict");

    hr = _new(v0, (CloseEventInit*)v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t CloseEvent_base::load(v8::Local<v8::Value> v, obj_ptr<CloseEvent_base>& retVal)
{
    obj_ptr<CloseEvent_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(2, 1, "type");

    ARG_NAMED(exlib::string, 0, "type");
    OPT_ARG_NAMED(obj_ptr<CloseEventInit>, 1, new CloseEventInit(), "eventInitDict");

    hr = _new(v0, (CloseEventInit*)v1, vr, args.This());

    LOAD_RETURN();
}

inline void CloseEvent_base::s_get_code(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(CloseEvent_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_code(vr);

    METHOD_RETURN();
}

inline void CloseEvent_base::s_get_reason(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(CloseEvent_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_reason(vr);

    METHOD_RETURN();
}

inline void CloseEvent_base::s_get_wasClean(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(CloseEvent_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_wasClean(vr);

    METHOD_RETURN();
}

}
