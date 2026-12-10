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
#include "ifs/Handler.h"

namespace fibjs {

class Handler_base;

class Chain_base : public Handler_base {
    DECLARE_CLASS(Chain_base);

public:
    using Union_Chain_hdlrs = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>;
    using Union_append_hdlrs = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>;
    using Union_append_hdlr = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;

public:
    // Chain_base
    static result_t _new(std::vector<Union_Chain_hdlrs> hdlrs, obj_ptr<Chain_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t append(std::vector<Union_append_hdlrs> hdlrs) = 0;
    virtual result_t append(Union_append_hdlr hdlr) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Chain_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_append(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "Chain.inl.h"
