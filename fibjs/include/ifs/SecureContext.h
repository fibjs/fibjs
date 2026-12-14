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

class TlsOptions;
class X509Certificate_base;
class KeyObject_base;

class SecureContext_base : public object_base {
    DECLARE_CLASS(SecureContext_base);

public:
    // SecureContext_base
    static result_t _new(obj_ptr<SecureContext_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(bool isServer, obj_ptr<SecureContext_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(TlsOptions* options, bool isServer, obj_ptr<SecureContext_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_ca(obj_ptr<X509Certificate_base>& retVal) = 0;
    virtual result_t get_key(obj_ptr<KeyObject_base>& retVal) = 0;
    virtual result_t get_cert(obj_ptr<X509Certificate_base>& retVal) = 0;
    virtual result_t get_maxVersion(exlib::string& retVal) = 0;
    virtual result_t get_minVersion(exlib::string& retVal) = 0;
    virtual result_t get_secureProtocol(exlib::string& retVal) = 0;
    virtual result_t get_requestCert(bool& retVal) = 0;
    virtual result_t get_rejectUnverified(bool& retVal) = 0;
    virtual result_t get_rejectUnauthorized(bool& retVal) = 0;
    virtual result_t get_sessionTimeout(int32_t& retVal) = 0;
    virtual result_t setSNIContext(exlib::string servername, SecureContext_base* context) = 0;
    virtual result_t setSNIContext(exlib::string servername, TlsOptions* options) = 0;
    virtual result_t getSNIContext(exlib::string servername, bool auto_resolve, obj_ptr<SecureContext_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t removeSNIContext(exlib::string servername) = 0;
    virtual result_t clearSNIContexts() = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<SecureContext_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ca(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_key(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_cert(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxVersion(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_minVersion(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_secureProtocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_requestCert(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_rejectUnverified(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_rejectUnauthorized(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_sessionTimeout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setSNIContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getSNIContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_removeSNIContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_clearSNIContexts(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE3(SecureContext_base, getSNIContext, exlib::string, bool, obj_ptr<SecureContext_base>);
};
}

#include "ifs/TlsOptions.h"
#include "ifs/X509Certificate.h"
#include "ifs/KeyObject.h"
#include "SecureContext.inl.h"
