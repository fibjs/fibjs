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

class test_suite_base : public object_base {
    DECLARE_CLASS(test_suite_base);

public:
    // test_suite_base
    static result_t _function(exlib::string name, v8::Local<v8::Function> block);
    static result_t _function(exlib::string name, v8::Local<v8::Object> options, v8::Local<v8::Function> block);
    static result_t skip(exlib::string name, v8::Local<v8::Function> block);
    static result_t only(exlib::string name, v8::Local<v8::Function> block);
    static result_t todo(exlib::string name, v8::Local<v8::Function> block);
    static result_t todo(exlib::string name, v8::Local<v8::Object> options, v8::Local<v8::Function> block);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        s__function(args);
    }

public:
    static void s__function(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_skip(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_only(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_todo(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "test_suite.inl.h"
