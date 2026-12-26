/*
 * SecureContext.c
 *
 *  Created on: Mar 4, 2024
 *      Author: lion
 */

#include "ifs/tls.h"
#include "ifs/crypto.h"
#include "ifs/TlsOptions.h"
#include "ifs/TlsConnectOptions.h"
#include "ifs/HttpClientOptions.h"
#include "SecureContext.h"
#include "TLSSocket.h"
#include "X509Certificate.h"
#include "crypto_util.h"
#include "Fiber.h"
#include <atomic>
#include <chrono>
#include <ctime>
#include <memory>

namespace fibjs {

typedef std::variant<std::vector<obj_ptr<Buffer_base>>, std::vector<exlib::string>,
    std::vector<obj_ptr<X509Certificate_base>>, obj_ptr<Buffer_base>, exlib::string,
    obj_ptr<X509Certificate_base>>
    TlsCertOption;

static result_t tls_invalid_cert(const char* name)
{
    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_TLS_INVALID_CERT").with_message(exlib::string("SecureContext: ") + name + " must be a valid X509Certificate, Buffer, or Buffer array.");
}

static result_t load_cert_item(const obj_ptr<X509Certificate_base>& item, obj_ptr<X509Certificate_base>& retVal)
{
    retVal = item;
    return result_t();
}

static result_t load_cert_item(const obj_ptr<Buffer_base>& item, obj_ptr<X509Certificate_base>& retVal)
{
    return X509Certificate_base::_new(X509Certificate::Union_X509Certificate_cert(item), retVal);
}

static result_t load_cert_item(const exlib::string& item, obj_ptr<X509Certificate_base>& retVal)
{
    return X509Certificate_base::_new(X509Certificate::Union_X509Certificate_cert(item), retVal);
}

// The structured options already hold native certificate material, so the
// chain is built here instead of round-tripping through a JS options object.
// One string or Buffer may itself carry a PEM bundle; its whole parsed chain
// is appended in order.
static result_t load_cert_chain(const TlsCertOption& value, obj_ptr<X509Certificate_base>& retVal)
{
    obj_ptr<X509Certificate_base> head;
    obj_ptr<X509Certificate> tail;

    auto add = [&](obj_ptr<X509Certificate_base> cert) {
        if (!head)
            head = cert;
        else
            tail->set_chain_next(cert.As<X509Certificate>());

        X509Certificate* now = (X509Certificate*)cert.get();
        while (now) {
            tail = now;
            now = now->next();
        }
    };

    auto add_one = [&](auto&& item) -> result_t {
        obj_ptr<X509Certificate_base> cert;
        result_t hr = load_cert_item(item, cert);
        if (hr.failed())
            return hr;

        add(cert);
        return result_t();
    };

    result_t hr = std::visit([&](auto&& item) -> result_t {
        using T = std::decay_t<decltype(item)>;

        if constexpr (std::is_same_v<T, std::vector<obj_ptr<Buffer_base>>>
            || std::is_same_v<T, std::vector<exlib::string>>
            || std::is_same_v<T, std::vector<obj_ptr<X509Certificate_base>>>) {
            if (item.empty())
                return result_t::type_mismatch();

            for (auto&& one : item) {
                result_t hr1 = add_one(one);
                if (hr1.failed())
                    return hr1;
            }
            return result_t();
        } else
            return add_one(item);
    }, value);

    if (hr.failed())
        return hr;

    retVal = head;
    return result_t();
}

result_t tls_base::createSecureContext(TlsOptions* options, bool isServer, obj_ptr<SecureContext_base>& retVal)
{
    if (options && options->secureContext.has_value()) {
        retVal = options->secureContext.value();
        return result_t();
    }

    obj_ptr<SecureContext> ctx = new SecureContext();
    result_t hr = ctx->init(options, isServer);
    if (hr.failed())
        return hr;

    retVal = ctx;

    return result_t();
}

result_t SecureContext_base::_new(obj_ptr<SecureContext_base>& retVal, v8::Local<v8::Object> This)
{
    return tls_base::createSecureContext(NULL, false, retVal);
}

result_t SecureContext_base::_new(bool isServer, obj_ptr<SecureContext_base>& retVal,
    v8::Local<v8::Object> This)
{
    return tls_base::createSecureContext(NULL, isServer, retVal);
}

result_t SecureContext_base::_new(TlsOptions* options, bool isServer,
    obj_ptr<SecureContext_base>& retVal, v8::Local<v8::Object> This)
{
    return tls_base::createSecureContext(options, isServer, retVal);
}

static bool tls_options_has_tls_fields(const TlsOptions* options)
{
    if (!options)
        return false;

    return options->secureContext.has_value()
        || options->ca.has_value()
        || options->cert.has_value()
        || options->key.has_value()
        || options->format.has_value()
        || options->type.has_value()
        || options->passphrase.has_value()
        || options->encoding.has_value()
        || options->namedCurve.has_value()
        || options->asymmetricKeyType.has_value()
        || options->toX25519.has_value()
        || options->requestCert.has_value()
        || options->rejectUnverified.has_value()
        || options->rejectUnauthorized.has_value()
        || options->allowUnexpectedEOF.has_value()
        || options->minVersion.has_value()
        || options->maxVersion.has_value()
        || options->secureProtocol.has_value()
        || options->ecdhCurve.has_value()
        || options->sessionTimeout.has_value()
        || options->handshakeTimeout.has_value()
        || options->alpnProtocols.has_value()
        || options->SNICallback.has_value()
        || options->SNICache.has_value()
        || options->SNICacheSize.has_value()
        || options->SNICacheTimeout.has_value()
        || options->SNICacheIdleTimeout.has_value();
}

static void copy_tls_fields(const TlsConnectOptions* src, TlsOptions* dst)
{
    dst->secureContext = src->secureContext;
    dst->ca = src->ca;
    dst->cert = src->cert;
    dst->key = src->key;
    dst->format = src->format;
    dst->type = src->type;
    dst->passphrase = src->passphrase;
    dst->encoding = src->encoding;
    dst->namedCurve = src->namedCurve;
    dst->asymmetricKeyType = src->asymmetricKeyType;
    dst->toX25519 = src->toX25519;
    dst->requestCert = src->requestCert;
    dst->rejectUnverified = src->rejectUnverified;
    dst->rejectUnauthorized = src->rejectUnauthorized;
    dst->allowUnexpectedEOF = src->allowUnexpectedEOF;
    dst->minVersion = src->minVersion;
    dst->maxVersion = src->maxVersion;
    dst->secureProtocol = src->secureProtocol;
    dst->ecdhCurve = src->ecdhCurve;
    dst->alpnProtocols = src->alpnProtocols;
}

result_t tls_context_from_connect_options(TlsConnectOptions* options, obj_ptr<SecureContext_base>& retVal)
{
    obj_ptr<TlsOptions> tls_options = new TlsOptions();
    copy_tls_fields(options, tls_options);

    if (!tls_options_has_tls_fields(tls_options)) {
        Isolate* isolate = Isolate::current();
        if (isolate && isolate->m_ctx) {
            retVal = isolate->m_ctx;
            return result_t();
        }
    }

    return tls_base::createSecureContext(tls_options, false, retVal);
}

static void copy_tls_fields(const HttpClientOptions* src, TlsOptions* dst)
{
    dst->secureContext = src->secureContext;
    dst->ca = src->ca;
    dst->cert = src->cert;
    dst->key = src->key;
    dst->format = src->format;
    dst->type = src->type;
    dst->passphrase = src->passphrase;
    dst->encoding = src->encoding;
    dst->namedCurve = src->namedCurve;
    dst->asymmetricKeyType = src->asymmetricKeyType;
    dst->toX25519 = src->toX25519;
    dst->requestCert = src->requestCert;
    dst->rejectUnverified = src->rejectUnverified;
    dst->rejectUnauthorized = src->rejectUnauthorized;
    dst->allowUnexpectedEOF = src->allowUnexpectedEOF;
    dst->minVersion = src->minVersion;
    dst->maxVersion = src->maxVersion;
    dst->secureProtocol = src->secureProtocol;
    dst->ecdhCurve = src->ecdhCurve;
    dst->sessionTimeout = src->sessionTimeout;
    dst->alpnProtocols = src->alpnProtocols;
    dst->SNICallback = src->SNICallback;
    dst->SNICache = src->SNICache;
    dst->SNICacheSize = src->SNICacheSize;
    dst->SNICacheTimeout = src->SNICacheTimeout;
    dst->SNICacheIdleTimeout = src->SNICacheIdleTimeout;
}

static void append_session_key_part(std::string& key, const char* tag, const exlib::string& value)
{
    key.push_back('|');
    key.append(tag);
    key.push_back(':');
    key.append(std::to_string(value.length()));
    key.push_back(':');
    key.append(value.c_str(), value.length());
}

SecureContext::~SecureContext()
{
    for (auto& item : m_clientSessions)
        if (item.second.session)
            SSL_SESSION_free(item.second.session);
    m_clientSessions.clear();
}

std::string SecureContext::make_client_session_key(const exlib::string& host, int32_t port, const exlib::string& server_name, const exlib::string& alpn_extra) const
{
    std::string key = "v2";
    key.append("|vm=");
    key.append(std::to_string(m_verifyMode));
    key.append("|ai=");
    key.append(m_acceptInvalid ? "1" : "0");
    key.append("|vd=");
    key.append(std::to_string(SSL_CTX_get_verify_depth(m_ctx)));
    key.append("|op=");
    key.append(std::to_string(static_cast<uint64_t>(SSL_CTX_get_options(m_ctx))));
    append_session_key_part(key, "h", host);
    append_session_key_part(key, "sn", server_name);
    if (!alpn_extra.empty())
        append_session_key_part(key, "alpn", alpn_extra);
    key.append("|p=");
    key.append(std::to_string(port));
    return key;
}

bool SecureContext::get_client_session(const std::string& key, SSL_SESSION** session)
{
    *session = nullptr;
    SSL_SESSION* to_free = nullptr;
    {
        std::lock_guard<exlib::spinlock> lock(m_sessionLock);
        auto it = m_clientSessions.find(key);
        if (it == m_clientSessions.end())
            return false;

        SSL_SESSION* cached = it->second.session;
        if (!cached) {
            m_clientSessions.erase(it);
            return false;
        }
        time_t now = time(nullptr);
        long timeout = SSL_SESSION_get_timeout(cached);
        time_t created = SSL_SESSION_get_time(cached);
        if (!SSL_SESSION_is_resumable(cached) || timeout <= 0 || created <= 0 || now >= created + timeout) {
            to_free = cached;
            m_clientSessions.erase(it);
        } else if (!SSL_SESSION_up_ref(cached)) {
            to_free = cached;
            m_clientSessions.erase(it);
        } else {
            it->second.stamp = ++m_sessionStamp;
            *session = cached;
            return true;
        }
    }

    if (to_free)
        SSL_SESSION_free(to_free);
    return false;
}

void SecureContext::put_client_session(const std::string& key, SSL_SESSION* session)
{
    if (!session || !SSL_SESSION_is_resumable(session))
        return;

    time_t now = time(nullptr);
    long timeout = SSL_SESSION_get_timeout(session);
    time_t created = SSL_SESSION_get_time(session);
    if (timeout <= 0 || created <= 0 || now >= created + timeout)
        return;

    if (!SSL_SESSION_up_ref(session))
        return;

    SSL_SESSION* old = nullptr;
    {
        std::lock_guard<exlib::spinlock> lock(m_sessionLock);
        auto it = m_clientSessions.find(key);
        if (it != m_clientSessions.end()) {
            old = it->second.session;
            it->second.session = session;
            it->second.stamp = ++m_sessionStamp;
        } else {
            if (m_clientSessions.size() >= kMaxClientSessions) {
                auto oldest = m_clientSessions.begin();
                for (auto i = m_clientSessions.begin(); i != m_clientSessions.end(); ++i)
                    if (i->second.stamp < oldest->second.stamp)
                        oldest = i;
                old = oldest->second.session;
                m_clientSessions.erase(oldest);
            }

            ClientSessionEntry entry;
            entry.session = session;
            entry.stamp = ++m_sessionStamp;
            m_clientSessions.emplace(key, entry);
        }
    }

    if (old)
        SSL_SESSION_free(old);
}

result_t tls_context_from_client_options(HttpClientOptions* options, obj_ptr<SecureContext_base>& retVal)
{
    obj_ptr<TlsOptions> tls_options = new TlsOptions();
    copy_tls_fields(options, tls_options);

    if (!tls_options_has_tls_fields(tls_options)) {
        Isolate* isolate = Isolate::current();
        if (isolate && isolate->m_ctx) {
            retVal = isolate->m_ctx;
            return result_t();
        }
    }

    return tls_base::createSecureContext(tls_options, false, retVal);
}

result_t tls_base::createSecureContext(bool isServer, obj_ptr<SecureContext_base>& retVal)
{
    obj_ptr<TlsOptions> options = new TlsOptions();
    return createSecureContext(options, isServer, retVal);
}

result_t SecureContext::init(TlsOptions* options, bool isServer)
{
    result_t hr;

    hr = set_secureProtocol(options, isServer);
    if (hr.failed())
        return hr;

    hr = set_ca(options, isServer);
    if (hr.failed())
        return hr;

    hr = set_cert(options);
    if (hr.failed())
        return hr;

    hr = set_key(options);
    if (hr.failed())
        return hr;

    hr = set_verify(options, isServer);
    if (hr.failed())
        return hr;

    if (options && options->allowUnexpectedEOF.value_or(false))
        SSL_CTX_set_options(m_ctx, SSL_OP_IGNORE_UNEXPECTED_EOF);

    if (options && options->handshakeTimeout.has_value()) {
        int32_t handshakeTimeout = options->handshakeTimeout.value();
        if (handshakeTimeout < 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kRangeError).with_code("ERR_INVALID_ARG_VALUE").with_message("SecureContext: handshakeTimeout must be non-negative.");
        m_handshakeTimeout = handshakeTimeout;
    }

    hr = set_sessionTimeout(options);
    if (hr.failed())
        return hr;

    hr = set_alpnProtocols(options, isServer);
    if (hr.failed())
        return hr;

    hr = set_ecdhCurve(options);
    if (hr.failed())
        return hr;

    if (m_sm2Enabled) {
        int32_t maxVer = SSL_CTX_get_max_proto_version(m_ctx);
        if (maxVer != 0 && maxVer < TLS1_3_VERSION)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_TLS_INVALID_PROTOCOL").with_message("SecureContext: SM2 requires TLSv1.3 or later; maxVersion must be TLSv1.3.");
    }

    if (isServer) {
        hr = set_sn_callback(options);
        if (hr.failed())
            return hr;
    } else
        m_sniContexts.resize(0);

    return result_t();
}

result_t SecureContext::init_ctx(const SSL_METHOD* method, bool isServer)
{
    m_ctx = SSL_CTX_new(method);
    if (!m_ctx)
        return openssl_error();

    SSL_CTX_set_options(m_ctx, SSL_OP_NO_SSLv2);
    SSL_CTX_set_options(m_ctx, SSL_OP_NO_SSLv3);
    SSL_CTX_clear_mode(m_ctx, SSL_MODE_NO_AUTO_CHAIN);
    SSL_CTX_set_mode(m_ctx, SSL_CTX_get_mode(m_ctx) | SSL_MODE_ACCEPT_MOVING_WRITE_BUFFER);

    // Safety baseline: TLS >= 1.2 by default; client-initiated renegotiation
    // stays disabled. Legacy explicit secureProtocol/minVersion can still
    // override the version range.
    if (SSL_CTX_set_min_proto_version(m_ctx, TLS1_2_VERSION) != 1)
        return openssl_error();

    static std::atomic<uint32_t> s_sid_ctx = 1;
    uint32_t sid_ctx = s_sid_ctx++;
    m_sidCtx = sid_ctx;

    SSL_CTX_set_session_id_context(m_ctx, (const unsigned char*)&sid_ctx, sizeof(sid_ctx));

    if (isServer) {
        SSL_CTX_set_session_cache_mode(m_ctx, SSL_SESS_CACHE_SERVER);
        SSL_CTX_sess_set_cache_size(m_ctx, 2048);
    } else {
        // Client sessions are cached by fibjs in a bounded per-context map so
        // the key can include the verified hostname and verification policy.
        SSL_CTX_set_session_cache_mode(m_ctx, SSL_SESS_CACHE_CLIENT | SSL_SESS_CACHE_NO_INTERNAL_STORE);
        SSL_CTX_sess_set_new_cb(m_ctx, tls_socket_session_new_cb);
    }

    // RFC 8998 suites are compiled in but not enabled by default.
    m_tls13Ciphersuites = TLS_DEFAULT_CIPHERSUITES ":TLS_SM4_GCM_SM3:TLS_SM4_CCM_SM3";
    if (SSL_CTX_set_ciphersuites(m_ctx, m_tls13Ciphersuites.c_str()) != 1)
        return openssl_error();

    return result_t();
}

static bool is_sm2_cert(X509* cert)
{
    return cert != nullptr && pkey_is_sm2(X509_get0_pubkey(cert));
}

void SecureContext::enable_sm2()
{
    if (m_sm2Enabled)
        return;

    m_sm2Enabled = true;
    SSL_CTX_set_min_proto_version(m_ctx, TLS1_3_VERSION);
}

result_t SecureContext::set_ca(TlsOptions* options, bool isServer)
{
    Isolate* isolate = holder();

    if (!options || !options->ca.has_value()) {
        if (isServer)
            return result_t();

        // Client contexts without a custom CA share the immutable root store
        // of the isolate default context instead of copying all Mozilla roots
        // into every new SSL_CTX.
        SecureContext* defaultCtx = isolate ? dynamic_cast<SecureContext*>(isolate->m_ctx.get()) : nullptr;
        if (defaultCtx && defaultCtx->ctx() && defaultCtx != this) {
            X509_STORE* cert_store = SSL_CTX_get_cert_store(defaultCtx->ctx());
            if (!cert_store)
                return openssl_error();
            if (X509_STORE_up_ref(cert_store) != 1)
                return openssl_error();
            SSL_CTX_set_cert_store(m_ctx, cert_store);
            m_ca = defaultCtx->m_ca;
            return result_t();
        }

        obj_ptr<X509Certificate> root = new X509Certificate();
        root->LoadRootCerts();
        return set_ca(root, false);
    }

    obj_ptr<X509Certificate_base> ca;
    result_t hr = load_cert_chain(options->ca.value(), ca);
    if (hr.failed())
        return tls_invalid_cert("ca");

    return set_ca(ca, isServer);
}

result_t SecureContext::set_ca(X509Certificate_base* cas, bool addClientCA)
{
    X509_STORE* cert_store = SSL_CTX_get_cert_store(m_ctx);
    X509Certificate* now = (X509Certificate*)cas;
    while (now) {
        if (X509_STORE_add_cert(cert_store, now->cert()) != 1) {
            unsigned long err = ERR_peek_last_error();
            if (ERR_GET_REASON(err) != X509_R_CERT_ALREADY_IN_HASH_TABLE) {
                ERR_clear_error();
                return openssl_error();
            }
            ERR_clear_error();
        }
        if (addClientCA && SSL_CTX_add_client_CA(m_ctx, now->cert()) == 0) {
            ERR_clear_error();
            return openssl_error();
        }

        now = now->next();
    }

    m_ca = cas;

    return result_t();
}

result_t SecureContext::SetRootCerts()
{
    result_t hr = init_ctx(TLS_client_method(), false);
    if (hr.failed())
        return hr;

    obj_ptr<X509Certificate> root = new X509Certificate();

    root->LoadRootCerts();
    hr = set_ca(root, false);
    if (hr.failed())
        return hr;

    m_verifyMode = SSL_VERIFY_PEER | SSL_VERIFY_CLIENT_ONCE | SSL_VERIFY_FAIL_IF_NO_PEER_CERT;
    m_acceptInvalid = false;
    SSL_CTX_set_verify(m_ctx, m_verifyMode, nullptr);

    return result_t();
}

result_t SecureContext::get_ca(obj_ptr<X509Certificate_base>& retVal)
{
    if (!m_ca)
        return result_t::return_undefined();

    retVal = m_ca;

    return result_t();
}

result_t SecureContext::set_key(TlsOptions* options)
{
    result_t hr;
    obj_ptr<KeyObject_base> key;

    if (options && options->key.has_value()) {
        obj_ptr<KeyOptions> key_options = new KeyOptions();
        key_options->key = options->key.value();
        if (options->format.has_value())
            key_options->format = options->format.value();
        if (options->type.has_value())
            key_options->type = options->type.value();
        if (options->passphrase.has_value())
            key_options->passphrase = options->passphrase.value();
        if (options->encoding.has_value())
            key_options->encoding = options->encoding.value();
        if (options->namedCurve.has_value())
            key_options->namedCurve = options->namedCurve.value();
        if (options->asymmetricKeyType.has_value())
            key_options->asymmetricKeyType = options->asymmetricKeyType.value();
        if (options->toX25519.has_value())
            key_options->toX25519 = options->toX25519.value();

        hr = crypto_base::createPrivateKey((KeyOptions*)key_options, key);
        if (hr.failed())
            return hr;
    }

    if (key) {
        if (!m_cert)
            return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_TLS_INVALID_STATE").with_message("SecureContext: cert must be set before key.");

        bool matched;
        hr = m_cert->checkPrivateKey(key, matched);
        if (hr.failed())
            return hr;

        if (!matched)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_TLS_CERT_KEY_MISMATCH").with_message("SecureContext: key and cert do not match.");

        if (SSL_CTX_use_PrivateKey(m_ctx, key.As<KeyObject>()->pkey()) != 1) {
            ERR_clear_error();
            return openssl_error();
        }

        if (pkey_is_sm2(key.As<KeyObject>()->pkey()))
            enable_sm2();

        m_key = key;
    } else if (m_cert)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_TLS_INVALID_STATE").with_message("SecureContext: key must be set before cert.");

    return result_t();
}

result_t SecureContext::get_key(obj_ptr<KeyObject_base>& retVal)
{
    if (!m_key)
        return result_t::return_undefined();

    retVal = m_key;

    return result_t();
}

result_t SecureContext::set_cert(TlsOptions* options)
{
    if (!options || !options->cert.has_value())
        return result_t();

    obj_ptr<X509Certificate_base> certs;
    result_t hr = load_cert_chain(options->cert.value(), certs);
    if (hr.failed())
        return tls_invalid_cert("cert");

    X509Certificate* now = certs.As<X509Certificate>();

    if (SSL_CTX_use_certificate(m_ctx, now->cert()) != 1) {
        ERR_clear_error();
        return openssl_error();
    }
    if (is_sm2_cert(now->cert()))
        enable_sm2();
    now = now->next();

    while (now) {
        if (SSL_CTX_add1_chain_cert(m_ctx, now->cert()) != 1) {
            ERR_clear_error();
            return openssl_error();
        }
        if (is_sm2_cert(now->cert()))
            enable_sm2();
        now = now->next();
    }

    m_cert = certs;

    return result_t();
}

result_t SecureContext::get_cert(obj_ptr<X509Certificate_base>& retVal)
{
    if (!m_cert)
        return result_t::return_undefined();

    retVal = m_cert;

    return result_t();
}

inline result_t ver_id(const exlib::string& ver, int32_t& retVal)
{
    if (ver == "SSLv2")
        retVal = SSL2_VERSION;
    else if (ver == "SSLv3")
        retVal = SSL3_VERSION;
    else if (ver == "TLSv1")
        retVal = TLS1_VERSION;
    else if (ver == "TLSv1.1")
        retVal = TLS1_1_VERSION;
    else if (ver == "TLSv1.2")
        retVal = TLS1_2_VERSION;
    else if (ver == "TLSv1.3")
        retVal = TLS1_3_VERSION;
    else
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_TLS_INVALID_PROTOCOL").with_message("SecureContext: TLS version \"" + ver + "\" is not supported.");

