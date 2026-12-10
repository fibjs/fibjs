/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "DeflateRaw.h"


namespace fibjs {
inline ClassInfo& DeflateRaw_base::class_info()
{
    static ClassData s_cd = {
        "DeflateRaw", false, s__new, NULL,
        0, NULL, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &ZlibCodec_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void DeflateRaw_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void DeflateRaw_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<DeflateRaw_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<ZlibOptions>, 0, new ZlibOptions(), "opts");

    hr = _new((ZlibOptions*)v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t DeflateRaw_base::load(v8::Local<v8::Value> v, obj_ptr<DeflateRaw_base>& retVal)
{
    obj_ptr<DeflateRaw_base> vr;

    LOAD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<ZlibOptions>, 0, new ZlibOptions(), "opts");

    hr = _new((ZlibOptions*)v0, vr, args.This());

    LOAD_RETURN();
}

}
