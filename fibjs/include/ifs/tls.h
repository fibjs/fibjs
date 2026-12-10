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
#include "tls.inl.h"
