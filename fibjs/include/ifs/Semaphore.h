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

class Semaphore_base : public Lock_base {
    DECLARE_CLASS(Semaphore_base);

public:
    // Semaphore_base
    static result_t _new(int32_t value, obj_ptr<Semaphore_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t wait(int32_t timeout, bool& retVal, AsyncHandle ac) = 0;
    virtual result_t post() = 0;
    virtual result_t trywait(bool& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Semaphore_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_wait(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_post(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_trywait(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE2(Semaphore_base, wait, int32_t, bool);
};
}
#include "Semaphore.inl.h"
