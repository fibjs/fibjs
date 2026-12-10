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

class test_suite_base;
class assert_base;

class test_base : public object_base {
    DECLARE_CLASS(test_base);

public:
    // test_base
    static result_t _function(exlib::string name, v8::Local<v8::Function> block);
    static result_t _function(exlib::string name, v8::Local<v8::Object> options, v8::Local<v8::Function> block);
    static result_t xdescribe(exlib::string name, v8::Local<v8::Function> block);
    static result_t odescribe(exlib::string name, v8::Local<v8::Function> block);
    static result_t xit(exlib::string name, v8::Local<v8::Function> block);
    static result_t skip(exlib::string name, v8::Local<v8::Function> block);
    static result_t oit(exlib::string name, v8::Local<v8::Function> block);
    static result_t only(exlib::string name, v8::Local<v8::Function> block);
    static result_t todo(exlib::string name, v8::Local<v8::Function> block);
    static result_t todo(exlib::string name, v8::Local<v8::Object> options, v8::Local<v8::Function> block);
    static result_t todo(exlib::string name);
    static result_t before(v8::Local<v8::Function> func);
    static result_t after(v8::Local<v8::Function> func);
    static result_t beforeEach(v8::Local<v8::Function> func);
    static result_t afterEach(v8::Local<v8::Function> func);
    static result_t mustCall(v8::Local<v8::Function> func, v8::Local<v8::Function>& retVal);
    static result_t mustNotCall(v8::Local<v8::Function> func, v8::Local<v8::Function>& retVal);
    static result_t mustNotCall(v8::Local<v8::Function>& retVal);
    static result_t get_slow(int32_t& retVal);
    static result_t set_slow(int32_t newVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        s__function(args);
    }

public:
    static void s__function(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_xdescribe(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_odescribe(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_xit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_skip(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_oit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_only(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_todo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_before(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_after(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_beforeEach(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_afterEach(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_mustCall(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_mustNotCall(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_slow(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_slow(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/test_suite.h"
#include "ifs/assert.h"
#include "test.inl.h"
