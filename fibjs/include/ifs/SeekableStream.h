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
#include "ifs/Stream.h"

namespace fibjs {

class Stream_base;
class Stat_base;

class SeekableStream_base : public Stream_base {
    DECLARE_CLASS(SeekableStream_base);

public:
    // SeekableStream_base
    virtual result_t seek(int64_t offset, int32_t whence) = 0;
    virtual result_t tell(int64_t& retVal) = 0;
    virtual result_t rewind() = 0;
    virtual result_t size(int64_t& retVal) = 0;
    virtual result_t truncate(int64_t bytes, AsyncHandle ac) = 0;
    virtual result_t eof(bool& retVal) = 0;
    virtual result_t stat(obj_ptr<Stat_base>& retVal, AsyncHandle ac) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<SeekableStream_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_seek(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_tell(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_rewind(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_size(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_truncate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_eof(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_stat(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBER1(SeekableStream_base, truncate, int64_t);
    ASYNC_MEMBERVALUE1(SeekableStream_base, stat, obj_ptr<Stat_base>);
};
}

#include "ifs/Stat.h"
#include "SeekableStream.inl.h"
