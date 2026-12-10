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

class URLSearchParams_base;

class UrlObject_base : public object_base {
    DECLARE_CLASS(UrlObject_base);

public:
    using Union_UrlObject_base = std::variant<exlib::string, obj_ptr<UrlObject_base>, v8::Local<v8::Object>>;

public:
    // UrlObject_base
    static result_t _new(v8::Local<v8::Object> args, obj_ptr<UrlObject_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string url, Union_UrlObject_base base, obj_ptr<UrlObject_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t parse(exlib::string url, exlib::string base, obj_ptr<UrlObject_base>& retVal);
    static result_t canParse(exlib::string url, exlib::string base, bool& retVal);
    virtual result_t resolve(exlib::string url, obj_ptr<UrlObject_base>& retVal) = 0;
    virtual result_t get_href(exlib::string& retVal) = 0;
    virtual result_t set_href(exlib::string newVal) = 0;
    virtual result_t get_protocol(exlib::string& retVal) = 0;
    virtual result_t set_protocol(exlib::string newVal) = 0;
    virtual result_t get_slashes(bool& retVal) = 0;
    virtual result_t set_slashes(bool newVal) = 0;
    virtual result_t get_origin(exlib::string& retVal) = 0;
    virtual result_t get_auth(exlib::string& retVal) = 0;
    virtual result_t get_username(exlib::string& retVal) = 0;
    virtual result_t set_username(exlib::string newVal) = 0;
    virtual result_t get_password(exlib::string& retVal) = 0;
    virtual result_t set_password(exlib::string newVal) = 0;
    virtual result_t get__host(exlib::string& retVal) = 0;
    virtual result_t set__host(exlib::string newVal) = 0;
    virtual result_t get_hostname(exlib::string& retVal) = 0;
    virtual result_t set_hostname(exlib::string newVal) = 0;
    virtual result_t get_port(exlib::string& retVal) = 0;
    virtual result_t set_port(exlib::string newVal) = 0;
    virtual result_t get_path(exlib::string& retVal) = 0;
    virtual result_t get_pathname(exlib::string& retVal) = 0;
    virtual result_t set_pathname(exlib::string newVal) = 0;
    virtual result_t get_search(exlib::string& retVal) = 0;
    virtual result_t set_search(exlib::string newVal) = 0;
    virtual result_t get_query(v8::Local<v8::Value>& retVal) = 0;
    virtual result_t set_query(v8::Local<v8::Value> newVal) = 0;
    virtual result_t get_hash(exlib::string& retVal) = 0;
    virtual result_t set_hash(exlib::string newVal) = 0;
    virtual result_t get_searchParams(obj_ptr<URLSearchParams_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<UrlObject_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_parse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_canParse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolve(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_href(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_href(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_protocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_protocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_slashes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_slashes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_origin(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_auth(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_username(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_username(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_password(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_password(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get__host(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set__host(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_hostname(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_hostname(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_port(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_port(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_path(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_pathname(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_pathname(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_search(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_search(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_query(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_query(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_hash(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_hash(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_searchParams(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/URLSearchParams.h"
#include "UrlObject.inl.h"
