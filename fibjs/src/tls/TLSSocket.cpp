/*
 * TLSSocket.cpp
 *
 *  Created on: Mar 4, 2024
 *      Author: lion
 */

#include "ifs/io.h"
#include "ifs/tls.h"
#include "ifs/Socket.h"
#include "ifs/console.h"
#include "TLSSocket.h"
#include "SecureContext.h"
#include "X509Certificate.h"
#include "Buffer.h"
#include "EventInfo.h"
#include "options.h"
#include <openssl/x509v3.h>

namespace fibjs {

static int tls_socket_ex_index()
{
    static int idx = SSL_get_ex_new_index(0, nullptr, nullptr, nullptr, nullptr);
    return idx;
}

bool tls_socket_is_closing(SSL* ssl)
{
    if (!ssl)
        return false;
    TLSSocket* sock = static_cast<TLSSocket*>(SSL_get_ex_data(ssl, tls_socket_ex_index()));
    return sock && sock->tls_state() != tls_state_connecting;
}

SecureContext* TLSSocket::session_context()
{
    return dynamic_cast<SecureContext*>(m_ctx.get());
}

int tls_socket_session_new_cb(SSL* ssl, SSL_SESSION* session)
{
    if (SSL_is_server(ssl))
        return 0;

    TLSSocket* sock = static_cast<TLSSocket*>(SSL_get_ex_data(ssl, tls_socket_ex_index()));
    if (!sock || sock->session_key().empty())
        return 0;

    SecureContext* ctx = sock->session_context();
    if (ctx)
        ctx->put_client_session(sock->session_key(), session);

    return 0;
}

static const BIO_METHOD* s_method = []() {
    BIO_METHOD* method = BIO_meth_new(BIO_TYPE_MEM, "fibjs stream bio");
    BIO_meth_set_write(method, [](BIO* bio, const char* data, int len) {
        return TLSSocket::FromBIO(bio)->Write(data, len);
    });
    BIO_meth_set_read(method, [](BIO* bio, char* out, int len) {
        return TLSSocket::FromBIO(bio)->Read(out, len);
    });
    BIO_meth_set_ctrl(method, [](BIO* bio, int cmd, long num, void* ptr) {
        switch (cmd) {
        case BIO_CTRL_FLUSH:
            return (long)1;
        case BIO_CTRL_EOF:
            return (long)TLSSocket::FromBIO(bio)->m_eof.value();
        case BIO_CTRL_PENDING: {
            TLSSocket* sock = TLSSocket::FromBIO(bio);
            if (!sock->m_in)
                return (long)0;
            size_t n = Buffer::Cast(sock->m_in)->length();
            size_t pending = sock->m_inpos < n ? n - sock->m_inpos : 0;
            return pending > (size_t)LONG_MAX ? LONG_MAX : (long)pending;
        }
        case BIO_CTRL_WPENDING: {
            TLSSocket* sock = TLSSocket::FromBIO(bio);
            return (long)sock->m_outBuf.size();
        }
        case BIO_CTRL_PUSH:
        case BIO_CTRL_POP:
            return (long)0;
        }

        return (long)0;
    });
    BIO_meth_set_create(method, [](BIO* bio) {
        BIO_set_init(bio, 1);
        return 1;
    });
    BIO_meth_set_destroy(method, [](BIO* bio) {
        if (bio == nullptr)
            return 0;

        if (BIO_get_shutdown(bio)) {
            if (BIO_get_init(bio) && BIO_get_data(bio) != nullptr)
                BIO_set_data(bio, nullptr);
        }

        return 1;
    });

    return method;
}();

static result_t tls_unexpected_eof_error(const exlib::string& server_name = exlib::string())
{
    result_t::builder b = result_t::make(CALL_E_INVALID_DATA)
                              .with_type_name(errtype::kError)
                              .with_code("ERR_SSL_UNEXPECTED_EOF")
                              .with_message("unexpected eof while reading");
    if (!server_name.empty())
        b = std::move(b).arg("servername", server_name);
    return result_t(std::move(b));
}

static result_t tls_socket_closed_error(const exlib::string& server_name = exlib::string())
{
    result_t::builder b = result_t::make(CALL_E_INVALID_CALL)
        .with_type_name(errtype::kError)
        .with_code("ERR_INVALID_STATE")
        .with_message("socket closed.");
    if (!server_name.empty())
        b = std::move(b).arg("servername", server_name);
    return result_t(std::move(b));
}

static result_t tls_write_after_end_error()
{
    return result_t::make(CALL_E_INVALID_CALL)
        .with_type_name(errtype::kError)
        .with_code("ERR_STREAM_WRITE_AFTER_END")
        .with_message("write after end.");
}

// close() transitions the socket to tls_state_closing before it aborts the
// transport and waits for m_write_lock. A state machine that holds the write
// lock can run SSL_read/SSL_write/SSL_shutdown for a while before it issues
// the next transport operation, so the single abort() from close() may happen
// before that operation exists and would be lost (the new transport operation
// captures the already-incremented abort version). State machines therefore
// check the closing state before every transport I/O and abort once more if
// the socket started closing while the operation was being registered.
static result_t tls_abort_if_closing(TLSSocket* sock, Stream_base* stream, result_t hr)
{
    if (hr.is_pending() && !sock->is_connected_state()) {
        obj_ptr<Socket_base> transport = Socket_base::getInstance(stream);
        if (transport)
            transport->abort();
    }
    return hr;
}

template <typename Op>
static result_t tls_transport_io(TLSSocket* sock, Stream_base* stream, Op&& op)
{
    if (!sock->is_connected_state())
        return tls_socket_closed_error();

    result_t hr = op();
    return tls_abort_if_closing(sock, stream, hr);
}

template <typename Owner>
static void unlock_write_locked(TLSSocket* sock, exlib::Locker& lock, bool& locked,
    Owner* owner, obj_ptr<Buffer_base>& out)
{
    if (!locked)
        return;

    std::vector<obj_ptr<Buffer_base>> retired;
    if (out) {
        sock->retire_locked(out);
        out.Release();
    }
    sock->take_retired_locked(retired);
    lock.unlock(owner);
    locked = false;
}

result_t TLSSocket_base::_new(obj_ptr<TLSSocket_base>& retVal, v8::Local<v8::Object> This)
{
    Isolate* isolate = Isolate::current(This);

    obj_ptr<TLSSocket> sock = new TLSSocket();
    sock->wrap(This);
    result_t hr = sock->init(isolate->m_ctx);
    if (hr.failed())
        return hr;

    retVal = sock;

    return result_t();
}

result_t TLSSocket_base::_new(SecureContext_base* context, obj_ptr<TLSSocket_base>& retVal, v8::Local<v8::Object> This)
{
    obj_ptr<TLSSocket> sock = new TLSSocket();
    sock->wrap(This);
    result_t hr = sock->init(context);
    if (hr.failed())
        return hr;

    retVal = sock;

    return result_t();
}

result_t TLSSocket_base::_new(TlsOptions* options, bool isServer, obj_ptr<TLSSocket_base>& retVal, v8::Local<v8::Object> This)
{
    obj_ptr<SecureContext_base> context;
    result_t hr = tls_base::createSecureContext(options, isServer, context);
    if (hr.failed())
        return hr;

    return _new(context, retVal, This);
}

result_t TLSSocket::init(SecureContext_base* context)
{
    if (!context)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("TLSSocket: a SecureContext is required.");

    SecureContext* ctx = dynamic_cast<SecureContext*>(context);
    if (!ctx || ctx->ctx() == nullptr)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_TLS_INVALID_CONTEXT").with_message("TLSSocket: invalid SecureContext.");

    m_ctx = context;
    m_tls = SSL_new(ctx->ctx());
    if (!m_tls)
        return openssl_error();

    SSL_set_ex_data(m_tls, tls_socket_ex_index(), this);

    return result_t();
}

obj_ptr<Stream_base> TLSSocket::stream_snapshot() const
{
    std::lock_guard<exlib::spinlock> lock(m_stream_lock);
    return m_stream;
}

void TLSSocket::set_stream(Stream_base* stream)
{
    obj_ptr<Stream_base> old;
    {
        std::lock_guard<exlib::spinlock> lock(m_stream_lock);
        old = m_stream;
        m_stream = stream;
    }
}

void TLSSocket::clear_stream()
{
    obj_ptr<Stream_base> old;
    {
        std::lock_guard<exlib::spinlock> lock(m_stream_lock);
        old = m_stream;
        m_stream.Release();
    }
}

result_t TLSSocket::prepare_connect(AsyncHandle& ac)
{
    if (ac.isSync()) {
        if (!cas_tls_state(tls_state_init, tls_state_connecting))
            return is_not_connected();
        m_connectSyncToken = 1;
        return result_t();
    }

    if (tls_state() == tls_state_connecting
        && m_connectSyncToken.CompareAndSwap(1, 0) == 1)
        return result_t();

    if (cas_tls_state(tls_state_init, tls_state_connecting))
        return result_t();

    return is_not_connected();
}

result_t TLSSocket::begin_close(int32_t& prev)
{
    prev = -1;
    for (;;) {
        int32_t st = tls_state();
        if (st == tls_state_closing || st == tls_state_closed || st == tls_state_failed)
            return result_t();

        if (m_state.CompareAndSwap(st, tls_state_closing) == st) {
            m_closed = 1;
            m_connectSyncToken = 0;
            prev = st;
            return result_t();
        }
    }
}

void TLSSocket::retire_in_locked()
{
    if (m_in) {
        m_retired.push_back(m_in);
        m_in.Release();
    }
}

void TLSSocket::retire_out_locked()
{
    if (m_outBuf.empty())
        return;
    if (m_outBuf.capacity() > 65536)
        std::vector<unsigned char>().swap(m_outBuf);
    else
        m_outBuf.clear();
}

void TLSSocket::retire_locked(const obj_ptr<Buffer_base>& buf)
{
    if (buf)
        m_retired.push_back(buf);
}

obj_ptr<Buffer_base> TLSSocket::take_out_locked()
{
    if (m_outBuf.empty())
        return nullptr;

    obj_ptr<Buffer> out = new Buffer(m_outBuf.data(), m_outBuf.size());
    if (m_outBuf.capacity() > 65536)
        std::vector<unsigned char>().swap(m_outBuf);
    else
        m_outBuf.clear();
    return out;
}

void TLSSocket::take_retired_locked(std::vector<obj_ptr<Buffer_base>>& out)
{
    for (size_t i = 0; i < m_retired.size(); i++)
        out.push_back(m_retired[i]);
    m_retired.clear();
}

void TLSSocket::publish_input_locked(obj_ptr<Buffer_base>& input)
{
    if (!input)
        return;

    Buffer* b = Buffer::Cast(input);
    size_t new_len = b->length();
    if (new_len > 0) {
        if (m_in) {
            Buffer* old = Buffer::Cast(m_in);
            size_t old_len = old->length();
            if (m_inpos < old_len) {
                size_t remain = old_len - m_inpos;
                if (new_len <= SIZE_MAX - remain) {
                    obj_ptr<Buffer> merged = new Buffer(nullptr, remain + new_len);
                    memcpy(merged->data(), old->data() + m_inpos, remain);
                    memcpy(merged->data() + remain, b->data(), new_len);
                    retire_in_locked();
                    m_in = merged;
                } else {
                    retire_in_locked();
                    m_in = input;
                }
            } else {
                retire_in_locked();
                m_in = input;
            }
        } else
            m_in = input;
        m_inpos = 0;
    }

    // Keep the transport buffer alive until the lock owner releases it
    // outside m_write_lock.
    retire_locked(input);
}

// Node.js exposes the X509_V_ERR_* enumeration name (without the prefix) as
// the error code for certificate verification failures.
static const char* tls_verify_code(long vr)
{
    switch (vr) {
    case X509_V_ERR_UNSPECIFIED: return "UNSPECIFIED";
    case X509_V_ERR_UNABLE_TO_GET_ISSUER_CERT: return "UNABLE_TO_GET_ISSUER_CERT";
    case X509_V_ERR_UNABLE_TO_GET_CRL: return "UNABLE_TO_GET_CRL";
    case X509_V_ERR_UNABLE_TO_DECRYPT_CERT_SIGNATURE: return "UNABLE_TO_DECRYPT_CERT_SIGNATURE";
    case X509_V_ERR_UNABLE_TO_DECRYPT_CRL_SIGNATURE: return "UNABLE_TO_DECRYPT_CRL_SIGNATURE";
    case X509_V_ERR_UNABLE_TO_DECODE_ISSUER_PUBLIC_KEY: return "UNABLE_TO_DECODE_ISSUER_PUBLIC_KEY";
    case X509_V_ERR_CERT_SIGNATURE_FAILURE: return "CERT_SIGNATURE_FAILURE";
    case X509_V_ERR_CRL_SIGNATURE_FAILURE: return "CRL_SIGNATURE_FAILURE";
    case X509_V_ERR_CERT_NOT_YET_VALID: return "CERT_NOT_YET_VALID";
    case X509_V_ERR_CERT_HAS_EXPIRED: return "CERT_HAS_EXPIRED";
    case X509_V_ERR_CRL_NOT_YET_VALID: return "CRL_NOT_YET_VALID";
    case X509_V_ERR_CRL_HAS_EXPIRED: return "CRL_HAS_EXPIRED";
    case X509_V_ERR_ERROR_IN_CERT_NOT_BEFORE_FIELD: return "ERROR_IN_CERT_NOT_BEFORE_FIELD";
    case X509_V_ERR_ERROR_IN_CERT_NOT_AFTER_FIELD: return "ERROR_IN_CERT_NOT_AFTER_FIELD";
    case X509_V_ERR_ERROR_IN_CRL_LAST_UPDATE_FIELD: return "ERROR_IN_CRL_LAST_UPDATE_FIELD";
    case X509_V_ERR_ERROR_IN_CRL_NEXT_UPDATE_FIELD: return "ERROR_IN_CRL_NEXT_UPDATE_FIELD";
    case X509_V_ERR_OUT_OF_MEM: return "OUT_OF_MEM";
    case X509_V_ERR_DEPTH_ZERO_SELF_SIGNED_CERT: return "DEPTH_ZERO_SELF_SIGNED_CERT";
    case X509_V_ERR_SELF_SIGNED_CERT_IN_CHAIN: return "SELF_SIGNED_CERT_IN_CHAIN";
    case X509_V_ERR_UNABLE_TO_GET_ISSUER_CERT_LOCALLY: return "UNABLE_TO_GET_ISSUER_CERT_LOCALLY";
    case X509_V_ERR_UNABLE_TO_VERIFY_LEAF_SIGNATURE: return "UNABLE_TO_VERIFY_LEAF_SIGNATURE";
    case X509_V_ERR_CERT_CHAIN_TOO_LONG: return "CERT_CHAIN_TOO_LONG";
    case X509_V_ERR_CERT_REVOKED: return "CERT_REVOKED";
    case X509_V_ERR_INVALID_CA: return "INVALID_CA";
    case X509_V_ERR_PATH_LENGTH_EXCEEDED: return "PATH_LENGTH_EXCEEDED";
    case X509_V_ERR_INVALID_PURPOSE: return "INVALID_PURPOSE";
    case X509_V_ERR_CERT_UNTRUSTED: return "CERT_UNTRUSTED";
    case X509_V_ERR_CERT_REJECTED: return "CERT_REJECTED";
    case X509_V_ERR_SUBJECT_ISSUER_MISMATCH: return "SUBJECT_ISSUER_MISMATCH";
    case X509_V_ERR_AKID_SKID_MISMATCH: return "AKID_SKID_MISMATCH";
    case X509_V_ERR_AKID_ISSUER_SERIAL_MISMATCH: return "AKID_ISSUER_SERIAL_MISMATCH";
    case X509_V_ERR_KEYUSAGE_NO_CERTSIGN: return "KEYUSAGE_NO_CERTSIGN";
#ifdef X509_V_ERR_HOSTNAME_MISMATCH
    case X509_V_ERR_HOSTNAME_MISMATCH: return "HOSTNAME_MISMATCH";
#endif
#ifdef X509_V_ERR_IP_ADDRESS_MISMATCH
    case X509_V_ERR_IP_ADDRESS_MISMATCH: return "IP_ADDRESS_MISMATCH";
#endif
    }
    return nullptr;
}

static result_t tls_handshake_error(SSL* ssl, const exlib::string& server_name)
{
    long vr = SSL_get_verify_result(ssl);
    unsigned long last_error = ERR_peek_last_error();
    bool cert_verify_failed = vr != X509_V_OK && ERR_GET_REASON(last_error) == SSL_R_CERTIFICATE_VERIFY_FAILED;

    if (cert_verify_failed) {
        const char* code = tls_verify_code(vr);
        exlib::string reason = X509_verify_cert_error_string(vr);
        exlib::string final_code;

        if (code)
            final_code = code;
        else {
            // Unknown verification result: fall back to the upper-snake form.
            final_code = reason;
            for (size_t i = 0; i < final_code.length(); i++) {
                char ch = final_code[i];
                if (ch == ' ')
                    final_code[i] = '_';
                else if (ch >= 'a' && ch <= 'z')
                    final_code[i] = (char)(ch - 'a' + 'A');
            }
        }

        // The SNI / verification host is this layer's own context: the failing
        // layer builds it into the value (there is no merge above).
        result_t::builder b = result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code(final_code).with_message(reason);

        if (!server_name.empty())
            b = std::move(b).arg("servername", server_name);

        ERR_clear_error();
        return result_t(std::move(b));
    }

    return openssl_error("servername", server_name);
}

static result_t tls_handshake_failure(SSL* ssl, const exlib::string& server_name)
{
    result_t sni_error = tls_take_sni_error(ssl);
    if (sni_error.failed())
        return sni_error;
    return tls_handshake_error(ssl, server_name);
}

class AsyncTLSFailCleanup : public AsyncState {
public:
    AsyncTLSFailCleanup(TLSSocket* sock, Stream_base* stream, result_t err, Isolate* isolate)
        : AsyncState(NULL)
        , m_sock(sock)
        , m_stream(stream)
        , m_err(err)
        , m_isolate(isolate)
    {
        if (m_isolate)
            m_isolate->Ref();
        init(close);
    }

