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
#include "ifs/Lock.h"

namespace fibjs {

class Lock_base;

class Condition_base : public Lock_base {
    DECLARE_CLASS(Condition_base);

public:
    // Condition_base
    static result_t _new(obj_ptr<Condition_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(Lock_base* lock, obj_ptr<Condition_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t wait(int32_t timeout, bool& retVal, AsyncHandle ac) = 0;
    virtual result_t notify() = 0;
    virtual result_t notifyAll() = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Condition_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_wait(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_notify(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_notifyAll(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE2(Condition_base, wait, int32_t, bool);
};
}
#include "Condition.inl.h"
