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
#include <boost/preprocessor.hpp>
#include "ifs/EventEmitter.h"

namespace fibjs {

class EventEmitter_base;
class Stream_base;
class Buffer_base;
class Blob_base;
class PipeOptions;
class Options_Message_sendTo_options;
class Options_Message_readFrom_options;

class Message_base : public EventEmitter_base {
    DECLARE_CLASS(Message_base);
    EVENT_SUPPORT();

public:
    using Union_write_data = std::variant<exlib::string, obj_ptr<Buffer_base>>;

public:
    enum {
        C_TEXT = 1,
        C_BINARY = 2
    };

public:
    // Message_base
    static result_t _new(obj_ptr<Message_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_sent(bool& retVal) = 0;
    virtual result_t get_value(exlib::string& retVal) = 0;
    virtual result_t set_value(exlib::string newVal) = 0;
    virtual result_t get_params(obj_ptr<NArray>& retVal) = 0;
    virtual result_t get_type(int32_t& retVal) = 0;
    virtual result_t set_type(int32_t newVal) = 0;
    virtual result_t get_body(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t set_body(Stream_base* newVal) = 0;
    virtual result_t get_bodyUsed(bool& retVal) = 0;
    virtual result_t read(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t readAll(obj_ptr<Buffer_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t setEncoding(exlib::string encoding, obj_ptr<Message_base>& retVal) = 0;
    virtual result_t write(Union_write_data data, bool& retVal, AsyncHandle ac) = 0;
    virtual result_t text(exlib::string data, AsyncHandle ac) = 0;
    virtual result_t text(exlib::string& retVal, AsyncHandle ac) = 0;
    virtual result_t arrayBuffer(std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac) = 0;
    virtual result_t blob(exlib::string type, obj_ptr<Blob_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t bytes(obj_ptr<Buffer_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t json(v8::Local<v8::Value> data, AsyncHandle ac) = 0;
    virtual result_t json(Variant& retVal, AsyncHandle ac) = 0;
    virtual result_t pack(v8::Local<v8::Value> data, AsyncHandle ac) = 0;
    virtual result_t pack(Variant& retVal, AsyncHandle ac) = 0;
    virtual result_t get_length(int64_t& retVal) = 0;
    virtual result_t end(obj_ptr<Message_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t end(Buffer_base* data, obj_ptr<Message_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t end(Buffer_base* data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t end(exlib::string data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t isEnded(bool& retVal) = 0;
    virtual result_t clear() = 0;
    virtual result_t sendTo(Stream_base* stm, Options_Message_sendTo_options* options, AsyncHandle ac) = 0;
    virtual result_t readFrom(Stream_base* stm, Options_Message_readFrom_options* options, AsyncHandle ac) = 0;
    virtual result_t get_stream(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t get_lastError(exlib::string& retVal) = 0;
    virtual result_t set_lastError(exlib::string newVal) = 0;
    virtual result_t clone(obj_ptr<Message_base>& retVal) = 0;
    virtual result_t resume(obj_ptr<Message_base>& retVal) = 0;
    virtual result_t pause(obj_ptr<Message_base>& retVal) = 0;
    virtual result_t pipe(v8::Local<v8::Value> destination, PipeOptions* options, v8::Local<v8::Value>& retVal) = 0;
    virtual result_t unpipe(Stream_base* destination) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Message_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_sent(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_value(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_value(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_params(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_body(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_body(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_bodyUsed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_read(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readAll(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_write(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_text(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_arrayBuffer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_blob(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_bytes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_json(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_pack(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_length(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_end(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isEnded(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_clear(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_sendTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readFrom(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_stream(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_lastError(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_lastError(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_clone(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resume(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_pause(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_pipe(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_unpipe(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ondata(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_ondata(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE2(Message_base, read, int32_t, obj_ptr<Buffer_base>);
    ASYNC_MEMBERVALUE1(Message_base, readAll, obj_ptr<Buffer_base>);
    ASYNC_MEMBERVALUE2(Message_base, write, Union_write_data, bool);
    ASYNC_MEMBER1V(Message_base, text, exlib::string);
    ASYNC_MEMBERVALUE1PICK(Message_base, text, exlib::string);
    ASYNC_MEMBERVALUE1(Message_base, arrayBuffer, std::shared_ptr<v8::BackingStore>);
    ASYNC_MEMBERVALUE2(Message_base, blob, exlib::string, obj_ptr<Blob_base>);
    ASYNC_MEMBERVALUE1(Message_base, bytes, obj_ptr<Buffer_base>);
    ASYNC_MEMBER1V(Message_base, json, v8::Local<v8::Value>);
    ASYNC_MEMBERVALUE1PICK(Message_base, json, Variant);
    ASYNC_MEMBER1V(Message_base, pack, v8::Local<v8::Value>);
    ASYNC_MEMBERVALUE1PICK(Message_base, pack, Variant);
    ASYNC_MEMBERVALUE1(Message_base, end, obj_ptr<Message_base>);
    ASYNC_MEMBERVALUE2(Message_base, end, Buffer_base*, obj_ptr<Message_base>);
    ASYNC_MEMBERVALUE3(Message_base, end, Buffer_base*, exlib::string, obj_ptr<Message_base>);
    ASYNC_MEMBERVALUE3(Message_base, end, exlib::string, exlib::string, obj_ptr<Message_base>);
    ASYNC_MEMBER2(Message_base, sendTo, Stream_base*, obj_ptr<Options_Message_sendTo_options>);
    ASYNC_MEMBER2(Message_base, readFrom, Stream_base*, obj_ptr<Options_Message_readFrom_options>);
};
}

#include "ifs/Stream.h"
#include "ifs/Buffer.h"
#include "ifs/Blob.h"
#include "ifs/PipeOptions.h"
#include "Message.inl.h"