    return result_t();
}

inline result_t ver_string(int32_t ver, exlib::string& retVal)
{
    switch (ver) {
    case SSL2_VERSION:
        retVal = "SSLv2";
        return result_t();
    case SSL3_VERSION:
        retVal = "SSLv3";
        return result_t();
    case TLS1_VERSION:
        retVal = "TLSv1";
        return result_t();
    case TLS1_1_VERSION:
        retVal = "TLSv1.1";
        return result_t();
    case TLS1_2_VERSION:
        retVal = "TLSv1.2";
        return result_t();
    case TLS1_3_VERSION:
        retVal = "TLSv1.3";
        return result_t();
    }

    return result_t::return_undefined();
}

result_t SecureContext::set_secureProtocol(TlsOptions* options, bool isServer)
{
    result_t hr;
    int32_t maxVersion = 0;
    int32_t minVersion = 0;

    if (options && options->maxVersion.has_value()) {
        hr = ver_id(options->maxVersion.value(), maxVersion);
        if (hr.failed())
            return hr;
    }

    if (options && options->minVersion.has_value()) {
        hr = ver_id(options->minVersion.value(), minVersion);
        if (hr.failed())
            return hr;
    }

    const SSL_METHOD* method = nullptr;
    exlib::string secureProtocol;
    bool hasSecureProtocol = options && options->secureProtocol.has_value();

    if (hasSecureProtocol)
        secureProtocol = options->secureProtocol.value();

    if (!hasSecureProtocol || secureProtocol == "TLS_method") {
        method = TLS_method();
    } else if (secureProtocol == "TLS_client_method") {
        method = TLS_client_method();
    } else if (secureProtocol == "TLS_server_method") {
        method = TLS_server_method();
    } else {
        if (minVersion != 0 || maxVersion != 0) {
            ERR_clear_error();
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_TLS_INVALID_PROTOCOL").with_format("SecureContext: secureProtocol '%s' does not support minVersion or maxVersion.", secureProtocol.c_str());
        }

        if (secureProtocol == "SSLv23_method") {
            maxVersion = TLS1_2_VERSION;
            method = TLS_method();
        } else if (secureProtocol == "SSLv23_client_method") {
            maxVersion = TLS1_2_VERSION;
            method = TLS_client_method();
        } else if (secureProtocol == "SSLv23_server_method") {
            maxVersion = TLS1_2_VERSION;
            method = TLS_server_method();
        } else if (secureProtocol == "TLSv1_method") {
            minVersion = maxVersion = TLS1_VERSION;
            method = TLS_method();
        } else if (secureProtocol == "TLSv1_client_method") {
            minVersion = maxVersion = TLS1_VERSION;
            method = TLS_client_method();
        } else if (secureProtocol == "TLSv1_server_method") {
            minVersion = maxVersion = TLS1_VERSION;
            method = TLS_server_method();
        } else if (secureProtocol == "TLSv1_1_method") {
            minVersion = maxVersion = TLS1_1_VERSION;
            method = TLS_method();
        } else if (secureProtocol == "TLSv1_1_client_method") {
            minVersion = maxVersion = TLS1_1_VERSION;
            method = TLS_client_method();
        } else if (secureProtocol == "TLSv1_1_server_method") {
            minVersion = maxVersion = TLS1_1_VERSION;
            method = TLS_server_method();
        } else if (secureProtocol == "TLSv1_2_method") {
            minVersion = maxVersion = TLS1_2_VERSION;
            method = TLS_method();
        } else if (secureProtocol == "TLSv1_2_client_method") {
            minVersion = maxVersion = TLS1_2_VERSION;
            method = TLS_client_method();
        } else if (secureProtocol == "TLSv1_2_server_method") {
            minVersion = maxVersion = TLS1_2_VERSION;
            method = TLS_server_method();
        } else if (secureProtocol == "TLSv1_3_method") {
            minVersion = maxVersion = TLS1_3_VERSION;
            method = TLS_method();
        } else if (secureProtocol == "TLSv1_3_client_method") {
            minVersion = maxVersion = TLS1_3_VERSION;
            method = TLS_client_method();
        } else if (secureProtocol == "TLSv1_3_server_method") {
            minVersion = maxVersion = TLS1_3_VERSION;
            method = TLS_server_method();
        } else
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_TLS_INVALID_PROTOCOL").with_message("SecureContext: secureProtocol \"" + secureProtocol + "\" is not supported.");
    }

    if (isServer && method == TLS_client_method())
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_TLS_INVALID_PROTOCOL").with_message("SecureContext: secureProtocol \"" + secureProtocol + "\" is not supported for server.");

    if (minVersion != 0 && maxVersion != 0 && minVersion > maxVersion)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_TLS_INVALID_PROTOCOL").with_message("SecureContext: minVersion must not exceed maxVersion.");

    hr = init_ctx(method, isServer);
    if (hr.failed())
        return hr;

    if (minVersion != 0) {
        if (SSL_CTX_set_min_proto_version(m_ctx, minVersion) != 1)
            return openssl_error();
    } else if (maxVersion != 0 && maxVersion < TLS1_2_VERSION) {
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_TLS_INVALID_PROTOCOL").with_message("SecureContext: maxVersion is lower than the default minVersion (TLSv1.2); set minVersion explicitly.");
    }
    if (maxVersion != 0) {
        if (SSL_CTX_set_max_proto_version(m_ctx, maxVersion) != 1)
            return openssl_error();
    }

    return result_t();
}

