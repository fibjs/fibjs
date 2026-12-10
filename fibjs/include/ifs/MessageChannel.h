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

class MessagePort_base;

class MessageChannel_base : public object_base {
    DECLARE_CLASS(MessageChannel_base);

public:
    // MessageChannel_base
    static result_t _new(obj_ptr<MessageChannel_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_port1(obj_ptr<MessagePort_base>& retVal) = 0;
    virtual result_t get_port2(obj_ptr<MessagePort_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<MessageChannel_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_port1(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_port2(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/MessagePort.h"
#include "MessageChannel.inl.h"
