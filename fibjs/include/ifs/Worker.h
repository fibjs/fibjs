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
class WorkerOptions;

class Worker_base : public EventEmitter_base {
    DECLARE_CLASS(Worker_base);
    EVENT_SUPPORT();

public:
    // Worker_base
    static result_t _new(exlib::string path, WorkerOptions* opts, obj_ptr<Worker_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_threadId(int32_t& retVal) = 0;
    virtual result_t postMessage(v8::Local<v8::Value> data) = 0;
    virtual result_t postMessage(v8::Local<v8::Value> data, v8::Local<v8::Array> transfer) = 0;
    virtual result_t terminate(int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t ref() = 0;
    virtual result_t unref() = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Worker_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_threadId(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_postMessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_terminate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_ref(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_unref(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ononline(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_ononline(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onexit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onexit(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE1(Worker_base, terminate, int32_t);
};
}

#include "ifs/WorkerOptions.h"
#include "Worker.inl.h"