result_t SecureContext::get_maxVersion(exlib::string& retVal)
{
    exlib::string ver;
    result_t hr = ver_string(SSL_CTX_get_max_proto_version(m_ctx), ver);
    if (hr.failed() || hr.is_return_undefined())
        return hr;

    retVal = ver;
    return result_t();
}

result_t SecureContext::get_minVersion(exlib::string& retVal)
{
    exlib::string ver;
    result_t hr = ver_string(SSL_CTX_get_min_proto_version(m_ctx), ver);
    if (hr.failed() || hr.is_return_undefined())
        return hr;

    retVal = ver;
    return result_t();
}

result_t SecureContext::get_secureProtocol(exlib::string& retVal)
{
    const SSL_METHOD* method = SSL_CTX_get_ssl_method(m_ctx);

    if (method == TLS_method())
        retVal = exlib::string("TLS_method");
    else if (method == TLS_client_method())
        retVal = exlib::string("TLS_client_method");
    else if (method == TLS_server_method())
        retVal = exlib::string("TLS_server_method");
    else
        return result_t::return_undefined();

    return result_t();
}

static int tls_accept_all_verify(int ok, X509_STORE_CTX* ctx)
{
    return 1;
}

result_t SecureContext::set_verify(TlsOptions* options, bool isServer)
{
    bool requestCert = !isServer;
    bool rejectUnverified = true;
    bool rejectUnauthorized = !isServer;

    if (options) {
        if (options->requestCert.has_value())
            requestCert = options->requestCert.value();
        if (options->rejectUnverified.has_value())
            rejectUnverified = options->rejectUnverified.value();
        if (options->rejectUnauthorized.has_value())
            rejectUnauthorized = options->rejectUnauthorized.value();
    }

    int32_t verify_mode;
    bool acceptInvalid = false;
    if (!requestCert) {
        verify_mode = SSL_VERIFY_NONE;
    } else {
        verify_mode = SSL_VERIFY_PEER | SSL_VERIFY_CLIENT_ONCE;
        if (rejectUnauthorized)
            verify_mode |= SSL_VERIFY_FAIL_IF_NO_PEER_CERT;
        if (!rejectUnauthorized || !rejectUnverified)
            acceptInvalid = true;
    }

    m_verifyMode = verify_mode;
    m_acceptInvalid = acceptInvalid;
    SSL_CTX_set_verify(m_ctx, verify_mode, acceptInvalid ? tls_accept_all_verify : nullptr);

    return result_t();
}

