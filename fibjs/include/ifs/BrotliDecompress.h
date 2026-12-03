/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

/**
 @author Leo Hoo <lion@9465.net>
 */

#include "../object.h"
#include "ifs/ZlibCodec.h"

namespace fibjs {

class ZlibCodec_base;
class BrotliOptions;

class BrotliDecompress_base : public ZlibCodec_base {
    DECLARE_CLASS(BrotliDecompress_base);

public:
    // BrotliDecompress_base
    static result_t _new(BrotliOptions* opts, obj_ptr<BrotliDecompress_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<BrotliDecompress_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/BrotliOptions.h"

namespace fibjs {
inline ClassInfo& BrotliDecompress_base::class_info()
{
    static ClassData s_cd = {
        "BrotliDecompress", false, s__new, NULL,
        0, NULL, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &ZlibCodec_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void BrotliDecompress_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void BrotliDecompress_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<BrotliDecompress_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<BrotliOptions>, 0, new BrotliOptions(), "opts");

    hr = _new((BrotliOptions*)v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t BrotliDecompress_base::load(v8::Local<v8::Value> v, obj_ptr<BrotliDecompress_base>& retVal)
{
    obj_ptr<BrotliDecompress_base> vr;

    LOAD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<BrotliOptions>, 0, new BrotliOptions(), "opts");

    hr = _new((BrotliOptions*)v0, vr, args.This());

    LOAD_RETURN();
}
}
