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
    LOAD_OPTIONS(HttpRequestOptions, (method)(protocol)(host)(hostname)(port)(pathname)(path)(auth)(query)(headers)(body)(json)(pack)(keepAlive)(timeout)(redirect)(streaming)(signal)(mode)(credentials)(cache)(referrer)(referrerPolicy)(integrity)(duplex)(keepalive)(agent)(httpClient));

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

namespace fibjs {
inline ClassInfo& HttpClient_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "getName", s_getName, false, ClassData::ASYNC_SYNC },
        { "destroy", s_destroy, false, ClassData::ASYNC_SYNC },
        { "request", s_request, false, ClassData::ASYNC_SYNC },
        { "requestSync", s_requestSync, false, ClassData::ASYNC_ASYNC },
        { "getSync", s_getSync, false, ClassData::ASYNC_ASYNC },
        { "get", s_get, false, ClassData::ASYNC_SYNC },
        { "postSync", s_postSync, false, ClassData::ASYNC_ASYNC },
        { "post", s_post, false, ClassData::ASYNC_SYNC },
        { "delSync", s_delSync, false, ClassData::ASYNC_ASYNC },
        { "del", s_del, false, ClassData::ASYNC_SYNC },
        { "putSync", s_putSync, false, ClassData::ASYNC_ASYNC },
        { "put", s_put, false, ClassData::ASYNC_SYNC },
        { "patchSync", s_patchSync, false, ClassData::ASYNC_ASYNC },
        { "patch", s_patch, false, ClassData::ASYNC_SYNC },
        { "headSync", s_headSync, false, ClassData::ASYNC_ASYNC },
        { "head", s_head, false, ClassData::ASYNC_SYNC },
        { "fetch", s_fetch, false, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "cookies", s_get_cookies, block_set, false },
        { "keepAlive", s_get_keepAlive, s_set_keepAlive, false },
        { "timeout", s_get_timeout, s_set_timeout, false },
        { "enableCookie", s_get_enableCookie, s_set_enableCookie, false },
        { "autoRedirect", s_get_autoRedirect, s_set_autoRedirect, false },
        { "enableEncoding", s_get_enableEncoding, s_set_enableEncoding, false },
        { "enableH2", s_get_enableH2, s_set_enableH2, false },
        { "maxHeadersCount", s_get_maxHeadersCount, s_set_maxHeadersCount, false },
        { "maxHeaderSize", s_get_maxHeaderSize, s_set_maxHeaderSize, false },
        { "maxChunkSize", s_get_maxChunkSize, s_set_maxChunkSize, false },
        { "maxBodySize", s_get_maxBodySize, s_set_maxBodySize, false },
        { "userAgent", s_get_userAgent, s_set_userAgent, false },
        { "poolTimeout", s_get_poolTimeout, s_set_poolTimeout, false },
        { "proxyEnv", s_get_proxyEnv, s_set_proxyEnv, false },
        { "maxSockets", s_get_maxSockets, s_set_maxSockets, false },
        { "maxTotalSockets", s_get_maxTotalSockets, s_set_maxTotalSockets, false },
        { "maxFreeSockets", s_get_maxFreeSockets, s_set_maxFreeSockets, false },
        { "defaultPort", s_get_defaultPort, s_set_defaultPort, false },
        { "protocol", s_get_protocol, s_set_protocol, false },
        { "freeSockets", s_get_freeSockets, block_set, false },
        { "sockets", s_get_sockets, block_set, false },
        { "totalSocketCount", s_get_totalSocketCount, block_set, false }
    };

    static ClassData s_cd = {
        "HttpClient", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &EventEmitter_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void HttpClient_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void HttpClient_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpClient_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    METHOD_OVER_NAMED(1, 1, "options");

    ARG(Union_HttpClient_options, 0);

    hr = _new(v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t HttpClient_base::load(v8::Local<v8::Value> v, obj_ptr<HttpClient_base>& retVal)
{
    obj_ptr<HttpClient_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "options");

    ARG(Union_HttpClient_options, 0);

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void HttpClient_base::s_get_cookies(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<HttpCookie_base>> vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_cookies(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_get_keepAlive(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_keepAlive(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_keepAlive(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "keepAlive");

    hr = pInst->set_keepAlive(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_timeout(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "timeout");

    hr = pInst->set_timeout(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_enableCookie(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_enableCookie(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_enableCookie(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "enableCookie");

    hr = pInst->set_enableCookie(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_autoRedirect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_autoRedirect(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_autoRedirect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "autoRedirect");

    hr = pInst->set_autoRedirect(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_enableEncoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_enableEncoding(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_enableEncoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "enableEncoding");

    hr = pInst->set_enableEncoding(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_enableH2(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_enableH2(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_enableH2(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "enableH2");

    hr = pInst->set_enableH2(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxHeadersCount(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxHeadersCount");

    hr = pInst->set_maxHeadersCount(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxHeaderSize(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxHeaderSize");

    hr = pInst->set_maxHeaderSize(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_maxChunkSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxChunkSize(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_maxChunkSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxChunkSize");

    hr = pInst->set_maxChunkSize(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxBodySize(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxBodySize");

    hr = pInst->set_maxBodySize(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_userAgent(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_userAgent(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_userAgent(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "userAgent");

    hr = pInst->set_userAgent(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_poolTimeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_poolTimeout(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_poolTimeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "poolTimeout");

    hr = pInst->set_poolTimeout(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_proxyEnv(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    StringMap vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_proxyEnv(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_proxyEnv(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(StringMap, 0, "proxyEnv");

    hr = pInst->set_proxyEnv(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_maxSockets(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxSockets(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_maxSockets(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxSockets");

    hr = pInst->set_maxSockets(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_maxTotalSockets(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxTotalSockets(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_maxTotalSockets(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxTotalSockets");

    hr = pInst->set_maxTotalSockets(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_maxFreeSockets(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxFreeSockets(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_maxFreeSockets(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxFreeSockets");

    hr = pInst->set_maxFreeSockets(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_defaultPort(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_defaultPort(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_defaultPort(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "defaultPort");

    hr = pInst->set_defaultPort(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_protocol(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_protocol(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_set_protocol(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "protocol");

    hr = pInst->set_protocol(v0);

    METHOD_VOID();
}

inline void HttpClient_base::s_get_freeSockets(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    SocketPool vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_freeSockets(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_get_sockets(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    SocketPool vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_sockets(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_get_totalSocketCount(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_totalSocketCount(vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_getName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<ClientNameOptions>, 0, new ClientNameOptions(), "options");

    hr = pInst->getName((ClientNameOptions*)v0, vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_destroy(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->destroy();

    METHOD_VOID();
}

inline void HttpClient_base::s_request(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "req");

    ARG_NAMED(obj_ptr<Stream_base>, 0, "conn");
    ARG_NAMED(obj_ptr<HttpRequest_base>, 1, "req");

    hr = pInst->request(v0.get(), v1.get(), vr);

    METHOD_OVER_NAMED(1, 1, "opts");

    ARG_NAMED(obj_ptr<HttpRequestOptions>, 0, "opts");

    hr = pInst->request((HttpRequestOptions*)v0, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(obj_ptr<HttpRequestOptions>, 0, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = pInst->request((HttpRequestOptions*)v0, v1, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = pInst->request(v0, v1, vr);

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    hr = pInst->request(v0, (HttpRequestOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = pInst->request(v0, (HttpRequestOptions*)v1, v2, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "method");
    ARG_NAMED(exlib::string, 1, "url");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = pInst->request(v0, v1, v2, vr);

    METHOD_OVER_NAMED(3, 2, "url");

    ARG_NAMED(exlib::string, 0, "method");
    ARG_NAMED(exlib::string, 1, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 2, new HttpRequestOptions(), "opts");

    hr = pInst->request(v0, v1, (HttpRequestOptions*)v2, vr);

    METHOD_OVER_NAMED(4, 4, "callback");

    ARG_NAMED(exlib::string, 0, "method");
    ARG_NAMED(exlib::string, 1, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 2, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 3, "callback");

    hr = pInst->request(v0, v1, (HttpRequestOptions*)v2, v3, vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_requestSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_INSTANCE(HttpClient_base);
    ASYNC_METHOD_ENTER("HttpClient.requestSync");

    METHOD_OVER_NAMED(1, 1, "opts");

    ARG_NAMED(obj_ptr<HttpRequestOptions>, 0, "opts");

    if (!cb.IsEmpty())
        hr = pInst->acb_requestSync(v0, cb, args);
    else
        hr = pInst->ac_requestSync(v0, vr);

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = pInst->acb_requestSync(v0, v1, cb, args);
    else
        hr = pInst->ac_requestSync(v0, v1, vr);

    METHOD_OVER_NAMED(3, 2, "url");

    ARG_NAMED(exlib::string, 0, "method");
    ARG_NAMED(exlib::string, 1, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 2, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = pInst->acb_requestSync(v0, v1, v2, cb, args);
    else
        hr = pInst->ac_requestSync(v0, v1, v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void HttpClient_base::s_getSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_INSTANCE(HttpClient_base);
    ASYNC_METHOD_ENTER("HttpClient.getSync");

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = pInst->acb_getSync(v0, v1, cb, args);
    else
        hr = pInst->ac_getSync(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void HttpClient_base::s_get(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    hr = pInst->get(v0, (HttpRequestOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = pInst->get(v0, (HttpRequestOptions*)v1, v2, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = pInst->get(v0, v1, vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_postSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_INSTANCE(HttpClient_base);
    ASYNC_METHOD_ENTER("HttpClient.postSync");

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = pInst->acb_postSync(v0, v1, cb, args);
    else
        hr = pInst->ac_postSync(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void HttpClient_base::s_post(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    hr = pInst->post(v0, (HttpRequestOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = pInst->post(v0, (HttpRequestOptions*)v1, v2, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = pInst->post(v0, v1, vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_delSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_INSTANCE(HttpClient_base);
    ASYNC_METHOD_ENTER("HttpClient.delSync");

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = pInst->acb_delSync(v0, v1, cb, args);
    else
        hr = pInst->ac_delSync(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void HttpClient_base::s_del(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    hr = pInst->del(v0, (HttpRequestOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = pInst->del(v0, (HttpRequestOptions*)v1, v2, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = pInst->del(v0, v1, vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_putSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_INSTANCE(HttpClient_base);
    ASYNC_METHOD_ENTER("HttpClient.putSync");

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = pInst->acb_putSync(v0, v1, cb, args);
    else
        hr = pInst->ac_putSync(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void HttpClient_base::s_put(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    hr = pInst->put(v0, (HttpRequestOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = pInst->put(v0, (HttpRequestOptions*)v1, v2, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = pInst->put(v0, v1, vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_patchSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_INSTANCE(HttpClient_base);
    ASYNC_METHOD_ENTER("HttpClient.patchSync");

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = pInst->acb_patchSync(v0, v1, cb, args);
    else
        hr = pInst->ac_patchSync(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void HttpClient_base::s_patch(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    hr = pInst->patch(v0, (HttpRequestOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = pInst->patch(v0, (HttpRequestOptions*)v1, v2, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = pInst->patch(v0, v1, vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_headSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_INSTANCE(HttpClient_base);
    ASYNC_METHOD_ENTER("HttpClient.headSync");

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = pInst->acb_headSync(v0, v1, cb, args);
    else
        hr = pInst->ac_headSync(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void HttpClient_base::s_head(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_INSTANCE(HttpClient_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    hr = pInst->head(v0, (HttpRequestOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = pInst->head(v0, (HttpRequestOptions*)v1, v2, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = pInst->head(v0, v1, vr);

    METHOD_RETURN();
}

inline void HttpClient_base::s_fetch(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_INSTANCE(HttpClient_base);
    ASYNC_METHOD_ENTER("HttpClient.fetch");

    METHOD_OVER_NAMED(2, 1, "request");

    ARG(Union_fetch_request, 0);
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = pInst->acb_fetch(v0, v1, cb, args);
    else
        hr = pInst->ac_fetch(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}
}