result_t SecureContext::apply_sni_policy(SSL* ssl, uint64_t main_options) const
{
    // SSL_new() copies the main context's verify parameters, options, protocol
    // bounds, TLS 1.3 ciphersuites and groups into the connection. Re-apply the
    // selected SNI context's effective policy explicitly; SSL_set_SSL_CTX()
    // only swaps the certificate/SSL_CTX reference.
    // Keep the SNI context's session id context on the connection before
    // session lookup: SSL_new copied the main context's sid_ctx, and OpenSSL
    // looks up/resumes sessions before the final SNI callback swaps SSL_CTX.
    if (SSL_set_session_id_context(ssl, (const unsigned char*)&m_sidCtx, sizeof(m_sidCtx)) != 1)
        return openssl_error();

    X509_VERIFY_PARAM* param = SSL_CTX_get0_param(m_ctx);
    if (param && SSL_set1_param(ssl, param) != 1)
        return openssl_error();

    SSL_set_verify(ssl, m_verifyMode, m_acceptInvalid ? tls_accept_all_verify : nullptr);
    SSL_set_verify_depth(ssl, SSL_CTX_get_verify_depth(m_ctx));

    uint64_t selected_options = SSL_CTX_get_options(m_ctx);
    uint64_t stale_options = main_options & ~selected_options;
    if (stale_options != 0)
        SSL_clear_options(ssl, stale_options);
    SSL_set_options(ssl, selected_options);

    int32_t min_version = (int32_t)SSL_CTX_get_min_proto_version(m_ctx);
    int32_t max_version = (int32_t)SSL_CTX_get_max_proto_version(m_ctx);
    if (SSL_set_min_proto_version(ssl, min_version) != 1
        || SSL_set_max_proto_version(ssl, max_version) != 1)
        return openssl_error();

    if (!m_tls13Ciphersuites.empty()
        && SSL_set_ciphersuites(ssl, m_tls13Ciphersuites.c_str()) != 1)
        return openssl_error();

    const char* groups = m_groups.empty() ? "DEFAULT" : m_groups.c_str();
    if (SSL_set1_groups_list(ssl, groups) != 1)
        return openssl_error();

    return result_t();
}

