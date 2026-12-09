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
class SecureContext_base;
class TlsOptions;

class TLSHandler_base : public Handler_base {
    DECLARE_CLASS(TLSHandler_base);

public:
    using Union_TLSHandler_handler = std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HandlerMap, exlib::string, v8::Local<v8::Function>>>>;

public:
    // TLSHandler_base
    static result_t _new(SecureContext_base* context, Union_TLSHandler_handler handler, obj_ptr<TLSHandler_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(TlsOptions* options, Union_TLSHandler_handler handler, obj_ptr<TLSHandler_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_secureContext(obj_ptr<SecureContext_base>& retVal) = 0;
    virtual result_t setSecureContext(SecureContext_base* context) = 0;
    virtual result_t setSecureContext(TlsOptions* options) = 0;
    virtual result_t get_handler(obj_ptr<Handler_base>& retVal) = 0;
    virtual result_t set_handler(Handler_base* newVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<TLSHandler_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_secureContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setSecureContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_handler(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_handler(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/SecureContext.h"
#include "ifs/TlsOptions.h"

namespace fibjs {
inline ClassInfo& TLSHandler_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "setSecureContext", s_setSecureContext, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "secureContext", s_get_secureContext, block_set, false },
        { "handler", s_get_handler, s_set_handler, false }
    };

    static ClassData s_cd = {
        "TLSHandler", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &Handler_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void TLSHandler_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void TLSHandler_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<TLSHandler_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(2, 2, "handler");

    ARG_NAMED(obj_ptr<SecureContext_base>, 0, "context");
    ARG(Union_TLSHandler_handler, 1);

    hr = _new(v0.get(), v1, vr, args.This());

    METHOD_OVER_NAMED(2, 2, "handler");

    ARG_NAMED(obj_ptr<TlsOptions>, 0, "options");
    ARG(Union_TLSHandler_handler, 1);

    hr = _new((TlsOptions*)v0, v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t TLSHandler_base::load(v8::Local<v8::Value> v, obj_ptr<TLSHandler_base>& retVal)
{
    return result_t::type_mismatch();
}

inline void TLSHandler_base::s_get_secureContext(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SecureContext_base> vr;

    METHOD_INSTANCE(TLSHandler_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_secureContext(vr);

    METHOD_RETURN();
}

inline void TLSHandler_base::s_setSecureContext(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(TLSHandler_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "context");

    ARG_NAMED(obj_ptr<SecureContext_base>, 0, "context");

    hr = pInst->setSecureContext(v0.get());

    METHOD_OVER_NAMED(1, 1, "options");

    ARG_NAMED(obj_ptr<TlsOptions>, 0, "options");

    hr = pInst->setSecureContext((TlsOptions*)v0);

    METHOD_VOID();
}

inline void TLSHandler_base::s_get_handler(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Handler_base> vr;

    METHOD_INSTANCE(TLSHandler_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_handler(vr);

    METHOD_RETURN();
}

inline void TLSHandler_base::s_set_handler(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(TLSHandler_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(obj_ptr<Handler_base>, 0, "handler");

    hr = pInst->set_handler(v0);

    METHOD_VOID();
}
}
