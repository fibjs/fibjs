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
#include "ifs/TcpServer.h"

namespace fibjs {

class TcpServer_base;
class Handler_base;
class CorsOptions;

class HttpServer_base : public TcpServer_base {
    DECLARE_CLASS(HttpServer_base);

public:
    using Union_HttpServer_hdlr = std::variant<obj_ptr<Handler_base>, HttpRouteMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HttpRouteMap, exlib::string, v8::Local<v8::Function>>>>;

public:
    // HttpServer_base
    static result_t _new(int32_t port, Union_HttpServer_hdlr hdlr, obj_ptr<HttpServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string addr, int32_t port, Union_HttpServer_hdlr hdlr, obj_ptr<HttpServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string addr, Union_HttpServer_hdlr hdlr, obj_ptr<HttpServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(Union_HttpServer_hdlr hdlr, obj_ptr<HttpServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t enableCrossOrigin(exlib::string allowHeaders, CorsOptions* options) = 0;
    virtual result_t get_maxHeadersCount(int32_t& retVal) = 0;
    virtual result_t set_maxHeadersCount(int32_t newVal) = 0;
    virtual result_t get_maxHeaderSize(int32_t& retVal) = 0;
    virtual result_t set_maxHeaderSize(int32_t newVal) = 0;
    virtual result_t get_maxBodySize(int32_t& retVal) = 0;
    virtual result_t set_maxBodySize(int32_t newVal) = 0;
    virtual result_t get_enableEncoding(bool& retVal) = 0;
    virtual result_t set_enableEncoding(bool newVal) = 0;
    virtual result_t get_serverName(exlib::string& retVal) = 0;
    virtual result_t set_serverName(exlib::string newVal) = 0;
    virtual result_t get_listening(bool& retVal) = 0;
    virtual result_t get_connections(int32_t& retVal) = 0;
    virtual result_t closeAllConnections() = 0;
    virtual result_t closeIdleConnections() = 0;
    virtual result_t setTimeout(int32_t msecs, v8::Local<v8::Function> callback, obj_ptr<HttpServer_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<HttpServer_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_enableCrossOrigin(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_enableEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_enableEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_serverName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_serverName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_listening(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_connections(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_closeAllConnections(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_closeIdleConnections(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setTimeout(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Handler.h"
#include "ifs/CorsOptions.h"
#include "HttpServer.inl.h"
