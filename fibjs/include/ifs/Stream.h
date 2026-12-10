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
class PipeOptions;
class StreamReader_base;

class Stream_base : public EventEmitter_base {
    DECLARE_CLASS(Stream_base);
    EVENT_SUPPORT();

public:
    using Union_read_ret = std::variant<obj_ptr<Buffer_base>, exlib::string, std::nullptr_t>;

public:
    // Stream_base
    virtual result_t get_fd(int32_t& retVal) = 0;
    virtual result_t get_writable(bool& retVal) = 0;
    virtual result_t get_readable(bool& retVal) = 0;
    virtual result_t get__readableState(v8::Local<v8::Object>& retVal) = 0;
    virtual result_t get__writableState(v8::Local<v8::Object>& retVal) = 0;
    virtual result_t read(int32_t bytes, Union_read_ret& retVal, AsyncHandle ac) = 0;
    virtual result_t readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t readAll(obj_ptr<Buffer_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t setEncoding(exlib::string encoding, obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac) = 0;
    virtual result_t writeBuffer(exlib::string data, AsyncHandle ac) = 0;
    virtual result_t write(Buffer_base* data, bool& retVal, AsyncHandle ac) = 0;
    virtual result_t write(Buffer_base* data, exlib::string encoding, bool& retVal, AsyncHandle ac) = 0;
    virtual result_t write(exlib::string data, exlib::string encoding, bool& retVal, AsyncHandle ac) = 0;
    virtual result_t resume(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t pause(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t pipe(v8::Local<v8::Value> destination, PipeOptions* options, v8::Local<v8::Value>& retVal) = 0;
    virtual result_t unpipe(Stream_base* destination) = 0;
    virtual result_t end(obj_ptr<Stream_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t end(Buffer_base* data, obj_ptr<Stream_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t end(Buffer_base* data, exlib::string encoding, obj_ptr<Stream_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t end(exlib::string data, exlib::string encoding, obj_ptr<Stream_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t flush(AsyncHandle ac) = 0;
    virtual result_t close(AsyncHandle ac) = 0;
    virtual result_t copyTo(Stream_base* stm, int64_t bytes, int64_t& retVal, AsyncHandle ac) = 0;
    virtual result_t getReader(obj_ptr<StreamReader_base>& retVal) = 0;
    virtual result_t ref(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t unref(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t destroy(v8::Local<v8::Value> err, obj_ptr<Stream_base>& retVal, AsyncHandle ac) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<Stream_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_fd(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_writable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_readable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get__readableState(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get__writableState(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_read(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readBuffer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readAll(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeBuffer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_write(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resume(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_pause(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_pipe(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_unpipe(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_end(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_flush(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_copyTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ondata(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_ondata(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getReader(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_ref(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_unref(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_destroy(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE2(Stream_base, read, int32_t, Union_read_ret);
    ASYNC_MEMBERVALUE2(Stream_base, readBuffer, int32_t, obj_ptr<Buffer_base>);
    ASYNC_MEMBERVALUE1(Stream_base, readAll, obj_ptr<Buffer_base>);
    ASYNC_MEMBER1(Stream_base, writeBuffer, Buffer_base*);
    ASYNC_MEMBER1(Stream_base, writeBuffer, exlib::string);
    ASYNC_MEMBERVALUE2(Stream_base, write, Buffer_base*, bool);
    ASYNC_MEMBERVALUE3(Stream_base, write, Buffer_base*, exlib::string, bool);
    ASYNC_MEMBERVALUE3(Stream_base, write, exlib::string, exlib::string, bool);
    ASYNC_MEMBERVALUE1(Stream_base, end, obj_ptr<Stream_base>);
    ASYNC_MEMBERVALUE2(Stream_base, end, Buffer_base*, obj_ptr<Stream_base>);
    ASYNC_MEMBERVALUE3(Stream_base, end, Buffer_base*, exlib::string, obj_ptr<Stream_base>);
    ASYNC_MEMBERVALUE3(Stream_base, end, exlib::string, exlib::string, obj_ptr<Stream_base>);
    ASYNC_MEMBER0(Stream_base, flush);
    ASYNC_MEMBER0(Stream_base, close);
    ASYNC_MEMBERVALUE3(Stream_base, copyTo, Stream_base*, int64_t, int64_t);
    ASYNC_MEMBERVALUE2(Stream_base, destroy, v8::Local<v8::Value>, obj_ptr<Stream_base>);
};
}

#include "ifs/Buffer.h"
#include "ifs/PipeOptions.h"
#include "ifs/StreamReader.h"
#include "Stream.inl.h"
