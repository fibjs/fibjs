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

namespace fibjs {

class HttpRequest_base;
class HttpResponse_base;
class HttpMessage_base;
class Headers_base;
class HttpCookie_base;
class HttpServer_base;
class HttpClient_base;
class HttpsServer_base;
class Handler_base;
class TlsOptions;
class SecureContext_base;
class HttpHandler_base;
class HttpRepeater_base;
class FileHandlerOptions;
class Stream_base;
class HttpRequestOptions;

class http_base : public object_base {
    DECLARE_CLASS(http_base);

public:
    using Union_createServer_hdlr = std::variant<obj_ptr<Handler_base>, HttpRouteMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HttpRouteMap, exlib::string, v8::Local<v8::Function>>>>;
    using Union_createServer_options = std::variant<obj_ptr<TlsOptions>, obj_ptr<SecureContext_base>>;
    using Union_fetch_request = std::variant<obj_ptr<HttpRequest_base>, exlib::string>;

public:
    // http_base
    static result_t createServer(Union_createServer_hdlr hdlr, obj_ptr<HttpServer_base>& retVal);
    static result_t createServer(Union_createServer_options options, Union_createServer_hdlr hdlr, obj_ptr<HttpServer_base>& retVal);
    static result_t get_STATUS_CODES(StringMap& retVal);
    static result_t get_METHODS(std::vector<exlib::string>& retVal);
    static result_t get_cookies(std::vector<obj_ptr<HttpCookie_base>>& retVal);
    static result_t get_keepAlive(bool& retVal);
    static result_t set_keepAlive(bool newVal);
    static result_t get_timeout(int32_t& retVal);
    static result_t set_timeout(int32_t newVal);
    static result_t get_enableCookie(bool& retVal);
    static result_t set_enableCookie(bool newVal);
    static result_t get_autoRedirect(bool& retVal);
    static result_t set_autoRedirect(bool newVal);
    static result_t get_enableEncoding(bool& retVal);
    static result_t set_enableEncoding(bool newVal);
    static result_t get_enableH2(bool& retVal);
    static result_t set_enableH2(bool newVal);
    static result_t get_maxHeadersCount(int32_t& retVal);
    static result_t set_maxHeadersCount(int32_t newVal);
    static result_t get_maxHeaderSize(int32_t& retVal);
    static result_t set_maxHeaderSize(int32_t newVal);
    static result_t get_maxChunkSize(int32_t& retVal);
    static result_t set_maxChunkSize(int32_t newVal);
    static result_t get_maxBodySize(int32_t& retVal);
    static result_t set_maxBodySize(int32_t newVal);
    static result_t get_userAgent(exlib::string& retVal);
    static result_t set_userAgent(exlib::string newVal);
    static result_t get_poolTimeout(int32_t& retVal);
    static result_t set_poolTimeout(int32_t newVal);
    static result_t get_maxFreeSockets(int32_t& retVal);
    static result_t set_maxFreeSockets(int32_t newVal);
    static result_t fileHandler(exlib::string root, bool autoIndex, obj_ptr<Handler_base>& retVal);
    static result_t fileHandler(exlib::string root, FileHandlerOptions* options, obj_ptr<Handler_base>& retVal);
    static result_t request(Stream_base* conn, HttpRequest_base* req, obj_ptr<HttpRequest_base>& retVal);
    static result_t request(HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    static result_t request(HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t request(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t request(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    static result_t request(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t request(exlib::string method, exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t request(exlib::string method, exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    static result_t request(exlib::string method, exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t requestSync(HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    static result_t requestSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    static result_t requestSync(exlib::string method, exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    static result_t getSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    static result_t get(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    static result_t get(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t get(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t postSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    static result_t post(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    static result_t post(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t post(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t delSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    static result_t del(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    static result_t del(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t del(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t putSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    static result_t put(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    static result_t put(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t put(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t patchSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    static result_t patch(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    static result_t patch(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t patch(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t headSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    static result_t head(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    static result_t head(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t head(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    static result_t setGlobalProxyFromEnv(StringMap& proxyEnv, v8::Local<v8::Function>& retVal);
    static result_t fetch(Union_fetch_request request, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    static result_t validateHeaderName(v8::Local<v8::Value> name);
    static result_t validateHeaderValue(exlib::string name, v8::Local<v8::Value> value);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<http_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_createServer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_STATUS_CODES(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_METHODS(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_cookies(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_keepAlive(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_keepAlive(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_enableCookie(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_enableCookie(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_autoRedirect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_autoRedirect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_enableEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_enableEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_enableH2(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_enableH2(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_maxChunkSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_maxChunkSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_userAgent(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_userAgent(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_poolTimeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_poolTimeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_maxFreeSockets(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_maxFreeSockets(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_fileHandler(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_request(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_requestSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_postSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_post(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_delSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_del(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_putSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_put(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_patchSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_patch(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_headSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_head(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_setGlobalProxyFromEnv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_fetch(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_validateHeaderName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_validateHeaderValue(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE2(http_base, requestSync, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_STATICVALUE3(http_base, requestSync, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_STATICVALUE4(http_base, requestSync, exlib::string, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_STATICVALUE3(http_base, getSync, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_STATICVALUE3(http_base, postSync, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_STATICVALUE3(http_base, delSync, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_STATICVALUE3(http_base, putSync, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_STATICVALUE3(http_base, patchSync, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_STATICVALUE3(http_base, headSync, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_STATICVALUE3(http_base, fetch, Union_fetch_request, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
};
}

#include "ifs/HttpRequest.h"
#include "ifs/HttpResponse.h"
#include "ifs/HttpMessage.h"
#include "ifs/Headers.h"
#include "ifs/HttpCookie.h"
#include "ifs/HttpServer.h"
#include "ifs/HttpClient.h"
#include "ifs/HttpsServer.h"
#include "ifs/Handler.h"
#include "ifs/TlsOptions.h"
#include "ifs/SecureContext.h"
#include "ifs/HttpHandler.h"
#include "ifs/HttpRepeater.h"
#include "ifs/FileHandlerOptions.h"
#include "ifs/Stream.h"
#include "ifs/HttpRequestOptions.h"
#include "http.inl.h"