    ~AsyncTLSFailCleanup()
    {
        if (m_isolate)
            m_isolate->Unref();
    }

    ON_STATE(AsyncTLSFailCleanup, close)
    {
        if (m_stream)
            return m_stream->close(next(finish));
        return next(finish);
    }

    ON_STATE(AsyncTLSFailCleanup, finish)
    {
        m_sock->clear_stream();
        if (m_isolate)
            m_sock->postStreamError(static_cast<Stream_base*>(m_sock.get()), m_err);
        m_sock->on_connected(m_err);
        return next();
    }

private:
    obj_ptr<TLSSocket> m_sock;
    obj_ptr<Stream_base> m_stream;
    result_t m_err;
    Isolate* m_isolate;
};

class AsyncHandshake : public AsyncState {
public:
    AsyncHandshake(TLSSocket* sock, Stream_base* socket, bool is_server, exlib::string server_name, AsyncHandle ac)
        : AsyncState(ac)
        , m_sock(sock)
        , m_isolate(nullptr)
    {
        init(socket, is_server, server_name);
    }

    AsyncHandshake(TLSSocket* sock, Stream_base* socket, bool is_server, exlib::string server_name, Isolate* isolate)
        : AsyncState(nullptr)
        , m_sock(sock)
        , m_isolate(isolate)
    {
        m_isolate->Ref();
        init(socket, is_server, server_name);
    }