struct SniPending {
    uint64_t id = 0;
    exlib::spinlock lock;
    std::atomic<bool> finished { false };
    std::atomic<bool> abandoned { false };
    obj_ptr<SecureContext> context;
    result_t error;
    std::vector<std::shared_ptr<exlib::Semaphore>> waiters;
};

static exlib::spinlock s_sniPendingsLock;
static std::unordered_map<uint64_t, std::weak_ptr<SniPending>> s_sniPendings;
static std::atomic<uint64_t> s_sniPendingNextId { 1 };

static result_t sni_aborted_error()
{
    return result_t::make(CALL_E_ABORT).with_type_name(errtype::kError).with_code("ERR_TLS_SNI_CALLBACK_ABORTED").with_message("SNICallback aborted.");
}

static result_t sni_timeout_error()
{
    return result_t::make(CALL_E_TIMEOUT).with_type_name(errtype::kError).with_code("ERR_TLS_SNI_CALLBACK_TIMEOUT").with_message("SNICallback timed out.");
}

static result_t sni_closed_error()
{
    return result_t::make(CALL_E_ABORT).with_type_name(errtype::kError).with_code("ERR_TLS_SNI_CALLBACK_CLOSED").with_message("SNICallback aborted by socket close.");
}

static uint64_t register_sni_pending(const std::shared_ptr<SniPending>& pending)
{
    std::lock_guard<exlib::spinlock> lock(s_sniPendingsLock);
    uint64_t id = s_sniPendingNextId.fetch_add(1);
    pending->id = id;
    s_sniPendings[id] = pending;
    return id;
}

static std::shared_ptr<SniPending> find_sni_pending(uint64_t id)
{
    std::lock_guard<exlib::spinlock> lock(s_sniPendingsLock);
    auto it = s_sniPendings.find(id);
    if (it == s_sniPendings.end())
        return nullptr;
    return it->second.lock();
}

static void erase_sni_pending(uint64_t id)
{
    std::lock_guard<exlib::spinlock> lock(s_sniPendingsLock);
    s_sniPendings.erase(id);
}

static void finish_sni_pending(uint64_t id, const result_t& error, SecureContext* context)
{
    std::shared_ptr<SniPending> pending = find_sni_pending(id);
    if (!pending)
        return;

    std::vector<std::shared_ptr<exlib::Semaphore>> waiters;
    {
        std::lock_guard<exlib::spinlock> lock(pending->lock);
        if (pending->finished.load() || pending->abandoned.load())
            return;
        pending->error = error;
        pending->context = context;
        pending->finished.store(true);
        waiters.swap(pending->waiters);
    }
    for (auto& waiter : waiters)
        waiter->post();
}

