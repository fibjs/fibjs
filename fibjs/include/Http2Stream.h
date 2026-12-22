/*
 * Http2Stream.h
 *
 *  Created on: Mar 21, 2026
 *      Author: lion
 */

#pragma once

#include "ifs/Http2Stream.h"
#include "AsyncStream.h"
#include "SimpleObject.h"
#include "Buffer.h"
#include "Fiber.h"
#include <list>
#include <atomic>
#include <memory>

namespace fibjs {

class Http2Session;
class Http2WaitTimer;
class Http2HeaderArena;

class Http2Stream : public AsyncStream<Http2Stream_base> {
    FIBER_FREE();

public:
    enum class ReadState { Open, RemoteEnded, Ended };
    enum class WriteState { Open, LocalEnded, Finished, Failed };
    enum class CloseState { Open, PeerClosed, Deferred, Queued };
    enum class TermCause {
        None, PeerReset, SessionFail, TransportEof, LocalReset,
        LocalDestroy, LocalCloseGraceful, LocalCloseCancel
    };
    enum class ReadMode { Unread, Pull, Stream };
    enum class TrailersState { None, Pending, Delivered };

    // Single source of truth for stream lifecycle. Protected by m_state_lock.
    // Lock order: m_recv_lock -> m_state_lock (never take m_recv_lock while
    // holding m_state_lock).
    struct StreamState {
        bool headers_sent = false;
        ReadState read = ReadState::Open;
        WriteState write = WriteState::Open;
        CloseState close = CloseState::Open;
        TermCause cause = TermCause::None;
        ReadMode mode = ReadMode::Unread;
        TrailersState trailers = TrailersState::None;
        obj_ptr<NObject> trailer_block;
        bool peer_reset = false;
        // Peer sent a clean RST_STREAM(NO_ERROR) after END_STREAM: the write
        // side is discarded/settled without an error, matching Node's
        // STREAM_FLAGS_CLEAN_REQUEST_RESET. Kept separate from WriteState so
        // no 'finish' event is fabricated when the user never called end().
        bool clean_request_reset = false;
        // Write side finished before the stream had a JS wrapper (internal
        // HttpClient response streams). Emit the one-shot 'finish' when the
        // first JS listener is registered while close is still pending.
        bool finish_pending = false;
        // Any JS listener was registered on the stream. Used to defer passive
        // empty-body settlement for internal streams until a consumer exists.
        bool has_event_listener = false;
        result_t close_error;
        bool delivering_data = false;
        bool nghttp2_closed = false;
    };

public:
    Http2Stream(Http2Session* session, int32_t stream_id);
    ~Http2Stream();

    // HTTP/2 events use the session's single ordered event queue and HTTP/2
    // owns the full stream lifecycle (no EventScope, no generic reader/end
    // auto-close).
    virtual bool allowEventScope() override
    {
        return false;
    }
    virtual bool ownsCloseLifecycle() override
    {
        return true;
    }
    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func) override;
    virtual bool deliverEvent(Stream_base* stream, const exlib::string& ev,
        Variant* args, int32_t argCount,
        const std::function<void()>& on_done, result_t& hr) override;
    virtual bool deliverError(Stream_base* stream, result_t err,
        bool only_if_listened, result_t& hr) override;
    virtual result_t resume(obj_ptr<Stream_base>& retVal) override;

    // Per-request timeout support used by HttpClient internal streams.
    void set_request_timeout(int32_t timeout_ms)
    {
        m_timeout_ms = timeout_ms;
    }
    bool hasReadableOrClosed();
    void failReadTimeout();
    void failHeadersTimeout();

public:
    // Http2Stream_base
    virtual result_t get_id(int32_t& retVal);
    virtual result_t get_closed(bool& retVal);
    virtual result_t get_destroyed(bool& retVal);
    virtual result_t get_headers(HeaderMap& retVal);
    obj_ptr<NObject> getHeadersSnapshot();
    virtual result_t respond(HeaderMap& headers);
    virtual result_t additionalHeaders(HeaderMap& headers);
    virtual result_t sendTrailers(HeaderMap& headers);
    virtual result_t rstStream(int32_t code);

public:
    // Stream_base
    virtual result_t get_fd(int32_t& retVal);
    virtual result_t readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac);
    virtual result_t flush(AsyncHandle ac);
    virtual result_t close(AsyncHandle ac);
    virtual result_t destroy(v8::Local<v8::Value> err, obj_ptr<Stream_base>& retVal, AsyncHandle ac);

public:
    // Half-close the local send side (called by AsyncStream::end() after the
    // queued writes drained). Leaves the read side open so the response can
    // still be read.
    virtual result_t shutdownWrite(AsyncHandle ac);

