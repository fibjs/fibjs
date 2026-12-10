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

class Stream_base;

class Smtp_base : public object_base {
    DECLARE_CLASS(Smtp_base);

public:
    // Smtp_base
    static result_t _new(obj_ptr<Smtp_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t connect(exlib::string url, AsyncHandle ac) = 0;
    virtual result_t command(exlib::string cmd, exlib::string arg, exlib::string& retVal, AsyncHandle ac) = 0;
    virtual result_t hello(exlib::string hostname, AsyncHandle ac) = 0;
    virtual result_t login(exlib::string username, exlib::string password, AsyncHandle ac) = 0;
    virtual result_t from(exlib::string address, AsyncHandle ac) = 0;
    virtual result_t to(exlib::string address, AsyncHandle ac) = 0;
    virtual result_t data(exlib::string txt, AsyncHandle ac) = 0;
    virtual result_t quit(AsyncHandle ac) = 0;
    virtual result_t get_timeout(int32_t& retVal) = 0;
    virtual result_t set_timeout(int32_t newVal) = 0;
    virtual result_t get_socket(obj_ptr<Stream_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Smtp_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_connect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_command(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_hello(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_login(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_from(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_to(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_data(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_quit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_socket(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBER1(Smtp_base, connect, exlib::string);
    ASYNC_MEMBERVALUE3(Smtp_base, command, exlib::string, exlib::string, exlib::string);
    ASYNC_MEMBER1(Smtp_base, hello, exlib::string);
    ASYNC_MEMBER2(Smtp_base, login, exlib::string, exlib::string);
    ASYNC_MEMBER1(Smtp_base, from, exlib::string);
    ASYNC_MEMBER1(Smtp_base, to, exlib::string);
    ASYNC_MEMBER1(Smtp_base, data, exlib::string);
    ASYNC_MEMBER0(Smtp_base, quit);
};
}

#include "ifs/Stream.h"
#include "Smtp.inl.h"
