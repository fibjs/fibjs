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
#include <boost/preprocessor.hpp>
#include "ifs/EventEmitter.h"

namespace fibjs {

class EventEmitter_base;
class SecureContext_base;
class HttpClientOptions;
class HttpCookie_base;
class Socket_base;
class ClientNameOptions;
class HttpRequest_base;
class Stream_base;
class HttpRequestOptions;
class HttpResponse_base;
class AbortSignal_base;

class HttpClient_base : public EventEmitter_base {
    DECLARE_CLASS(HttpClient_base);
    EVENT_SUPPORT();

public:
    using Union_HttpClient_options = std::variant<obj_ptr<SecureContext_base>, obj_ptr<HttpClientOptions>>;
    using Union_fetch_request = std::variant<obj_ptr<HttpRequest_base>, exlib::string>;

public:
    // HttpClient_base
    static result_t _new(obj_ptr<HttpClient_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(Union_HttpClient_options options, obj_ptr<HttpClient_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_cookies(std::vector<obj_ptr<HttpCookie_base>>& retVal) = 0;
    virtual result_t get_keepAlive(bool& retVal) = 0;
    virtual result_t set_keepAlive(bool newVal) = 0;
    virtual result_t get_timeout(int32_t& retVal) = 0;
    virtual result_t set_timeout(int32_t newVal) = 0;
    virtual result_t get_enableCookie(bool& retVal) = 0;
    virtual result_t set_enableCookie(bool newVal) = 0;
    virtual result_t get_autoRedirect(bool& retVal) = 0;
    virtual result_t set_autoRedirect(bool newVal) = 0;
    virtual result_t get_enableEncoding(bool& retVal) = 0;
    virtual result_t set_enableEncoding(bool newVal) = 0;
    virtual result_t get_enableH2(bool& retVal) = 0;
    virtual result_t set_enableH2(bool newVal) = 0;
    virtual result_t get_maxHeadersCount(int32_t& retVal) = 0;
    virtual result_t set_maxHeadersCount(int32_t newVal) = 0;
    virtual result_t get_maxHeaderSize(int32_t& retVal) = 0;
    virtual result_t set_maxHeaderSize(int32_t newVal) = 0;
    virtual result_t get_maxChunkSize(int32_t& retVal) = 0;
    virtual result_t set_maxChunkSize(int32_t newVal) = 0;
    virtual result_t get_maxBodySize(int32_t& retVal) = 0;
    virtual result_t set_maxBodySize(int32_t newVal) = 0;
    virtual result_t get_userAgent(exlib::string& retVal) = 0;
    virtual result_t set_userAgent(exlib::string newVal) = 0;
    virtual result_t get_poolTimeout(int32_t& retVal) = 0;
    virtual result_t set_poolTimeout(int32_t newVal) = 0;
    virtual result_t get_proxyEnv(StringMap& retVal) = 0;
    virtual result_t set_proxyEnv(StringMap& newVal) = 0;
    virtual result_t get_maxSockets(int32_t& retVal) = 0;
    virtual result_t set_maxSockets(int32_t newVal) = 0;
    virtual result_t get_maxTotalSockets(int32_t& retVal) = 0;
    virtual result_t set_maxTotalSockets(int32_t newVal) = 0;
    virtual result_t get_maxFreeSockets(int32_t& retVal) = 0;
    virtual result_t set_maxFreeSockets(int32_t newVal) = 0;
    virtual result_t get_defaultPort(int32_t& retVal) = 0;
    virtual result_t set_defaultPort(int32_t newVal) = 0;
    virtual result_t get_protocol(exlib::string& retVal) = 0;
    virtual result_t set_protocol(exlib::string newVal) = 0;
    virtual result_t get_freeSockets(SocketPool& retVal) = 0;
    virtual result_t get_sockets(SocketPool& retVal) = 0;
    virtual result_t get_totalSocketCount(int32_t& retVal) = 0;
    virtual result_t getName(ClientNameOptions* options, exlib::string& retVal) = 0;
    virtual result_t destroy() = 0;
    virtual result_t request(Stream_base* conn, HttpRequest_base* req, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t request(HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t request(HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t request(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t request(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t request(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t request(exlib::string method, exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t request(exlib::string method, exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t request(exlib::string method, exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t requestSync(HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t requestSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t requestSync(exlib::string method, exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t getSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t get(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t get(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t get(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t postSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t post(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t post(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t post(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t delSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t del(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t del(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t del(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t putSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t put(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t put(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t put(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t patchSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t patch(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t patch(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t patch(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t headSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t head(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t head(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t head(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal) = 0;
    virtual result_t fetch(Union_fetch_request request, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<HttpClient_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_cookies(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_keepAlive(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_keepAlive(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_enableCookie(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_enableCookie(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_autoRedirect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_autoRedirect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_enableEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_enableEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_enableH2(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_enableH2(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxChunkSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxChunkSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_userAgent(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_userAgent(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_poolTimeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_poolTimeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_proxyEnv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_proxyEnv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxSockets(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxSockets(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxTotalSockets(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxTotalSockets(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxFreeSockets(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxFreeSockets(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_defaultPort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_defaultPort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_protocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_protocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_freeSockets(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_sockets(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_totalSocketCount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_destroy(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_request(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_requestSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_postSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_post(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_delSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_del(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_putSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_put(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_patchSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_patch(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_headSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_head(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fetch(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE2(HttpClient_base, requestSync, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_MEMBERVALUE3(HttpClient_base, requestSync, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_MEMBERVALUE4(HttpClient_base, requestSync, exlib::string, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_MEMBERVALUE3(HttpClient_base, getSync, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_MEMBERVALUE3(HttpClient_base, postSync, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_MEMBERVALUE3(HttpClient_base, delSync, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_MEMBERVALUE3(HttpClient_base, putSync, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_MEMBERVALUE3(HttpClient_base, patchSync, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_MEMBERVALUE3(HttpClient_base, headSync, exlib::string, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
    ASYNC_MEMBERVALUE3(HttpClient_base, fetch, Union_fetch_request, obj_ptr<HttpRequestOptions>, obj_ptr<HttpResponse_base>);
};
}
#include "ifs/AbortSignal.h"

namespace fibjs {
class HttpRequestOptions : public obj_base {
public:
    LOAD_OPTIONS(HttpRequestOptions, (method)(protocol)(host)(hostname)(port)(pathname)(path)(auth)(query)(headers)(body)(json)(pack)(keepAlive)(timeout)(redirect)(streaming)(signal)(mode)(credentials)(cache)(referrer)(referrerPolicy)(integrity)(duplex)(keepalive)(agent)(httpClient)(maxLineSize)(maxEventSize));

public:
    std::optional<exlib::string> method;
    std::optional<exlib::string> protocol;
    std::optional<exlib::string> host;
    std::optional<exlib::string> hostname;
    std::optional<std::variant<exlib::string, int32_t>> port;
    std::optional<exlib::string> pathname;
    std::optional<exlib::string> path;
    std::optional<exlib::string> auth;
    std::optional<v8::Local<v8::Value>> query;
    std::optional<std::optional<v8::Local<v8::Value>>> headers;
    std::optional<v8::Local<v8::Value>> body;
    std::optional<v8::Local<v8::Value>> json;
    std::optional<v8::Local<v8::Value>> pack;
    std::optional<bool> keepAlive;
    std::optional<int32_t> timeout;
    std::optional<exlib::string> redirect;
    std::optional<bool> streaming;
    std::optional<obj_ptr<AbortSignal_base>> signal;
    std::optional<exlib::string> mode;
    std::optional<exlib::string> credentials;
    std::optional<exlib::string> cache;
    std::optional<exlib::string> referrer;
    std::optional<exlib::string> referrerPolicy;
    std::optional<exlib::string> integrity;
    std::optional<exlib::string> duplex;
    std::optional<bool> keepalive;
    std::optional<obj_ptr<HttpClient_base>> agent;
    std::optional<obj_ptr<HttpClient_base>> httpClient;
    std::optional<int32_t> maxLineSize;
    std::optional<int32_t> maxEventSize;
};
}

#include "ifs/SecureContext.h"
#include "ifs/HttpClientOptions.h"
#include "ifs/HttpCookie.h"
#include "ifs/Socket.h"
#include "ifs/ClientNameOptions.h"
#include "ifs/HttpRequest.h"
#include "ifs/Stream.h"
#include "ifs/HttpResponse.h"
#include "HttpClient.inl.h"
