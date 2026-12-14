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
#include "ifs/Message.h"

namespace fibjs {

class Message_base;
class WebSocket_base;
class Buffer_base;

class WebSocketMessage_base : public Message_base {
    DECLARE_CLASS(WebSocketMessage_base);

public:
    using Union_get_data_ret = std::variant<exlib::string, obj_ptr<Buffer_base>, std::nullptr_t>;

public:
    // WebSocketMessage_base
    static result_t _new(int32_t type, bool masked, bool compress, int32_t maxSize, obj_ptr<WebSocketMessage_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_masked(bool& retVal) = 0;
    virtual result_t set_masked(bool newVal) = 0;
    virtual result_t get_compress(bool& retVal) = 0;
    virtual result_t set_compress(bool newVal) = 0;
    virtual result_t get_maxSize(int32_t& retVal) = 0;
    virtual result_t set_maxSize(int32_t newVal) = 0;
    virtual result_t get_type(int32_t& retVal) = 0;
    virtual result_t set_type(int32_t newVal) = 0;
    virtual result_t get_data(Union_get_data_ret& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<WebSocketMessage_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_masked(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_masked(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_compress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_compress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_data(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/WebSocket.h"
#include "ifs/Buffer.h"
#include "WebSocketMessage.inl.h"
