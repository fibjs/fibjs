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

class AsyncResourceOptions;

class AsyncResource_base : public object_base {
    DECLARE_CLASS(AsyncResource_base);

public:
    using Union_AsyncResource_triggerAsyncId = std::variant<double, obj_ptr<AsyncResourceOptions>>;

public:
    // AsyncResource_base
    static result_t _new(exlib::string type, Union_AsyncResource_triggerAsyncId triggerAsyncId, obj_ptr<AsyncResource_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t asyncId(double& retVal) = 0;
    virtual result_t triggerAsyncId(double& retVal) = 0;
    virtual result_t runInAsyncScope(v8::Local<v8::Function> fn, v8::Local<v8::Value> thisArg, OptArgs args, v8::Local<v8::Value>& retVal) = 0;
    virtual result_t emitDestroy(obj_ptr<AsyncResource_base>& retVal) = 0;
    virtual result_t bind(v8::Local<v8::Function> fn, v8::Local<v8::Value> thisArg, v8::Local<v8::Function>& retVal) = 0;
    static result_t bind(v8::Local<v8::Function> fn, exlib::string type, v8::Local<v8::Value> thisArg, v8::Local<v8::Function>& retVal);

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<AsyncResource_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_asyncId(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_triggerAsyncId(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_runInAsyncScope(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_emitDestroy(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_bind(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_bind(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/AsyncResourceOptions.h"
#include "AsyncResource.inl.h"
