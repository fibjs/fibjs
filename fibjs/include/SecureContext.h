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
class TlsConnectOptions;
class HttpClientOptions;

// The client records carry the subset of the TLS fields a client context uses;
// copy them into TlsOptions so the parser stays single-sourced.
result_t tls_context_from_connect_options(TlsConnectOptions* options,
    obj_ptr<SecureContext_base>& retVal);
result_t tls_context_from_client_options(HttpClientOptions* options,
    obj_ptr<SecureContext_base>& retVal);

class SecureContext : public SecureContext_base {
public:
    // SecureContext_base
    result_t get_ca(Union_get_ca_ret& retVal);
    virtual result_t get_key(Union_get_key_ret& retVal);
    result_t get_cert(Union_get_cert_ret& retVal);
    virtual result_t get_maxVersion(Union_get_maxVersion_ret& retVal);
    virtual result_t get_minVersion(Union_get_minVersion_ret& retVal);
    virtual result_t get_secureProtocol(Union_get_secureProtocol_ret& retVal);
    virtual result_t get_requestCert(bool& retVal);
    virtual result_t get_rejectUnverified(bool& retVal);
    virtual result_t get_rejectUnauthorized(bool& retVal);
    virtual result_t get_sessionTimeout(int32_t& retVal);
    virtual result_t setSNIContext(exlib::string servername, SecureContext_base* context);
    virtual result_t setSNIContext(exlib::string servername, TlsOptions* options);
    virtual result_t getSNIContext(exlib::string servername, bool auto_resolve, Union_getSNIContext_ret& retVal, AsyncHandle ac);
    virtual result_t removeSNIContext(exlib::string servername);
    virtual result_t clearSNIContexts();

public:
    result_t SetRootCerts();
    result_t init(TlsOptions* options, bool isServer);
    SSL_CTX* ctx() { return m_ctx; }
    bool hasAlpn() const { return !m_alpnProtos.empty(); }

private:
    void init_ctx(const SSL_METHOD* method);
    void enable_sm2();

    result_t set_secureProtocol(TlsOptions* options, bool isServer);
    result_t set_ca(TlsOptions* options, bool isServer);
    result_t set_ca(X509Certificate_base* cas);
    result_t set_cert(TlsOptions* options);
    result_t set_key(TlsOptions* options);
    result_t set_verify(TlsOptions* options, bool isServer);
    result_t set_sessionTimeout(TlsOptions* options);
    result_t set_ecdhCurve(TlsOptions* options);
    result_t set_sn_callback(TlsOptions* options);
    result_t set_alpnProtocols(TlsOptions* options, bool isServer);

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
