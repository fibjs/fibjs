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

class MessagePort_base : public EventEmitter_base {
    DECLARE_CLASS(MessagePort_base);
    EVENT_SUPPORT();

public:
    // MessagePort_base
    virtual result_t postMessage(v8::Local<v8::Value> data) = 0;
    virtual result_t postMessage(v8::Local<v8::Value> data, v8::Local<v8::Array> transfer) = 0;
    virtual result_t start() = 0;
    virtual result_t close() = 0;
    virtual result_t ref() = 0;
    virtual result_t unref() = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<MessagePort_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_postMessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_start(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_ref(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_unref(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onmessageerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onmessageerror(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "MessagePort.inl.h"