static result_t js_sni_error_to_result(Isolate* isolate, v8::Local<v8::Value> err)
{
    v8::Local<v8::Context> context = isolate->context();
    exlib::string name;
    exlib::string message;
    exlib::string code;

    if (!err.IsEmpty() && err->IsObject()) {
        v8::Local<v8::Object> obj = err.As<v8::Object>();
        auto read = [&](const char* key) -> exlib::string {
            v8::Local<v8::Value> value;
            if (obj->Get(context, isolate->NewString(key)).ToLocal(&value)
                && !value.IsEmpty() && !value->IsUndefined() && !value->IsNull())
                return isolate->toString(value);
            return exlib::string();
        };
        name = read("name");
        message = read("message");
        code = read("code");
    }

    if (message.empty() && !err.IsEmpty())
        message = isolate->toString(err);
    if (message.empty())
        message = "SNICallback failed.";

    exlib::string type_name = name.empty() ? exlib::string(errtype::kError) : name;
    exlib::string final_code = code.empty() ? exlib::string("ERR_TLS_SNI_CALLBACK") : code;

    result_t::builder b = result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(type_name)
        .with_code(final_code)
        .with_message(message);
    return result_t(std::move(b));
}

static void sni_callback_done(const v8::FunctionCallbackInfo<v8::Value>& info)
{
    Isolate* isolate = Isolate::current(info);
    if (info.Data().IsEmpty() || !info.Data()->IsNumber())
        return;

    v8::Local<v8::Context> context = isolate->context();
    int64_t raw_id = info.Data().As<v8::Number>()->IntegerValue(context).FromMaybe(0);
    if (raw_id <= 0)
        return;
    uint64_t id = (uint64_t)raw_id;

    v8::Local<v8::Value> err_val = info.Length() > 0
        ? info[0]
        : v8::Local<v8::Value>(v8::Undefined(isolate->m_isolate));
    v8::Local<v8::Value> ctx_val = info.Length() > 1
        ? info[1]
        : v8::Local<v8::Value>(v8::Undefined(isolate->m_isolate));

    result_t hr;
    obj_ptr<SecureContext> ctx;
    if (!err_val->IsNull() && !err_val->IsUndefined() && err_val->BooleanValue(isolate->m_isolate)) {
        hr = js_sni_error_to_result(isolate, err_val);
    } else if (!ctx_val->IsUndefined() && !ctx_val->IsNull()) {
        obj_ptr<SecureContext_base> base = SecureContext_base::getInstance(ctx_val);
        SecureContext* c = base ? dynamic_cast<SecureContext*>(base.get()) : nullptr;
        if (!c) {
            hr = result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_TLS_INVALID_CONTEXT")
                .with_message("SNICallback: context must be a SecureContext.");
        } else
            ctx = c;
    }
    finish_sni_pending(id, hr, ctx.get());
}

struct SniConnectionState {
    obj_ptr<SecureContext> context;
    bool resolved = false;
    bool has_error = false;
    result_t error;
};

static int sni_ctx_ex_index()
{
    static int index = SSL_get_ex_new_index(0, (void*)"fibjs_sni_ctx", nullptr, nullptr,
        [](void* parent, void* ptr, CRYPTO_EX_DATA* ad, int idx, long argl, void* argp) {
            delete static_cast<SniConnectionState*>(ptr);
        });
    return index;
}

static SniConnectionState* get_sni_state(SSL* ssl)
{
    int index = sni_ctx_ex_index();
    if (index < 0)
        return nullptr;
    return static_cast<SniConnectionState*>(SSL_get_ex_data(ssl, index));
}

static SniConnectionState* get_or_create_sni_state(SSL* ssl)
{
    int index = sni_ctx_ex_index();
    if (index < 0)
        return nullptr;

    SniConnectionState* state = static_cast<SniConnectionState*>(SSL_get_ex_data(ssl, index));
    if (state)
        return state;

    state = new SniConnectionState();
    if (SSL_set_ex_data(ssl, index, state) != 1) {
        delete state;
        return nullptr;
    }
    return state;
}

result_t tls_take_sni_error(SSL* ssl)
{
    SniConnectionState* state = get_sni_state(ssl);
    if (!state || !state->has_error)
        return result_t();
    state->has_error = false;
    return state->error;
}

int SecureContext::client_hello_callback(SSL* ssl, int* al)
{
    // Protocol version selection happens before OpenSSL's final SNI callback
    // runs. Parse the SNI extension here and apply the selected context's
    // policy early so min/maxVersion and version-affecting options are in force
    // before ssl_choose_server_version(). The final SNI callback still swaps
    // the SSL_CTX and re-applies the policy idempotently.
    const unsigned char* ext = nullptr;
    size_t ext_len = 0;
    if (!SSL_client_hello_get0_ext(ssl, TLSEXT_TYPE_server_name, &ext, &ext_len)
        || ext == nullptr || ext_len < 2)
        return SSL_CLIENT_HELLO_SUCCESS;

    size_t list_len = ((size_t)ext[0] << 8) | ext[1];
    if (list_len == 0 || list_len + 2 != ext_len)
        return SSL_CLIENT_HELLO_SUCCESS;

    size_t pos = 2;
    size_t end = list_len + 2;
    exlib::string servername;
    while (pos + 3 <= end) {
        unsigned int type = ext[pos];
        size_t name_len = ((size_t)ext[pos + 1] << 8) | ext[pos + 2];
        pos += 3;
        if (pos + name_len > end)
            return SSL_CLIENT_HELLO_SUCCESS;
        if (type == TLSEXT_NAMETYPE_host_name) {
            if (name_len == 0 || name_len > 255
                || memchr(ext + pos, 0, name_len) != nullptr)
                return SSL_CLIENT_HELLO_SUCCESS;
            servername.assign((const char*)ext + pos, name_len);
            break;
        }
        pos += name_len;
    }

    if (servername.empty())
        return SSL_CLIENT_HELLO_SUCCESS;

    SniConnectionState* state = get_or_create_sni_state(ssl);
    if (!state) {
        *al = SSL_AD_INTERNAL_ERROR;
        return SSL_CLIENT_HELLO_ERROR;
    }

    obj_ptr<SecureContext> ctx;
    result_t hr = lookup_sni(ssl, servername, ctx);
    state->resolved = true;
    state->context = ctx;
    if (hr.failed()) {
        state->has_error = true;
        state->error = hr;
        *al = SSL_AD_INTERNAL_ERROR;
        return SSL_CLIENT_HELLO_ERROR;
    }

    if (ctx) {
        result_t apply_hr = ctx->apply_sni_policy(ssl, SSL_CTX_get_options(m_ctx));
        if (apply_hr.failed()) {
            ERR_clear_error();
            *al = SSL_AD_INTERNAL_ERROR;
            return SSL_CLIENT_HELLO_ERROR;
        }
    }

    return SSL_CLIENT_HELLO_SUCCESS;
}

int SecureContext::s_client_hello_callback(SSL* ssl, int* al, void* arg)
{
    return ((SecureContext*)arg)->client_hello_callback(ssl, al);
}

