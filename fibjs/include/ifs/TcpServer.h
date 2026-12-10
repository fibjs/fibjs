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
class Handler_base;
class TcpServerOptions;
class Socket_base;

class TcpServer_base : public EventEmitter_base {
    DECLARE_CLASS(TcpServer_base);
    EVENT_SUPPORT();

public:
    using Union_TcpServer_listener = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;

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
    // TcpServer_base
    static result_t _new(int32_t port, Union_TcpServer_listener listener, obj_ptr<TcpServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string addr, int32_t port, Union_TcpServer_listener listener, obj_ptr<TcpServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(TcpServerOptions* options, Union_TcpServer_listener listener, obj_ptr<TcpServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string addr, Union_TcpServer_listener listener, obj_ptr<TcpServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(Union_TcpServer_listener listener, obj_ptr<TcpServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t start(obj_ptr<TcpServer_base>& retVal) = 0;
    virtual result_t listen(int32_t port, exlib::string addr, int32_t backlog, obj_ptr<TcpServer_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t stop(obj_ptr<TcpServer_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t close(obj_ptr<TcpServer_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t address(obj_ptr<AddressType>& retVal) = 0;
    virtual result_t get_socket(obj_ptr<Socket_base>& retVal) = 0;
    virtual result_t get_timeout(int32_t& retVal) = 0;
    virtual result_t set_timeout(int32_t newVal) = 0;
    virtual result_t get_handler(obj_ptr<Handler_base>& retVal) = 0;
    virtual result_t set_handler(Handler_base* newVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<TcpServer_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_start(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_listen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_stop(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_address(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_socket(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_handler(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_handler(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onlistening(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onlistening(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onconnection(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onconnection(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE4(TcpServer_base, listen, int32_t, exlib::string, int32_t, obj_ptr<TcpServer_base>);
    ASYNC_MEMBERVALUE1(TcpServer_base, stop, obj_ptr<TcpServer_base>);
    ASYNC_MEMBERVALUE1(TcpServer_base, close, obj_ptr<TcpServer_base>);
};
}

#include "ifs/Handler.h"
#include "ifs/TcpServerOptions.h"
#include "ifs/Socket.h"
#include "TcpServer.inl.h"
