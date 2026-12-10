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

class PerformanceObserverOptions;
class PerformanceEntry_base;

class PerformanceObserver_base : public object_base {
    DECLARE_CLASS(PerformanceObserver_base);

public:
    // PerformanceObserver_base
    static result_t _new(v8::Local<v8::Function> callback, obj_ptr<PerformanceObserver_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t observe(PerformanceObserverOptions* options) = 0;
    virtual result_t disconnect() = 0;
    virtual result_t takeRecords(std::vector<obj_ptr<PerformanceEntry_base>>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<PerformanceObserver_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_observe(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_disconnect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_takeRecords(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/PerformanceObserverOptions.h"
#include "ifs/PerformanceEntry.h"
#include "PerformanceObserver.inl.h"
