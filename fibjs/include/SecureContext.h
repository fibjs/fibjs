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
#include <map>
#include <mutex>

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
    virtual ~SecureContext();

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
    result_t init(TlsOptions* options, bool isServer);
    SSL_CTX* ctx() { return m_ctx; }
    bool hasAlpn() const { return !m_alpnProtos.empty(); }
    const std::vector<unsigned char>& alpnProtos() const { return m_alpnProtos; }
    int32_t handshakeTimeout() const { return m_handshakeTimeout; }

    // Bounded client session cache keyed by target host, SNI name, port,
    // effective verification policy and per-connection ALPN override.
    // References are owned by the cache.
    std::string make_client_session_key(const exlib::string& host, int32_t port, const exlib::string& server_name, const exlib::string& alpn_extra = exlib::string()) const;
    bool get_client_session(const std::string& key, SSL_SESSION** session);
    void put_client_session(const std::string& key, SSL_SESSION* session);
    static const size_t kMaxClientSessions = 64;

private:
    result_t init_ctx(const SSL_METHOD* method, bool isServer);
    void enable_sm2();
    result_t apply_sni_policy(SSL* ssl, uint64_t main_options) const;

    result_t set_secureProtocol(TlsOptions* options, bool isServer);
    result_t set_ca(TlsOptions* options, bool isServer);
    result_t set_ca(X509Certificate_base* cas, bool addClientCA);
    result_t set_cert(TlsOptions* options);
    result_t set_key(TlsOptions* options);
    result_t set_verify(TlsOptions* options, bool isServer);
    result_t set_sessionTimeout(TlsOptions* options);
    result_t set_ecdhCurve(TlsOptions* options);
    result_t set_sn_callback(TlsOptions* options);
    result_t set_alpnProtocols(TlsOptions* options, bool isServer);

    static int s_sn_callback(SSL* ssl, int* ad, void* arg);
    int sn_callback(SSL* ssl, int* ad);
    static int s_client_hello_callback(SSL* ssl, int* al, void* arg);
    int client_hello_callback(SSL* ssl, int* al);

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
    exlib::string m_tls13Ciphersuites;
    exlib::string m_groups;
    bool m_sm2Enabled = false;
    int32_t m_verifyMode = SSL_VERIFY_NONE;
    bool m_acceptInvalid = false;
    int32_t m_handshakeTimeout = 120000;
    uint32_t m_sidCtx = 0;

    struct ClientSessionEntry {
        SSL_SESSION* session = nullptr;
        uint64_t stamp = 0;
    };
    mutable std::mutex m_sessionLock;
    std::map<std::string, ClientSessionEntry> m_clientSessions;
    uint64_t m_sessionStamp = 0;
};

}
