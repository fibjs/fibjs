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
#include "X509Certificate.h"
#include "crypto_util.h"
#include "Fiber.h"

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
    dst->minVersion = src->minVersion;
    dst->maxVersion = src->maxVersion;
    dst->secureProtocol = src->secureProtocol;
    dst->ecdhCurve = src->ecdhCurve;
    dst->sessionTimeout = src->sessionTimeout;
    dst->alpnProtocols = src->alpnProtocols;
    dst->SNIResolver = src->SNIResolver;
    dst->SNICacheSize = src->SNICacheSize;
    dst->SNICacheTimeout = src->SNICacheTimeout;
    dst->SNICacheIdleTimeout = src->SNICacheIdleTimeout;
}

result_t tls_context_from_client_options(HttpClientOptions* options, obj_ptr<SecureContext_base>& retVal)
{
    obj_ptr<TlsOptions> tls_options = new TlsOptions();
    copy_tls_fields(options, tls_options);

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

    hr = set_sessionTimeout(options);
    if (hr.failed())
        return hr;

    hr = set_alpnProtocols(options, isServer);
    if (hr.failed())
        return hr;

    hr = set_ecdhCurve(options);
    if (hr.failed())
        return hr;

    if (isServer) {
        hr = set_sn_callback(options);
        if (hr.failed())
            return hr;
    } else
        m_sniContexts.resize(0);

    return result_t();
}

void SecureContext::init_ctx(const SSL_METHOD* method)
{
    m_ctx = SSL_CTX_new(method);

    SSL_CTX_set_options(m_ctx, SSL_OP_NO_SSLv2);
    SSL_CTX_set_options(m_ctx, SSL_OP_NO_SSLv3);
    SSL_CTX_set_options(m_ctx, SSL_OP_ALLOW_CLIENT_RENEGOTIATION);
    SSL_CTX_clear_mode(m_ctx, SSL_MODE_NO_AUTO_CHAIN);

    static std::atomic<uint32_t> s_sid_ctx = 1;
    uint32_t sid_ctx = s_sid_ctx++;

    SSL_CTX_set_session_id_context(m_ctx, (const unsigned char*)&sid_ctx, sizeof(sid_ctx));

    SSL_CTX_set_session_cache_mode(m_ctx,
        SSL_SESS_CACHE_CLIENT | SSL_SESS_CACHE_SERVER | SSL_SESS_CACHE_NO_INTERNAL | SSL_SESS_CACHE_NO_AUTO_CLEAR);

    // RFC 8998 suites are compiled in but not enabled by default.
    SSL_CTX_set_ciphersuites(m_ctx,
        TLS_DEFAULT_CIPHERSUITES ":TLS_SM4_GCM_SM3:TLS_SM4_CCM_SM3");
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
    SSL_CTX_set1_groups_list(m_ctx, "curveSM2");
}

result_t SecureContext::set_ca(TlsOptions* options, bool isServer)
{
    Isolate* isolate = holder();

    if (!options || !options->ca.has_value()) {
        if (!isServer)
            return set_ca(isolate->m_ctx.As<SecureContext>()->m_ca);

        return result_t();
    }

    obj_ptr<X509Certificate_base> ca;
    result_t hr = load_cert_chain(options->ca.value(), ca);
    if (hr.failed())
        return tls_invalid_cert("ca");

    return set_ca(ca);
}

result_t SecureContext::set_ca(X509Certificate_base* cas)
{
    X509_STORE* cert_store = SSL_CTX_get_cert_store(m_ctx);
    X509Certificate* now = (X509Certificate*)cas;
    while (now) {
        X509_STORE_add_cert(cert_store, now->cert());
        SSL_CTX_add_client_CA(m_ctx, now->cert());

        if (is_sm2_cert(now->cert()))
            enable_sm2();

        now = now->next();
    }

    m_ca = cas;

    return result_t();
}

