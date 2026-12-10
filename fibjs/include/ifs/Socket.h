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
class net_base;
class ConnectOptions;
class Buffer_base;

class Socket_base : public Stream_base {
    DECLARE_CLASS(Socket_base);

public:
    using Union_send_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // Socket_base
    static result_t _new(int32_t family, obj_ptr<Socket_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_family(int32_t& retVal) = 0;
    virtual result_t get_remoteAddress(exlib::string& retVal) = 0;
    virtual result_t get_remotePort(int32_t& retVal) = 0;
    virtual result_t get_localAddress(exlib::string& retVal) = 0;
    virtual result_t get_localPort(int32_t& retVal) = 0;
    virtual result_t get_timeout(int32_t& retVal) = 0;
    virtual result_t set_timeout(int32_t newVal) = 0;
    virtual result_t connect(ConnectOptions* options, obj_ptr<Stream_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t connect(ConnectOptions* options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t connect(int32_t port, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t connect(int32_t port, exlib::string host, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t connect(int32_t port, exlib::string host, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t connect(int32_t port, exlib::string host, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t connect(exlib::string path, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t connect(exlib::string path, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t connect(exlib::string path, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t bind(int32_t port, bool allowIPv4) = 0;
    virtual result_t bind(exlib::string addr, int32_t port, bool allowIPv4) = 0;
    virtual result_t listen(int32_t backlog) = 0;
    virtual result_t accept(obj_ptr<Socket_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t setKeepAlive(bool enable, int32_t initialDelay, obj_ptr<Socket_base>& retVal) = 0;
    virtual result_t setNoDelay(bool noDelay, obj_ptr<Socket_base>& retVal) = 0;
    virtual result_t isAlive(bool& retVal) = 0;
    virtual result_t recv(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t send(Union_send_data data, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t abort() = 0;
    virtual result_t setTimeout(int32_t timeout, obj_ptr<Socket_base>& retVal) = 0;
    virtual result_t setTimeout(int32_t timeout, v8::Local<v8::Function> callback, obj_ptr<Socket_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Socket_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_family(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_remoteAddress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_remotePort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_localAddress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_localPort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_connect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_bind(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_listen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_accept(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setKeepAlive(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setNoDelay(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isAlive(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_recv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_send(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_abort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setTimeout(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE2(Socket_base, connect, obj_ptr<ConnectOptions>, obj_ptr<Stream_base>);
    ASYNC_MEMBERVALUE3(Socket_base, connect, obj_ptr<ConnectOptions>, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_MEMBERVALUE3(Socket_base, connect, int32_t, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_MEMBERVALUE4(Socket_base, connect, int32_t, exlib::string, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_MEMBERVALUE5(Socket_base, connect, int32_t, exlib::string, int32_t, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_MEMBERVALUE4(Socket_base, connect, int32_t, exlib::string, int32_t, obj_ptr<Stream_base>);
    ASYNC_MEMBERVALUE3(Socket_base, connect, exlib::string, int32_t, obj_ptr<Stream_base>);
    ASYNC_MEMBERVALUE3(Socket_base, connect, exlib::string, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_MEMBERVALUE4(Socket_base, connect, exlib::string, int32_t, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_MEMBERVALUE1(Socket_base, accept, obj_ptr<Socket_base>);
    ASYNC_MEMBERVALUE2(Socket_base, recv, int32_t, obj_ptr<Buffer_base>);
    ASYNC_MEMBERVALUE2(Socket_base, send, Union_send_data, int32_t);
};
}

#include "ifs/net.h"
#include "ifs/ConnectOptions.h"
#include "ifs/Buffer.h"
#include "Socket.inl.h"
