/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "http.h"


namespace fibjs {
inline ClassInfo& http_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "createServer", s_static_createServer, true, ClassData::ASYNC_SYNC },
        { "fileHandler", s_static_fileHandler, true, ClassData::ASYNC_SYNC },
        { "request", s_static_request, true, ClassData::ASYNC_SYNC },
        { "requestSync", s_static_requestSync, true, ClassData::ASYNC_ASYNC },
        { "getSync", s_static_getSync, true, ClassData::ASYNC_ASYNC },
        { "get", s_static_get, true, ClassData::ASYNC_SYNC },
        { "postSync", s_static_postSync, true, ClassData::ASYNC_ASYNC },
        { "post", s_static_post, true, ClassData::ASYNC_SYNC },
        { "delSync", s_static_delSync, true, ClassData::ASYNC_ASYNC },
        { "del", s_static_del, true, ClassData::ASYNC_SYNC },
        { "putSync", s_static_putSync, true, ClassData::ASYNC_ASYNC },
        { "put", s_static_put, true, ClassData::ASYNC_SYNC },
        { "patchSync", s_static_patchSync, true, ClassData::ASYNC_ASYNC },
        { "patch", s_static_patch, true, ClassData::ASYNC_SYNC },
        { "headSync", s_static_headSync, true, ClassData::ASYNC_ASYNC },
        { "head", s_static_head, true, ClassData::ASYNC_SYNC },
        { "setGlobalProxyFromEnv", s_static_setGlobalProxyFromEnv, true, ClassData::ASYNC_SYNC },
        { "fetch", s_static_fetch, true, ClassData::ASYNC_ASYNC },
        { "validateHeaderName", s_static_validateHeaderName, true, ClassData::ASYNC_SYNC },
        { "validateHeaderValue", s_static_validateHeaderValue, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "Request", HttpRequest_base::class_info },
        { "IncomingMessage", HttpRequest_base::class_info },
        { "Response", HttpResponse_base::class_info },
        { "ServerResponse", HttpResponse_base::class_info },
        { "ClientRequest", HttpRequest_base::class_info },
        { "OutgoingMessage", HttpMessage_base::class_info },
        { "Headers", Headers_base::class_info },
        { "Cookie", HttpCookie_base::class_info },
        { "Server", HttpServer_base::class_info },
        { "Client", HttpClient_base::class_info },
        { "Agent", HttpClient_base::class_info },
        { "HttpsServer", HttpsServer_base::class_info },
        { "Handler", HttpHandler_base::class_info },
        { "Repeater", HttpRepeater_base::class_info }
    };

    static ClassData::ClassProperty s_property[] = {
        { "STATUS_CODES", s_static_get_STATUS_CODES, block_set, true },
        { "METHODS", s_static_get_METHODS, block_set, true },
        { "cookies", s_static_get_cookies, block_set, true },
        { "keepAlive", s_static_get_keepAlive, s_static_set_keepAlive, true },
        { "timeout", s_static_get_timeout, s_static_set_timeout, true },
        { "enableCookie", s_static_get_enableCookie, s_static_set_enableCookie, true },
        { "autoRedirect", s_static_get_autoRedirect, s_static_set_autoRedirect, true },
        { "enableEncoding", s_static_get_enableEncoding, s_static_set_enableEncoding, true },
        { "enableH2", s_static_get_enableH2, s_static_set_enableH2, true },
        { "maxHeadersCount", s_static_get_maxHeadersCount, s_static_set_maxHeadersCount, true },
        { "maxHeaderSize", s_static_get_maxHeaderSize, s_static_set_maxHeaderSize, true },
        { "maxChunkSize", s_static_get_maxChunkSize, s_static_set_maxChunkSize, true },
        { "maxBodySize", s_static_get_maxBodySize, s_static_set_maxBodySize, true },
        { "userAgent", s_static_get_userAgent, s_static_set_userAgent, true },
        { "poolTimeout", s_static_get_poolTimeout, s_static_set_poolTimeout, true },
        { "maxFreeSockets", s_static_get_maxFreeSockets, s_static_set_maxFreeSockets, true }
    };

    static ClassData s_cd = {
        "http", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void http_base::s_static_createServer(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpServer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "hdlr");

    ARG(Union_createServer_hdlr, 0);

    hr = createServer(v0, vr);

    METHOD_OVER_NAMED(2, 2, "hdlr");

    ARG(Union_createServer_options, 0);
    ARG(Union_createServer_hdlr, 1);

    hr = createServer(v0, v1, vr);

    METHOD_RETURN();
}

