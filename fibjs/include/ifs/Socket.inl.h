/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Socket.h"


namespace fibjs {
inline ClassInfo& Socket_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "connect", s_connect, false, ClassData::ASYNC_ASYNC },
        { "bind", s_bind, false, ClassData::ASYNC_SYNC },
        { "listen", s_listen, false, ClassData::ASYNC_SYNC },
        { "accept", s_accept, false, ClassData::ASYNC_ASYNC },
        { "setKeepAlive", s_setKeepAlive, false, ClassData::ASYNC_SYNC },
        { "setNoDelay", s_setNoDelay, false, ClassData::ASYNC_SYNC },
        { "isAlive", s_isAlive, false, ClassData::ASYNC_SYNC },
        { "recv", s_recv, false, ClassData::ASYNC_ASYNC },
        { "send", s_send, false, ClassData::ASYNC_ASYNC },
        { "abort", s_abort, false, ClassData::ASYNC_SYNC },
        { "setTimeout", s_setTimeout, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "family", s_get_family, block_set, false },
        { "remoteAddress", s_get_remoteAddress, block_set, false },
        { "remotePort", s_get_remotePort, block_set, false },
        { "localAddress", s_get_localAddress, block_set, false },
        { "localPort", s_get_localPort, block_set, false },
        { "timeout", s_get_timeout, s_set_timeout, false }
    };

    static ClassData s_cd = {
        "Socket", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &Stream_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Socket_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void Socket_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Socket_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, net_base::C_AF_INET, "family");

    hr = _new(v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t Socket_base::load(v8::Local<v8::Value> v, obj_ptr<Socket_base>& retVal)
{
    obj_ptr<Socket_base> vr;

    LOAD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, net_base::C_AF_INET, "family");

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void Socket_base::s_get_family(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Socket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_family(vr);

    METHOD_RETURN();
}

inline void Socket_base::s_get_remoteAddress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(Socket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_remoteAddress(vr);

    METHOD_RETURN();
}

inline void Socket_base::s_get_remotePort(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Socket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_remotePort(vr);

    METHOD_RETURN();
}

inline void Socket_base::s_get_localAddress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(Socket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_localAddress(vr);

    METHOD_RETURN();
}

inline void Socket_base::s_get_localPort(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Socket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_localPort(vr);

    METHOD_RETURN();
}

inline void Socket_base::s_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Socket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_timeout(vr);

    METHOD_RETURN();
}

inline void Socket_base::s_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Socket_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "timeout");

    hr = pInst->set_timeout(v0);

    METHOD_VOID();
}

