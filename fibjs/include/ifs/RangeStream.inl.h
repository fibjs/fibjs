/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "RangeStream.h"


namespace fibjs {
inline ClassInfo& RangeStream_base::class_info()
{
    static ClassData::ClassProperty s_property[] = {
        { "rangeBegin", s_get_rangeBegin, block_set, false },
        { "rangeEnd", s_get_rangeEnd, block_set, false }
    };

    static ClassData s_cd = {
        "RangeStream", false, s__new, NULL,
        0, NULL, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &SeekableStream_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void RangeStream_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void RangeStream_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<RangeStream_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(2, 2, "range");

    ARG_NAMED(obj_ptr<SeekableStream_base>, 0, "stm");
    ARG_NAMED(exlib::string, 1, "range");

    hr = _new(v0.get(), v1, vr, args.This());

    METHOD_OVER_NAMED(3, 3, "end");

    ARG_NAMED(obj_ptr<SeekableStream_base>, 0, "stm");
    ARG_NAMED(int64_t, 1, "begin");
    ARG_NAMED(int64_t, 2, "end");

    hr = _new(v0.get(), v1, v2, vr, args.This());

    METHOD_OVER_NAMED(2, 2, "end");

    ARG_NAMED(obj_ptr<Stream_base>, 0, "stm");
    ARG_NAMED(int64_t, 1, "end");

    hr = _new(v0.get(), v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t RangeStream_base::load(v8::Local<v8::Value> v, obj_ptr<RangeStream_base>& retVal)
{
    return result_t::type_mismatch();
}

inline void RangeStream_base::s_get_rangeBegin(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_INSTANCE(RangeStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_rangeBegin(vr);

    METHOD_RETURN();
}

inline void RangeStream_base::s_get_rangeEnd(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_INSTANCE(RangeStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_rangeEnd(vr);

    METHOD_RETURN();
}

}
