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
class WebSocketOptions;
class WebSocketMessage_base;
class Handler_base;
class WebSocketUpgradeOptions;

class WebSocket_base : public EventEmitter_base {
    DECLARE_CLASS(WebSocket_base);
    EVENT_SUPPORT();

public:
    enum {
        C_CONTINUE = 0,
        C_TEXT = 1,
        C_BINARY = 2,
        C_CLOSE = 8,
        C_PING = 9,
        C_PONG = 10,
        C_CONNECTING = 0,
        C_OPEN = 1,
        C_CLOSING = 2,
        C_CLOSED = 3
    };

public:
    // WebSocket_base
    static result_t _new(exlib::string url, std::vector<exlib::string>& protocols, exlib::string origin, obj_ptr<WebSocket_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string url, WebSocketOptions* opts, obj_ptr<WebSocket_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string url, exlib::string protocol, exlib::string origin, obj_ptr<WebSocket_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_url(exlib::string& retVal) = 0;
    virtual result_t get_protocol(exlib::string& retVal) = 0;
    virtual result_t get_origin(exlib::string& retVal) = 0;
    virtual result_t get_readyState(int32_t& retVal) = 0;
    virtual result_t close(int32_t code, exlib::string reason) = 0;
    virtual result_t send(v8::Local<v8::Value> data) = 0;
    virtual result_t ref(obj_ptr<WebSocket_base>& retVal) = 0;
    virtual result_t unref(obj_ptr<WebSocket_base>& retVal) = 0;
    static result_t upgrade(v8::Local<v8::Function> accept, obj_ptr<Handler_base>& retVal);
    static result_t upgrade(WebSocketUpgradeOptions* opts, v8::Local<v8::Function> accept, obj_ptr<Handler_base>& retVal);

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<WebSocket_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_url(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_protocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_origin(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_readyState(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_send(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onopen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onopen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_ref(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_unref(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_upgrade(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/WebSocketOptions.h"
#include "ifs/WebSocketMessage.h"
#include "ifs/Handler.h"
#include "ifs/WebSocketUpgradeOptions.h"
#include "WebSocket.inl.h"