inline void Socket_base::s_connect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    ASYNC_METHOD_INSTANCE(Socket_base);
    ASYNC_METHOD_ENTER_FUNC("Socket.connect");

    METHOD_OVER_NAMED(1, 1, "options");

    ARG_NAMED(obj_ptr<ConnectOptions>, 0, "options");

    if (!cb.IsEmpty())
        hr = pInst->acb_connect(v0, cb, args);
    else
        hr = pInst->ac_connect(v0, vr);

    METHOD_OVER_NAMED(2, 2, "connectListener");

    ARG_NAMED(obj_ptr<ConnectOptions>, 0, "options");
    ARG_NAMED(v8::Local<v8::Function>, 1, "connectListener");

    if (!cb.IsEmpty())
        hr = pInst->acb_connect(v0, v1, cb, args);
    else
        hr = pInst->ac_connect(v0, v1, vr);

    METHOD_OVER_NAMED(2, 2, "connectListener");

    ARG_NAMED(int32_t, 0, "port");
    ARG_NAMED(v8::Local<v8::Function>, 1, "connectListener");

    if (!cb.IsEmpty())
        hr = pInst->acb_connect(v0, v1, cb, args);
    else
        hr = pInst->ac_connect(v0, v1, vr);

    METHOD_OVER_NAMED(3, 3, "connectListener");

    ARG_NAMED(int32_t, 0, "port");
    ARG_NAMED(exlib::string, 1, "host");
    ARG_NAMED(v8::Local<v8::Function>, 2, "connectListener");

    if (!cb.IsEmpty())
        hr = pInst->acb_connect(v0, v1, v2, cb, args);
    else
        hr = pInst->ac_connect(v0, v1, v2, vr);

    METHOD_OVER_NAMED(4, 4, "connectListener");

    ARG_NAMED(int32_t, 0, "port");
    ARG_NAMED(exlib::string, 1, "host");
    ARG_NAMED(int32_t, 2, "timeout");
    ARG_NAMED(v8::Local<v8::Function>, 3, "connectListener");

    if (!cb.IsEmpty())
        hr = pInst->acb_connect(v0, v1, v2, v3, cb, args);
    else
        hr = pInst->ac_connect(v0, v1, v2, v3, vr);

    METHOD_OVER_NAMED(3, 1, "port");

    ARG_NAMED(int32_t, 0, "port");
    OPT_ARG_NAMED(exlib::string, 1, "localhost", "host");
    OPT_ARG_NAMED(int32_t, 2, 0, "timeout");

    if (!cb.IsEmpty())
        hr = pInst->acb_connect(v0, v1, v2, cb, args);
    else
        hr = pInst->ac_connect(v0, v1, v2, vr);

    METHOD_OVER_NAMED(2, 1, "path");

    ARG_NAMED(exlib::string, 0, "path");
    OPT_ARG_NAMED(int32_t, 1, 0, "timeout");

    if (!cb.IsEmpty())
        hr = pInst->acb_connect(v0, v1, cb, args);
    else
        hr = pInst->ac_connect(v0, v1, vr);

    METHOD_OVER_NAMED(2, 2, "connectListener");

    ARG_NAMED(exlib::string, 0, "path");
    ARG_NAMED(v8::Local<v8::Function>, 1, "connectListener");

    if (!cb.IsEmpty())
        hr = pInst->acb_connect(v0, v1, cb, args);
    else
        hr = pInst->ac_connect(v0, v1, vr);

    METHOD_OVER_NAMED(3, 3, "connectListener");

    ARG_NAMED(exlib::string, 0, "path");
    ARG_NAMED(int32_t, 1, "timeout");
    ARG_NAMED(v8::Local<v8::Function>, 2, "connectListener");

    if (!cb.IsEmpty())
        hr = pInst->acb_connect(v0, v1, v2, cb, args);
    else
        hr = pInst->ac_connect(v0, v1, v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void Socket_base::s_bind(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Socket_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "port");

    ARG_NAMED(int32_t, 0, "port");
    OPT_ARG_NAMED(bool, 1, true, "allowIPv4");

    hr = pInst->bind(v0, v1);

    METHOD_OVER_NAMED(3, 1, "addr");

    ARG_NAMED(exlib::string, 0, "addr");
    OPT_ARG_NAMED(int32_t, 1, 0, "port");
    OPT_ARG_NAMED(bool, 2, true, "allowIPv4");

    hr = pInst->bind(v0, v1, v2);

    METHOD_VOID();
}

inline void Socket_base::s_listen(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Socket_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 120, "backlog");

    hr = pInst->listen(v0);

    METHOD_VOID();
}

inline void Socket_base::s_accept(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Socket_base> vr;

    ASYNC_METHOD_INSTANCE(Socket_base);
    ASYNC_METHOD_ENTER("Socket.accept");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_accept(cb, args);
    else
        hr = pInst->ac_accept(vr);

    ASYNC_METHOD_RETURN();
}

inline void Socket_base::s_setKeepAlive(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Socket_base> vr;

    METHOD_INSTANCE(Socket_base);
    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(bool, 0, false, "enable");
    OPT_ARG_NAMED(int32_t, 1, 0, "initialDelay");

    hr = pInst->setKeepAlive(v0, v1, vr);

    METHOD_RETURN();
}

inline void Socket_base::s_setNoDelay(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Socket_base> vr;

    METHOD_INSTANCE(Socket_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(bool, 0, true, "noDelay");

    hr = pInst->setNoDelay(v0, vr);

    METHOD_RETURN();
}

inline void Socket_base::s_isAlive(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Socket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->isAlive(vr);

    METHOD_RETURN();
}

inline void Socket_base::s_recv(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_INSTANCE(Socket_base);
    ASYNC_METHOD_ENTER("Socket.recv");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, -1, "bytes");

    if (!cb.IsEmpty())
        hr = pInst->acb_recv(v0, cb, args);
    else
        hr = pInst->ac_recv(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Socket_base::s_send(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    ASYNC_METHOD_INSTANCE(Socket_base);
    ASYNC_METHOD_ENTER("Socket.send");

    METHOD_OVER_NAMED(1, 1, "data");

    ARG(Union_send_data, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_send(v0, cb, args);
    else
        hr = pInst->ac_send(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Socket_base::s_abort(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Socket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->abort();

    METHOD_VOID();
}

inline void Socket_base::s_setTimeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Socket_base> vr;

    METHOD_INSTANCE(Socket_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "timeout");

    ARG_NAMED(int32_t, 0, "timeout");

    hr = pInst->setTimeout(v0, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(int32_t, 0, "timeout");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = pInst->setTimeout(v0, v1, vr);

    METHOD_RETURN();
}

}
