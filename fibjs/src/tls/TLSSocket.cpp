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
            return TLSSocket::FromBIO(bio)->m_eof;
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

result_t TLSSocket_base::_new(obj_ptr<TLSSocket_base>& retVal, v8::Local<v8::Object> This)
{
    Isolate* isolate = Isolate::current(This);

    obj_ptr<TLSSocket> sock = new TLSSocket();
    sock->wrap(This);
    sock->init(isolate->m_ctx);

    retVal = sock;

    return result_t();
}

result_t TLSSocket_base::_new(SecureContext_base* context, obj_ptr<TLSSocket_base>& retVal, v8::Local<v8::Object> This)
{
    obj_ptr<TLSSocket> sock = new TLSSocket();
    sock->wrap(This);
    sock->init(context);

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
    m_ctx = context;
    m_tls = SSL_new(m_ctx.As<SecureContext>()->ctx());

    return result_t();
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
    }
    return nullptr;
}

static result_t tls_handshake_error(SSL* ssl, const exlib::string& server_name)
{
    long vr = SSL_get_verify_result(ssl);
    if (vr != X509_V_OK) {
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

        return result_t(std::move(b));
    }

    return openssl_error("servername", server_name);
}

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
        m_sock->m_read_lock.lock(this);
        m_sock->m_write_lock.lock(this);

        m_sock->m_stream = socket;

        // A timeout set before the handshake (socket.timeout = n) is kept by
        // TLSSocket and copied to the transport as soon as it is attached.
        if (m_sock->m_timeout != 0) {
            obj_ptr<Socket_base> transport = Socket_base::getInstance(socket);
            if (transport) {
                obj_ptr<Socket_base> tmp;
                transport->setTimeout(m_sock->m_timeout, tmp);
            }
        }

        m_sock->m_bio_in = BIO_new(s_method);
        BIO_set_data(m_sock->m_bio_in, m_sock);

        m_sock->m_bio_out = BIO_new(s_method);
        BIO_set_data(m_sock->m_bio_out, m_sock);

        SSL_set_bio(m_sock->m_tls, m_sock->m_bio_in, m_sock->m_bio_out);

        if (is_server)
            SSL_set_accept_state(m_sock->m_tls);
        else {
            SSL_set_connect_state(m_sock->m_tls);
            if (!server_name.empty()) {
                // OpenSSL 4.1 no longer checks the subject CN unless the
                // caller opts in.  Certificates issued without a
                // subjectAltName extension were accepted up to 3.x, so keep
                // that behaviour.
                X509_VERIFY_PARAM_set_hostflags(SSL_get0_param(m_sock->m_tls),
                    X509_CHECK_FLAG_ALWAYS_CHECK_SUBJECT);
                SSL_set1_host(m_sock->m_tls, server_name.c_str());
                SSL_set_tlsext_host_name(m_sock->m_tls, server_name.c_str());
            }
        }

        AsyncState::init(handshake);
    }

    ~AsyncHandshake()
    {
        if (m_locked) {
            m_sock->m_write_lock.unlock(this);
            m_sock->m_read_lock.unlock(this);
        }
        if (m_isolate)
            m_isolate->Unref();
    }