    void init(Stream_base* socket, bool is_server, exlib::string server_name)
    {
        m_server_name = server_name;
        m_isServer = is_server;
        m_sock->set_stream(socket);
        AsyncState::init(try_lock);
    }

    ~AsyncHandshake()
    {
        std::vector<obj_ptr<Buffer_base>> retired;
        if (m_locked) {
            for (size_t i = 0; i < m_retired.size(); i++)
                retired.push_back(m_retired[i]);
            m_retired.clear();
            if (m_out) {
                retired.push_back(m_out);
                m_out.Release();
            }
            m_sock->take_retired_locked(retired);
            m_sock->m_write_lock.unlock(this);
            m_locked = false;
        }
        m_retired.clear();
        if (m_out)
            m_out.Release();
        if (m_input)
            m_input.Release();
        if (m_isolate)
            m_isolate->Unref();
    }

    result_t cancel_error() const
    {
        return tls_socket_closed_error(m_server_name);
    }

    result_t lock(exlib::Locker& l, AsyncEvent* pThis)
    {
        return l.lock(pThis) ? result_t() : result_t::pending();
    }

public:
    ON_STATE(AsyncHandshake, try_lock)
    {
        if (m_sock->tls_state() != tls_state_connecting)
            return cancel_error();
        return lock(m_sock->m_write_lock, next(setup_locked));
    }

    ON_STATE(AsyncHandshake, setup_locked)
    {
        m_locked = true;
        if (m_sock->tls_state() != tls_state_connecting)
            return cancel_error();

        if (!m_sock->m_tls)
            return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_TLS_INVALID_STATE").with_message("TLS object is not initialized.");

        obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
        if (!stream)
            return cancel_error();

        // A timeout set before the handshake (socket.timeout = n) is kept by
        // TLSSocket and copied to the transport when it attaches. On the
        // server side the context's handshakeTimeout is applied only for the
        // handshake and the transport's data timeout (normally TLSServer.timeout)
        // is restored after success; a timeout explicitly set on this
        // TLSSocket takes precedence as the final data timeout.
        int32_t timeout = 0;
        if (m_isServer) {
            SecureContext* ctx = dynamic_cast<SecureContext*>(m_sock->m_ctx.get());
            if (ctx)
                timeout = ctx->handshakeTimeout();
        } else
            timeout = (int32_t)m_sock->m_timeout;

        obj_ptr<Socket_base> transport = Socket_base::getInstance(stream.get());
        if (transport) {
            if (m_isServer) {
                int32_t prev = 0;
                transport->get_timeout(prev);
                m_prevTimeout = prev;
                m_restoreTimeout = true;
            }
            // Apply even when timeout is 0: on the client it clears a timeout
            // inherited from a wrapped raw stream, on the server it makes
            // handshakeTimeout=0 independent from the transport data timeout.
            obj_ptr<Socket_base> tmp;
            transport->setTimeout(timeout, tmp);

            int32_t noDelay = (int32_t)m_sock->m_noDelay;
            if (noDelay >= 0) {
                obj_ptr<Socket_base> tmp;
                transport->setNoDelay(noDelay != 0, tmp);
            }

            int32_t keepAlive = (int32_t)m_sock->m_keepAlive;
            if (keepAlive >= 0) {
                obj_ptr<Socket_base> tmp;
                transport->setKeepAlive(keepAlive != 0, (int32_t)m_sock->m_keepAliveInitialDelay, tmp);
            }
        }

        m_sock->m_bio_in = BIO_new(s_method);
        if (!m_sock->m_bio_in)
            return openssl_error();
        BIO_set_data(m_sock->m_bio_in, m_sock);

        m_sock->m_bio_out = BIO_new(s_method);
        if (!m_sock->m_bio_out) {
            BIO_free(m_sock->m_bio_in);
            m_sock->m_bio_in = nullptr;
            return openssl_error();
        }
        BIO_set_data(m_sock->m_bio_out, m_sock);

        SSL_set_bio(m_sock->m_tls, m_sock->m_bio_in, m_sock->m_bio_out);

        if (m_isServer)
            SSL_set_accept_state(m_sock->m_tls);
        else {
            SSL_set_connect_state(m_sock->m_tls);
            if (!m_server_name.empty()) {
                ASN1_OCTET_STRING* ip = a2i_IPADDRESS(m_server_name.c_str());
                bool is_ip = ip != nullptr;
                ASN1_OCTET_STRING_free(ip);

                bool ok;
                if (is_ip) {
                    // RFC 6066: IP literals are not sent as SNI; verify the
                    // certificate against the IP SAN only.
                    ok = SSL_set1_ipaddr(m_sock->m_tls, m_server_name.c_str()) == 1;
                } else {
                    // OpenSSL 4.1 no longer checks the subject CN unless the
                    // caller opts in. Certificates issued without a
                    // subjectAltName extension were accepted up to 3.x, so
                    // keep that behaviour.
                    X509_VERIFY_PARAM_set_hostflags(SSL_get0_param(m_sock->m_tls),
                        X509_CHECK_FLAG_ALWAYS_CHECK_SUBJECT);
                    ok = SSL_set1_dnsname(m_sock->m_tls, m_server_name.c_str()) == 1
                        && SSL_set_tlsext_host_name(m_sock->m_tls, m_server_name.c_str()) == 1;
                }

                if (!ok) {
                    ERR_clear_error();
                    return result_t::make(CALL_E_INVALID_DATA)
                        .with_type_name(errtype::kTypeError)
                        .with_code("ERR_TLS_INVALID_HOST")
                        .with_message("Invalid TLS hostname: " + m_server_name);
                }
            }

            // Restore a cached session only for the same context, target,
            // SNI name and verification policy; a resumed session is accepted
            // by the peer without re-sending its certificate, so changing the
            // trust policy or hostname must never reuse the old session.
            SecureContext* ctx = m_sock->session_context();
            if (ctx) {
                m_sock->m_sessionKey = ctx->make_client_session_key(
                    m_sock->m_sessionHost, m_sock->m_sessionPort, m_server_name, m_sock->m_sessionExtra);
                SSL_SESSION* cached = nullptr;
                if (ctx->get_client_session(m_sock->m_sessionKey, &cached)) {
                    if (SSL_set_session(m_sock->m_tls, cached) != 1)
                        ERR_clear_error();
                    SSL_SESSION_free(cached);
                }
            }
        }

        return next(handshake);
    }

