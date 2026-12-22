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
    Http2Stream(Http2Session* session, int32_t stream_id);
    ~Http2Stream();

    // AsyncStreamBase hook: emit close after the readable side finishes when
    // the local send side is already ended (normal duplex completion).
    virtual bool shouldEmitCloseAfterReadEnd() override;
    // AsyncStreamBase hook: emit close after end() has delivered 'finish' when
    // both directions have ended.
    virtual bool shouldEmitCloseAfterEnd() override;
    virtual void emitCloseAfterEnd(Stream_base* stream, bool hadError) override;
    virtual bool shouldEmitCloseAfterEndHadError() override;
    virtual void onCloseEmitted() override;
    // HTTP/2 events are delivered through the session's single ordered event
    // queue, never through an EventScope.
    virtual bool allowEventScope() override
    {
        return false;
    }
    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func) override;
    virtual bool deliverEvent(Stream_base* stream, const exlib::string& ev,
        Variant* args, int32_t argCount,
        const std::function<void()>& on_done, result_t& hr) override;
    virtual bool deliverError(Stream_base* stream, result_t err,
        bool only_if_listened, result_t& hr) override;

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
    // Called by Http2Session when headers are received
    void onHeaders(obj_ptr<NObject> headers);
    // Called by Http2Session when stream is closed
    void onClose(uint32_t error_code);
    // Called by Http2Session when the whole session fails with an error
    void onCloseError(const result_t& err);
    void emitCloseOrdered(bool hadError);
    void emitCloseNow(bool hadError);
    void emitFinishEvent();
    void emitStreamError(const result_t& err);
    result_t completeLocalClose(bool had_rac, result_t ret);
    size_t queuedBytes();
    void setRequestMethod(const exlib::string& method) { m_request_method = method; }
    bool getCloseError(result_t& err);
    // Called by Http2Session when trailers are received; defers delivery to
    // the read path so trailers precede EOF/close when a consumer is active.
    void onTrailers(obj_ptr<NObject> headers);
    // Route stream events through the session event queue so cross-event
    // ordering is global FIFO.
    void postEvent(exlib::string ev, Variant* args = nullptr, int32_t argCount = 0)
    {
        postStreamEvent(static_cast<Stream_base*>(this), std::move(ev), args, argCount);
    }
    void postErrorEvent(result_t err, bool only_if_listened = false)
    {
        postStreamError(static_cast<Stream_base*>(this), std::move(err), only_if_listened);
    }
    // Abort/cancel a stream from the application side: send RST_STREAM and
    // tear down local state/accounting immediately.
    void abortStream(int32_t code);
    // Called by Http2Session when END_STREAM flag is received
    void onEnd();

    // Wait for response headers to arrive (async, blocks fiber)
    result_t waitHeaders(AsyncHandle ac);

public:
    obj_ptr<Http2Session> m_session;
    int32_t m_stream_id;

    std::atomic<bool> m_closed { false };
    std::atomic<bool> m_destroyed { false };
    std::atomic<uint32_t> m_error_code { 0 };
    std::atomic<bool> m_has_close_error { false };
    std::atomic<bool> m_close_enqueued { false };
    std::atomic<bool> m_memory_reset_sent { false };
    std::atomic<bool> m_session_close_tracked { false };
    std::atomic<bool> m_local_destroy { false };
    std::atomic<bool> m_auto_drained { false };
    result_t m_close_error;
    exlib::string m_request_method;

    obj_ptr<NObject> m_headers;
    exlib::spinlock m_headers_lock;
    AsyncHandle m_headers_ac;

    // Read buffer management (receiving DATA frames)
    exlib::Locker m_read_lock;
    exlib::spinlock m_recv_lock;
    std::list<obj_ptr<Buffer_base>> m_recv_queue;
    AsyncHandle m_recv_ac;
    std::atomic<bool> m_recv_end { false };
    // Payload bytes currently queued for the application (sum of m_recv_queue).
    size_t m_queued_bytes = 0;
    // Payload bytes in m_recv_queue not yet reported to nghttp2's stream
    // window; and the portion still charged to the session inbound budget.
    size_t m_window_uncredited = 0;
    size_t m_session_accounted_bytes = 0;
    bool m_wait_exact = false;

    // Trailers waiting for delivery after all queued body data has been read.
    bool m_trailers_pending = false;
    obj_ptr<NObject> m_pending_trailers;
    // Serializes trailers event posting with close event posting so a close
    // from another thread cannot overtake a trailers event that has already
    // been claimed.
    exlib::spinlock m_trailers_emit_lock;
    bool emitPendingTrailers();
    bool emitPendingTrailersLocked();
    // True after a trailers event was queued on the session event queue and
    // before its queued item dispatches. A close emitted from another path
    // (for example drainOutputLocked after recv) must queue behind it.
    std::atomic<bool> m_trailers_queued { false };

    // Whether a pull (readBuffer) consumer has started reading this stream.
    std::atomic<bool> m_read_started { false };

    // True between submitting an endStream request and delivering the queued
    // finish event (R6-02). Close emission waits for the pending finish.
    std::atomic<bool> m_finish_scheduled { false };

    // Optional timeout for internal HttpClient requests (0 = disabled).
    int32_t m_timeout_ms = 0;
    obj_ptr<Http2WaitTimer> m_recv_timer;
    obj_ptr<Http2WaitTimer> m_headers_timer;

    // Send buffer management (outgoing body DATA frames)
    exlib::spinlock m_send_lock;
    exlib::string m_send_data;
    size_t m_send_offset = 0;
    std::atomic<bool> m_send_end { false };
    std::list<AsyncHandle> m_send_waiters;

    // Outgoing trailers (protected by m_send_lock). The arena is kept until
    // the data provider reports EOF; the session drain loop then submits
    // nghttp2_submit_trailer() after all body DATA frames are queued.
    bool m_trailers_set = false;
    bool m_trailers_ready = false;
    bool m_trailers_submitted = false;
    std::unique_ptr<Http2HeaderArena> m_send_trailers;
    bool takeReadyTrailers(std::unique_ptr<Http2HeaderArena>& arena);

    // Wake all pending read/header/write waiters with an error/EOF.
    void failWaiters(result_t err);
    void drainRecvQueue();
    void cancelReadTimer();
    void cancelHeadersTimer();
    void tryEmitCloseAfterRead(bool hadError = false);
    // Drop queued request payload for an unread server request and queue the
    // matching 'end' event before its close (Node auto-drains unread bodies).
    void autoDrainUnreadRequest();
    // Local hard teardown shared by destroy() sync/async paths (idempotent).
    void destroyInternal(uint32_t rst_code = 0, bool had_error = false);

public:
    // Ensure a server response HEADERS block exists before writing/ending.
    // Caller must hold m_session->m_io_lock.
    result_t ensureResponseLocked();

public:
    std::atomic<bool> m_response_sent { false };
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
