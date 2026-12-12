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

class Worker_base;
class MessagePort_base;
class MessageChannel_base;
class WorkerInfo;

class worker_threads_base : public object_base {
    DECLARE_CLASS(worker_threads_base);

public:
    // worker_threads_base
    static result_t get_isMainThread(bool& retVal);
    static result_t get_threadId(int32_t& retVal);
    static result_t get_parentPort(obj_ptr<MessagePort_base>& retVal);
    static result_t get_workerData(v8::Local<v8::Value>& retVal);
    static result_t receiveMessageOnPort(MessagePort_base* port, v8::Local<v8::Value>& retVal);
    static result_t getWorkers(std::vector<obj_ptr<WorkerInfo>>& retVal);
    static result_t markAsUncloneable(v8::Local<v8::Value> object);
    static result_t markAsUntransferable(v8::Local<v8::Value> object);
    static result_t isMarkedAsUntransferable(v8::Local<v8::Value> object, bool& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<worker_threads_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_get_isMainThread(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_threadId(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_parentPort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_workerData(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_receiveMessageOnPort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getWorkers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_markAsUncloneable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_markAsUntransferable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isMarkedAsUntransferable(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Worker.h"
#include "ifs/MessagePort.h"
#include "ifs/MessageChannel.h"
#include "ifs/WorkerInfo.h"
#include "worker_threads.inl.h"
