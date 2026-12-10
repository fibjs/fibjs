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
#include "ifs/EventEmitter.h"

namespace fibjs {

class EventEmitter_base;
class Buffer_base;

class ZlibCodec_base : public EventEmitter_base {
    DECLARE_CLASS(ZlibCodec_base);
    EVENT_SUPPORT();

public:
    using Union__processChunk_chunk = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // ZlibCodec_base
    virtual result_t _processChunk(Union__processChunk_chunk chunk, int32_t flushFlag, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t close() = 0;
    virtual result_t reset() = 0;
    virtual result_t get__handle(v8::Local<v8::Value>& retVal) = 0;
    virtual result_t set__handle(v8::Local<v8::Value> newVal) = 0;
    virtual result_t params(int32_t level, int32_t strategy) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<ZlibCodec_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s__processChunk(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_reset(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get__handle(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set__handle(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_params(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "ZlibCodec.inl.h"
