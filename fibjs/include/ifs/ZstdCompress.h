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
class ZstdOptions;

class ZstdCompress_base : public ZlibCodec_base {
    DECLARE_CLASS(ZstdCompress_base);

public:
    // ZstdCompress_base
    static result_t _new(ZstdOptions* opts, obj_ptr<ZstdCompress_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<ZstdCompress_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/ZstdOptions.h"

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
