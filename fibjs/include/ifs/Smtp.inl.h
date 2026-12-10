/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Smtp.h"


namespace fibjs {
inline ClassInfo& Smtp_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "connect", s_connect, false, ClassData::ASYNC_ASYNC },
        { "command", s_command, false, ClassData::ASYNC_ASYNC },
        { "hello", s_hello, false, ClassData::ASYNC_ASYNC },
        { "login", s_login, false, ClassData::ASYNC_ASYNC },
        { "from", s_from, false, ClassData::ASYNC_ASYNC },
        { "to", s_to, false, ClassData::ASYNC_ASYNC },
        { "data", s_data, false, ClassData::ASYNC_ASYNC },
        { "quit", s_quit, false, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "timeout", s_get_timeout, s_set_timeout, false },
        { "socket", s_get_socket, block_set, false }
    };

    static ClassData s_cd = {
        "Smtp", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Smtp_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void Smtp_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Smtp_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t Smtp_base::load(v8::Local<v8::Value> v, obj_ptr<Smtp_base>& retVal)
{
    return result_t::type_mismatch();
}

inline void Smtp_base::s_connect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Smtp_base);
    ASYNC_METHOD_ENTER("Smtp.connect");

    METHOD_OVER_NAMED(1, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");

    if (!cb.IsEmpty())
        hr = pInst->acb_connect(v0, cb, args);
    else
        hr = pInst->ac_connect(v0);

    ASYNC_METHOD_VOID();
}

inline void Smtp_base::s_command(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    ASYNC_METHOD_INSTANCE(Smtp_base);
    ASYNC_METHOD_ENTER("Smtp.command");

    METHOD_OVER_NAMED(2, 2, "arg");

    ARG_NAMED(exlib::string, 0, "cmd");
    ARG_NAMED(exlib::string, 1, "arg");

    if (!cb.IsEmpty())
        hr = pInst->acb_command(v0, v1, cb, args);
    else
        hr = pInst->ac_command(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void Smtp_base::s_hello(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Smtp_base);
    ASYNC_METHOD_ENTER("Smtp.hello");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "localhost", "hostname");

    if (!cb.IsEmpty())
        hr = pInst->acb_hello(v0, cb, args);
    else
        hr = pInst->ac_hello(v0);

    ASYNC_METHOD_VOID();
}

inline void Smtp_base::s_login(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Smtp_base);
    ASYNC_METHOD_ENTER("Smtp.login");

    METHOD_OVER_NAMED(2, 2, "password");

    ARG_NAMED(exlib::string, 0, "username");
    ARG_NAMED(exlib::string, 1, "password");

    if (!cb.IsEmpty())
        hr = pInst->acb_login(v0, v1, cb, args);
    else
        hr = pInst->ac_login(v0, v1);

    ASYNC_METHOD_VOID();
}

inline void Smtp_base::s_from(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Smtp_base);
    ASYNC_METHOD_ENTER("Smtp.from");

    METHOD_OVER_NAMED(1, 1, "address");

    ARG_NAMED(exlib::string, 0, "address");

    if (!cb.IsEmpty())
        hr = pInst->acb_from(v0, cb, args);
    else
        hr = pInst->ac_from(v0);

    ASYNC_METHOD_VOID();
}

inline void Smtp_base::s_to(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Smtp_base);
    ASYNC_METHOD_ENTER("Smtp.to");

    METHOD_OVER_NAMED(1, 1, "address");

    ARG_NAMED(exlib::string, 0, "address");

    if (!cb.IsEmpty())
        hr = pInst->acb_to(v0, cb, args);
    else
        hr = pInst->ac_to(v0);

    ASYNC_METHOD_VOID();
}

inline void Smtp_base::s_data(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Smtp_base);
    ASYNC_METHOD_ENTER("Smtp.data");

    METHOD_OVER_NAMED(1, 1, "txt");

    ARG_NAMED(exlib::string, 0, "txt");

    if (!cb.IsEmpty())
        hr = pInst->acb_data(v0, cb, args);
    else
        hr = pInst->ac_data(v0);

    ASYNC_METHOD_VOID();
}

inline void Smtp_base::s_quit(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Smtp_base);
    ASYNC_METHOD_ENTER("Smtp.quit");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_quit(cb, args);
    else
        hr = pInst->ac_quit();

    ASYNC_METHOD_VOID();
}

inline void Smtp_base::s_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Smtp_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_timeout(vr);

    METHOD_RETURN();
}

inline void Smtp_base::s_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Smtp_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "timeout");

    hr = pInst->set_timeout(v0);

    METHOD_VOID();
}

inline void Smtp_base::s_get_socket(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(Smtp_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_socket(vr);

    METHOD_RETURN();
}

}
