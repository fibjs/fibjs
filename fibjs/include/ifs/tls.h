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

namespace fibjs {

class TLSSocket_base;
class TLSHandler_base;
class TLSServer_base;
class TlsOptions;
class SecureContext_base;
class Handler_base;
class Stream_base;
class TlsConnectOptions;

class tls_base : public object_base {
    DECLARE_CLASS(tls_base);

public:
    using Union_createServer_options = std::variant<obj_ptr<TlsOptions>, obj_ptr<SecureContext_base>>;
    using Union_createServer_listener = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;
    using Union_connect_options = std::variant<obj_ptr<TlsConnectOptions>, exlib::string, int32_t>;

public:
    // tls_base
    static result_t createServer(Union_createServer_options options, Union_createServer_listener listener, obj_ptr<TLSServer_base>& retVal);
    static result_t createSecureContext(TlsOptions* options, bool isServer, obj_ptr<SecureContext_base>& retVal);
    static result_t createSecureContext(bool isServer, obj_ptr<SecureContext_base>& retVal);
    static result_t get_secureContext(obj_ptr<SecureContext_base>& retVal);
    static result_t connect(TlsConnectOptions* options, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(Union_connect_options options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(int32_t port, TlsConnectOptions* options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(int32_t port, exlib::string host, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(int32_t port, exlib::string host, TlsConnectOptions* options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(int32_t port, exlib::string host, TlsConnectOptions* options, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(exlib::string url, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(exlib::string url, SecureContext_base* secureContext, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(exlib::string url, TlsConnectOptions* options, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(exlib::string url, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(exlib::string url, SecureContext_base* secureContext, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(exlib::string url, SecureContext_base* secureContext, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(exlib::string url, TlsConnectOptions* options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<tls_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_createServer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createSecureContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_secureContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_connect(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE2(tls_base, connect, obj_ptr<TlsConnectOptions>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE3(tls_base, connect, Union_connect_options, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE4(tls_base, connect, int32_t, obj_ptr<TlsConnectOptions>, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE4(tls_base, connect, int32_t, exlib::string, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE5(tls_base, connect, int32_t, exlib::string, obj_ptr<TlsConnectOptions>, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE4(tls_base, connect, int32_t, exlib::string, obj_ptr<TlsConnectOptions>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE3(tls_base, connect, exlib::string, int32_t, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE4(tls_base, connect, exlib::string, SecureContext_base*, int32_t, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE3(tls_base, connect, exlib::string, obj_ptr<TlsConnectOptions>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE4(tls_base, connect, exlib::string, int32_t, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE4(tls_base, connect, exlib::string, SecureContext_base*, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE5(tls_base, connect, exlib::string, SecureContext_base*, int32_t, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE4(tls_base, connect, exlib::string, obj_ptr<TlsConnectOptions>, v8::Local<v8::Function>, obj_ptr<Stream_base>);
};
}

#include "ifs/TLSSocket.h"
#include "ifs/TLSHandler.h"
#include "ifs/TLSServer.h"
#include "ifs/TlsOptions.h"
#include "ifs/SecureContext.h"
#include "ifs/Handler.h"
#include "ifs/Stream.h"
#include "ifs/TlsConnectOptions.h"

namespace fibjs {
inline ClassInfo& tls_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "createServer", s_static_createServer, true, ClassData::ASYNC_SYNC },
        { "createSecureContext", s_static_createSecureContext, true, ClassData::ASYNC_SYNC },
        { "connect", s_static_connect, true, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "TLSSocket", TLSSocket_base::class_info },
        { "Handler", TLSHandler_base::class_info },
        { "Server", TLSServer_base::class_info }
    };

    static ClassData::ClassProperty s_property[] = {
        { "secureContext", s_static_get_secureContext, block_set, true }
    };

    static ClassData s_cd = {
        "tls", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void tls_base::s_static_createServer(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<TLSServer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "listener");

    ARG(Union_createServer_options, 0);
    ARG(Union_createServer_listener, 1);

    hr = createServer(v0, v1, vr);

    METHOD_RETURN();
}

inline void tls_base::s_static_createSecureContext(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SecureContext_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "options");

    ARG_NAMED(obj_ptr<TlsOptions>, 0, "options");
    OPT_ARG_NAMED(bool, 1, false, "isServer");

    hr = createSecureContext((TlsOptions*)v0, v1, vr);

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(bool, 0, false, "isServer");

    hr = createSecureContext(v0, vr);

    METHOD_RETURN();
}

inline void tls_base::s_static_get_secureContext(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SecureContext_base> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_secureContext(vr);

    METHOD_RETURN();
}

inline void tls_base::s_static_connect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    ASYNC_METHOD_ENTER_FUNC("tls.connect");

    METHOD_OVER_NAMED(1, 1, "options");

    ARG_NAMED(obj_ptr<TlsConnectOptions>, 0, "options");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, cb, args);
    else
        hr = ac_connect(v0, vr);

    METHOD_OVER_NAMED(2, 2, "connectListener");

    ARG(Union_connect_options, 0);
    ARG_NAMED(v8::Local<v8::Function>, 1, "connectListener");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, v1, cb, args);
    else
        hr = ac_connect(v0, v1, vr);

    METHOD_OVER_NAMED(3, 3, "connectListener");

    ARG_NAMED(int32_t, 0, "port");
    ARG_NAMED(obj_ptr<TlsConnectOptions>, 1, "options");
    ARG_NAMED(v8::Local<v8::Function>, 2, "connectListener");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, v1, v2, cb, args);
    else
        hr = ac_connect(v0, v1, v2, vr);

    METHOD_OVER_NAMED(3, 3, "connectListener");

    ARG_NAMED(int32_t, 0, "port");
    ARG_NAMED(exlib::string, 1, "host");
    ARG_NAMED(v8::Local<v8::Function>, 2, "connectListener");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, v1, v2, cb, args);
    else
        hr = ac_connect(v0, v1, v2, vr);

    METHOD_OVER_NAMED(4, 4, "connectListener");

    ARG_NAMED(int32_t, 0, "port");
    ARG_NAMED(exlib::string, 1, "host");
    ARG_NAMED(obj_ptr<TlsConnectOptions>, 2, "options");
    ARG_NAMED(v8::Local<v8::Function>, 3, "connectListener");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, v1, v2, v3, cb, args);
    else
        hr = ac_connect(v0, v1, v2, v3, vr);

    METHOD_OVER_NAMED(3, 1, "port");

    ARG_NAMED(int32_t, 0, "port");
    OPT_ARG_NAMED(exlib::string, 1, "localhost", "host");
    OPT_ARG_NAMED(obj_ptr<TlsConnectOptions>, 2, new TlsConnectOptions(), "options");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, v1, v2, cb, args);
    else
        hr = ac_connect(v0, v1, v2, vr);

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(int32_t, 1, 0, "timeout");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, v1, cb, args);
    else
        hr = ac_connect(v0, v1, vr);

    METHOD_OVER_NAMED(3, 2, "secureContext");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<SecureContext_base>, 1, "secureContext");
    OPT_ARG_NAMED(int32_t, 2, 0, "timeout");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, v1.get(), v2, cb, args);
    else
        hr = ac_connect(v0, v1.get(), v2, vr);

    METHOD_OVER_NAMED(2, 2, "options");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<TlsConnectOptions>, 1, "options");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, v1, cb, args);
    else
        hr = ac_connect(v0, v1, vr);

    METHOD_OVER_NAMED(3, 3, "connectListener");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(int32_t, 1, "timeout");
    ARG_NAMED(v8::Local<v8::Function>, 2, "connectListener");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, v1, v2, cb, args);
    else
        hr = ac_connect(v0, v1, v2, vr);

    METHOD_OVER_NAMED(3, 3, "connectListener");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<SecureContext_base>, 1, "secureContext");
    ARG_NAMED(v8::Local<v8::Function>, 2, "connectListener");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, v1.get(), v2, cb, args);
    else
        hr = ac_connect(v0, v1.get(), v2, vr);

    METHOD_OVER_NAMED(4, 4, "connectListener");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<SecureContext_base>, 1, "secureContext");
    ARG_NAMED(int32_t, 2, "timeout");
    ARG_NAMED(v8::Local<v8::Function>, 3, "connectListener");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, v1.get(), v2, v3, cb, args);
    else
        hr = ac_connect(v0, v1.get(), v2, v3, vr);

    METHOD_OVER_NAMED(3, 3, "connectListener");

    ARG_NAMED(exlib::string, 0, "url");
    ARG_NAMED(obj_ptr<TlsConnectOptions>, 1, "options");
    ARG_NAMED(v8::Local<v8::Function>, 2, "connectListener");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, v1, v2, cb, args);
    else
        hr = ac_connect(v0, v1, v2, vr);

    ASYNC_METHOD_RETURN();
}
}
