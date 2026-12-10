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

class MessageEventInit;
class MessagePort_base;

class MessageEvent_base : public object_base {
    DECLARE_CLASS(MessageEvent_base);

public:
    // MessageEvent_base
    static result_t _new(exlib::string type, MessageEventInit* eventInitDict, obj_ptr<MessageEvent_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_type(exlib::string& retVal) = 0;
    virtual result_t get_origin(exlib::string& retVal) = 0;
    virtual result_t get_lastEventId(exlib::string& retVal) = 0;
    virtual result_t get_source(v8::Local<v8::Value>& retVal) = 0;
    virtual result_t get_ports(std::vector<obj_ptr<MessagePort_base>>& retVal) = 0;
    virtual result_t get_data(v8::Local<v8::Value>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<MessageEvent_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_origin(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_lastEventId(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_source(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ports(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_data(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/MessageEventInit.h"
#include "ifs/MessagePort.h"
#include "MessageEvent.inl.h"
