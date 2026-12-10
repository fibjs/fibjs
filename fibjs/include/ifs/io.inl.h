/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "io.h"


namespace fibjs {
inline ClassInfo& io_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "copyStream", s_static_copyStream, true, ClassData::ASYNC_ASYNC },
        { "bridge", s_static_bridge, true, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "MemoryStream", MemoryStream_base::class_info },
        { "BufferedStream", BufferedStream_base::class_info },
        { "RangeStream", RangeStream_base::class_info }
    };

    static ClassData s_cd = {
        "io", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void io_base::s_static_copyStream(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    ASYNC_METHOD_ENTER("io.copyStream");

    METHOD_OVER_NAMED(3, 2, "to");

    ARG_NAMED(obj_ptr<Stream_base>, 0, "from");
    ARG_NAMED(obj_ptr<Stream_base>, 1, "to");
    OPT_ARG_NAMED(int64_t, 2, -1, "bytes");

    if (!cb.IsEmpty())
        hr = acb_copyStream(v0.get(), v1.get(), v2, cb, args);
    else
        hr = ac_copyStream(v0.get(), v1.get(), v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void io_base::s_static_bridge(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_ENTER("io.bridge");

    METHOD_OVER_NAMED(2, 2, "stm2");

    ARG_NAMED(obj_ptr<Stream_base>, 0, "stm1");
    ARG_NAMED(obj_ptr<Stream_base>, 1, "stm2");

    if (!cb.IsEmpty())
        hr = acb_bridge(v0.get(), v1.get(), cb, args);
    else
        hr = ac_bridge(v0.get(), v1.get());

    ASYNC_METHOD_VOID();
}

}