    ON_STATE(AsyncHandshake, handshake)
    {
        if (m_sock->tls_state() != tls_state_connecting)
            return cancel_error();

        m_sock->retire_out_locked();
        ERR_clear_error();
        int32_t ret = SSL_do_handshake(m_sock->m_tls);
        m_state = SSL_get_error(m_sock->m_tls, ret);
        if (m_sock->tls_state() != tls_state_connecting)
            return cancel_error();
        if (m_state == SSL_ERROR_SSL || m_state == SSL_ERROR_SYSCALL) {
            result_t err = m_state == SSL_ERROR_SSL
                ? tls_handshake_failure(m_sock->m_tls, m_server_name)
                : openssl_error("servername", m_server_name);
            m_pendingError = err;

            obj_ptr<Buffer_base> out = m_sock->take_out_locked();
            if (out) {
                if (m_out)
                    m_sock->retire_locked(m_out);
                m_out = out;
                obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
                if (stream)
                    return stream->writeBuffer(m_out, next(fail_flush));
            }

            return err;
        }

        obj_ptr<Buffer_base> out = m_sock->take_out_locked();
        if (out) {
            if (m_out)
                m_sock->retire_locked(m_out);
            m_out = out;
            obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
            if (stream)
                return stream->writeBuffer(m_out, next(read));
        }

        return next(read);
    }

    ON_STATE(AsyncHandshake, fail_flush)
    {
        return m_pendingError;
    }

    ON_STATE(AsyncHandshake, read)
    {
        if (m_sock->tls_state() != tls_state_connecting)
            return cancel_error();

        if (m_out) {
            m_sock->retire_locked(m_out);
            m_out.Release();
        }

        switch (m_state) {
        case SSL_ERROR_NONE:
            // Capture the negotiated metadata while the SSL* is still held by
            // this handshake owner; JS getters read only the snapshot.
            m_sock->capture_metadata_locked();
            if (!m_sock->cas_tls_state(tls_state_connecting, tls_state_connected))
                return cancel_error();
            if (m_restoreTimeout) {
                int32_t finalTimeout = m_sock->m_timeoutSet.value() != 0
                    ? (int32_t)m_sock->m_timeout
                    : m_prevTimeout;
                obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
                obj_ptr<Socket_base> transport = Socket_base::getInstance(stream.get());
                if (transport) {
                    obj_ptr<Socket_base> tmp;
                    transport->setTimeout(finalTimeout, tmp);
                }
                m_sock->m_timeout = finalTimeout;
                m_restoreTimeout = false;
            }
            // 'connect' is delivered by on_connected() itself: it is queued
            // before the reader starts, so it can never arrive after
            // 'data'/'end'/'close'.
            m_sock->on_connected();
            // Release the lock before completing, since m_ac->post() runs
            // synchronously before ~AsyncHandshake.
            m_sock->take_retired_locked(m_retired);
            if (m_locked) {
                m_sock->m_write_lock.unlock(this);
                m_locked = false;
            }
            m_retired.clear();
            if (m_input)
                m_input.Release();
            return next();
        case SSL_ERROR_WANT_READ: {
            obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
            if (stream)
                return stream->readBuffer(-1, m_input, next(read_ok));
            break;
        }
        case SSL_ERROR_WANT_WRITE:
            return next(handshake);
        case SSL_ERROR_SSL:
            return tls_handshake_failure(m_sock->m_tls, m_server_name);
        }

        // The handshake's own failure: the layer builds the servername into the
        // value (there is no merge above).
        result_t::builder b = result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_TLS_HANDSHAKE").with_message("handshake failed");

        if (!m_server_name.empty())
            b = std::move(b).arg("servername", m_server_name);

        return result_t(std::move(b));
    }

    virtual result_t error(result_t v) override
    {
        if (m_pendingError.failed())
            v = m_pendingError;

        // A transport failure crosses into the handshake as its code; the
        // handshake's own failures carry the servername from their
        // construction. Here only the transport-born value is rebuilt with the
        // SNI / verification host -- the key context of a failed handshake (it
        // crosses into the emit fiber, which may run on another thread, and the
        // sync/callback path reads it too).
        if (v.is_system_error() && !m_server_name.empty())
            v = result_t::from_system(std::move(v)).arg("servername", m_server_name);

        int32_t st = m_sock->tls_state();
        if (st == tls_state_closing || st == tls_state_closed || st == tls_state_failed)
            return v;

        if (m_sock->cas_tls_state(tls_state_connecting, tls_state_failed)) {
            obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
            (new AsyncTLSFailCleanup(m_sock, stream, v, m_isolate))->post(result_t());
        }

        return v;
    }

    ON_STATE(AsyncHandshake, read_ok)
    {
        if (m_sock->tls_state() != tls_state_connecting)
            return cancel_error();

        if (n.is_return_null() || !m_input) {
            m_pendingError = tls_unexpected_eof_error(m_server_name);
            return m_pendingError;
        }

        Buffer* input = Buffer::Cast(m_input);
        if (input->length() == 0) {
            m_input.Release();
            return next(read);
        }

        m_sock->publish_input_locked(m_input);
        m_input.Release();
        if (m_sock->m_in) {
            m_sock->m_inpos = 0;
            return next(handshake);
        }

        return tls_socket_closed_error(m_server_name);
    }

public:
    obj_ptr<TLSSocket> m_sock;
    Isolate* m_isolate;
    int32_t m_state = 0;
    bool m_locked = false;
    bool m_isServer = false;
    exlib::string m_server_name; // client SNI / verification host, for diagnostics
    obj_ptr<Buffer_base> m_input;
    obj_ptr<Buffer_base> m_out;
    std::vector<obj_ptr<Buffer_base>> m_retired;
    result_t m_pendingError;
    int32_t m_prevTimeout = 0;
    bool m_restoreTimeout = false;
};

result_t TLSSocket::connect(Stream_base* socket, exlib::string server_name, AsyncHandle ac)
{
    if (!socket)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("TLSSocket.connect: socket is required.");
    if (!m_tls)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_TLS_INVALID_STATE").with_message("TLS object is not initialized.");

    result_t hr = prepare_connect(ac);
    if (hr.failed())
        return hr;

    if (ac.isSync()) {
        startConnectEvent();
        return result_t::nosync();
    }

    markConnectStarted();
    ensureConnectEventScope();

    if (!m_connect_event)
        return (new AsyncHandshake(this, socket, false, server_name, std::move(ac)))->post(result_t());

    // The listener form must not run the handshake on the caller's fiber. A
    // kqueue transport connects synchronously, so an inline machine would finish
    // the handshake (and fail it) before connect() returns - the 'error' emit
    // then finds no listener and surfaces as an unhandled exception, and a
    // listener attached right after the call never sees the failure. Dispatch
    // asynchronously instead: the caller gets the socket back first, exactly
    // like the uv backend.
    (new AsyncHandshake(this, socket, false, server_name, holder()))->apost(result_t());
    return result_t();
}

result_t TLSSocket::connect(Stream_base* socket, v8::Local<v8::Function> connectListener, AsyncHandle ac)
{
    return connect(socket, "", connectListener, std::move(ac));
}

result_t TLSSocket::connect(Stream_base* socket, exlib::string server_name, v8::Local<v8::Function> connectListener, AsyncHandle ac)
{
    if (ac.isSync()) {
        v8::Local<v8::Object> _retVal;
        once(holder()->NewString("connect"), connectListener, _retVal);
    }

    return connect(socket, server_name, std::move(ac));
}

result_t TLSSocket::accept(Stream_base* socket, AsyncHandle ac)
{
    if (!socket)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("TLSSocket.accept: socket is required.");
    if (!m_tls)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_TLS_INVALID_STATE").with_message("TLS object is not initialized.");

    result_t hr = prepare_connect(ac);
    if (hr.failed())
        return hr;

    if (ac.isSync()) {
        startConnectEvent();
        return result_t::nosync();
    }

    markConnectStarted();
    ensureConnectEventScope();

    return (new AsyncHandshake(this, socket, true, "", std::move(ac)))->post(result_t());
}

result_t TLSSocket::get_stream(obj_ptr<Stream_base>& retVal)
{
    retVal = stream_snapshot();
    return result_t();
}

result_t TLSSocket::getProtocol(exlib::string& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_meta_lock);
    if (!m_metaCaptured || m_protocol.empty())
        return result_t::return_undefined();

    retVal = m_protocol;
    return result_t();
}