public:
    // Called by Http2Session when DATA frames arrive; returns payload bytes
    // that should immediately be credited to the stream flow-control window
    // (when an exact read is waiting for more data).
    size_t onData(const uint8_t* data, size_t len);
    size_t onDataBuffer(obj_ptr<Buffer_base> buf);
    // Called by Http2Session's single header decision point.
    void onHeaders(obj_ptr<NObject> headers);
    void onTrailers(obj_ptr<NObject> headers);
    void onEnd();
    // Protocol callback: nghttp2 on_stream_close(error_code).
    void onPeerClose(uint32_t error_code);
    // Frame callback: the peer sent RST_STREAM.
    void onPeerReset();
    // Session teardown: failed error => SessionFail, empty => TransportEof.
    void onSessionTerminate(const result_t& err);
    // Client request HEADERS were submitted with endStream.
    void onRequestSubmitted(bool endStream);
    // Local reset (abort/rstStream/timeout) and destroy().
    void terminateLocalReset(int32_t code, result_t err);
    size_t queuedBytes();
    void setRequestMethod(const exlib::string& method) { m_request_method = method; }
    bool getCloseError(result_t& err);

    // Lifecycle queries (thread-safe snapshots).
    bool isClosed() const;
    bool isDestroyed() const;
    bool isRemoteEnded() const;
    bool isLocalEnded() const;
    bool isReadStarted() const;
    bool isLocalDestroyed() const;
    bool hasResponseSent() const;

    // Abort/cancel a stream from the application side: send RST_STREAM and
    // tear down local state/accounting immediately.
    void abortStream(int32_t code);

    // Wait for response headers to arrive (async, blocks fiber)
    result_t waitHeaders(AsyncHandle ac);

public:
    obj_ptr<Http2Session> m_session;
    int32_t m_stream_id;

    mutable exlib::spinlock m_state_lock;
    StreamState m_state;

    std::atomic<bool> m_memory_reset_sent { false };
    exlib::string m_request_method;

    obj_ptr<NObject> m_headers;
    exlib::spinlock m_headers_lock;
    AsyncHandle m_headers_ac;

    // Read buffer management (receiving DATA frames)
    exlib::Locker m_read_lock;
    exlib::spinlock m_recv_lock;
    std::list<obj_ptr<Buffer_base>> m_recv_queue;
    AsyncHandle m_recv_ac;
    // Payload bytes currently queued for the application (sum of m_recv_queue).
    size_t m_queued_bytes = 0;
    // Payload bytes in m_recv_queue not yet reported to nghttp2's stream
    // window; and the portion still charged to the session inbound budget.
    size_t m_window_uncredited = 0;
    size_t m_session_accounted_bytes = 0;
    bool m_wait_exact = false;

    // Optional timeout for internal HttpClient requests (0 = disabled).
    int32_t m_timeout_ms = 0;
    obj_ptr<Http2WaitTimer> m_recv_timer;
    obj_ptr<Http2WaitTimer> m_headers_timer;

    // Send buffer management (outgoing body DATA frames)
    exlib::spinlock m_send_lock;
    exlib::string m_send_data;
    size_t m_send_offset = 0;
    std::list<AsyncHandle> m_send_waiters;

    // Outgoing trailers (protected by m_send_lock). The arena is kept until
    // the data provider reports EOF; the session drain loop then submits
    // nghttp2_submit_trailer() after all body DATA frames are queued.
    bool m_trailers_set = false;
    bool m_trailers_ready = false;
    bool m_trailers_submitted = false;
    std::unique_ptr<Http2HeaderArena> m_send_trailers;
    bool takeReadyTrailers(std::unique_ptr<Http2HeaderArena>& arena);

private:
    friend class Http2Session;

    // Internal state-machine operations.
    void markLocalEnded();
    void finishWrite();
    void failTimeout(bool headers);
    void terminate(TermCause cause, result_t err,
        bool has_js_error = false, v8::Local<v8::Value> js_err = v8::Local<v8::Value>());
    void progressLifecycle();
    void flushTrailersIfReady();
    void queueCloseLocked(bool had_error);
    void queueEndLocked();
    void queueErrorLocked(result_t err);
    bool queuePendingTrailersLocked();
    void afterCloseQueued();
    void drainRecvQueue();
    void cancelReadTimer();
    void cancelHeadersTimer();
    bool settleCloseLocked();
    bool completeReadLocked();
    bool isWriteSettledLocked() const
    {
        return m_state.write == WriteState::Finished
            || m_state.clean_request_reset;
    }

public:
    // Ensure a server response HEADERS block exists before writing/ending.
    // Caller must hold m_session->m_io_lock.
    result_t ensureResponseLocked();
};

class Http2WaitTimer : public obj_base, public exlib::Task_base {
public:
    Http2WaitTimer(Http2Stream* stream, int32_t ms, bool headers);
    void cancel();
    virtual void resume() override;

private:
    obj_ptr<Http2Stream> m_stream;
    bool m_headers;
    std::atomic<bool> m_cancelled { false };
    std::atomic<bool> m_finished { false };
};

} /* namespace fibjs */
