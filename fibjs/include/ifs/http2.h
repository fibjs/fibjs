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

class Http2Server_base;
class TlsOptions;
class SecureContext_base;
class Handler_base;
class Http2Session_base;
class TlsConnectOptions;
class Http2Stream_base;
class http2_constants_base;

class http2_base : public object_base {
    DECLARE_CLASS(http2_base);

public:
    using Union_createServer_options = std::variant<obj_ptr<TlsOptions>, obj_ptr<SecureContext_base>>;
    using Union_createServer_hdlr = std::variant<obj_ptr<Handler_base>, HttpRouteMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HttpRouteMap, exlib::string, v8::Local<v8::Function>>>>;

public:
    class GetDefaultSettingsType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("headerTableSize"), GetReturnValue(isolate, headerTableSize)).Check();
            retVal->Set(context, isolate->NewStringLiteral("enablePush"), GetReturnValue(isolate, enablePush)).Check();
            retVal->Set(context, isolate->NewStringLiteral("maxConcurrentStreams"), GetReturnValue(isolate, maxConcurrentStreams)).Check();
            retVal->Set(context, isolate->NewStringLiteral("initialWindowSize"), GetReturnValue(isolate, initialWindowSize)).Check();
            retVal->Set(context, isolate->NewStringLiteral("maxFrameSize"), GetReturnValue(isolate, maxFrameSize)).Check();
            retVal->Set(context, isolate->NewStringLiteral("maxHeaderListSize"), GetReturnValue(isolate, maxHeaderListSize)).Check();
            retVal->Set(context, isolate->NewStringLiteral("enableConnectProtocol"), GetReturnValue(isolate, enableConnectProtocol)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, headerTableSize));
            args.push_back(GetReturnValue(isolate, enablePush));
            args.push_back(GetReturnValue(isolate, maxConcurrentStreams));
            args.push_back(GetReturnValue(isolate, initialWindowSize));
            args.push_back(GetReturnValue(isolate, maxFrameSize));
            args.push_back(GetReturnValue(isolate, maxHeaderListSize));
            args.push_back(GetReturnValue(isolate, enableConnectProtocol));
        }

    public:
        double headerTableSize;
        bool enablePush;
        double maxConcurrentStreams;
        double initialWindowSize;
        double maxFrameSize;
        double maxHeaderListSize;
        bool enableConnectProtocol;
    };

public:
    // http2_base
    static result_t createServer(Union_createServer_options options, Union_createServer_hdlr hdlr, obj_ptr<Http2Server_base>& retVal);
    static result_t connect(exlib::string authority, TlsConnectOptions* options, obj_ptr<Http2Session_base>& retVal, AsyncHandle ac);
    static result_t getDefaultSettings(obj_ptr<GetDefaultSettingsType>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<http2_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_createServer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_connect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getDefaultSettings(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE3(http2_base, connect, exlib::string, obj_ptr<TlsConnectOptions>, obj_ptr<Http2Session_base>);
};
}

#include "ifs/Http2Server.h"
#include "ifs/TlsOptions.h"
#include "ifs/SecureContext.h"
#include "ifs/Handler.h"
#include "ifs/Http2Session.h"
#include "ifs/TlsConnectOptions.h"
#include "ifs/Http2Stream.h"
#include "ifs/http2_constants.h"
#include "http2.inl.h"