static obj_ptr<X509Certificate> x509_from_chain(X509* leaf, STACK_OF(X509)* chain)
{
    obj_ptr<X509Certificate> head = new X509Certificate(leaf);
    X509Certificate* tail = head;

    if (chain) {
        for (int i = 0; i < sk_X509_num(chain); i++) {
            X509* cert = sk_X509_value(chain, i);
            if (cert == nullptr || X509_cmp(cert, leaf) == 0)
                continue;

            X509_up_ref(cert);
            obj_ptr<X509Certificate> node = new X509Certificate(cert);
            tail->set_chain_next(node);
            tail = node;
        }
    }

    head->mark_chain();
    return head;
}

void TLSSocket::capture_metadata_locked()
{
    exlib::string protocol;
    const char* ver = SSL_get_version(m_tls);
    if (ver != nullptr)
        protocol = ver;

    exlib::string alpn;
    const unsigned char* proto = nullptr;
    unsigned int proto_len = 0;
    SSL_get0_alpn_selected(m_tls, &proto, &proto_len);
    if (proto != nullptr && proto_len > 0)
        alpn.assign(reinterpret_cast<const char*>(proto), proto_len);

    obj_ptr<X509Certificate_base> cert;
    X509* local = SSL_get_certificate(m_tls);
    if (local != nullptr) {
        X509_up_ref(local);
        STACK_OF(X509)* chain = nullptr;
        SSL_get0_chain_certs(m_tls, &chain);
        cert = x509_from_chain(local, chain);
    }

    obj_ptr<X509Certificate_base> peer;
    X509* remote = SSL_get_peer_certificate(m_tls);
    if (remote != nullptr)
        peer = x509_from_chain(remote, SSL_get_peer_cert_chain(m_tls));

    bool session_reused = SSL_session_reused(m_tls) == 1;

    std::lock_guard<exlib::spinlock> lock(m_meta_lock);
    m_protocol = std::move(protocol);
    m_alpnProtocol = std::move(alpn);
    m_sessionReused = session_reused;
    m_cert = cert;
    m_peer_cert = peer;
    m_metaCaptured = true;
}

result_t TLSSocket::getX509Certificate(obj_ptr<X509Certificate_base>& retVal)
{
    obj_ptr<X509Certificate_base> cert;
    {
        std::lock_guard<exlib::spinlock> lock(m_meta_lock);
        if (!m_metaCaptured || !m_cert)
            return result_t::return_undefined();
        cert = m_cert;
    }

    retVal = cert;
    return result_t();
}

result_t TLSSocket::getPeerX509Certificate(obj_ptr<X509Certificate_base>& retVal)
{
    obj_ptr<X509Certificate_base> cert;
    {
        std::lock_guard<exlib::spinlock> lock(m_meta_lock);
        if (!m_metaCaptured || !m_peer_cert)
            return result_t::return_undefined();
        cert = m_peer_cert;
    }

    retVal = cert;
    return result_t();
}

result_t TLSSocket::isSessionReused(bool& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_meta_lock);
    retVal = m_metaCaptured && m_sessionReused;
    return result_t();
}

result_t TLSSocket::get_secureContext(obj_ptr<SecureContext_base>& retVal)
{
    retVal = m_ctx;
    return result_t();
}

result_t TLSSocket::get_remoteAddress(exlib::string& retVal)
{
    obj_ptr<Stream_base> stream = stream_snapshot();
    obj_ptr<Socket_base> sock = Socket_base::getInstance(stream.get());
    if (!sock)
        return result_t::invalid_call();

    return sock->get_remoteAddress(retVal);
}

result_t TLSSocket::get_remotePort(int32_t& retVal)
{
    obj_ptr<Stream_base> stream = stream_snapshot();
    obj_ptr<Socket_base> sock = Socket_base::getInstance(stream.get());
    if (!sock)
        return result_t::invalid_call();

    return sock->get_remotePort(retVal);
}

result_t TLSSocket::get_localAddress(exlib::string& retVal)
{
    obj_ptr<Stream_base> stream = stream_snapshot();
    obj_ptr<Socket_base> sock = Socket_base::getInstance(stream.get());
    if (!sock)
        return result_t::invalid_call();

    return sock->get_localAddress(retVal);
}

result_t TLSSocket::get_localPort(int32_t& retVal)
{
    obj_ptr<Stream_base> stream = stream_snapshot();
    obj_ptr<Socket_base> sock = Socket_base::getInstance(stream.get());
    if (!sock)
        return result_t::invalid_call();

    return sock->get_localPort(retVal);
}

result_t TLSSocket::get_alpnProtocol(exlib::string& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_meta_lock);
    if (!m_metaCaptured || m_alpnProtocol.empty())
        return result_t::return_undefined();

    retVal = m_alpnProtocol;
    return result_t();
}

result_t TLSSocket::get_fd(int32_t& retVal)
{
    obj_ptr<Stream_base> stream = stream_snapshot();
    obj_ptr<Socket_base> sock = Socket_base::getInstance(stream.get());
    if (!sock)
        return result_t::invalid_call();

    return sock->get_fd(retVal);
}

