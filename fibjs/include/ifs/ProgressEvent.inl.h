/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "ProgressEvent.h"


namespace fibjs {
inline ClassInfo& ProgressEvent_base::class_info()
{
    static ClassData::ClassProperty s_property[] = {
        { "lengthComputable", s_get_lengthComputable, block_set, false },
        { "loaded", s_get_loaded, block_set, false },
        { "total", s_get_total, block_set, false }
    };

    static ClassData s_cd = {
        "ProgressEvent", false, s__new, NULL,
        0, NULL, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &DOMEvent_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void ProgressEvent_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void ProgressEvent_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ProgressEvent_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(2, 1, "type");

    ARG_NAMED(exlib::string, 0, "type");
    OPT_ARG_NAMED(obj_ptr<ProgressEventInit>, 1, new ProgressEventInit(), "eventInitDict");

    hr = _new(v0, (ProgressEventInit*)v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t ProgressEvent_base::load(v8::Local<v8::Value> v, obj_ptr<ProgressEvent_base>& retVal)
{
    obj_ptr<ProgressEvent_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(2, 1, "type");

    ARG_NAMED(exlib::string, 0, "type");
    OPT_ARG_NAMED(obj_ptr<ProgressEventInit>, 1, new ProgressEventInit(), "eventInitDict");

    hr = _new(v0, (ProgressEventInit*)v1, vr, args.This());

    LOAD_RETURN();
}

inline void ProgressEvent_base::s_get_lengthComputable(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(ProgressEvent_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_lengthComputable(vr);

    METHOD_RETURN();
}

inline void ProgressEvent_base::s_get_loaded(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_INSTANCE(ProgressEvent_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_loaded(vr);

    METHOD_RETURN();
}

inline void ProgressEvent_base::s_get_total(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_INSTANCE(ProgressEvent_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_total(vr);

    METHOD_RETURN();
}

}
