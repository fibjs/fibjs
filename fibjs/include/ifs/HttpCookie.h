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

class HttpCookieOptions;

class HttpCookie_base : public object_base {
    DECLARE_CLASS(HttpCookie_base);

public:
    // HttpCookie_base
    static result_t _new(HttpCookieOptions* opts, obj_ptr<HttpCookie_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string name, exlib::string value, HttpCookieOptions* opts, obj_ptr<HttpCookie_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t parse(exlib::string header) = 0;
    virtual result_t parseRaw(exlib::string header) = 0;
    virtual result_t match(exlib::string url, bool& retVal) = 0;
    virtual result_t get_name(exlib::string& retVal) = 0;
    virtual result_t set_name(exlib::string newVal) = 0;
    virtual result_t get_value(exlib::string& retVal) = 0;
    virtual result_t set_value(exlib::string newVal) = 0;
    virtual result_t get_domain(exlib::string& retVal) = 0;
    virtual result_t set_domain(exlib::string newVal) = 0;
    virtual result_t get_path(exlib::string& retVal) = 0;
    virtual result_t set_path(exlib::string newVal) = 0;
    virtual result_t get_expires(date_t& retVal) = 0;
    virtual result_t set_expires(date_t newVal) = 0;
    virtual result_t get_httpOnly(bool& retVal) = 0;
    virtual result_t set_httpOnly(bool newVal) = 0;
    virtual result_t get_secure(bool& retVal) = 0;
    virtual result_t set_secure(bool newVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<HttpCookie_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_parse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_parseRaw(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_match(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_value(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_value(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_domain(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_domain(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_path(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_path(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_expires(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_expires(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_httpOnly(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_httpOnly(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_secure(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_secure(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/HttpCookieOptions.h"
#include "HttpCookie.inl.h"
