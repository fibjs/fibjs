/*
 * SecureContext.h
 *
 *  Created on: Mar 4, 2024
 *      Author: lion
 */

#pragma once

#include "ifs/SecureContext.h"
#include "crypto_util.h"
#include "LruCache.h"

namespace fibjs {

class X509Certificate_base;
class TlsOptions;

// Rebuilds the plain options object the existing TLS parser consumes. The
// generated TlsOptions struct is the public surface; this bridge keeps the
// certificate/key parsing and its validation in one place.
result_t tls_options_to_object(TlsOptions* options, v8::Local<v8::Object>& retVal);
result_t tls_context_from_options(v8::Local<v8::Object> options, bool isServer,
    obj_ptr<SecureContext_base>& retVal);

class SecureContext : public SecureContext_base {
public:
    // SecureContext_base
    result_t get_ca(obj_ptr<X509Certificate_base>& retVal);
    virtual result_t get_key(obj_ptr<KeyObject_base>& retVal);
    result_t get_cert(obj_ptr<X509Certificate_base>& retVal);
    virtual result_t get_maxVersion(exlib::string& retVal);
    virtual result_t get_minVersion(exlib::string& retVal);
    virtual result_t get_secureProtocol(exlib::string& retVal);
    virtual result_t get_requestCert(bool& retVal);
    virtual result_t get_rejectUnverified(bool& retVal);
    virtual result_t get_rejectUnauthorized(bool& retVal);
    virtual result_t get_sessionTimeout(int32_t& retVal);
    virtual result_t setSNIContext(exlib::string servername, SecureContext_base* context);
    virtual result_t setSNIContext(exlib::string servername, TlsOptions* options);
    virtual result_t getSNIContext(exlib::string servername, bool auto_resolve, obj_ptr<SecureContext_base>& retVal, AsyncHandle ac);
    virtual result_t removeSNIContext(exlib::string servername);
    virtual result_t clearSNIContexts();

public:
    result_t SetRootCerts();
    result_t init(v8::Local<v8::Object> options, bool isServer);
    SSL_CTX* ctx() { return m_ctx; }
    bool hasAlpn() const { return !m_alpnProtos.empty(); }

private:
    void init_ctx(const SSL_METHOD* method);
    void enable_sm2();

    result_t set_secureProtocol(v8::Local<v8::Object> options, bool isServer);
    result_t set_ca(v8::Local<v8::Object> options, bool isServer);
    result_t set_ca(X509Certificate_base* cas);
    result_t set_cert(v8::Local<v8::Object> options);
    result_t set_key(v8::Local<v8::Object> options);
    result_t set_verify(v8::Local<v8::Object> options, bool isServer);
    result_t set_sessionTimeout(v8::Local<v8::Object> options);
    result_t set_sn_callback(v8::Local<v8::Object> options);
    result_t set_alpnProtocols(v8::Local<v8::Object> options, bool isServer);

    static int s_sn_callback(SSL* ssl, int* ad, void* arg);
    int sn_callback(SSL* ssl, int* ad);

    static int alpn_select_callback(SSL* ssl, const unsigned char** out, unsigned char* outlen,
        const unsigned char* in, unsigned int inlen, void* arg);

private:
    SSLCtxPointer m_ctx;
    obj_ptr<X509Certificate_base> m_ca;
    obj_ptr<X509Certificate_base> m_cert;
    obj_ptr<KeyObject_base> m_key;

    LruCache<obj_ptr<SecureContext>> m_sniContexts;
    v8::Global<v8::Function> m_sn_callback;
    std::vector<unsigned char> m_alpnProtos;
    bool m_sm2Enabled = false;
};

}