result_t TLSSocket::readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    result_t hr = is_ready();
    if (hr.failed())
        return hr;

    if (bytes == 0)
        return result_t::return_null();

    class AsyncRead : public AsyncState {
    public:
        AsyncRead(TLSSocket* sock, int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_sock(sock)
            , m_bytes(bytes)
            , m_retVal(retVal)
        {
            int32_t cap = bytes < 0 ? 8192 : (bytes > 16384 ? 16384 : bytes);
            m_data = new Buffer(nullptr, cap > 0 ? cap : 8192);
            init(try_lock);
        }

        ~AsyncRead()
        {
            unlock_write();
            if (m_read_locked) {
                m_sock->m_read_lock.unlock(this);
                m_read_locked = false;
            }
        }

    public:
        ON_STATE(AsyncRead, try_lock)
        {
            return lock(m_sock->m_read_lock, next(read));
        }

        ON_STATE(AsyncRead, read)
        {
            m_read_locked = true;
            if (!m_sock->is_connected_state())
                return tls_socket_closed_error();

            if (m_sock->m_readClosed.value() != 0)
                return next(result_t::return_null());

            if (n.is_return_null())
                return lock(m_sock->m_write_lock, next(set_eof));

            return lock(m_sock->m_write_lock, next(read_locked));
        }

        ON_STATE(AsyncRead, set_eof)
        {
            m_write_locked = true;
            if (!m_sock->is_connected_state())
                return tls_socket_closed_error();

            m_sock->m_eof = 1;
            return next(read_locked);
        }

        ON_STATE(AsyncRead, read_locked)
        {
            m_write_locked = true;
            if (!m_sock->is_connected_state())
                return tls_socket_closed_error();

            if (!ensure_space()) {
                if (m_pos == 0) {
                    unlock_write();
                    return next(result_t::return_null());
                }
                m_data->resize(m_pos);
                m_retVal = m_data;
                unlock_write();
                return next();
            }

            m_sock->retire_out_locked();
            m_sock->publish_input_locked(m_input);
            if (m_input)
                m_input.Release();

            ERR_clear_error();
            int32_t size = SSL_read(m_sock->m_tls, m_data->data() + m_pos, m_data->length() - m_pos);
            m_ssl_err = size <= 0 ? SSL_get_error(m_sock->m_tls, size) : SSL_ERROR_NONE;

            if (!m_sock->is_connected_state()) {
                m_sock->retire_out_locked();
                unlock_write();
                return tls_socket_closed_error();
            }

            if (m_ssl_err == SSL_ERROR_SSL || m_ssl_err == SSL_ERROR_SYSCALL) {
                result_t err;
                unsigned long last = ERR_peek_last_error();
                if ((m_ssl_err == SSL_ERROR_SSL && ERR_GET_REASON(last) == SSL_R_UNEXPECTED_EOF_WHILE_READING)
                    || (m_ssl_err == SSL_ERROR_SYSCALL && size == 0 && m_sock->m_eof.value())) {
                    ERR_clear_error();
                    err = tls_unexpected_eof_error();
                } else
                    err = openssl_error();
                m_pendingError = err;

                obj_ptr<Buffer_base> out = m_sock->take_out_locked();
                if (out) {
                    if (m_out)
                        m_sock->retire_locked(m_out);
                    m_out = out;
                }

                obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
                if (m_out && stream) {
                    return tls_transport_io(m_sock.get(), stream.get(), [&]() {
                        return stream->writeBuffer(m_out, next(fail_flush));
                    });
                }

                unlock_write();
                return err;
            }

            if (m_ssl_err != SSL_ERROR_NONE && m_ssl_err != SSL_ERROR_WANT_READ
                && m_ssl_err != SSL_ERROR_WANT_WRITE && m_ssl_err != SSL_ERROR_ZERO_RETURN) {
                m_pendingError = result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_TLS_READ").with_message("TLS read failed");
                unlock_write();
                return m_pendingError;
            }

            if (size > 0)
                m_pos += size;

            if (m_ssl_err == SSL_ERROR_ZERO_RETURN)
                m_sock->m_readClosed = 1;

            obj_ptr<Buffer_base> out = m_sock->take_out_locked();
            if (out) {
                if (m_out)
                    m_sock->retire_locked(m_out);
                m_out = out;
            }

            bool done = false;
            if (m_ssl_err == SSL_ERROR_ZERO_RETURN)
                done = true;
            else if (m_bytes > 0)
                done = (m_pos >= m_bytes);
            else if (size > 0)
                done = true;

            obj_ptr<Stream_base> stream = m_sock->stream_snapshot();

            if (!done) {
                if (m_out) {
                    if (stream) {
                        return tls_transport_io(m_sock.get(), stream.get(), [&]() {
                            return stream->writeBuffer(m_out, next(flush_more));
                        });
                    }
                    unlock_write();
                    return tls_socket_closed_error();
                }
                if (m_ssl_err == SSL_ERROR_WANT_WRITE) {
                    unlock_write();
                    m_pendingError = result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_TLS_READ").with_message("TLS read wants write without output");
                    return m_pendingError;
                }
                if (m_sock->m_in)
                    return next(read_locked);
                unlock_write();
                if (stream) {
                    m_input.Release();
                    return tls_transport_io(m_sock.get(), stream.get(), [&]() {
                        return stream->readBuffer(-1, m_input, next(read));
                    });
                }
                return tls_socket_closed_error();
            }

            if (m_pos == 0) {
                if (m_out && stream) {
                    return tls_transport_io(m_sock.get(), stream.get(), [&]() {
                        return stream->writeBuffer(m_out, next(finish_null));
                    });
                }
                unlock_write();
                return next(result_t::return_null());
            }

            m_data->resize(m_pos);
            m_retVal = m_data;

            if (g_ssldump)
                outLog(console_base::C_NOTICE, clean_string((const char*)m_data->data(), m_data->length()));

            if (m_out) {
                if (stream) {
                    return tls_transport_io(m_sock.get(), stream.get(), [&]() {
                        return stream->writeBuffer(m_out, next(finish_flush));
                    });
                }
                unlock_write();
                return tls_socket_closed_error();
            }

            unlock_write();
            return next();
        }

        ON_STATE(AsyncRead, fail_flush)
        {
            unlock_write();
            return m_pendingError;
        }

        virtual result_t error(result_t v) override
        {
            if (m_pendingError.failed())
                return m_pendingError;
            return v;
        }

        ON_STATE(AsyncRead, flush_more)
        {
            if (m_out) {
                m_sock->retire_locked(m_out);
                m_out.Release();
            }
            if (m_ssl_err == SSL_ERROR_WANT_WRITE) {
                if (!m_sock->is_connected_state())
                    return tls_socket_closed_error();
                return next(read_locked);
            }
            if (m_sock->m_in)
                return next(read_locked);

            obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
            unlock_write();
            if (stream) {
                m_input.Release();
                return tls_transport_io(m_sock.get(), stream.get(), [&]() {
                    return stream->readBuffer(-1, m_input, next(read));
                });
            }
            return tls_socket_closed_error();
        }

        ON_STATE(AsyncRead, finish_null)
        {
            unlock_write();
            return next(result_t::return_null());
        }

        ON_STATE(AsyncRead, finish_flush)
        {
            unlock_write();
            return next();
        }

        bool ensure_space()
        {
            int32_t len = m_data->length();
            if (len > m_pos)
                return true;
            if (m_bytes > 0 && m_pos >= m_bytes)
                return false;

            int32_t newLen = len > 0 ? len : 8192;
            if (newLen > 0x20000000)
                newLen = 0x7ffff000;
            else
                newLen *= 2;
            if (newLen <= m_pos)
                newLen = m_pos + 1;
            if (newLen < 8192)
                newLen = 8192;
            if (m_bytes > 0 && newLen > m_bytes)
                newLen = m_bytes;
            if (newLen <= m_pos)
                return false;

            obj_ptr<Buffer> nb = new Buffer(nullptr, newLen);
            if (m_pos > 0)
                memcpy(nb->data(), m_data->data(), m_pos);
            m_data = nb;
            return true;
        }

        void unlock_write()
        {
            unlock_write_locked(m_sock.get(), m_sock->m_write_lock, m_write_locked, this, m_out);
        }

        result_t lock(exlib::Locker& l, AsyncEvent* pThis)
        {
            return l.lock(pThis) ? result_t() : result_t::pending();
        }

    public:
        obj_ptr<TLSSocket> m_sock;
        int32_t m_bytes;
        obj_ptr<Buffer_base>& m_retVal;
        obj_ptr<Buffer> m_data;
        obj_ptr<Buffer_base> m_input;
        obj_ptr<Buffer_base> m_out;
        int32_t m_pos = 0;
        int32_t m_ssl_err = SSL_ERROR_NONE;
        bool m_read_locked = false;
        bool m_write_locked = false;
        result_t m_pendingError;
    };

    if (ac.isSync())
        return result_t::nosync();

    return (new AsyncRead(this, bytes, retVal, std::move(ac)))->post(result_t());
}

