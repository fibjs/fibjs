/*
 * TLSSocket.h
 *
 *  Created on: Mar 4, 2024
 *      Author: lion
 */

#pragma once

#include "ifs/TLSSocket.h"
#include "ifs/SecureContext.h"
#include "crypto_util.h"
#include "AsyncStream.h"

namespace fibjs {

class SecureContext;

// Whether the TLSSocket owning this SSL connection is no longer connecting
// (close/abort requested); matches the SNI callback cancellation check.
bool tls_socket_is_closing(SSL* ssl);

enum TLSSocketState {
    tls_state_init = 0,
    tls_state_connecting = 1,
    tls_state_connected = 2,
    tls_state_closing = 3,
    tls_state_closed = 4,
    tls_state_failed = 5
};

class TLSSocket : public AsyncStream<TLSSocket_base> {
    FIBER_FREE();

public:
    TLSSocket()
    {
        m_needsConnect = true;
    }

public:
    // TLSSocket_base
    virtual result_t connect(Stream_base* socket, exlib::string server_name, AsyncHandle ac);
    virtual result_t connect(Stream_base* socket, v8::Local<v8::Function> connectListener, AsyncHandle ac);
    virtual result_t connect(Stream_base* socket, exlib::string server_name, v8::Local<v8::Function> connectListener, AsyncHandle ac);
    virtual result_t accept(Stream_base* socket, AsyncHandle ac);

    // Whether a 'connect' listener turns this socket into an event-mode
    // connection (the tls.connect listener forms).
    bool hasConnectListener() const
    {
        return m_connect_event;
    }
    virtual result_t get_stream(obj_ptr<Stream_base>& retVal);
    virtual result_t getProtocol(exlib::string& retVal);
    virtual result_t getX509Certificate(obj_ptr<X509Certificate_base>& retVal);
    virtual result_t getPeerX509Certificate(obj_ptr<X509Certificate_base>& retVal);
    virtual result_t get_secureContext(obj_ptr<SecureContext_base>& retVal);
    virtual result_t get_remoteAddress(exlib::string& retVal);
    virtual result_t get_remotePort(int32_t& retVal);
    virtual result_t get_localAddress(exlib::string& retVal);
    virtual result_t get_localPort(int32_t& retVal);
    virtual result_t get_alpnProtocol(exlib::string& retVal);
    virtual result_t isSessionReused(bool& retVal);
    virtual result_t get_timeout(int32_t& retVal);
    virtual result_t set_timeout(int32_t newVal);
    virtual result_t setTimeout(int32_t timeout, obj_ptr<TLSSocket_base>& retVal);
    virtual result_t setTimeout(int32_t timeout, v8::Local<v8::Function> callback, obj_ptr<TLSSocket_base>& retVal);
    virtual result_t setKeepAlive(bool enable, int32_t initialDelay, obj_ptr<TLSSocket_base>& retVal);
    virtual result_t setNoDelay(bool noDelay, obj_ptr<TLSSocket_base>& retVal);

public:
    // Stream_base
    virtual result_t get_fd(int32_t& retVal);
    virtual result_t readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac);
    virtual result_t flush(AsyncHandle ac);
    virtual result_t close(AsyncHandle ac);
    virtual result_t validateShutdownWrite() override;
    virtual result_t shutdownWrite(AsyncHandle ac);

public:
    int Write(const char* data, int len);
    int Read(char* out, int len);

public:
    result_t init(SecureContext_base* context);
    // Snapshot the negotiated TLS metadata while the SSL* is exclusively owned
    // (handshake completion, under m_write_lock). JS getters then read the
    // immutable snapshot instead of touching OpenSSL from another thread.
    void capture_metadata_locked();

    const exlib::string& session_key() const { return m_sessionKey; }
    SecureContext* session_context();
    void set_session_extra(const exlib::string& extra) { m_sessionExtra = extra; }
    void set_session_target(const exlib::string& host, int32_t port)
    {
        m_sessionHost = host;
        m_sessionPort = port;
    }