result_t SecureContext::SetRootCerts()
{
    init_ctx(TLS_client_method());

    obj_ptr<X509Certificate> root = new X509Certificate();

    root->LoadRootCerts();
    set_ca(root);

    SSL_CTX_set_verify(m_ctx, SSL_VERIFY_PEER | SSL_VERIFY_CLIENT_ONCE | SSL_VERIFY_FAIL_IF_NO_PEER_CERT, nullptr);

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

        SSL_CTX_use_PrivateKey(m_ctx, key.As<KeyObject>()->pkey());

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

    SSL_CTX_use_certificate(m_ctx, now->cert());
    if (is_sm2_cert(now->cert()))
        enable_sm2();
    now = now->next();

    while (now) {
        SSL_CTX_add1_chain_cert(m_ctx, now->cert());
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
        if (minVersion != 0 || maxVersion != 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_TLS_INVALID_PROTOCOL").with_message("SecureContext: secureProtocol \" + secureProtocol + \" does not support minVersion or maxVersion.");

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

    init_ctx(method);

    if (minVersion)
        SSL_CTX_set_min_proto_version(m_ctx, minVersion);
    if (maxVersion)
        SSL_CTX_set_max_proto_version(m_ctx, maxVersion);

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

result_t SecureContext::set_verify(TlsOptions* options, bool isServer)
{
    int32_t verify_mode;
    bool requestCert = true;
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

    if (!requestCert)
        verify_mode = SSL_VERIFY_NONE;
    else {
        verify_mode = SSL_VERIFY_PEER | SSL_VERIFY_CLIENT_ONCE;
        if (rejectUnauthorized)
            verify_mode |= SSL_VERIFY_FAIL_IF_NO_PEER_CERT;
    }

    if (rejectUnverified)
        SSL_CTX_set_verify(m_ctx, verify_mode, nullptr);
    else
        SSL_CTX_set_verify(m_ctx, verify_mode, [](int ok, X509_STORE_CTX* ctx) -> int {
            return 1;
        });

    return result_t();
}

int SecureContext::sn_callback(SSL* ssl, int* ad)
{
    const char* servername = SSL_get_servername(ssl, TLSEXT_NAMETYPE_host_name);
    if (servername) {
        obj_ptr<SecureContext> ctx;

        if (!m_sniContexts.lookup(servername, ctx))
            return SSL_TLSEXT_ERR_NOACK;

        SSL_set_SSL_CTX(ssl, ctx->m_ctx);
        return SSL_TLSEXT_ERR_OK;
    }

    return SSL_TLSEXT_ERR_NOACK;
}

int SecureContext::s_sn_callback(SSL* ssl, int* ad, void* arg)
{
    return ((SecureContext*)arg)->sn_callback(ssl, ad);
}

result_t SecureContext::set_sn_callback(TlsOptions* options)
{
    Isolate* isolate = holder();

    if (options && options->SNICacheSize.has_value())
        m_sniContexts.resize(options->SNICacheSize.value());

    int64_t SNICacheIdleTimeout = 300;
    int64_t SNICacheTimeout = 300;
    if (options) {
        if (options->SNICacheIdleTimeout.has_value())
            SNICacheIdleTimeout = options->SNICacheIdleTimeout.value();
        if (options->SNICacheTimeout.has_value())
            SNICacheTimeout = options->SNICacheTimeout.value();
    }

    m_sniContexts.set_timeout(SNICacheIdleTimeout, SNICacheTimeout);

    if (options && options->SNIResolver.has_value()) {
        m_sn_callback.Reset(isolate->m_isolate, options->SNIResolver.value());
        m_sniContexts.set_resolver([this](exlib::string key, obj_ptr<SecureContext>& ctx) -> bool {
            struct Param {
                SecureContext* self;
                exlib::string key;
                obj_ptr<SecureContext_base> retVal;
                exlib::Event ready;
            } param = { this, key };

            holder()->sync([&param]() {
                JSFiber::EnterJsScope s;
                Isolate* isolate = param.self->holder();
                v8::Local<v8::Context> context = isolate->context();
                v8::Local<v8::Function> js_sn_resolver = param.self->m_sn_callback.Get(isolate->m_isolate);
                v8::Local<v8::Value> argv[] = { isolate->NewString(param.key) };

                v8::Local<v8::Value> retVal = js_sn_resolver->Call(context, param.self->wrap(), 1, argv).FromMaybe(v8::Local<v8::Value>());
                param.retVal = SecureContext_base::getInstance(retVal);

                param.ready.set();

            });

            param.ready.wait();

            if (!param.retVal)
                return false;

            ctx = param.retVal.As<SecureContext>();
            return true;
        });
    }

    SSL_CTX_set_tlsext_servername_arg(m_ctx, this);
    SSL_CTX_set_tlsext_servername_callback(m_ctx, s_sn_callback);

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
    if (options && options->sessionTimeout.has_value())
        if (SSL_CTX_set_timeout(m_ctx, options->sessionTimeout.value()) <= 0)
            return openssl_error();

    return result_t();
}

result_t SecureContext::get_sessionTimeout(int32_t& retVal)
{
    retVal = SSL_CTX_get_timeout(m_ctx);
    return result_t();
}

result_t SecureContext::setSNIContext(exlib::string servername, SecureContext_base* context)
{
    m_sniContexts.set(servername, (SecureContext*)context);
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
    if (!m_sniContexts.lookup(servername, ctx, auto_resolve))
        return result_t::return_undefined();

    obj_ptr<SecureContext_base> base = ctx;
    retVal = base;

    return result_t();
}

result_t SecureContext::removeSNIContext(exlib::string servername)
{
    m_sniContexts.erase(servername);
    return result_t();
}

result_t SecureContext::clearSNIContexts()
{
    m_sniContexts.clear();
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
        return SSL_TLSEXT_ERR_NOACK;

    return SSL_TLSEXT_ERR_OK;
}

result_t SecureContext::set_ecdhCurve(TlsOptions* options)
{
    if (!options || !options->ecdhCurve.has_value())
        return result_t();

    const exlib::string& value = options->ecdhCurve.value();
    if (value.empty() || value == "auto")
        return result_t();

    if (SSL_CTX_set1_groups_list(m_ctx, value.c_str()) != 1) {
        ERR_clear_error();
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_format("Invalid ecdhCurve: '%s'.", value.c_str());
    }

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
    for (auto& proto : protocols) {
        size_t proto_len = proto.length();
        if (proto_len == 0 || proto_len > 255)
            return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("SecureContext: ALPN protocol length must be 1-255.");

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
