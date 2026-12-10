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
#include "ifs/EventEmitter.h"

namespace fibjs {

class EventEmitter_base;
class RTCListenerOptions;

class RTCListener_base : public EventEmitter_base {
    DECLARE_CLASS(RTCListener_base);
    EVENT_SUPPORT();

public:
    class AddressType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("address"), GetReturnValue(isolate, address)).Check();
            retVal->Set(context, isolate->NewStringLiteral("family"), GetReturnValue(isolate, family)).Check();
            retVal->Set(context, isolate->NewStringLiteral("port"), GetReturnValue(isolate, port)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, address));
            args.push_back(GetReturnValue(isolate, family));
            args.push_back(GetReturnValue(isolate, port));
        }

    public:
        exlib::string address;
        exlib::string family;
        int32_t port;
    };

public:
    // RTCListener_base
    static result_t _new(RTCListenerOptions* options, obj_ptr<RTCListener_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t listen(int32_t port, exlib::string addr, obj_ptr<RTCListener_base>& retVal) = 0;
    virtual result_t address(obj_ptr<AddressType>& retVal) = 0;
    virtual result_t close(obj_ptr<RTCListener_base>& retVal) = 0;
    virtual result_t stop(obj_ptr<RTCListener_base>& retVal) = 0;
    virtual result_t get_certificate(v8::Local<v8::Object>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<RTCListener_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_listen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_address(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_stop(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_certificate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onconnection(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onconnection(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/RTCListenerOptions.h"
#include "RTCListener.inl.h"