inline void http_base::s_static_get_STATUS_CODES(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    StringMap vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_STATUS_CODES(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_get_METHODS(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_METHODS(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_get_cookies(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<HttpCookie_base>> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_cookies(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_get_keepAlive(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_keepAlive(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_set_keepAlive(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "keepAlive");

    hr = set_keepAlive(v0);

    METHOD_VOID();
}

inline void http_base::s_static_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_timeout(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "timeout");

    hr = set_timeout(v0);

    METHOD_VOID();
}

inline void http_base::s_static_get_enableCookie(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_enableCookie(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_set_enableCookie(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "enableCookie");

    hr = set_enableCookie(v0);

    METHOD_VOID();
}

inline void http_base::s_static_get_autoRedirect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_autoRedirect(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_set_autoRedirect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "autoRedirect");

    hr = set_autoRedirect(v0);

    METHOD_VOID();
}

inline void http_base::s_static_get_enableEncoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_enableEncoding(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_set_enableEncoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "enableEncoding");

    hr = set_enableEncoding(v0);

    METHOD_VOID();
}

inline void http_base::s_static_get_enableH2(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_enableH2(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_set_enableH2(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "enableH2");

    hr = set_enableH2(v0);

    METHOD_VOID();
}

inline void http_base::s_static_get_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_maxHeadersCount(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_set_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxHeadersCount");

    hr = set_maxHeadersCount(v0);

    METHOD_VOID();
}

inline void http_base::s_static_get_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_maxHeaderSize(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_set_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxHeaderSize");

    hr = set_maxHeaderSize(v0);

    METHOD_VOID();
}

inline void http_base::s_static_get_maxChunkSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_maxChunkSize(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_set_maxChunkSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxChunkSize");

    hr = set_maxChunkSize(v0);

    METHOD_VOID();
}

inline void http_base::s_static_get_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_maxBodySize(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_set_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxBodySize");

    hr = set_maxBodySize(v0);

    METHOD_VOID();
}

inline void http_base::s_static_get_userAgent(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_userAgent(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_set_userAgent(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "userAgent");

    hr = set_userAgent(v0);

    METHOD_VOID();
}

inline void http_base::s_static_get_poolTimeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_poolTimeout(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_set_poolTimeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "poolTimeout");

    hr = set_poolTimeout(v0);

    METHOD_VOID();
}

inline void http_base::s_static_get_maxFreeSockets(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_maxFreeSockets(vr);

    METHOD_RETURN();
}

inline void http_base::s_static_set_maxFreeSockets(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxFreeSockets");

    hr = set_maxFreeSockets(v0);

    METHOD_VOID();
}

inline void http_base::s_static_fileHandler(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Handler_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "root");

    ARG_NAMED(exlib::string, 0, "root");
    OPT_ARG_NAMED(bool, 1, false, "autoIndex");

    hr = fileHandler(v0, v1, vr);

    METHOD_OVER_NAMED(2, 1, "root");

    ARG_NAMED(exlib::string, 0, "root");
    OPT_ARG_NAMED(obj_ptr<FileHandlerOptions>, 1, new FileHandlerOptions(), "options");

    hr = fileHandler(v0, (FileHandlerOptions*)v1, vr);

    METHOD_RETURN();
}

inline void http_base::s_static_request(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "req");

    ARG_NAMED(obj_ptr<Stream_base>, 0, "conn");
    ARG_NAMED(obj_ptr<HttpRequest_base>, 1, "req");

    hr = request(v0.get(), v1.get(), vr);

    METHOD_OVER_NAMED(1, 1, "opts");

    ARG_NAMED(obj_ptr<HttpRequestOptions>, 0, "opts");

    hr = request((HttpRequestOptions*)v0, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(obj_ptr<HttpRequestOptions>, 0, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = request((HttpRequestOptions*)v0, v1, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = request(v0, v1, vr);

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    hr = request(v0, (HttpRequestOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = request(v0, (HttpRequestOptions*)v1, v2, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "method");
    ARG_NAMED(exlib::string, 1, "url");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = request(v0, v1, v2, vr);

    METHOD_OVER_NAMED(3, 2, "url");

    ARG_NAMED(exlib::string, 0, "method");
    ARG_NAMED(exlib::string, 1, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 2, new HttpRequestOptions(), "opts");

    hr = request(v0, v1, (HttpRequestOptions*)v2, vr);

    METHOD_OVER_NAMED(4, 4, "callback");

    ARG_NAMED(exlib::string, 0, "method");
    ARG_NAMED(exlib::string, 1, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 2, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 3, "callback");

    hr = request(v0, v1, (HttpRequestOptions*)v2, v3, vr);

    METHOD_RETURN();
}

inline void http_base::s_static_requestSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_ENTER("http.requestSync");

    METHOD_OVER_NAMED(1, 1, "opts");

    ARG_NAMED(obj_ptr<HttpRequestOptions>, 0, "opts");

    if (!cb.IsEmpty())
        hr = acb_requestSync(v0, cb, args);
    else
        hr = ac_requestSync(v0, vr);

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = acb_requestSync(v0, v1, cb, args);
    else
        hr = ac_requestSync(v0, v1, vr);

    METHOD_OVER_NAMED(3, 2, "url");

    ARG_NAMED(exlib::string, 0, "method");
    ARG_NAMED(exlib::string, 1, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 2, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = acb_requestSync(v0, v1, v2, cb, args);
    else
        hr = ac_requestSync(v0, v1, v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void http_base::s_static_getSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_ENTER("http.getSync");

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = acb_getSync(v0, v1, cb, args);
    else
        hr = ac_getSync(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void http_base::s_static_get(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    hr = get(v0, (HttpRequestOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = get(v0, (HttpRequestOptions*)v1, v2, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = get(v0, v1, vr);

    METHOD_RETURN();
}

inline void http_base::s_static_postSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_ENTER("http.postSync");

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = acb_postSync(v0, v1, cb, args);
    else
        hr = ac_postSync(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void http_base::s_static_post(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    hr = post(v0, (HttpRequestOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = post(v0, (HttpRequestOptions*)v1, v2, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = post(v0, v1, vr);

    METHOD_RETURN();
}

inline void http_base::s_static_delSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_ENTER("http.delSync");

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = acb_delSync(v0, v1, cb, args);
    else
        hr = ac_delSync(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void http_base::s_static_del(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    hr = del(v0, (HttpRequestOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = del(v0, (HttpRequestOptions*)v1, v2, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = del(v0, v1, vr);

    METHOD_RETURN();
}

inline void http_base::s_static_putSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_ENTER("http.putSync");

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = acb_putSync(v0, v1, cb, args);
    else
        hr = ac_putSync(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void http_base::s_static_put(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    hr = put(v0, (HttpRequestOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = put(v0, (HttpRequestOptions*)v1, v2, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = put(v0, v1, vr);

    METHOD_RETURN();
}

inline void http_base::s_static_patchSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_ENTER("http.patchSync");

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = acb_patchSync(v0, v1, cb, args);
    else
        hr = ac_patchSync(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void http_base::s_static_patch(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    hr = patch(v0, (HttpRequestOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = patch(v0, (HttpRequestOptions*)v1, v2, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = patch(v0, v1, vr);

    METHOD_RETURN();
}

inline void http_base::s_static_headSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_ENTER("http.headSync");

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = acb_headSync(v0, v1, cb, args);
    else
        hr = ac_headSync(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void http_base::s_static_head(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    hr = head(v0, (HttpRequestOptions*)v1, vr);

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, "opts");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = head(v0, (HttpRequestOptions*)v1, v2, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = head(v0, v1, vr);

    METHOD_RETURN();
}

inline void http_base::s_static_setGlobalProxyFromEnv(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(StringMap, 0, StringMap(), "proxyEnv");

    hr = setGlobalProxyFromEnv(v0, vr);

    METHOD_RETURN();
}

inline void http_base::s_static_fetch(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    ASYNC_METHOD_ENTER("http.fetch");

    METHOD_OVER_NAMED(2, 1, "request");

    ARG(Union_fetch_request, 0);
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "opts");

    if (!cb.IsEmpty())
        hr = acb_fetch(v0, v1, cb, args);
    else
        hr = ac_fetch(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void http_base::s_static_validateHeaderName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(v8::Local<v8::Value>, 0, "name");

    hr = validateHeaderName(v0);

    METHOD_VOID();
}

inline void http_base::s_static_validateHeaderValue(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "value");

    ARG_NAMED(exlib::string, 0, "name");
    ARG_NAMED(v8::Local<v8::Value>, 1, "value");

    hr = validateHeaderValue(v0, v1);

    METHOD_VOID();
}

}
