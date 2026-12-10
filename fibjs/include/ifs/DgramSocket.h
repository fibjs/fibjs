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
class DgramBindOptions;
class Buffer_base;

class DgramSocket_base : public EventEmitter_base {
    DECLARE_CLASS(DgramSocket_base);
    EVENT_SUPPORT();

public:
    using Union_send_msg = std::variant<obj_ptr<Buffer_base>, exlib::string>;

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
            retVal->Set(context, isolate->NewStringLiteral("family"), GetReturnValue(isolate, family)).Check();
            retVal->Set(context, isolate->NewStringLiteral("address"), GetReturnValue(isolate, address)).Check();
            retVal->Set(context, isolate->NewStringLiteral("port"), GetReturnValue(isolate, port)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, family));
            args.push_back(GetReturnValue(isolate, address));
            args.push_back(GetReturnValue(isolate, port));
        }

    public:
        exlib::string family;
        exlib::string address;
        int32_t port;
    };

public:
    // DgramSocket_base
    virtual result_t bind(int32_t port, exlib::string addr, obj_ptr<DgramSocket_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t bind(DgramBindOptions* opts, obj_ptr<DgramSocket_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t send(Union_send_msg msg, int32_t port, exlib::string address, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t send(Union_send_msg msg, int32_t offset, int32_t length, int32_t port, exlib::string address, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t address(obj_ptr<AddressType>& retVal) = 0;
    virtual result_t close(obj_ptr<DgramSocket_base>& retVal) = 0;
    virtual result_t close(v8::Local<v8::Function> callback, obj_ptr<DgramSocket_base>& retVal) = 0;
    virtual result_t getRecvBufferSize(int32_t& retVal) = 0;
    virtual result_t getSendBufferSize(int32_t& retVal) = 0;
    virtual result_t addMembership(exlib::string multicastAddress, exlib::string multicastInterface) = 0;
    virtual result_t dropMembership(exlib::string multicastAddress, exlib::string multicastInterface) = 0;
    virtual result_t setMulticastTTL(int32_t ttl) = 0;
    virtual result_t setRecvBufferSize(int32_t size) = 0;
    virtual result_t setSendBufferSize(int32_t size) = 0;
    virtual result_t setBroadcast(bool flag) = 0;
    virtual result_t ref(obj_ptr<DgramSocket_base>& retVal) = 0;
    virtual result_t unref(obj_ptr<DgramSocket_base>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<DgramSocket_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_bind(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_send(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_address(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getRecvBufferSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getSendBufferSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_addMembership(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_dropMembership(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setMulticastTTL(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setRecvBufferSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setSendBufferSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setBroadcast(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onlistening(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onlistening(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_ref(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_unref(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE3(DgramSocket_base, bind, int32_t, exlib::string, obj_ptr<DgramSocket_base>);
    ASYNC_MEMBERVALUE2(DgramSocket_base, bind, obj_ptr<DgramBindOptions>, obj_ptr<DgramSocket_base>);
    ASYNC_MEMBERVALUE4(DgramSocket_base, send, Union_send_msg, int32_t, exlib::string, int32_t);
    ASYNC_MEMBERVALUE6(DgramSocket_base, send, Union_send_msg, int32_t, int32_t, int32_t, exlib::string, int32_t);
};
}

#include "ifs/DgramBindOptions.h"
#include "ifs/Buffer.h"
#include "DgramSocket.inl.h"
