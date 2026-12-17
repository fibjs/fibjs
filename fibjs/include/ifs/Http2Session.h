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
#include "ifs/EventEmitter.h"

namespace fibjs {

class EventEmitter_base;
class Stream_base;
class Http2Stream_base;
class Http2RequestOptions;
class Buffer_base;
class Http2Settings;

class Http2Session_base : public EventEmitter_base {
    DECLARE_CLASS(Http2Session_base);
    EVENT_SUPPORT();

public:
    class RemoteSettingsType : public NType {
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
    class LocalSettingsType : public NType {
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
    // Http2Session_base
    virtual result_t get_remoteSettings(obj_ptr<RemoteSettingsType>& retVal) = 0;
    virtual result_t get_localSettings(obj_ptr<LocalSettingsType>& retVal) = 0;
    virtual result_t get_destroyed(bool& retVal) = 0;
    virtual result_t get_closed(bool& retVal) = 0;
    virtual result_t get_alpnProtocol(exlib::string& retVal) = 0;
    virtual result_t get_socket(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t request(HeaderMap& headers, Http2RequestOptions* options, obj_ptr<Http2Stream_base>& retVal) = 0;
    virtual result_t goaway(int32_t code, int32_t lastStreamId) = 0;
    virtual result_t goaway(int32_t code, int32_t lastStreamId, Buffer_base* opaqueData) = 0;
    virtual result_t ping(int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t settings(Http2Settings* settings) = 0;
    virtual result_t close(AsyncHandle ac) = 0;
    virtual result_t destroy() = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<Http2Session_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_remoteSettings(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_localSettings(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_destroyed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_closed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_alpnProtocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_socket(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_request(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_goaway(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_ping(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_settings(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_destroy(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onstream(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onstream(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ongoaway(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_ongoaway(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE1(Http2Session_base, ping, int32_t);
    ASYNC_MEMBER0(Http2Session_base, close);
};
}

#include "ifs/Stream.h"
#include "ifs/Http2Stream.h"
#include "ifs/Http2RequestOptions.h"
#include "ifs/Buffer.h"
#include "ifs/Http2Settings.h"
#include "Http2Session.inl.h"