public:
    ON_STATE(AsyncHandshake, handshake)
    {
        ERR_clear_error();
        m_state = SSL_get_error(m_sock->m_tls, SSL_do_handshake(m_sock->m_tls));
        if (m_state == SSL_ERROR_SSL)
            return tls_handshake_error(m_sock->m_tls, m_server_name);
        if (m_sock->m_out)
            return m_sock->m_stream->writeBuffer(m_sock->m_out, next(read));

        return next(read);
    }

    ON_STATE(AsyncHandshake, read)
    {
        m_sock->m_out.Release();

        switch (m_state) {
        case SSL_ERROR_NONE:
            // 'connect' is delivered by on_connected() itself: it is queued
            // before the reader starts, so it can never arrive after
            // 'data'/'end'/'close'.
            m_sock->on_connected();
            // Release locks before completing, since m_ac->post() runs
            // synchronously before ~AsyncHandshake, and the next state
            // may need to acquire these locks.
            m_sock->m_write_lock.unlock(this);
            m_sock->m_read_lock.unlock(this);
            m_locked = false;
            return next();
        case SSL_ERROR_WANT_READ:
            return m_sock->m_stream->readBuffer(-1, m_sock->m_in, next(read_ok));
        case SSL_ERROR_WANT_WRITE:
            return next(handshake);
        case SSL_ERROR_SSL:
            return tls_handshake_error(m_sock->m_tls, m_server_name);
        }

        // The handshake's own failure: the layer builds the servername into the
        // value (there is no merge above).
        result_t::builder b = result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_TLS_HANDSHAKE").with_message("handshake failed");

        if (!m_server_name.empty())
            b = std::move(b).arg("servername", m_server_name);

        return result_t(std::move(b));
    }

    virtual result_t error(result_t v)
    {
        // A transport failure crosses into the handshake as its code; the
        // handshake's own failures carry the servername from their
        // construction. Here only the transport-born value is rebuilt with the
        // SNI / verification host -- the key context of a failed handshake (it
        // crosses into the emit fiber, which may run on another thread, and the
        // sync/callback path reads it too).
        if (v.is_system_error() && !m_server_name.empty())
            v = result_t::from_system(std::move(v)).arg("servername", m_server_name);

        if (m_isolate) {
            obj_ptr<TLSSocket> sock = m_sock;
            m_isolate->sync([sock, v]() {
                JSFiber::EnterJsScope s;

                v8::Local<v8::Value> err = FillError(v);
                bool retVal;
                sock->_emit("error", &err, 1, retVal);
            });
        }

        // Finish the stream only after the failure is delivered: on_connected()
        // hands it to the reader (which closes with hadError) or, when there is
        // no reader, closes here - either way 'error' must come first.
        m_sock->on_connected(v);

        return v;
    }

    ON_STATE(AsyncHandshake, read_ok)
    {
        if (std::get<obj_ptr<Buffer_base>>(m_sock->m_in)) {
            m_sock->m_inpos = 0;
            return next(handshake);
        }

        result_t::builder b = result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("socket closed");

        if (!m_server_name.empty())
            b = std::move(b).arg("servername", m_server_name);

        return result_t(std::move(b));
    }

public:
    obj_ptr<TLSSocket> m_sock;
    Isolate* m_isolate;
    int32_t m_state;
    bool m_locked = true;
    exlib::string m_server_name; // client SNI / verification host, for diagnostics
};

result_t TLSSocket::connect(Stream_base* socket, exlib::string server_name, AsyncHandle ac)
{
    result_t hr = is_not_connected();
    if (hr.failed())
        return hr;

    if (ac.isSync()) {
        startConnectEvent();
        return result_t::nosync();
    }

    markConnectStarted();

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
    result_t hr = is_not_connected();
    if (hr.failed())
        return hr;

    if (ac.isSync()) {
        startConnectEvent();
        return result_t::nosync();
    }

    markConnectStarted();

    return (new AsyncHandshake(this, socket, true, "", std::move(ac)))->post(result_t());
}

result_t TLSSocket::get_stream(obj_ptr<Stream_base>& retVal)
{
    retVal = m_stream;
    return result_t();
}

