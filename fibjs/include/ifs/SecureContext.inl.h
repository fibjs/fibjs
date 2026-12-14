/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "SecureContext.h"


namespace fibjs {
inline ClassInfo& SecureContext_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "setSNIContext", s_setSNIContext, false, ClassData::ASYNC_SYNC },
        { "getSNIContext", s_getSNIContext, false, ClassData::ASYNC_ASYNC },
        { "removeSNIContext", s_removeSNIContext, false, ClassData::ASYNC_SYNC },
        { "clearSNIContexts", s_clearSNIContexts, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "ca", s_get_ca, block_set, false },
        { "key", s_get_key, block_set, false },
        { "cert", s_get_cert, block_set, false },
        { "maxVersion", s_get_maxVersion, block_set, false },
        { "minVersion", s_get_minVersion, block_set, false },
        { "secureProtocol", s_get_secureProtocol, block_set, false },
        { "requestCert", s_get_requestCert, block_set, false },
        { "rejectUnverified", s_get_rejectUnverified, block_set, false },
        { "rejectUnauthorized", s_get_rejectUnauthorized, block_set, false },
        { "sessionTimeout", s_get_sessionTimeout, block_set, false }
    };

    static ClassData s_cd = {
        "SecureContext", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void SecureContext_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void SecureContext_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SecureContext_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    METHOD_OVER_NAMED(1, 1, "isServer");

    ARG_NAMED(bool, 0, "isServer");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(2, 1, "options");

    ARG_NAMED(obj_ptr<TlsOptions>, 0, "options");
    OPT_ARG_NAMED(bool, 1, false, "isServer");

    hr = _new((TlsOptions*)v0, v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t SecureContext_base::load(v8::Local<v8::Value> v, obj_ptr<SecureContext_base>& retVal)
{
    obj_ptr<SecureContext_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "isServer");

    ARG_NAMED(bool, 0, "isServer");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(2, 1, "options");

    ARG_NAMED(obj_ptr<TlsOptions>, 0, "options");
    OPT_ARG_NAMED(bool, 1, false, "isServer");

    hr = _new((TlsOptions*)v0, v1, vr, args.This());

    LOAD_RETURN();
}

inline void SecureContext_base::s_get_ca(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<X509Certificate_base> vr;

    METHOD_INSTANCE(SecureContext_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_ca(vr);

    METHOD_RETURN();
}

inline void SecureContext_base::s_get_key(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<KeyObject_base> vr;

    METHOD_INSTANCE(SecureContext_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_key(vr);

    METHOD_RETURN();
}

inline void SecureContext_base::s_get_cert(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<X509Certificate_base> vr;

    METHOD_INSTANCE(SecureContext_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_cert(vr);

    METHOD_RETURN();
}

inline void SecureContext_base::s_get_maxVersion(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(SecureContext_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxVersion(vr);

    METHOD_RETURN();
}

inline void SecureContext_base::s_get_minVersion(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(SecureContext_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_minVersion(vr);

    METHOD_RETURN();
}

inline void SecureContext_base::s_get_secureProtocol(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(SecureContext_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_secureProtocol(vr);

    METHOD_RETURN();
}

inline void SecureContext_base::s_get_requestCert(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(SecureContext_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_requestCert(vr);

    METHOD_RETURN();
}

inline void SecureContext_base::s_get_rejectUnverified(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(SecureContext_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_rejectUnverified(vr);

    METHOD_RETURN();
}

inline void SecureContext_base::s_get_rejectUnauthorized(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(SecureContext_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_rejectUnauthorized(vr);

    METHOD_RETURN();
}

inline void SecureContext_base::s_get_sessionTimeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(SecureContext_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_sessionTimeout(vr);

    METHOD_RETURN();
}

inline void SecureContext_base::s_setSNIContext(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(SecureContext_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "context");

    ARG_NAMED(exlib::string, 0, "servername");
    ARG_NAMED(obj_ptr<SecureContext_base>, 1, "context");

    hr = pInst->setSNIContext(v0, v1.get());

    METHOD_OVER_NAMED(2, 2, "options");

    ARG_NAMED(exlib::string, 0, "servername");
    ARG_NAMED(obj_ptr<TlsOptions>, 1, "options");

    hr = pInst->setSNIContext(v0, (TlsOptions*)v1);

    METHOD_VOID();
}

inline void SecureContext_base::s_getSNIContext(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SecureContext_base> vr;

    ASYNC_METHOD_INSTANCE(SecureContext_base);
    ASYNC_METHOD_ENTER("SecureContext.getSNIContext");

    METHOD_OVER_NAMED(2, 1, "servername");

    ARG_NAMED(exlib::string, 0, "servername");
    OPT_ARG_NAMED(bool, 1, false, "auto_resolve");

    if (!cb.IsEmpty())
        hr = pInst->acb_getSNIContext(v0, v1, cb, args);
    else
        hr = pInst->ac_getSNIContext(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void SecureContext_base::s_removeSNIContext(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(SecureContext_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "servername");

    ARG_NAMED(exlib::string, 0, "servername");

    hr = pInst->removeSNIContext(v0);

    METHOD_VOID();
}

inline void SecureContext_base::s_clearSNIContexts(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(SecureContext_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->clearSNIContexts();

    METHOD_VOID();
}

}
