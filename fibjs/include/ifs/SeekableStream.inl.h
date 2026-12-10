/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "SeekableStream.h"


namespace fibjs {
inline ClassInfo& SeekableStream_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "seek", s_seek, false, ClassData::ASYNC_SYNC },
        { "tell", s_tell, false, ClassData::ASYNC_SYNC },
        { "rewind", s_rewind, false, ClassData::ASYNC_SYNC },
        { "size", s_size, false, ClassData::ASYNC_SYNC },
        { "truncate", s_truncate, false, ClassData::ASYNC_ASYNC },
        { "eof", s_eof, false, ClassData::ASYNC_SYNC },
        { "stat", s_stat, false, ClassData::ASYNC_ASYNC }
    };

    static ClassData s_cd = {
        "SeekableStream", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &Stream_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void SeekableStream_base::s_seek(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(SeekableStream_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "offset");

    ARG_NAMED(int64_t, 0, "offset");
    OPT_ARG_NAMED(int32_t, 1, 0, "whence");

    hr = pInst->seek(v0, v1);

    METHOD_VOID();
}

inline void SeekableStream_base::s_tell(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_INSTANCE(SeekableStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->tell(vr);

    METHOD_RETURN();
}

inline void SeekableStream_base::s_rewind(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(SeekableStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->rewind();

    METHOD_VOID();
}

inline void SeekableStream_base::s_size(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_INSTANCE(SeekableStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->size(vr);

    METHOD_RETURN();
}

inline void SeekableStream_base::s_truncate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(SeekableStream_base);
    ASYNC_METHOD_ENTER("SeekableStream.truncate");

    METHOD_OVER_NAMED(1, 1, "bytes");

    ARG_NAMED(int64_t, 0, "bytes");

    if (!cb.IsEmpty())
        hr = pInst->acb_truncate(v0, cb, args);
    else
        hr = pInst->ac_truncate(v0);

    ASYNC_METHOD_VOID();
}

inline void SeekableStream_base::s_eof(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(SeekableStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->eof(vr);

    METHOD_RETURN();
}

inline void SeekableStream_base::s_stat(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stat_base> vr;

    ASYNC_METHOD_INSTANCE(SeekableStream_base);
    ASYNC_METHOD_ENTER("SeekableStream.stat");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_stat(cb, args);
    else
        hr = pInst->ac_stat(vr);

    ASYNC_METHOD_RETURN();
}

}
