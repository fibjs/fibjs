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

class AsyncLocalStorageOptions;

class AsyncLocalStorage_base : public object_base {
    DECLARE_CLASS(AsyncLocalStorage_base);

public:
    // AsyncLocalStorage_base
    static result_t _new(AsyncLocalStorageOptions* options, obj_ptr<AsyncLocalStorage_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_name(exlib::string& retVal) = 0;
    static result_t snapshot(v8::Local<v8::Function>& retVal);
    static result_t bind(v8::Local<v8::Function> fn, v8::Local<v8::Function>& retVal);
    virtual result_t disable() = 0;
    virtual result_t getStore(v8::Local<v8::Value>& retVal) = 0;
    virtual result_t enterWith(v8::Local<v8::Value> store) = 0;
    virtual result_t run(v8::Local<v8::Value> store, v8::Local<v8::Function> callback, OptArgs args, v8::Local<v8::Value>& retVal) = 0;
    virtual result_t exit(v8::Local<v8::Function> callback, OptArgs args, v8::Local<v8::Value>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<AsyncLocalStorage_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_snapshot(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_bind(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_disable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getStore(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_enterWith(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_run(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_exit(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/AsyncLocalStorageOptions.h"
#include "AsyncLocalStorage.inl.h"