int SecureContext::sn_callback(SSL* ssl, int* ad)
{
    obj_ptr<SecureContext> ctx;
    SniConnectionState* state = get_sni_state(ssl);

    if (state && state->resolved) {
        if (state->has_error)
            return SSL_TLSEXT_ERR_ALERT_FATAL;
        ctx = state->context;
        if (!ctx)
            return SSL_TLSEXT_ERR_NOACK;
    } else {
        const char* servername = SSL_get_servername(ssl, TLSEXT_NAMETYPE_host_name);
        if (!servername)
            return SSL_TLSEXT_ERR_NOACK;

        state = get_or_create_sni_state(ssl);
        if (!state)
            return SSL_TLSEXT_ERR_ALERT_FATAL;

        result_t hr = lookup_sni(ssl, servername, ctx);
        state->resolved = true;
        state->context = ctx;
        if (hr.failed()) {
            state->has_error = true;
            state->error = hr;
            return SSL_TLSEXT_ERR_ALERT_FATAL;
        }
        if (!ctx)
            return SSL_TLSEXT_ERR_NOACK;
    }

    if (SSL_set_SSL_CTX(ssl, ctx->m_ctx) == nullptr)
        return SSL_TLSEXT_ERR_ALERT_FATAL;

    // SSL_new copied the initial context's verify settings into the SSL
    // connection; SSL_set_SSL_CTX does not update them. Re-apply the
    // selected context's full policy (verify, options, protocol range,
    // TLS 1.3 ciphersuites and groups).
    result_t apply_hr = ctx->apply_sni_policy(ssl, SSL_CTX_get_options(m_ctx));
    if (apply_hr.failed()) {
        ERR_clear_error();
        return SSL_TLSEXT_ERR_ALERT_FATAL;
    }

    return SSL_TLSEXT_ERR_OK;
}

int SecureContext::s_sn_callback(SSL* ssl, int* ad, void* arg)
{
    return ((SecureContext*)arg)->sn_callback(ssl, ad);
}

result_t SecureContext::set_sn_callback(TlsOptions* options)
{
    Isolate* isolate = holder();

    bool cacheEnabled = true;
    int32_t cacheSize = 1024;
    if (options) {
        if (options->SNICache.has_value())
            cacheEnabled = options->SNICache.value();
        if (options->SNICacheSize.has_value())
            cacheSize = options->SNICacheSize.value();
    }
    if (!cacheEnabled)
        cacheSize = 0;
    m_sniCacheEnabled = cacheSize > 0;
    m_sniContexts.resize(cacheSize);

    int64_t SNICacheIdleTimeout = 300;
    int64_t SNICacheTimeout = 300;
    if (options) {
        if (options->SNICacheIdleTimeout.has_value())
            SNICacheIdleTimeout = options->SNICacheIdleTimeout.value();
        if (options->SNICacheTimeout.has_value())
            SNICacheTimeout = options->SNICacheTimeout.value();
    }

    m_sniContexts.set_timeout(SNICacheIdleTimeout, SNICacheTimeout);

    m_sn_callback.Reset();
    m_hasSniCallback = false;
    if (options && options->SNICallback.has_value()) {
        m_sn_callback.Reset(isolate->m_isolate, options->SNICallback.value());
        m_hasSniCallback = true;
    }

    SSL_CTX_set_tlsext_servername_arg(m_ctx, this);
    SSL_CTX_set_tlsext_servername_callback(m_ctx, s_sn_callback);
    SSL_CTX_set_client_hello_cb(m_ctx, s_client_hello_callback, this);

    return result_t();
}

result_t SecureContext::invoke_sni_callback(const exlib::string& servername, uint64_t pending_id)
{
    Isolate* isolate = holder();
    if (!isolate || !isolate->m_isolate || isolate->is_stopping())
        return sni_aborted_error();

    obj_ptr<SecureContext> self = this;
    bool posted = isolate->sync([self, servername, pending_id]() {
        JSFiber::EnterJsScope s;
        Isolate* isolate = self->holder();
        if (!isolate || !isolate->m_isolate || isolate->is_stopping()) {
            finish_sni_pending(pending_id, sni_aborted_error(), nullptr);
            return;
        }

        v8::Local<v8::Context> context = isolate->context();
        v8::Local<v8::Function> js_sn_callback = self->m_sn_callback.Get(isolate->m_isolate);
        if (js_sn_callback.IsEmpty()) {
            finish_sni_pending(pending_id, sni_aborted_error(), nullptr);
            return;
        }

        v8::Local<v8::Function> cb;
        v8::Local<v8::Value> data = v8::Number::New(isolate->m_isolate, (double)pending_id);
        if (v8::Function::New(context, sni_callback_done, data).ToLocal(&cb) == false || cb.IsEmpty()) {
            finish_sni_pending(pending_id,
                result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_TLS_SNI_CALLBACK").with_message("SNICallback: could not create callback."),
                nullptr);
            return;
        }

        v8::Local<v8::Object> receiver = self->wrap();
        if (receiver.IsEmpty())
            receiver = context->Global();

        v8::Local<v8::Value> argv[] = { isolate->NewString(servername), cb };
        v8::TryCatch tc(isolate->m_isolate);
        js_sn_callback->Call(context, receiver, 2, argv);
        if (tc.HasCaught()) {
            v8::Local<v8::Value> ex = tc.Exception();
            result_t hr = ex.IsEmpty() ? sni_aborted_error() : js_sni_error_to_result(isolate, ex);
            tc.Reset();
            finish_sni_pending(pending_id, hr, nullptr);
        }
    });

    if (!posted)
        return sni_aborted_error();
    return result_t();
}

result_t SecureContext::resolve_sni(SSL* ssl, const exlib::string& servername, obj_ptr<SecureContext>& retVal)
{
    retVal = nullptr;
    std::shared_ptr<SniPending> pending;
    uint64_t pending_id = 0;
    bool initiator = false;
    bool dedupe = m_sniCacheEnabled;

    if (dedupe) {
        std::lock_guard<exlib::spinlock> lock(m_sniResolveLock);
        auto it = m_sniResolving.find(servername);
        if (it != m_sniResolving.end()
            && !it->second->finished.load() && !it->second->abandoned.load()) {
            pending = it->second;
            pending_id = pending->id;
        } else {
            if (it != m_sniResolving.end()) {
                erase_sni_pending(it->second->id);
                m_sniResolving.erase(it);
            }
            pending = std::make_shared<SniPending>();
            pending_id = register_sni_pending(pending);
            m_sniResolving.emplace(servername, pending);
            initiator = true;
        }
    } else {
        pending = std::make_shared<SniPending>();
        pending_id = register_sni_pending(pending);
        initiator = true;
    }

    auto waiter = std::make_shared<exlib::Semaphore>();
    {
        std::lock_guard<exlib::spinlock> lock(pending->lock);
        if (!pending->finished.load() && !pending->abandoned.load())
            pending->waiters.push_back(waiter);
    }

    if (initiator) {
        result_t hr = invoke_sni_callback(servername, pending_id);
        if (hr.failed())
            finish_sni_pending(pending_id, hr, nullptr);
    }

    result_t result;
    bool resolved = false;
    auto start = std::chrono::steady_clock::now();
    int64_t timeout = m_handshakeTimeout;

    while (true) {
        {
            std::lock_guard<exlib::spinlock> lock(pending->lock);
            if (pending->finished.load()) {
                result = pending->error;
                if (result.ok())
                    retVal = pending->context;
                resolved = true;
                break;
            }
            if (pending->abandoned.load()) {
                result = sni_aborted_error();
                break;
            }
        }

        Isolate* isolate = holder();
        if (!isolate || !isolate->m_isolate || isolate->is_stopping()) {
            result = sni_aborted_error();
            break;
        }
        if (ssl && tls_socket_is_closing(ssl)) {
            result = sni_closed_error();
            break;
        }

        if (timeout > 0) {
            int64_t elapsed = std::chrono::duration_cast<std::chrono::milliseconds>(
                std::chrono::steady_clock::now() - start).count();
            if (elapsed >= timeout) {
                result = sni_timeout_error();
                break;
            }
            int64_t wait_ms = timeout - elapsed;
            if (wait_ms > 50)
                wait_ms = 50;
            waiter->wait((int32_t)wait_ms);
        } else
            waiter->wait(50);
    }

    bool abandon = false;
    {
        std::lock_guard<exlib::spinlock> lock(pending->lock);
        auto& waiters = pending->waiters;
        for (auto it = waiters.begin(); it != waiters.end(); ++it) {
            if (*it == waiter) {
                waiters.erase(it);
                break;
            }
        }
        if (!resolved && pending->finished.load()) {
            result = pending->error;
            if (result.ok())
                retVal = pending->context;
            resolved = true;
        } else if (!resolved && waiters.empty() && !pending->abandoned.load()) {
            pending->abandoned.store(true);
            abandon = true;
        }
    }

    if (resolved || abandon) {
        if (dedupe) {
            std::lock_guard<exlib::spinlock> lock(m_sniResolveLock);
            auto it = m_sniResolving.find(servername);
            if (it != m_sniResolving.end() && it->second == pending)
                m_sniResolving.erase(it);
        }
        erase_sni_pending(pending_id);
    }

    return result;
}

