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
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, headerTableSize));
            args.push_back(GetReturnValue(isolate, enablePush));
            args.push_back(GetReturnValue(isolate, maxConcurrentStreams));
            args.push_back(GetReturnValue(isolate, initialWindowSize));
            args.push_back(GetReturnValue(isolate, maxFrameSize));
            args.push_back(GetReturnValue(isolate, maxHeaderListSize));
        }

    public:
        double headerTableSize;
        bool enablePush;
        double maxConcurrentStreams;
        double initialWindowSize;
        double maxFrameSize;
        double maxHeaderListSize;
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

namespace fibjs {
inline ClassInfo& http2_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "createServer", s_static_createServer, true, ClassData::ASYNC_SYNC },
        { "connect", s_static_connect, true, ClassData::ASYNC_ASYNC },
        { "getDefaultSettings", s_static_getDefaultSettings, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "Server", Http2Server_base::class_info },
        { "Http2Stream", Http2Stream_base::class_info },
        { "Http2Session", Http2Session_base::class_info },
        { "constants", http2_constants_base::class_info }
    };

    static ClassData s_cd = {
        "http2", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void http2_base::s_static_createServer(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Http2Server_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "hdlr");

    ARG(Union_createServer_options, 0);
    ARG(Union_createServer_hdlr, 1);

    hr = createServer(v0, v1, vr);

    METHOD_RETURN();
}

inline void http2_base::s_static_connect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Http2Session_base> vr;

    ASYNC_METHOD_ENTER("http2.connect");

    METHOD_OVER_NAMED(2, 1, "authority");

    ARG_NAMED(exlib::string, 0, "authority");
    OPT_ARG_NAMED(obj_ptr<TlsConnectOptions>, 1, new TlsConnectOptions(), "options");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, v1, cb, args);
    else
        hr = ac_connect(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void http2_base::s_static_getDefaultSettings(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<GetDefaultSettingsType> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = getDefaultSettings(vr);

    METHOD_RETURN();
}
}
