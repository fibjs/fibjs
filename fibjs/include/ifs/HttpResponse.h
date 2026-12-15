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
#include "../OrderedMap.h"
#include "ifs/MapTypes.h"
#include "ifs/HttpMessage.h"

namespace fibjs {

class HttpMessage_base;
class HttpResponseOptions;
class HttpCookie_base;
class HttpCookieOptions;

class HttpResponse_base : public HttpMessage_base {
    DECLARE_CLASS(HttpResponse_base);

public:
    using Union_addCookie_cookie = std::variant<obj_ptr<HttpCookie_base>, obj_ptr<HttpCookieOptions>>;

public:
    // HttpResponse_base
    static result_t _new(obj_ptr<HttpResponse_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(v8::Local<v8::Value> body, HttpResponseOptions* options, obj_ptr<HttpResponse_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_statusCode(int32_t& retVal) = 0;
    virtual result_t set_statusCode(int32_t newVal) = 0;
    virtual result_t get_statusMessage(exlib::string& retVal) = 0;
    virtual result_t set_statusMessage(exlib::string newVal) = 0;
    virtual result_t get_statusText(exlib::string& retVal) = 0;
    virtual result_t set_statusText(exlib::string newVal) = 0;
    virtual result_t get_status(int32_t& retVal) = 0;
    virtual result_t set_status(int32_t newVal) = 0;
    virtual result_t get_ok(bool& retVal) = 0;
    virtual result_t writeHead(int32_t statusCode, HeaderMap& headers, obj_ptr<HttpResponse_base>& retVal) = 0;
    virtual result_t writeHead(int32_t statusCode, exlib::string statusMessage, HeaderMap& headers, obj_ptr<HttpResponse_base>& retVal) = 0;
    virtual result_t get_cookies(std::vector<obj_ptr<HttpCookie_base>>& retVal) = 0;
    virtual result_t addCookie(Union_addCookie_cookie cookie) = 0;
    virtual result_t redirect(exlib::string url) = 0;
    virtual result_t redirect(int32_t statusCode, exlib::string url) = 0;
    virtual result_t get_url(exlib::string& retVal) = 0;
    virtual result_t get_redirected(bool& retVal) = 0;
    virtual result_t get_type(exlib::string& retVal) = 0;
    virtual result_t json(v8::Local<v8::Value> data, HttpResponseOptions* options, Variant& retVal, AsyncHandle ac) = 0;
    virtual result_t json(Variant& retVal, AsyncHandle ac) = 0;
    static result_t json(v8::Local<v8::Value> data, HttpResponseOptions* options, obj_ptr<HttpResponse_base>& retVal);
    static result_t redirect(exlib::string url, int32_t status, obj_ptr<HttpResponse_base>& retVal);
    static result_t error(obj_ptr<HttpResponse_base>& retVal);
    virtual result_t flushHeaders(obj_ptr<HttpResponse_base>& retVal) = 0;
    virtual result_t destroy(v8::Local<v8::Value> err, obj_ptr<HttpResponse_base>& retVal) = 0;
    virtual result_t get_destroyed(bool& retVal) = 0;
    virtual result_t get_writable(bool& retVal) = 0;
    virtual result_t get_writableEnded(bool& retVal) = 0;
    virtual result_t get_writableFinished(bool& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<HttpResponse_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_statusCode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_statusCode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_statusMessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_statusMessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_statusText(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_statusText(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_status(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_status(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ok(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeHead(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_cookies(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_addCookie(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_redirect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_url(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_redirected(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_json(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_json(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_redirect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_error(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_flushHeaders(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_destroy(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_destroyed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_writable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_writableEnded(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_writableFinished(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE3(HttpResponse_base, json, v8::Local<v8::Value>, obj_ptr<HttpResponseOptions>, Variant);
    ASYNC_MEMBERVALUE1(HttpResponse_base, json, Variant);
};
}

#include "ifs/HttpResponseOptions.h"
#include "ifs/HttpCookie.h"
#include "ifs/HttpCookieOptions.h"
#include "HttpResponse.inl.h"
