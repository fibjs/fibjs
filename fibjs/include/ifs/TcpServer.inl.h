/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "TcpServer.h"


namespace fibjs {
inline ClassInfo& TcpServer_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "start", s_start, false, ClassData::ASYNC_SYNC },
        { "listen", s_listen, false, ClassData::ASYNC_ASYNC },
        { "stop", s_stop, false, ClassData::ASYNC_ASYNC },
        { "close", s_close, false, ClassData::ASYNC_ASYNC },
        { "address", s_address, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "socket", s_get_socket, block_set, false },
        { "timeout", s_get_timeout, s_set_timeout, false },
        { "handler", s_get_handler, s_set_handler, false },
        { "onlistening", s_get_onlistening, s_set_onlistening, false },
        { "onconnection", s_get_onconnection, s_set_onconnection, false },
        { "onerror", s_get_onerror, s_set_onerror, false },
        { "onclose", s_get_onclose, s_set_onclose, false }
    };

    static ClassData s_cd = {
        "TcpServer", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &EventEmitter_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void TcpServer_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void TcpServer_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<TcpServer_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(2, 2, "listener");

    ARG_NAMED(int32_t, 0, "port");
    ARG(Union_TcpServer_listener, 1);

    hr = _new(v0, v1, vr, args.This());

    METHOD_OVER_NAMED(3, 3, "listener");

    ARG_NAMED(exlib::string, 0, "addr");
    ARG_NAMED(int32_t, 1, "port");
    ARG(Union_TcpServer_listener, 2);

    hr = _new(v0, v1, v2, vr, args.This());

    METHOD_OVER_NAMED(2, 2, "listener");

    ARG_NAMED(obj_ptr<TcpServerOptions>, 0, "options");
    ARG(Union_TcpServer_listener, 1);

    hr = _new((TcpServerOptions*)v0, v1, vr, args.This());

    METHOD_OVER_NAMED(2, 2, "listener");

    ARG_NAMED(exlib::string, 0, "addr");
    ARG(Union_TcpServer_listener, 1);

    hr = _new(v0, v1, vr, args.This());

    METHOD_OVER_NAMED(1, 1, "listener");

    ARG(Union_TcpServer_listener, 0);

    hr = _new(v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t TcpServer_base::load(v8::Local<v8::Value> v, obj_ptr<TcpServer_base>& retVal)
{
    obj_ptr<TcpServer_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "listener");

    ARG(Union_TcpServer_listener, 0);

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void TcpServer_base::s_start(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<TcpServer_base> vr;

    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->start(vr);

    METHOD_RETURN();
}

inline void TcpServer_base::s_listen(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<TcpServer_base> vr;

    ASYNC_METHOD_INSTANCE(TcpServer_base);
    ASYNC_METHOD_ENTER("TcpServer.listen");

    METHOD_OVER_NAMED(3, 1, "port");

    ARG_NAMED(int32_t, 0, "port");
    OPT_ARG_NAMED(exlib::string, 1, "", "addr");
    OPT_ARG_NAMED(int32_t, 2, -1, "backlog");

    if (!cb.IsEmpty())
        hr = pInst->acb_listen(v0, v1, v2, cb, args);
    else
        hr = pInst->ac_listen(v0, v1, v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void TcpServer_base::s_stop(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<TcpServer_base> vr;

    ASYNC_METHOD_INSTANCE(TcpServer_base);
    ASYNC_METHOD_ENTER("TcpServer.stop");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_stop(cb, args);
    else
        hr = pInst->ac_stop(vr);

    ASYNC_METHOD_RETURN();
}

inline void TcpServer_base::s_close(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<TcpServer_base> vr;

    ASYNC_METHOD_INSTANCE(TcpServer_base);
    ASYNC_METHOD_ENTER("TcpServer.close");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_close(cb, args);
    else
        hr = pInst->ac_close(vr);

    ASYNC_METHOD_RETURN();
}

inline void TcpServer_base::s_address(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<AddressType> vr;

    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->address(vr);

    METHOD_RETURN();
}

inline void TcpServer_base::s_get_socket(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Socket_base> vr;

    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_socket(vr);

    METHOD_RETURN();
}

inline void TcpServer_base::s_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_timeout(vr);

    METHOD_RETURN();
}

inline void TcpServer_base::s_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "timeout");

    hr = pInst->set_timeout(v0);

    METHOD_VOID();
}

inline void TcpServer_base::s_get_handler(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Handler_base> vr;

    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_handler(vr);

    METHOD_RETURN();
}

inline void TcpServer_base::s_set_handler(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(obj_ptr<Handler_base>, 0, "handler");

    hr = pInst->set_handler(v0);

    METHOD_VOID();
}

inline void TcpServer_base::s_get_onlistening(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("listening", vr);

    METHOD_RETURN();
}

inline void TcpServer_base::s_set_onlistening(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onlistening");

    hr = pInst->setListener("listening", v0);

    METHOD_VOID();
}

inline void TcpServer_base::s_get_onconnection(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("connection", vr);

    METHOD_RETURN();
}

inline void TcpServer_base::s_set_onconnection(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onconnection");

    hr = pInst->setListener("connection", v0);

    METHOD_VOID();
}

inline void TcpServer_base::s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("error", vr);

    METHOD_RETURN();
}

inline void TcpServer_base::s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onerror");

    hr = pInst->setListener("error", v0);

    METHOD_VOID();
}

inline void TcpServer_base::s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("close", vr);

    METHOD_RETURN();
}

inline void TcpServer_base::s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(TcpServer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onclose");

    hr = pInst->setListener("close", v0);

    METHOD_VOID();
}

}