result_t TLSSocket::getProtocol(Union_getProtocol_ret& retVal)
{
    const char* protocol = SSL_get_version(m_tls);
    if (protocol == nullptr)
        return result_t::return_undefined();

    retVal = protocol;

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

result_t TLSSocket::getX509Certificate(Union_getX509Certificate_ret& retVal)
{
    if (!m_cert) {
        X509* cert = SSL_get_certificate(m_tls);
        if (cert == nullptr)
            return result_t::return_undefined();

        X509_up_ref(cert);

        STACK_OF(X509)* chain = nullptr;
        SSL_get0_chain_certs(m_tls, &chain);
        m_cert = x509_from_chain(cert, chain);
    }

    retVal = m_cert;
    return result_t();
}

result_t TLSSocket::getPeerX509Certificate(Union_getPeerX509Certificate_ret& retVal)
{
    if (!m_peer_cert) {
        X509* cert = SSL_get_peer_certificate(m_tls);
        if (cert == nullptr)
            return result_t::return_undefined();

        m_peer_cert = x509_from_chain(cert, SSL_get_peer_cert_chain(m_tls));
    }

    retVal = m_peer_cert;
    return result_t();
}

result_t TLSSocket::get_secureContext(obj_ptr<SecureContext_base>& retVal)
{
    retVal = m_ctx;
    return result_t();
}

result_t TLSSocket::get_remoteAddress(exlib::string& retVal)
{
    obj_ptr<Socket_base> sock = Socket_base::getInstance(m_stream);
    if (!sock)
        return result_t::invalid_call();

    return sock->get_remoteAddress(retVal);
}

result_t TLSSocket::get_remotePort(int32_t& retVal)
{
    obj_ptr<Socket_base> sock = Socket_base::getInstance(m_stream);
    if (!sock)
        return result_t::invalid_call();

    return sock->get_remotePort(retVal);
}

result_t TLSSocket::get_localAddress(exlib::string& retVal)
{
    obj_ptr<Socket_base> sock = Socket_base::getInstance(m_stream);
    if (!sock)
        return result_t::invalid_call();

    return sock->get_localAddress(retVal);
}

result_t TLSSocket::get_localPort(int32_t& retVal)
{
    obj_ptr<Socket_base> sock = Socket_base::getInstance(m_stream);
    if (!sock)
        return result_t::invalid_call();

    return sock->get_localPort(retVal);
}

result_t TLSSocket::get_alpnProtocol(Union_get_alpnProtocol_ret& retVal)
{
    const unsigned char* proto = nullptr;
    unsigned int proto_len = 0;

    SSL_get0_alpn_selected(m_tls, &proto, &proto_len);
    if (proto == nullptr || proto_len == 0)
        return result_t::return_undefined();

    retVal = exlib::string(reinterpret_cast<const char*>(proto), proto_len);
    return result_t();
}

result_t TLSSocket::get_fd(int32_t& retVal)
{
    obj_ptr<Socket_base> sock = Socket_base::getInstance(m_stream);
    if (!sock)
        return result_t::invalid_call();

    return sock->get_fd(retVal);
}

result_t TLSSocket::readBuffer(int32_t bytes, Union_readBuffer_ret& retVal, AsyncHandle ac)
{
    class AsyncRead : public AsyncState {
    public:
        AsyncRead(TLSSocket* sock, int32_t bytes, Union_readBuffer_ret& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_sock(sock)
            , m_bytes(bytes)
            , m_retVal(retVal)
        {
            m_data = new Buffer(nullptr, bytes < 0 ? 8192 : bytes);
            init(try_lock);
        }

        ~AsyncRead()
        {
            m_sock->m_read_lock.unlock(this);
        }

    public:
        ON_STATE(AsyncRead, try_lock)
        {
            return lock(m_sock->m_read_lock, next(read));
        }

        ON_STATE(AsyncRead, read)
        {
            if (n.is_return_null())
                m_sock->m_eof = 1;

            if (!m_sock->m_eof) {
                m_sock->m_write_lock.lock();

                ERR_clear_error();
                m_sock->m_out.Release();
                int32_t size = SSL_read(m_sock->m_tls, m_data->data() + m_pos, m_data->length() - m_pos);
                int32_t ssl_err = size <= 0 ? SSL_get_error(m_sock->m_tls, size) : SSL_ERROR_NONE;

                if (size < 0 && std::get<obj_ptr<Buffer_base>>(m_sock->m_in) && ssl_err == SSL_ERROR_SSL) {
                    m_sock->m_write_lock.unlock();
                    return openssl_error();
                }

                if (size > 0)
                    m_pos += size;
                if (m_sock->m_out)
                    m_out = m_sock->m_out;

                m_sock->m_write_lock.unlock();

                if ((size <= 0 && ssl_err != SSL_ERROR_ZERO_RETURN)
                    || (m_bytes > 0 && size > 0 && m_pos < m_bytes)) {
                    if (std::get<obj_ptr<Buffer_base>>(m_sock->m_in))
                        return next(read);

                    if (m_out)
                        return m_sock->m_stream->writeBuffer(m_out, next(readBuffer));

                    return next(readBuffer);
                }
            }

            if (m_pos == 0)
                return next(result_t::return_null());

            m_data->resize(m_pos);
            m_retVal = m_data;

            if (g_ssldump)
                outLog(console_base::C_NOTICE, clean_string((const char*)m_data->data(), m_data->length()));

            if (m_out)
                return m_sock->m_stream->writeBuffer(m_out, next());
            else
                return next();
        }

        ON_STATE(AsyncRead, readBuffer)
        {
            m_out.Release();
            return m_sock->m_stream->readBuffer(-1, m_sock->m_in, next(read));
        }

        result_t lock(exlib::Locker& l, AsyncEvent* pThis)
        {
            return l.lock(pThis) ? result_t() : result_t::pending();
        }

    public:
        obj_ptr<TLSSocket> m_sock;
        int32_t m_bytes;
        Union_readBuffer_ret& m_retVal;
        obj_ptr<Buffer> m_data;
        obj_ptr<Buffer_base> m_out;
        int32_t m_pos = 0;
    };

    result_t hr = is_ready();
    if (hr.failed())
        return hr;

    if (ac.isSync())
        return result_t::nosync();

    return (new AsyncRead(this, bytes, retVal, std::move(ac)))->post(result_t());
}

result_t TLSSocket::writeBuffer(Buffer_base* data, AsyncHandle ac)
{
    class AsyncWrite : public AsyncState {
    public:
        AsyncWrite(TLSSocket* sock, Buffer_base* data, AsyncHandle ac)
            : AsyncState(ac)
            , m_sock(sock)
            , m_data(data)
        {
            init(write);
        }

    public:
        ON_STATE(AsyncWrite, write)
        {
            int32_t len = m_data.As<Buffer>()->length();
            if (len == 0)
                return next();

            if (m_state == SSL_ERROR_NONE) {
                if (g_ssldump)
                    outLog(console_base::C_WARN, clean_string((const char*)m_data.As<Buffer>()->data(), len));
                return next();
            }

            m_sock->m_write_lock.lock();

            m_sock->m_out.Release();
            ERR_clear_error();
            m_state = SSL_get_error(m_sock->m_tls,
                SSL_write(m_sock->m_tls, m_data.As<Buffer>()->data(), len));
            if (m_state == SSL_ERROR_SSL) {
                m_sock->m_write_lock.unlock();
                return openssl_error();
            }

            if (m_sock->m_out) {
                m_out = m_sock->m_out;
                m_sock->m_write_lock.unlock();
                return m_sock->m_stream->writeBuffer(m_out, next(write));
            } else
                m_sock->m_write_lock.unlock();

            if (m_state == SSL_ERROR_NONE)
                return next(write);

            return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_STREAM_DESTROYED").with_message("write failed");
        }

        result_t lock(exlib::Locker& l, AsyncEvent* pThis)
        {
            return l.lock(pThis) ? result_t() : result_t::pending();
        }

    public:
        obj_ptr<TLSSocket> m_sock;
        obj_ptr<Buffer_base> m_data;
        obj_ptr<Buffer_base> m_out;
        int32_t m_state = SSL_ERROR_WANT_WRITE;
    };

    result_t hr = is_ready();
    if (hr.failed())
        return hr;

    if (ac.isSync())
        return result_t::nosync();

    return (new AsyncWrite(this, data, std::move(ac)))->post(result_t());
}

result_t TLSSocket::flush(AsyncHandle ac)
{
    return result_t();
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
    retVal = m_timeout;
    return result_t();
}

result_t TLSSocket::set_timeout(int32_t newVal)
{
    m_timeout = newVal;

    obj_ptr<Socket_base> transport = transport_socket(m_stream);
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

    obj_ptr<Socket_base> transport = transport_socket(m_stream);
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

    obj_ptr<Socket_base> transport = transport_socket(m_stream);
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

    obj_ptr<Socket_base> transport = transport_socket(m_stream);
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

    obj_ptr<Socket_base> transport = transport_socket(m_stream);
    if (transport) {
        obj_ptr<Socket_base> tmp;
        transport->setNoDelay(noDelay, tmp);
    }

    return result_t();
}

result_t TLSSocket::shutdownWrite(AsyncHandle ac)
{
    // A closed or unconnected session has nothing left to half-close:
    // end() completes instead of reporting the state error.
    if (m_closed.value() != 0 || !m_stream)
        return result_t();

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
            m_sock->m_write_lock.unlock(this);
        }

    public:
        ON_STATE(AsyncShutdown, try_lock)
        {
            return lock(m_sock->m_write_lock, next(write));
        }

        ON_STATE(AsyncShutdown, write)
        {
            m_sock->m_out.Release();
            if (m_state != SSL_ERROR_WANT_WRITE)
                return next(shutdown_transport);

            ERR_clear_error();
            m_state = SSL_get_error(m_sock->m_tls, SSL_shutdown(m_sock->m_tls));
            if (m_sock->m_out)
                return m_sock->m_stream->writeBuffer(m_sock->m_out, next(write));

            return next(shutdown_transport);
        }

        ON_STATE(AsyncShutdown, shutdown_transport)
        {
            // The TLS write side is closed (close_notify flushed); half-close
            // the transport too, so the peer sees the FIN and can finish its
            // own direction while this side keeps reading.
            AsyncStreamBase* base = dynamic_cast<AsyncStreamBase*>(m_sock->m_stream.get());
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
        int32_t m_state = SSL_ERROR_WANT_WRITE;
    };

    return (new AsyncShutdown(this, std::move(ac)))->post(result_t());
}

result_t TLSSocket::close(AsyncHandle ac)
{
    class AsyncClose : public AsyncState {
    public:
        AsyncClose(TLSSocket* sock, AsyncHandle ac)
            : AsyncState(ac)
            , m_sock(sock)
        {
            init(try_lock);
        }

        ~AsyncClose()
        {
            m_sock->m_write_lock.unlock(this);
        }

    public:
        ON_STATE(AsyncClose, try_lock)
        {
            return lock(m_sock->m_write_lock, next(write));
        }

        ON_STATE(AsyncClose, write)
        {
            m_sock->m_out.Release();
            if (m_state != SSL_ERROR_WANT_WRITE)
                return next(close_transport);

            ERR_clear_error();
            m_state = SSL_get_error(m_sock->m_tls, SSL_shutdown(m_sock->m_tls));
            if (m_sock->m_out)
                return m_sock->m_stream->writeBuffer(m_sock->m_out, next(write));

            return next(close_transport);
        }

        ON_STATE(AsyncClose, close_transport)
        {
            // SSL_shutdown only writes the close_notify; the raw connection
            // keeps its descriptor until it is closed too, which left every
            // closed TLS client socket in CLOSE_WAIT for the life of the
            // process.
            if (m_sock->m_stream)
                return m_sock->m_stream->close(next());

            return next();
        }

        result_t lock(exlib::Locker& l, AsyncEvent* pThis)
        {
            return l.lock(pThis) ? result_t() : result_t::pending();
        }

    public:
        obj_ptr<TLSSocket> m_sock;
        int32_t m_state = SSL_ERROR_WANT_WRITE;
    };

    // close() is idempotent: the stream's own autoDestroy may already have
    // closed the session (for example after the peer's close_notify), and a
    // later explicit close() is a no-op rather than an error.
    cancelConnectEvent();

    if (m_closed.value() != 0)
        return result_t();

    if (!m_stream)
        return result_t();

    // A synchronous call only declares the intent; the async phase (same
    // thread, after the glue re-enters) owns the state transition and the
    // shutdown machine.
    if (ac.isSync())
        return result_t::nosync();

    if (m_closed.CompareAndSwap(0, 1) != 0)
        return result_t();

    return (new AsyncClose(this, std::move(ac)))->post(result_t());
}

int TLSSocket::Write(const char* data, int len)
{
    BIO_clear_retry_flags(m_bio_out);
    if (m_out) {
        BIO_set_retry_write(m_bio_out);
        return 0;
    }

    m_out = new Buffer((const unsigned char*)data, len);
    return len;
}

int TLSSocket::Read(char* out, int len)
{
    BIO_clear_retry_flags(m_bio_in);
    if (!std::get<obj_ptr<Buffer_base>>(m_in)) {
        BIO_set_retry_read(m_bio_in);
        return 0;
    }

    const unsigned char* data = std::get<obj_ptr<Buffer_base>>(m_in).As<Buffer>()->data();
    int n = std::get<obj_ptr<Buffer_base>>(m_in).As<Buffer>()->length();
    if (len > n - m_inpos)
        len = n - m_inpos;

    memcpy(out, data + m_inpos, len);

    m_inpos += len;
    if (m_inpos >= n) {
        m_in = obj_ptr<Buffer_base>();
        m_inpos = 0;
    }

    return len;
}

}
