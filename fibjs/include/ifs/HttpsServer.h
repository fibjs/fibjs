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
#include "ifs/HttpServer.h"

namespace fibjs {

class HttpServer_base;
class SecureContext_base;
class Handler_base;
class TlsOptions;

class HttpsServer_base : public HttpServer_base {
    DECLARE_CLASS(HttpsServer_base);

public:
    using Union_HttpsServer_hdlr = std::variant<obj_ptr<Handler_base>, HttpRouteMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HttpRouteMap, exlib::string, v8::Local<v8::Function>>>>;

public:
    // HttpsServer_base
    static result_t _new(SecureContext_base* context, int32_t port, Union_HttpsServer_hdlr hdlr, obj_ptr<HttpsServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(SecureContext_base* context, exlib::string addr, int32_t port, Union_HttpsServer_hdlr hdlr, obj_ptr<HttpsServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(TlsOptions* options, Union_HttpsServer_hdlr hdlr, obj_ptr<HttpsServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(SecureContext_base* context, Union_HttpsServer_hdlr hdlr, obj_ptr<HttpsServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_secureContext(obj_ptr<SecureContext_base>& retVal) = 0;
    virtual result_t setSecureContext(SecureContext_base* context) = 0;
    virtual result_t setSecureContext(TlsOptions* options) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<HttpsServer_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_secureContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setSecureContext(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/SecureContext.h"
#include "ifs/Handler.h"
#include "ifs/TlsOptions.h"
#include "HttpsServer.inl.h"