    static TLSSocket* FromBIO(BIO* bio)
    {
        return static_cast<TLSSocket*>(BIO_get_data(bio));
    }

    // Publish/read the transport handle safely across the handshake thread and
    // JS getters/abort paths.
    obj_ptr<Stream_base> stream_snapshot() const;
    void set_stream(Stream_base* stream);
    void clear_stream();

    int32_t tls_state() const { return m_state.value(); }
    bool is_connected_state() const { return m_state.value() == tls_state_connected; }
    bool cas_tls_state(int32_t from, int32_t to) { return m_state.CompareAndSwap(from, to) == from; }
    result_t prepare_connect(AsyncHandle& ac);
    result_t begin_close(int32_t& prev);

    // BIO buffer helpers. All access is performed while the caller holds
    // m_write_lock; retired buffers are released by the lock owner outside the
    // lock via take_retired_locked().
    void publish_input_locked(obj_ptr<Buffer_base>& input);
    void retire_in_locked();
    void retire_out_locked();
    void retire_locked(const obj_ptr<Buffer_base>& buf);
    obj_ptr<Buffer_base> take_out_locked();
    void take_retired_locked(std::vector<obj_ptr<Buffer_base>>& out);

private:
    result_t is_ready()
    {
        int32_t st = m_state.value();
        if (st == tls_state_init || st == tls_state_connecting)
            return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_SOCKET_NOT_CONNECTED").with_message("socket not connected.");

        if (m_closed.value() != 0 || st == tls_state_closing || st == tls_state_closed || st == tls_state_failed)
            return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("socket closed.");

        if (!stream_snapshot())
            return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_SOCKET_NOT_CONNECTED").with_message("socket not connected.");

        return result_t();
    }

    result_t is_not_connected()
    {
        int32_t st = m_state.value();
        if (st == tls_state_init)
            return result_t();

        if (st == tls_state_connecting || st == tls_state_connected)
            return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_SOCKET_ALREADY_CONNECTED").with_message("socket already connected.");

        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("socket closed.");
    }

public:
    obj_ptr<Stream_base> m_stream;
    obj_ptr<SecureContext_base> m_ctx;
    BIO *m_bio_in = nullptr, *m_bio_out = nullptr;
    SSLPointer m_tls;

public:
    obj_ptr<Buffer_base> m_in;
    std::vector<unsigned char> m_outBuf;
    int32_t m_inpos = 0;
    exlib::atomic m_eof = 0;
    exlib::atomic m_readClosed = 0;
    exlib::atomic m_timeout = 0;
    exlib::atomic m_timeoutSet = 0;
    exlib::atomic m_closed;
    exlib::atomic m_noDelay = -1;
    exlib::atomic m_keepAlive = -1;
    exlib::atomic m_keepAliveInitialDelay = 0;
    exlib::string m_sessionHost;
    int32_t m_sessionPort = 0;
    exlib::string m_sessionKey;
    exlib::string m_sessionExtra;
    exlib::atomic m_state = tls_state_init;
    exlib::atomic m_connectSyncToken = 0;
    exlib::atomic m_writeShutdown = 0;
    // Set only when end() shuts the write side down; close() reuses
    // m_writeShutdown as a shutdown guard, so write() cannot treat that guard
    // as end() once the socket has closed.
    exlib::atomic m_writeEnded = 0;

    // Retired BIO buffers, protected by m_write_lock.
    std::vector<obj_ptr<Buffer_base>> m_retired;

private:
    mutable exlib::spinlock m_stream_lock;

public:
    exlib::Locker m_read_lock;
    exlib::Locker m_write_lock;

private:
    obj_ptr<X509Certificate_base> m_cert;
    obj_ptr<X509Certificate_base> m_peer_cert;

    mutable exlib::spinlock m_meta_lock;
    bool m_metaCaptured = false;
    bool m_sessionReused = false;
    exlib::string m_protocol;
    exlib::string m_alpnProtocol;
};

int tls_socket_session_new_cb(SSL* ssl, SSL_SESSION* session);
}
