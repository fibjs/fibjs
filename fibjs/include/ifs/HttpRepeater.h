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
class HttpClient_base;

class HttpRepeater_base : public Handler_base {
    DECLARE_CLASS(HttpRepeater_base);

public:
    // HttpRepeater_base
    static result_t _new(exlib::string url, obj_ptr<HttpRepeater_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(std::vector<exlib::string>& urls, obj_ptr<HttpRepeater_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t load(std::vector<exlib::string>& urls) = 0;
    virtual result_t get_urls(std::vector<exlib::string>& retVal) = 0;
    virtual result_t get_client(obj_ptr<HttpClient_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<HttpRepeater_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_load(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_urls(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_client(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/HttpClient.h"
#include "HttpRepeater.inl.h"
