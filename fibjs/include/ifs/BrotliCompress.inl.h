/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "BrotliCompress.h"


namespace fibjs {
inline ClassInfo& BrotliCompress_base::class_info()
{
    static ClassData s_cd = {
        "BrotliCompress", false, s__new, NULL,
        0, NULL, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &ZlibCodec_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void BrotliCompress_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void BrotliCompress_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<BrotliCompress_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<BrotliOptions>, 0, new BrotliOptions(), "opts");

    hr = _new((BrotliOptions*)v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t BrotliCompress_base::load(v8::Local<v8::Value> v, obj_ptr<BrotliCompress_base>& retVal)
{
    obj_ptr<BrotliCompress_base> vr;

    LOAD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<BrotliOptions>, 0, new BrotliOptions(), "opts");

    hr = _new((BrotliOptions*)v0, vr, args.This());

    LOAD_RETURN();
}

}