result_t SecureContext::lookup_sni(SSL* ssl, const exlib::string& servername, obj_ptr<SecureContext>& retVal)
{
    retVal = nullptr;
    obj_ptr<SecureContext> ctx;
    if (m_sniContexts.lookup(servername, ctx, false)) {
        retVal = ctx;
        return result_t();
    }

    if (!m_hasSniCallback)
        return result_t();

    uint64_t epoch = m_sniTableEpoch.load();
    result_t hr = resolve_sni(ssl, servername, ctx);
    if (hr.failed())
        return hr;

    retVal = ctx;
    if (ctx && m_sniCacheEnabled && m_sniTableEpoch.load() == epoch)
        m_sniContexts.set(servername, ctx);

    return result_t();
}

result_t SecureContext::get_requestCert(bool& retVal)
{
    retVal = !!(SSL_CTX_get_verify_mode(m_ctx) & SSL_VERIFY_PEER);
    return result_t();
}

result_t SecureContext::get_rejectUnverified(bool& retVal)
{
    retVal = SSL_CTX_get_verify_callback(m_ctx) == nullptr;
    return result_t();
}

result_t SecureContext::get_rejectUnauthorized(bool& retVal)
{
    retVal = !!(SSL_CTX_get_verify_mode(m_ctx) & SSL_VERIFY_FAIL_IF_NO_PEER_CERT);
    return result_t();
}

result_t SecureContext::set_sessionTimeout(TlsOptions* options)
{
    if (options && options->sessionTimeout.has_value()) {
        int32_t timeout = options->sessionTimeout.value();
        if (timeout < 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kRangeError).with_code("ERR_INVALID_ARG_VALUE").with_message("SecureContext: sessionTimeout must be non-negative.");

        // Returns the previous timeout, not an error code.
        SSL_CTX_set_timeout(m_ctx, timeout);
    }

    return result_t();
}

result_t SecureContext::get_sessionTimeout(int32_t& retVal)
{
    retVal = SSL_CTX_get_timeout(m_ctx);
    return result_t();
}

result_t SecureContext::setSNIContext(exlib::string servername, SecureContext_base* context)
{
    SecureContext* ctx = dynamic_cast<SecureContext*>(context);
    if (!ctx)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("SecureContext: SNI context must be a SecureContext.");

    m_sniContexts.set(servername, ctx);
    m_sniTableEpoch.fetch_add(1);
    return result_t();
}

result_t SecureContext::setSNIContext(exlib::string servername, TlsOptions* options)
{
    obj_ptr<SecureContext_base> ctx;
    result_t hr = tls_base::createSecureContext(options, true, ctx);
    if (hr.failed())
        return hr;

    return setSNIContext(servername, ctx);
}

result_t SecureContext::getSNIContext(exlib::string servername, bool auto_resolve,
    obj_ptr<SecureContext_base>& retVal, AsyncHandle ac)
{
    if (auto_resolve && ac.isSync())
        return result_t::nosync();

    obj_ptr<SecureContext> ctx;
    if (auto_resolve) {
        result_t hr = lookup_sni(nullptr, servername, ctx);
        if (hr.failed())
            return hr;
    } else if (!m_sniContexts.lookup(servername, ctx, false))
        return result_t::return_undefined();

    if (!ctx)
        return result_t::return_undefined();

    obj_ptr<SecureContext_base> base = ctx;
    retVal = base;

    return result_t();
}

result_t SecureContext::removeSNIContext(exlib::string servername)
{
    m_sniContexts.erase(servername);
    m_sniTableEpoch.fetch_add(1);
    return result_t();
}

result_t SecureContext::clearSNIContexts()
{
    m_sniContexts.clear();
    m_sniTableEpoch.fetch_add(1);
    return result_t();
}

int SecureContext::alpn_select_callback(SSL* ssl, const unsigned char** out, unsigned char* outlen,
    const unsigned char* in, unsigned int inlen, void* arg)
{
    SecureContext* ctx = static_cast<SecureContext*>(arg);
    const std::vector<unsigned char>& alpn = ctx->m_alpnProtos;

    if (alpn.empty())
        return SSL_TLSEXT_ERR_NOACK;

    if (SSL_select_next_proto(const_cast<unsigned char**>(out), outlen,
            alpn.data(), alpn.size(), in, inlen)
        != OPENSSL_NPN_NEGOTIATED)
        return SSL_TLSEXT_ERR_ALERT_FATAL;

    return SSL_TLSEXT_ERR_OK;
}

result_t SecureContext::set_ecdhCurve(TlsOptions* options)
{
    exlib::string value;
    if (options && options->ecdhCurve.has_value()) {
        value = options->ecdhCurve.value();
        if (value == "auto")
            value.clear();
    }

    if (!value.empty()) {
        if (m_sm2Enabled && value.find("curveSM2") == size_t(-1))
            value += ":curveSM2";
    } else if (m_sm2Enabled)
        value = "curveSM2";
    else {
        m_groups.clear();
        return result_t();
    }

    if (SSL_CTX_set1_groups_list(m_ctx, value.c_str()) != 1) {
        ERR_clear_error();
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_format("Invalid ecdhCurve: '%s'.", value.c_str());
    }

    m_groups = value;

    return result_t();
}

result_t SecureContext::set_alpnProtocols(TlsOptions* options, bool isServer)
{
    if (!options || !options->alpnProtocols.has_value())
        return result_t();

    auto& protocols = options->alpnProtocols.value();
    if (protocols.empty())
        return result_t();

    // Build wire-format ALPN protocol list: each protocol prefixed by its length byte
    m_alpnProtos.clear();
    size_t total = 0;
    for (auto& proto : protocols) {
        size_t proto_len = proto.length();
        if (proto_len == 0 || proto_len > 255)
            return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("SecureContext: ALPN protocol length must be 1-255.");
        if (total + 1 + proto_len > 65535)
            return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("SecureContext: ALPN protocol list is too long.");
        total += 1 + proto_len;

        m_alpnProtos.push_back(static_cast<unsigned char>(proto_len));
        m_alpnProtos.insert(m_alpnProtos.end(), proto.begin(), proto.end());
    }

    if (isServer) {
        SSL_CTX_set_alpn_select_cb(m_ctx, alpn_select_callback, this);
    } else {
        if (SSL_CTX_set_alpn_protos(m_ctx, m_alpnProtos.data(), m_alpnProtos.size()) != 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_TLS_ALPN").with_message("SecureContext: failed to set ALPN protocols.");
    }

    return result_t();
}

}
