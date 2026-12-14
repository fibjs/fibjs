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
class KeyObject_base;
class PipeOptions;

class Digest_base : public EventEmitter_base {
    DECLARE_CLASS(Digest_base);
    EVENT_SUPPORT();

public:
    using Union_Digest_key = std::variant<obj_ptr<Buffer_base>, exlib::string, obj_ptr<KeyObject_base>>;
    using Union_update_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_digest_ret = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_write_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_end_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_read_ret = std::variant<obj_ptr<Buffer_base>, exlib::string, std::nullptr_t>;

public:
    // Digest_base
    static result_t _new(exlib::string algorithm, obj_ptr<Digest_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string algorithm, Union_Digest_key key, obj_ptr<Digest_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t update(Union_update_data data, exlib::string codec, obj_ptr<Digest_base>& retVal) = 0;
    virtual result_t digest(exlib::string codec, Union_digest_ret& retVal) = 0;
    virtual result_t get_size(int32_t& retVal) = 0;
    virtual result_t write(Union_write_data data, exlib::string encoding, bool& retVal) = 0;
    virtual result_t end(obj_ptr<Digest_base>& retVal) = 0;
    virtual result_t end(Union_end_data data, exlib::string encoding, obj_ptr<Digest_base>& retVal) = 0;
    virtual result_t read(int32_t size, Union_read_ret& retVal) = 0;
    virtual result_t setEncoding(exlib::string encoding, obj_ptr<Digest_base>& retVal) = 0;
    virtual result_t pipe(v8::Local<v8::Value> destination, PipeOptions* options, v8::Local<v8::Value>& retVal) = 0;
    virtual result_t get_writable(bool& retVal) = 0;
    virtual result_t get_readable(bool& retVal) = 0;
    virtual result_t get__readableState(v8::Local<v8::Object>& retVal) = 0;
    virtual result_t get__writableState(v8::Local<v8::Object>& retVal) = 0;
    virtual result_t destroy(v8::Local<v8::Value> err, obj_ptr<Digest_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Digest_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_update(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_digest(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_size(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_write(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_end(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_read(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_pipe(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_writable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_readable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get__readableState(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get__writableState(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_destroy(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "ifs/KeyObject.h"
#include "ifs/PipeOptions.h"
#include "Digest.inl.h"
