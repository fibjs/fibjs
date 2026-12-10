/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "ZstdCompress.h"


namespace fibjs {
inline ClassInfo& ZstdCompress_base::class_info()
{
    static ClassData s_cd = {
        "ZstdCompress", false, s__new, NULL,
        0, NULL, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &ZlibCodec_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void ZstdCompress_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void ZstdCompress_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ZstdCompress_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<ZstdOptions>, 0, new ZstdOptions(), "opts");

    hr = _new((ZstdOptions*)v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t ZstdCompress_base::load(v8::Local<v8::Value> v, obj_ptr<ZstdCompress_base>& retVal)
{
    obj_ptr<ZstdCompress_base> vr;

    LOAD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<ZstdOptions>, 0, new ZstdOptions(), "opts");

    hr = _new((ZstdOptions*)v0, vr, args.This());

    LOAD_RETURN();
}

}