result_t TLSSocket::writeBuffer(Buffer_base* data, AsyncHandle ac)
{
    // A completed end() must win over a later auto-destroy: writing after end
    // is ERR_STREAM_WRITE_AFTER_END even when the read side's EOF closed the
    // socket before this call ran.
    if (m_writeEnded.value() != 0)
        return tls_write_after_end_error();

    result_t hr = is_ready();
    if (hr.failed())
        return hr;

    class AsyncWrite : public AsyncState {
    public:
        AsyncWrite(TLSSocket* sock, Buffer_base* data, AsyncHandle ac)
            : AsyncState(ac)
            , m_sock(sock)
            , m_data(data)
        {
            init(try_lock);
        }

        ~AsyncWrite()
        {
            unlock_all();
            if (m_out)
                m_out.Release();
        }

    public:
        ON_STATE(AsyncWrite, try_lock)
        {
            return lock(m_sock->m_write_lock, next(locked));
        }

        ON_STATE(AsyncWrite, locked)
        {
            m_writeLocked = true;
            if (m_sock->m_writeEnded.value() != 0)
                return tls_write_after_end_error();
            if (!m_sock->is_connected_state())
                return closed_error();
            return next(write);
        }

        ON_STATE(AsyncWrite, write)
        {
            if (m_sock->m_writeEnded.value() != 0)
                return tls_write_after_end_error();
            if (!m_sock->is_connected_state())
                return closed_error();

            size_t bufLen = m_data.As<Buffer>()->length();
            if (bufLen > (size_t)INT32_MAX) {
                unlock_all();
                return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("TLSSocket: write buffer is too large.");
            }
            int32_t len = (int32_t)bufLen;
            if (len == 0) {
                unlock_all();
                return next();
            }

            if (m_out) {
                m_sock->retire_locked(m_out);
                m_out.Release();
            }
            m_sock->retire_out_locked();
            ERR_clear_error();
            int32_t ret = SSL_write(m_sock->m_tls, m_data.As<Buffer>()->data(), len);
            m_sslErr = ret <= 0 ? SSL_get_error(m_sock->m_tls, ret) : SSL_ERROR_NONE;

            if (!m_sock->is_connected_state()) {
                m_sock->retire_out_locked();
                return closed_error();
            }

            if (m_sslErr == SSL_ERROR_SSL || m_sslErr == SSL_ERROR_SYSCALL) {
                m_pendingError = openssl_error();
                obj_ptr<Buffer_base> out = m_sock->take_out_locked();
                if (out) {
                    m_out = out;
                    obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
                    if (stream) {
                        return tls_transport_io(m_sock.get(), stream.get(), [&]() {
                            return stream->writeBuffer(m_out, next(fail_flush));
                        });
                    }
                }
                unlock_all();
                return m_pendingError;
            }

            if (m_sslErr != SSL_ERROR_NONE && m_sslErr != SSL_ERROR_WANT_READ && m_sslErr != SSL_ERROR_WANT_WRITE) {
                m_pendingError = result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_TLS_WRITE").with_message("TLS write failed");
                unlock_all();
                return m_pendingError;
            }

            obj_ptr<Buffer_base> out = m_sock->take_out_locked();
            if (out)
                m_out = out;

            if (m_sslErr == SSL_ERROR_NONE) {
                if (g_ssldump)
                    outLog(console_base::C_WARN, clean_string((const char*)m_data.As<Buffer>()->data(), len));
                if (m_out) {
                    obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
                    if (stream) {
                        return tls_transport_io(m_sock.get(), stream.get(), [&]() {
                            return stream->writeBuffer(m_out, next(finish));
                        });
                    }
                    unlock_all();
                    return closed_error();
                }
                unlock_all();
                return next();
            }

            if (m_out) {
                obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
                if (!stream) {
                    unlock_all();
                    return closed_error();
                }
                return tls_transport_io(m_sock.get(), stream.get(), [&]() {
                    return stream->writeBuffer(m_out, next(after_flush));
                });
            }

            if (m_sslErr == SSL_ERROR_WANT_READ)
                return next(want_read_lock);

            unlock_all();
            m_pendingError = result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_TLS_WRITE").with_message("TLS write wants write without output");
            return m_pendingError;
        }

        ON_STATE(AsyncWrite, after_flush)
        {
            if (m_out) {
                m_sock->retire_locked(m_out);
                m_out.Release();
            }
            if (m_sslErr == SSL_ERROR_WANT_WRITE)
                return next(write);
            if (m_sslErr == SSL_ERROR_WANT_READ)
                return next(want_read_lock);
            return next(write);
        }

        ON_STATE(AsyncWrite, finish)
        {
            if (m_out) {
                m_sock->retire_locked(m_out);
                m_out.Release();
            }
            unlock_all();
            return next();
        }

        ON_STATE(AsyncWrite, want_read_lock)
        {
            if (m_writeLocked)
                unlock_write();
            return lock(m_sock->m_read_lock, next(want_read_owned));
        }

        ON_STATE(AsyncWrite, want_read_owned)
        {
            m_readLocked = true;
            if (!m_sock->is_connected_state())
                return closed_error();
            return next(want_read_io);
        }

        ON_STATE(AsyncWrite, want_read_io)
        {
            obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
            if (!stream)
                return closed_error();
            m_input.Release();
            return tls_transport_io(m_sock.get(), stream.get(), [&]() {
                return stream->readBuffer(-1, m_input, next(want_read_ok));
            });
        }

        ON_STATE(AsyncWrite, want_read_ok)
        {
            if (!m_sock->is_connected_state())
                return closed_error();
            if (n.is_return_null())
                m_sock->m_eof = 1;
            return lock(m_sock->m_write_lock, next(want_read_locked));
        }

        ON_STATE(AsyncWrite, want_read_locked)
        {
            m_writeLocked = true;
            if (!m_sock->is_connected_state())
                return closed_error();
            m_sock->publish_input_locked(m_input);
            m_input.Release();
            return next(write);
        }

        ON_STATE(AsyncWrite, fail_flush)
        {
            if (m_out) {
                m_sock->retire_locked(m_out);
                m_out.Release();
            }
            unlock_all();
            return m_pendingError;
        }

        virtual result_t error(result_t v) override
        {
            if (m_pendingError.failed())
                return m_pendingError;
            return v;
        }

        void unlock_write()
        {
            unlock_write_locked(m_sock.get(), m_sock->m_write_lock, m_writeLocked, this, m_out);
        }

        void unlock_all()
        {
            unlock_write();
            if (m_readLocked) {
                m_sock->m_read_lock.unlock(this);
                m_readLocked = false;
            }
        }

        result_t closed_error() const
        {
            return tls_socket_closed_error();
        }

        result_t lock(exlib::Locker& l, AsyncEvent* pThis)
        {
            return l.lock(pThis) ? result_t() : result_t::pending();
        }

    public:
        obj_ptr<TLSSocket> m_sock;
        obj_ptr<Buffer_base> m_data;
        obj_ptr<Buffer_base> m_input;
        obj_ptr<Buffer_base> m_out;
        int32_t m_sslErr = SSL_ERROR_NONE;
        bool m_writeLocked = false;
        bool m_readLocked = false;
        result_t m_pendingError;
    };

    if (ac.isSync())
        return result_t::nosync();

    return (new AsyncWrite(this, data, std::move(ac)))->post(result_t());
}

result_t TLSSocket::flush(AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    class AsyncFlush : public AsyncState {
    public:
        AsyncFlush(TLSSocket* sock, AsyncHandle ac)
            : AsyncState(ac)
            , m_sock(sock)
        {
            init(wait);
        }

        ON_STATE(AsyncFlush, wait)
        {
            m_sock->m_writeLock.lock();
            if (m_sock->m_writeQueue.empty() && m_sock->m_writer == nullptr) {
                m_sock->m_writeLock.unlock();
                return next();
            }

            // The writer wakes every parked continuation when the queue drains.
            m_sock->m_flushWaiters.push_back(next(wait));
            m_sock->m_writeLock.unlock();
            return result_t::pending();
        }

    private:
        obj_ptr<TLSSocket> m_sock;
    };

    return (new AsyncFlush(this, std::move(ac)))->post(result_t());
}

// The transport under the TLS session. Both net backends (Socket and UVSocket)
// are AsyncStream<Socket_base>, so the same lookup also covers
// net.use_uv_socket.
static obj_ptr<Socket_base> transport_socket(obj_ptr<Stream_base>& stream)
{
    if (!stream)
        return nullptr;

    return Socket_base::getInstance(stream.get());
}

result_t TLSSocket::get_timeout(int32_t& retVal)
{
    retVal = (int32_t)m_timeout;
    return result_t();
}

result_t TLSSocket::set_timeout(int32_t newVal)
{
    m_timeout = newVal;
    m_timeoutSet = 1;

    obj_ptr<Stream_base> stream = stream_snapshot();
    obj_ptr<Socket_base> transport = transport_socket(stream);
    if (transport) {
        obj_ptr<Socket_base> tmp;
        transport->setTimeout(newVal, tmp);
    }

    return result_t();
}

result_t TLSSocket::setTimeout(int32_t timeout, obj_ptr<TLSSocket_base>& retVal)
{
    retVal = this;
    m_timeout = timeout;
    m_timeoutSet = 1;

    obj_ptr<Stream_base> stream = stream_snapshot();
    obj_ptr<Socket_base> transport = transport_socket(stream);
    if (transport) {
        obj_ptr<Socket_base> tmp;
        transport->setTimeout(timeout, tmp);
    }

    return result_t();
}

result_t TLSSocket::setTimeout(int32_t timeout, v8::Local<v8::Function> callback, obj_ptr<TLSSocket_base>& retVal)
{
    retVal = this;
    m_timeout = timeout;
    m_timeoutSet = 1;

    obj_ptr<Stream_base> stream = stream_snapshot();
    obj_ptr<Socket_base> transport = transport_socket(stream);
    if (transport) {
        obj_ptr<Socket_base> tmp;
        transport->setTimeout(timeout, tmp);
    }

    if (!callback.IsEmpty() && !callback->IsUndefined()) {
        v8::Local<v8::Object> r;
        once(holder()->NewString("timeout"), callback, r);
    }

    return result_t();
}

result_t TLSSocket::setKeepAlive(bool enable, int32_t initialDelay, obj_ptr<TLSSocket_base>& retVal)
{
    retVal = this;
    m_keepAlive = enable ? 1 : 0;
    m_keepAliveInitialDelay = initialDelay;

    obj_ptr<Stream_base> stream = stream_snapshot();
    obj_ptr<Socket_base> transport = transport_socket(stream);
    if (transport) {
        // A unix socket has no keep-alive; like Node, the call is accepted and
        // has no effect instead of failing the chain.
        obj_ptr<Socket_base> tmp;
        transport->setKeepAlive(enable, initialDelay, tmp);
    }

    return result_t();
}

result_t TLSSocket::setNoDelay(bool noDelay, obj_ptr<TLSSocket_base>& retVal)
{
    retVal = this;
    m_noDelay = noDelay ? 1 : 0;

    obj_ptr<Stream_base> stream = stream_snapshot();
    obj_ptr<Socket_base> transport = transport_socket(stream);
    if (transport) {
        obj_ptr<Socket_base> tmp;
        transport->setNoDelay(noDelay, tmp);
    }

    return result_t();
}

result_t TLSSocket::validateShutdownWrite()
{
    int32_t st = tls_state();
    if (st == tls_state_init || st == tls_state_connecting)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError)
            .with_code("ERR_SOCKET_NOT_CONNECTED").with_message("socket not connected.");
    return result_t();
}

