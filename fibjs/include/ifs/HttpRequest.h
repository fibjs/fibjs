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
#include "ifs/HttpMessage.h"

namespace fibjs {

class HttpMessage_base;
class HttpRequestOptions;
class HttpResponse_base;
class HttpCollection_base;
class FormData_base;
class URLSearchParams_base;

class HttpRequest_base : public HttpMessage_base {
    DECLARE_CLASS(HttpRequest_base);

public:
    // HttpRequest_base
    static result_t _new(obj_ptr<HttpRequest_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(HttpRequest_base* request, HttpRequestOptions* options, obj_ptr<HttpRequest_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string url, HttpRequestOptions* options, obj_ptr<HttpRequest_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_response(obj_ptr<HttpResponse_base>& retVal) = 0;
    virtual result_t get_method(exlib::string& retVal) = 0;
    virtual result_t set_method(exlib::string newVal) = 0;
    virtual result_t get_address(exlib::string& retVal) = 0;
    virtual result_t set_address(exlib::string newVal) = 0;
    virtual result_t get_url(exlib::string& retVal) = 0;
    virtual result_t set_url(exlib::string newVal) = 0;
    virtual result_t get_href(exlib::string& retVal) = 0;
    virtual result_t get_queryString(exlib::string& retVal) = 0;
    virtual result_t set_queryString(exlib::string newVal) = 0;
    virtual result_t get_cookies(obj_ptr<HttpCollection_base>& retVal) = 0;
    virtual result_t get_form(obj_ptr<FormData_base>& retVal) = 0;
    virtual result_t get_query(obj_ptr<URLSearchParams_base>& retVal) = 0;
    virtual result_t get_path(exlib::string& retVal) = 0;
    virtual result_t get_destroyed(bool& retVal) = 0;
    virtual result_t abort() = 0;
    virtual result_t setTimeout(int32_t msecs, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t destroy(v8::Local<v8::Value> err, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t setNoDelay(bool noDelay, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t setSocketKeepAlive(bool enable, int32_t initialDelay, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t flushHeaders(obj_ptr<HttpRequest_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<HttpRequest_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_response(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_method(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_method(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_address(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_address(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_url(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_url(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_href(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_queryString(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_queryString(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_cookies(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_form(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_query(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_path(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_destroyed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_abort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setTimeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_destroy(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setNoDelay(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setSocketKeepAlive(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_flushHeaders(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/HttpRequestOptions.h"
#include "ifs/HttpResponse.h"
#include "ifs/HttpCollection.h"
#include "ifs/FormData.h"
#include "ifs/URLSearchParams.h"
#include "HttpRequest.inl.h"
