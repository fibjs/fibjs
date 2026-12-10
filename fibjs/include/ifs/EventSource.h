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
class HttpRequestOptions;
class HttpResponse_base;
class Options_EventSource_send_options;

class EventSource_base : public EventEmitter_base {
    DECLARE_CLASS(EventSource_base);
    EVENT_SUPPORT();

public:
    // EventSource_base
    static result_t _new(exlib::string url, HttpRequestOptions* options, obj_ptr<EventSource_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t close(AsyncHandle ac) = 0;
    virtual result_t send(exlib::string data, Options_EventSource_send_options* options, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t get_readyState(int32_t& retVal) = 0;
    virtual result_t get_url(exlib::string& retVal) = 0;
    virtual result_t get_withCredentials(bool& retVal) = 0;
    virtual result_t get_response(obj_ptr<HttpResponse_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<EventSource_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_send(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_readyState(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_url(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_withCredentials(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_response(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onopen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onopen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBER0(EventSource_base, close);
    ASYNC_MEMBERVALUE3(EventSource_base, send, exlib::string, obj_ptr<Options_EventSource_send_options>, int32_t);
};
}

#include "ifs/HttpRequestOptions.h"
#include "ifs/HttpResponse.h"
#include "EventSource.inl.h"
