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

namespace fibjs {
inline ClassInfo& HttpRequest_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "abort", s_abort, false, ClassData::ASYNC_SYNC },
        { "setTimeout", s_setTimeout, false, ClassData::ASYNC_SYNC },
        { "destroy", s_destroy, false, ClassData::ASYNC_SYNC },
        { "setNoDelay", s_setNoDelay, false, ClassData::ASYNC_SYNC },
        { "setSocketKeepAlive", s_setSocketKeepAlive, false, ClassData::ASYNC_SYNC },
        { "flushHeaders", s_flushHeaders, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "response", s_get_response, block_set, false },
        { "method", s_get_method, s_set_method, false },
        { "address", s_get_address, s_set_address, false },
        { "url", s_get_url, s_set_url, false },
        { "href", s_get_href, block_set, false },
        { "queryString", s_get_queryString, s_set_queryString, false },
        { "cookies", s_get_cookies, block_set, false },
        { "form", s_get_form, block_set, false },
        { "query", s_get_query, block_set, false },
        { "path", s_get_path, block_set, false },
        { "destroyed", s_get_destroyed, block_set, false }
    };

    static ClassData s_cd = {
        "HttpRequest", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &HttpMessage_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void HttpRequest_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void HttpRequest_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    METHOD_OVER_NAMED(2, 1, "request");

    ARG_NAMED(obj_ptr<HttpRequest_base>, 0, "request");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "options");

    hr = _new(v0.get(), (HttpRequestOptions*)v1, vr, args.This());

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "options");

    hr = _new(v0, (HttpRequestOptions*)v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t HttpRequest_base::load(v8::Local<v8::Value> v, obj_ptr<HttpRequest_base>& retVal)
{
    obj_ptr<HttpRequest_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(obj_ptr<HttpRequestOptions>, 1, new HttpRequestOptions(), "options");

    hr = _new(v0, (HttpRequestOptions*)v1, vr, args.This());

    LOAD_RETURN();
}

inline void HttpRequest_base::s_get_response(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpResponse_base> vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_response(vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_get_method(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_method(vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_set_method(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "method");

    hr = pInst->set_method(v0);

    METHOD_VOID();
}

inline void HttpRequest_base::s_get_address(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_address(vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_set_address(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "address");

    hr = pInst->set_address(v0);

    METHOD_VOID();
}

inline void HttpRequest_base::s_get_url(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_url(vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_set_url(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "url");

    hr = pInst->set_url(v0);

    METHOD_VOID();
}

inline void HttpRequest_base::s_get_href(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_href(vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_get_queryString(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_queryString(vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_set_queryString(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "queryString");

    hr = pInst->set_queryString(v0);

    METHOD_VOID();
}

inline void HttpRequest_base::s_get_cookies(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpCollection_base> vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_cookies(vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_get_form(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<FormData_base> vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_form(vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_get_query(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<URLSearchParams_base> vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_query(vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_get_path(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_path(vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_get_destroyed(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_destroyed(vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_abort(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->abort();

    METHOD_VOID();
}

inline void HttpRequest_base::s_setTimeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "msecs");

    ARG_NAMED(int32_t, 0, "msecs");
    OPT_ARG_NAMED(v8::Local<v8::Function>, 1, v8::Local<v8::Function>(), "callback");

    hr = pInst->setTimeout(v0, v1, vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_destroy(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(v8::Local<v8::Value>, 0, v8::Undefined(isolate->m_isolate), "err");

    hr = pInst->destroy(v0, vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_setNoDelay(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(bool, 0, true, "noDelay");

    hr = pInst->setNoDelay(v0, vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_setSocketKeepAlive(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(bool, 0, false, "enable");
    OPT_ARG_NAMED(int32_t, 1, 0, "initialDelay");

    hr = pInst->setSocketKeepAlive(v0, v1, vr);

    METHOD_RETURN();
}

inline void HttpRequest_base::s_flushHeaders(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRequest_base> vr;

    METHOD_INSTANCE(HttpRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->flushHeaders(vr);

    METHOD_RETURN();
}
}