result_t TLSSocket::shutdownWrite(AsyncHandle ac)
{
    result_t hr = validateShutdownWrite();
    if (hr.failed())
        return hr;
    int32_t st = tls_state();
    // A closing/closed/failed session has nothing left to half-close: end() is
    // idempotent instead of reporting a state error.
    if (st != tls_state_connected || m_closed.value() != 0)
        return result_t();
    if (m_writeShutdown.CompareAndSwap(0, 1) != 0)
        return result_t();
    m_writeEnded = 1;

    class AsyncShutdown : public AsyncState {
    public:
        AsyncShutdown(TLSSocket* sock, AsyncHandle ac)
            : AsyncState(ac)
            , m_sock(sock)
        {
            init(try_lock);
        }

        ~AsyncShutdown()
        {
            unlock_write_locked(m_sock.get(), m_sock->m_write_lock, m_locked, this, m_out);
            if (m_out)
                m_out.Release();
        }

    public:
        ON_STATE(AsyncShutdown, try_lock)
        {
            return lock(m_sock->m_write_lock, next(write));
        }

        ON_STATE(AsyncShutdown, write)
        {
            m_locked = true;
            if (!m_sock->is_connected_state())
                return next();

            if (m_out) {
                m_sock->retire_locked(m_out);
                m_out.Release();
            }
            m_sock->retire_out_locked();
            if (m_state != SSL_ERROR_WANT_WRITE)
                return next(shutdown_transport);

            ERR_clear_error();
            int32_t ret = SSL_shutdown(m_sock->m_tls);
            m_state = ret < 0 ? SSL_get_error(m_sock->m_tls, ret) : SSL_ERROR_NONE;
            if (!m_sock->is_connected_state())
                return next();
            obj_ptr<Buffer_base> out = m_sock->take_out_locked();
            if (out) {
                m_out = out;
                obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
                if (stream) {
                    if (!m_sock->is_connected_state())
                        return next();
                    result_t hr = stream->writeBuffer(m_out, next(write));
                    return tls_abort_if_closing(m_sock.get(), stream.get(), hr);
                }
            }

            return next(shutdown_transport);
        }

        ON_STATE(AsyncShutdown, shutdown_transport)
        {
            // The TLS write side is closed (close_notify flushed); half-close
            // the transport too, so the peer sees the FIN and can finish its
            // own direction while this side keeps reading.
            obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
            AsyncStreamBase* base = dynamic_cast<AsyncStreamBase*>(stream.get());
            if (base)
                return base->shutdownWrite(next());

            return next();
        }

        result_t lock(exlib::Locker& l, AsyncEvent* pThis)
        {
            return l.lock(pThis) ? result_t() : result_t::pending();
        }

    public:
        obj_ptr<TLSSocket> m_sock;
        obj_ptr<Buffer_base> m_out;
        int32_t m_state = SSL_ERROR_WANT_WRITE;
        bool m_locked = false;
    };

    return (new AsyncShutdown(this, std::move(ac)))->post(result_t());
}

result_t TLSSocket::close(AsyncHandle ac)
{
    releaseKeepAlive();
    cancelConnectEvent();

    // A synchronous call only declares the intent; the async phase (same
    // thread, after the glue re-enters) owns the state transition and the
    // shutdown machine.
    if (ac.isSync())
        return result_t::nosync();

    int32_t prev = -1;
    result_t hr = begin_close(prev);
    if (hr.failed())
        return hr;
    if (prev < 0)
        return result_t();

    class AsyncClose : public AsyncState {
    public:
        AsyncClose(TLSSocket* sock, int32_t prev, AsyncHandle ac)
            : AsyncState(ac)
            , m_sock(sock)
            , m_prev(prev)
        {
            init(try_lock);
        }

        ~AsyncClose()
        {
            unlock_write_locked(m_sock.get(), m_sock->m_write_lock, m_locked, this, m_out);
            if (m_out)
                m_out.Release();
        }

    public:
        ON_STATE(AsyncClose, try_lock)
        {
            if (m_prev == tls_state_connected) {
                if (m_sock->m_write_lock.trylock(this)) {
                    m_locked = true;
                    return next(write);
                }

                // A read/write operation owns the write lock and may be parked
                // on transport I/O (for example a blocked write to a slow
                // peer). Abort the transport so that owner unwinds, then wait
                // for the lock; close() must never wait indefinitely behind a
                // stalled write.
                obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
                obj_ptr<Socket_base> transport = Socket_base::getInstance(stream.get());
                if (transport)
                    transport->abort();
                m_skipShutdown = true;
                return lock(m_sock->m_write_lock, next(locked));
            }
            return next(cancel_transport);
        }

        ON_STATE(AsyncClose, locked)
        {
            m_locked = true;
            return next(write);
        }

        ON_STATE(AsyncClose, cancel_transport)
        {
            // Abort pending transport I/O (handshake read/write) so the
            // handshake state machine wakes, observes CLOSING and unwinds.
            obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
            obj_ptr<Socket_base> transport = Socket_base::getInstance(stream.get());
            if (transport)
                transport->abort();
            return next(close_transport);
        }

        ON_STATE(AsyncClose, write)
        {
            if (!m_skipShutdown && m_sock->m_writeShutdown.CompareAndSwap(0, 1) == 0) {
                if (m_out) {
                    m_sock->retire_locked(m_out);
                    m_out.Release();
                }
                m_sock->retire_out_locked();
                ERR_clear_error();
                int32_t ret = SSL_shutdown(m_sock->m_tls);
                m_state = ret < 0 ? SSL_get_error(m_sock->m_tls, ret) : SSL_ERROR_NONE;
                obj_ptr<Buffer_base> out = m_sock->take_out_locked();
                if (out) {
                    m_out = out;
                    obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
                    if (stream)
                        return stream->writeBuffer(m_out, next(write_out));
                }
            }

            return next(close_transport);
        }

        ON_STATE(AsyncClose, write_out)
        {
            if (m_out) {
                m_sock->retire_locked(m_out);
                m_out.Release();
            }
            return next(close_transport);
        }

        ON_STATE(AsyncClose, close_transport)
        {
            // SSL_shutdown only writes the close_notify; the raw connection
            // keeps its descriptor until it is closed too, which left every
            // closed TLS client socket in CLOSE_WAIT for the life of the
            // process.
            obj_ptr<Stream_base> stream = m_sock->stream_snapshot();
            if (stream)
                return stream->close(next(finalize));
            return next(finalize);
        }

        ON_STATE(AsyncClose, finalize)
        {
            m_sock->clear_stream();
            m_sock->m_closed = 1;
            m_sock->m_state = tls_state_closed;

            if (m_locked) {
                std::vector<obj_ptr<Buffer_base>> retired;
                if (m_out) {
                    m_sock->retire_locked(m_out);
                    m_out.Release();
                }
                m_sock->take_retired_locked(retired);
                m_sock->m_write_lock.unlock(this);
                m_locked = false;
            }

            m_sock->emitClose(static_cast<Stream_base*>(m_sock.get()));
            return next();
        }

        virtual result_t error(result_t v) override
        {
            // close() is best-effort: a failed alert flush or transport close
            // still proceeds to finalize so the state and close event settle.
            return result_t();
        }

        result_t lock(exlib::Locker& l, AsyncEvent* pThis)
        {
            return l.lock(pThis) ? result_t() : result_t::pending();
        }

    public:
        obj_ptr<TLSSocket> m_sock;
        obj_ptr<Buffer_base> m_out;
        int32_t m_state = SSL_ERROR_WANT_WRITE;
        int32_t m_prev;
        bool m_locked = false;
        bool m_skipShutdown = false;
    };

    return (new AsyncClose(this, prev, std::move(ac)))->post(result_t());
}

int TLSSocket::Write(const char* data, int len)
{
    if (len <= 0)
        return 0;

    // Append every record OpenSSL emits during one SSL_write/SSL_shutdown call
    // into a single buffer; the STATE machine then flushes it with one
    // transport write instead of returning WANT_WRITE after the first record.
    const unsigned char* bytes = reinterpret_cast<const unsigned char*>(data);
    m_outBuf.insert(m_outBuf.end(), bytes, bytes + len);
    return len;
}

int TLSSocket::Read(char* out, int len)
{
    BIO_clear_retry_flags(m_bio_in);
    if (!m_in) {
        // Real transport EOF: return 0 without the retry flag so OpenSSL can
        // produce ZERO_RETURN (close_notify) or an unexpected-EOF error.
        if (m_eof.value() != 0)
            return 0;
        BIO_set_retry_read(m_bio_in);
        return 0;
    }

    const unsigned char* data = m_in.As<Buffer>()->data();
    size_t n = m_in.As<Buffer>()->length();
    size_t avail = m_inpos < n ? n - m_inpos : 0;
    size_t take = (size_t)len < avail ? (size_t)len : avail;
    if (take > 0)
        memcpy(out, data + m_inpos, take);

    m_inpos += take;
    if (m_inpos >= n) {
        retire_in_locked();
        m_inpos = 0;
    }

    return (int)take;
}

}
