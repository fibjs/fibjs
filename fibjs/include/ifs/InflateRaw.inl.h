/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "InflateRaw.h"


namespace fibjs {
inline ClassInfo& InflateRaw_base::class_info()
{
    static ClassData s_cd = {
        "InflateRaw", false, s__new, NULL,
        0, NULL, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &ZlibCodec_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void InflateRaw_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void InflateRaw_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<InflateRaw_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<ZlibOptions>, 0, new ZlibOptions(), "opts");

    hr = _new((ZlibOptions*)v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t InflateRaw_base::load(v8::Local<v8::Value> v, obj_ptr<InflateRaw_base>& retVal)
{
    obj_ptr<InflateRaw_base> vr;

    LOAD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<ZlibOptions>, 0, new ZlibOptions(), "opts");

    hr = _new((ZlibOptions*)v0, vr, args.This());

    LOAD_RETURN();
}

}
