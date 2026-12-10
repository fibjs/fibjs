/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "RTCSessionDescription.h"


namespace fibjs {
inline ClassInfo& RTCSessionDescription_base::class_info()
{
    static ClassData::ClassProperty s_property[] = {
        { "type", s_get_type, block_set, false },
        { "sdp", s_get_sdp, block_set, false }
    };

    static ClassData s_cd = {
        "RTCSessionDescription", false, s__new, NULL,
        0, NULL, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void RTCSessionDescription_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void RTCSessionDescription_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<RTCSessionDescription_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(1, 1, "description");

    ARG_NAMED(obj_ptr<RTCSessionDescriptionInit>, 0, "description");

    hr = _new((RTCSessionDescriptionInit*)v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t RTCSessionDescription_base::load(v8::Local<v8::Value> v, obj_ptr<RTCSessionDescription_base>& retVal)
{
    obj_ptr<RTCSessionDescription_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "description");

    ARG_NAMED(obj_ptr<RTCSessionDescriptionInit>, 0, "description");

    hr = _new((RTCSessionDescriptionInit*)v0, vr, args.This());

    LOAD_RETURN();
}

inline void RTCSessionDescription_base::s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(RTCSessionDescription_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_type(vr);

    METHOD_RETURN();
}

inline void RTCSessionDescription_base::s_get_sdp(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(RTCSessionDescription_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_sdp(vr);

    METHOD_RETURN();
}

}
