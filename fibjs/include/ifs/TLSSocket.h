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
#include "ifs/Stream.h"

namespace fibjs {

class Stream_base;
class SecureContext_base;
class TlsOptions;
class X509Certificate_base;

class TLSSocket_base : public Stream_base {
    DECLARE_CLASS(TLSSocket_base);

public:
    // TLSSocket_base
    static result_t _new(obj_ptr<TLSSocket_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(SecureContext_base* context, obj_ptr<TLSSocket_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(TlsOptions* options, bool isServer, obj_ptr<TLSSocket_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t connect(Stream_base* socket, exlib::string server_name, AsyncHandle ac) = 0;
    virtual result_t connect(Stream_base* socket, v8::Local<v8::Function> connectListener, AsyncHandle ac) = 0;
    virtual result_t connect(Stream_base* socket, exlib::string server_name, v8::Local<v8::Function> connectListener, AsyncHandle ac) = 0;
    virtual result_t accept(Stream_base* socket, AsyncHandle ac) = 0;
    virtual result_t get_stream(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t getProtocol(exlib::string& retVal) = 0;
    virtual result_t getX509Certificate(obj_ptr<X509Certificate_base>& retVal) = 0;
    virtual result_t getPeerX509Certificate(obj_ptr<X509Certificate_base>& retVal) = 0;
    virtual result_t isSessionReused(bool& retVal) = 0;
    virtual result_t get_secureContext(obj_ptr<SecureContext_base>& retVal) = 0;
    virtual result_t get_remoteAddress(exlib::string& retVal) = 0;
    virtual result_t get_remotePort(int32_t& retVal) = 0;
    virtual result_t get_localAddress(exlib::string& retVal) = 0;
    virtual result_t get_localPort(int32_t& retVal) = 0;
    virtual result_t get_alpnProtocol(exlib::string& retVal) = 0;
    virtual result_t get_timeout(int32_t& retVal) = 0;
    virtual result_t set_timeout(int32_t newVal) = 0;
    virtual result_t setTimeout(int32_t timeout, obj_ptr<TLSSocket_base>& retVal) = 0;
    virtual result_t setTimeout(int32_t timeout, v8::Local<v8::Function> callback, obj_ptr<TLSSocket_base>& retVal) = 0;
    virtual result_t setKeepAlive(bool enable, int32_t initialDelay, obj_ptr<TLSSocket_base>& retVal) = 0;
    virtual result_t setNoDelay(bool noDelay, obj_ptr<TLSSocket_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<TLSSocket_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_connect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_accept(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_stream(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getProtocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getX509Certificate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getPeerX509Certificate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isSessionReused(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_secureContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_remoteAddress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_remotePort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_localAddress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_localPort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_alpnProtocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setTimeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setKeepAlive(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setNoDelay(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBER2(TLSSocket_base, connect, Stream_base*, exlib::string);
    ASYNC_MEMBER2(TLSSocket_base, connect, Stream_base*, v8::Local<v8::Function>);
    ASYNC_MEMBER3(TLSSocket_base, connect, Stream_base*, exlib::string, v8::Local<v8::Function>);
    ASYNC_MEMBER1(TLSSocket_base, accept, Stream_base*);
};
}

#include "ifs/SecureContext.h"
#include "ifs/TlsOptions.h"
#include "ifs/X509Certificate.h"
#include "TLSSocket.inl.h"
