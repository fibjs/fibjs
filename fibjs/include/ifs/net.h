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

class NetworkInterfaceInfo;
class BlockList_base;
class Socket_base;
class Stream_base;
class ConnectOptions;
class Smtp_base;
class TcpServer_base;
class TcpServerOptions;
class Handler_base;
class UrlObject_base;

class net_base : public object_base {
    DECLARE_CLASS(net_base);

public:
    using Union_connect_options = std::variant<exlib::string, int32_t, obj_ptr<ConnectOptions>>;
    using Union_createConnection_options = std::variant<exlib::string, int32_t, obj_ptr<ConnectOptions>>;
    using Union_createServer_listener = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;

public:
    enum {
        C_AF_UNIX = 1,
        C_AF_PIPE = 1,
        C_AF_INET = 2,
        C_AF_INET6 = 10
    };

public:
    // net_base
    static result_t get_use_uv_socket(bool& retVal);
    static result_t set_use_uv_socket(bool newVal);
    static result_t info(NetworkInterfaces& retVal);
    static result_t resolve(exlib::string name, int32_t family, exlib::string& retVal, AsyncHandle ac);
    static result_t ip(exlib::string name, exlib::string& retVal, AsyncHandle ac);
    static result_t ipv6(exlib::string name, exlib::string& retVal, AsyncHandle ac);
    static result_t connect(Union_connect_options options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(int32_t port, exlib::string host, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(int32_t port, exlib::string host, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(exlib::string path, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(ConnectOptions* options, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(int32_t port, exlib::string host, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t connect(exlib::string url, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t createConnection(Union_createConnection_options options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t createConnection(int32_t port, exlib::string host, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t createConnection(int32_t port, exlib::string host, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t createConnection(exlib::string path, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t createConnection(ConnectOptions* options, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t createConnection(int32_t port, exlib::string host, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t createConnection(exlib::string url, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    static result_t openSmtp(exlib::string url, int32_t timeout, obj_ptr<Smtp_base>& retVal, AsyncHandle ac);
    static result_t createServer(TcpServerOptions* options, Union_createServer_listener listener, obj_ptr<TcpServer_base>& retVal);
    static result_t createServer(Union_createServer_listener listener, obj_ptr<TcpServer_base>& retVal);
    static result_t backend(exlib::string& retVal);
    static result_t isIP(v8::Local<v8::Value> ip, int32_t& retVal);
    static result_t isIPv4(v8::Local<v8::Value> ip, bool& retVal);
    static result_t isIPv6(v8::Local<v8::Value> ip, bool& retVal);
    static result_t getDefaultAutoSelectFamily(bool& retVal);
    static result_t setDefaultAutoSelectFamily(bool enabled);
    static result_t getDefaultAutoSelectFamilyAttemptTimeout(int32_t& retVal);
    static result_t setDefaultAutoSelectFamilyAttemptTimeout(int32_t milliseconds);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<net_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_get_use_uv_socket(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_use_uv_socket(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_info(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resolve(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_ip(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_ipv6(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_connect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createConnection(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_openSmtp(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createServer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_backend(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isIP(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isIPv4(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isIPv6(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getDefaultAutoSelectFamily(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_setDefaultAutoSelectFamily(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getDefaultAutoSelectFamilyAttemptTimeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_setDefaultAutoSelectFamilyAttemptTimeout(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE3(net_base, resolve, exlib::string, int32_t, exlib::string);
    ASYNC_STATICVALUE2(net_base, ip, exlib::string, exlib::string);
    ASYNC_STATICVALUE2(net_base, ipv6, exlib::string, exlib::string);
    ASYNC_STATICVALUE3(net_base, connect, Union_connect_options, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE4(net_base, connect, int32_t, exlib::string, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE5(net_base, connect, int32_t, exlib::string, int32_t, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE4(net_base, connect, exlib::string, int32_t, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE2(net_base, connect, obj_ptr<ConnectOptions>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE4(net_base, connect, int32_t, exlib::string, int32_t, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE3(net_base, connect, exlib::string, int32_t, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE3(net_base, createConnection, Union_createConnection_options, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE4(net_base, createConnection, int32_t, exlib::string, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE5(net_base, createConnection, int32_t, exlib::string, int32_t, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE4(net_base, createConnection, exlib::string, int32_t, v8::Local<v8::Function>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE2(net_base, createConnection, obj_ptr<ConnectOptions>, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE4(net_base, createConnection, int32_t, exlib::string, int32_t, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE3(net_base, createConnection, exlib::string, int32_t, obj_ptr<Stream_base>);
    ASYNC_STATICVALUE3(net_base, openSmtp, exlib::string, int32_t, obj_ptr<Smtp_base>);
};
}

#include "ifs/NetworkInterfaceInfo.h"
#include "ifs/BlockList.h"
#include "ifs/Socket.h"
#include "ifs/Stream.h"
#include "ifs/ConnectOptions.h"
#include "ifs/Smtp.h"
#include "ifs/TcpServer.h"
#include "ifs/TcpServerOptions.h"
#include "ifs/Handler.h"
#include "ifs/UrlObject.h"
#include "net.inl.h"
