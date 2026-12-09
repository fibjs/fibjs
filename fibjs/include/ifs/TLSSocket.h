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
#include "ifs/Stream.h"

namespace fibjs {

class Stream_base;
class SecureContext_base;
class TlsOptions;
class X509Certificate_base;

class TLSSocket_base : public Stream_base {
    DECLARE_CLASS(TLSSocket_base);

public:
    using Union_getProtocol_ret = std::variant<exlib::string, std::monostate>;
    using Union_getX509Certificate_ret = std::variant<obj_ptr<X509Certificate_base>, std::monostate>;
    using Union_getPeerX509Certificate_ret = std::variant<obj_ptr<X509Certificate_base>, std::monostate>;
    using Union_get_alpnProtocol_ret = std::variant<exlib::string, std::monostate>;

public:
    // TLSSocket_base
    static result_t _new(obj_ptr<TLSSocket_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(SecureContext_base* context, obj_ptr<TLSSocket_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(TlsOptions* options, bool isServer, obj_ptr<TLSSocket_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t connect(Stream_base* socket, exlib::string server_name, AsyncHandle ac) = 0;
    virtual result_t connect(Stream_base* socket, v8::Local<v8::Function> connectListener, AsyncHandle ac) = 0;
    virtual result_t connect(Stream_base* socket, exlib::string server_name, v8::Local<v8::Function> connectListener, AsyncHandle ac) = 0;
    virtual result_t accept(Stream_base* socket, AsyncHandle ac) = 0;
    virtual result_t get_stream(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t getProtocol(Union_getProtocol_ret& retVal) = 0;
    virtual result_t getX509Certificate(Union_getX509Certificate_ret& retVal) = 0;
    virtual result_t getPeerX509Certificate(Union_getPeerX509Certificate_ret& retVal) = 0;
    virtual result_t get_secureContext(obj_ptr<SecureContext_base>& retVal) = 0;
    virtual result_t get_remoteAddress(exlib::string& retVal) = 0;
    virtual result_t get_remotePort(int32_t& retVal) = 0;
    virtual result_t get_localAddress(exlib::string& retVal) = 0;
    virtual result_t get_localPort(int32_t& retVal) = 0;
    virtual result_t get_alpnProtocol(Union_get_alpnProtocol_ret& retVal) = 0;
    virtual result_t get_timeout(int32_t& retVal) = 0;
    virtual result_t set_timeout(int32_t newVal) = 0;
    virtual result_t setTimeout(int32_t timeout, obj_ptr<TLSSocket_base>& retVal) = 0;
    virtual result_t setTimeout(int32_t timeout, v8::Local<v8::Function> callback, obj_ptr<TLSSocket_base>& retVal) = 0;
    virtual result_t setKeepAlive(bool enable, int32_t initialDelay, obj_ptr<TLSSocket_base>& retVal) = 0;
    virtual result_t setNoDelay(bool noDelay, obj_ptr<TLSSocket_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<TLSSocket_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_connect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_accept(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_stream(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getProtocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getX509Certificate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getPeerX509Certificate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_secureContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_remoteAddress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_remotePort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_localAddress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_localPort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_alpnProtocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setTimeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setKeepAlive(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setNoDelay(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBER2(TLSSocket_base, connect, Stream_base*, exlib::string);
    ASYNC_MEMBER2(TLSSocket_base, connect, Stream_base*, v8::Local<v8::Function>);
    ASYNC_MEMBER3(TLSSocket_base, connect, Stream_base*, exlib::string, v8::Local<v8::Function>);
    ASYNC_MEMBER1(TLSSocket_base, accept, Stream_base*);
};
}

#include "ifs/SecureContext.h"
#include "ifs/TlsOptions.h"
#include "ifs/X509Certificate.h"

namespace fibjs {
inline ClassInfo& TLSSocket_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "connect", s_connect, false, ClassData::ASYNC_ASYNC },
        { "accept", s_accept, false, ClassData::ASYNC_ASYNC },
        { "getProtocol", s_getProtocol, false, ClassData::ASYNC_SYNC },
        { "getX509Certificate", s_getX509Certificate, false, ClassData::ASYNC_SYNC },
        { "getPeerX509Certificate", s_getPeerX509Certificate, false, ClassData::ASYNC_SYNC },
        { "setTimeout", s_setTimeout, false, ClassData::ASYNC_SYNC },
        { "setKeepAlive", s_setKeepAlive, false, ClassData::ASYNC_SYNC },
        { "setNoDelay", s_setNoDelay, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "stream", s_get_stream, block_set, false },
        { "secureContext", s_get_secureContext, block_set, false },
        { "remoteAddress", s_get_remoteAddress, block_set, false },
        { "remotePort", s_get_remotePort, block_set, false },
        { "localAddress", s_get_localAddress, block_set, false },
        { "localPort", s_get_localPort, block_set, false },
        { "alpnProtocol", s_get_alpnProtocol, block_set, false },
        { "timeout", s_get_timeout, s_set_timeout, false }
    };

    static ClassData s_cd = {
        "TLSSocket", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &Stream_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void TLSSocket_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void TLSSocket_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<TLSSocket_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    METHOD_OVER_NAMED(1, 1, "context");

    ARG_NAMED(obj_ptr<SecureContext_base>, 0, "context");

    hr = _new(v0.get(), vr, args.This());

    METHOD_OVER_NAMED(2, 1, "options");

    ARG_NAMED(obj_ptr<TlsOptions>, 0, "options");
    OPT_ARG_NAMED(bool, 1, false, "isServer");

    hr = _new((TlsOptions*)v0, v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t TLSSocket_base::load(v8::Local<v8::Value> v, obj_ptr<TLSSocket_base>& retVal)
{
    obj_ptr<TLSSocket_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "context");

    ARG_NAMED(obj_ptr<SecureContext_base>, 0, "context");

    hr = _new(v0.get(), vr, args.This());

    METHOD_OVER_NAMED(2, 1, "options");

    ARG_NAMED(obj_ptr<TlsOptions>, 0, "options");
    OPT_ARG_NAMED(bool, 1, false, "isServer");

    hr = _new((TlsOptions*)v0, v1, vr, args.This());

    LOAD_RETURN();
}

inline void TLSSocket_base::s_connect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(TLSSocket_base);
    ASYNC_METHOD_ENTER_FUNC("TLSSocket.connect");

    METHOD_OVER_NAMED(2, 1, "socket");

    ARG_NAMED(obj_ptr<Stream_base>, 0, "socket");
    OPT_ARG_NAMED(exlib::string, 1, "", "server_name");

    if (!cb.IsEmpty())
        hr = pInst->acb_connect(v0.get(), v1, cb, args);
    else
        hr = pInst->ac_connect(v0.get(), v1);

    METHOD_OVER_NAMED(2, 2, "connectListener");

    ARG_NAMED(obj_ptr<Stream_base>, 0, "socket");
    ARG_NAMED(v8::Local<v8::Function>, 1, "connectListener");

    if (!cb.IsEmpty())
        hr = pInst->acb_connect(v0.get(), v1, cb, args);
    else
        hr = pInst->ac_connect(v0.get(), v1);

    METHOD_OVER_NAMED(3, 3, "connectListener");

    ARG_NAMED(obj_ptr<Stream_base>, 0, "socket");
    ARG_NAMED(exlib::string, 1, "server_name");
    ARG_NAMED(v8::Local<v8::Function>, 2, "connectListener");

    if (!cb.IsEmpty())
        hr = pInst->acb_connect(v0.get(), v1, v2, cb, args);
    else
        hr = pInst->ac_connect(v0.get(), v1, v2);

    ASYNC_METHOD_VOID();
}

inline void TLSSocket_base::s_accept(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(TLSSocket_base);
    ASYNC_METHOD_ENTER("TLSSocket.accept");

    METHOD_OVER_NAMED(1, 1, "socket");

    ARG_NAMED(obj_ptr<Stream_base>, 0, "socket");

    if (!cb.IsEmpty())
        hr = pInst->acb_accept(v0.get(), cb, args);
    else
        hr = pInst->ac_accept(v0.get());

    ASYNC_METHOD_VOID();
}

inline void TLSSocket_base::s_get_stream(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(TLSSocket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_stream(vr);

    METHOD_RETURN();
}

inline void TLSSocket_base::s_getProtocol(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_getProtocol_ret vr;

    METHOD_INSTANCE(TLSSocket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getProtocol(vr);

    METHOD_RETURN();
}

inline void TLSSocket_base::s_getX509Certificate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_getX509Certificate_ret vr;

    METHOD_INSTANCE(TLSSocket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getX509Certificate(vr);

    METHOD_RETURN();
}

inline void TLSSocket_base::s_getPeerX509Certificate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_getPeerX509Certificate_ret vr;

    METHOD_INSTANCE(TLSSocket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getPeerX509Certificate(vr);

    METHOD_RETURN();
}

inline void TLSSocket_base::s_get_secureContext(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SecureContext_base> vr;

    METHOD_INSTANCE(TLSSocket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_secureContext(vr);

    METHOD_RETURN();
}

inline void TLSSocket_base::s_get_remoteAddress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(TLSSocket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_remoteAddress(vr);

    METHOD_RETURN();
}

inline void TLSSocket_base::s_get_remotePort(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(TLSSocket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_remotePort(vr);

    METHOD_RETURN();
}

inline void TLSSocket_base::s_get_localAddress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(TLSSocket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_localAddress(vr);

    METHOD_RETURN();
}

inline void TLSSocket_base::s_get_localPort(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(TLSSocket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_localPort(vr);

    METHOD_RETURN();
}

inline void TLSSocket_base::s_get_alpnProtocol(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_alpnProtocol_ret vr;

    METHOD_INSTANCE(TLSSocket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_alpnProtocol(vr);

    METHOD_RETURN();
}

inline void TLSSocket_base::s_get_timeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(TLSSocket_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_timeout(vr);

    METHOD_RETURN();
}

inline void TLSSocket_base::s_set_timeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(TLSSocket_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "timeout");

    hr = pInst->set_timeout(v0);

    METHOD_VOID();
}

inline void TLSSocket_base::s_setTimeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<TLSSocket_base> vr;

    METHOD_INSTANCE(TLSSocket_base);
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

inline void TLSSocket_base::s_setKeepAlive(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<TLSSocket_base> vr;

    METHOD_INSTANCE(TLSSocket_base);
    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(bool, 0, false, "enable");
    OPT_ARG_NAMED(int32_t, 1, 0, "initialDelay");

    hr = pInst->setKeepAlive(v0, v1, vr);

    METHOD_RETURN();
}

inline void TLSSocket_base::s_setNoDelay(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<TLSSocket_base> vr;

    METHOD_INSTANCE(TLSSocket_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(bool, 0, true, "noDelay");

    hr = pInst->setNoDelay(v0, vr);

    METHOD_RETURN();
}
}
