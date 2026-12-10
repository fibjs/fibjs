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

namespace fibjs {

class MemoryStream_base;
class BufferedStream_base;
class RangeStream_base;
class Stream_base;

class io_base : public object_base {
    DECLARE_CLASS(io_base);

public:
    // io_base
    static result_t copyStream(Stream_base* from, Stream_base* to, int64_t bytes, int64_t& retVal, AsyncHandle ac);
    static result_t bridge(Stream_base* stm1, Stream_base* stm2, AsyncHandle ac);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<io_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_copyStream(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_bridge(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE4(io_base, copyStream, Stream_base*, Stream_base*, int64_t, int64_t);
    ASYNC_STATIC2(io_base, bridge, Stream_base*, Stream_base*);
};
}

#include "ifs/MemoryStream.h"
#include "ifs/BufferedStream.h"
#include "ifs/RangeStream.h"
#include "ifs/Stream.h"
#include "io.inl.h"
