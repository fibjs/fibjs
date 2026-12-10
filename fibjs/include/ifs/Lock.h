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

class Lock_base : public object_base {
    DECLARE_CLASS(Lock_base);

public:
    // Lock_base
    static result_t _new(obj_ptr<Lock_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t acquire(bool blocking, bool& retVal, AsyncHandle ac) = 0;
    virtual result_t release() = 0;
    virtual result_t count(int32_t& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Lock_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_acquire(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_release(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_count(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE2(Lock_base, acquire, bool, bool);
};
}
#include "Lock.inl.h"
