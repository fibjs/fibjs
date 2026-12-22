/*
 * Http2Session.h
 *
 *  Created on: Mar 21, 2026
 *      Author: lion
 */

#pragma once

#include "ifs/Http2Session.h"
#include "EventScope.h"
#include "ifs/Stream.h"
#include "ifs/TLSSocket.h"
#include "Http2Stream.h"
#include <nghttp2/nghttp2.h>
#include <map>
#include <atomic>
#include <list>
#include <mutex>
#include <chrono>
#include <functional>
#include <memory>
#include <vector>

namespace fibjs {

// Thread-safe wrapper around nghttp2_session with spinlock protection
class NgHttp2Handler {
public:
    NgHttp2Handler()
        : m_session(nullptr)
    {
    }

    ~NgHttp2Handler()
    {
        if (m_session) {
            nghttp2_session_del(m_session);
            m_session = nullptr;
        }
    }

    int init_server(nghttp2_session_callbacks* callbacks, void* user_data, nghttp2_option* option)
    {
        return option ? nghttp2_session_server_new2(&m_session, callbacks, user_data, option)
                      : nghttp2_session_server_new(&m_session, callbacks, user_data);
    }

    int init_client(nghttp2_session_callbacks* callbacks, void* user_data, nghttp2_option* option)
    {
        return option ? nghttp2_session_client_new2(&m_session, callbacks, user_data, option)
                      : nghttp2_session_client_new(&m_session, callbacks, user_data);
    }

    void del()
    {
        m_lock.lock();
        if (m_session) {
            nghttp2_session_del(m_session);
            m_session = nullptr;
        }
        m_lock.unlock();
    }

    int submit_settings(const nghttp2_settings_entry* iv, size_t niv)
    {
        m_lock.lock();
        int rv = m_session ? nghttp2_submit_settings(m_session, NGHTTP2_FLAG_NONE, iv, niv) : NGHTTP2_ERR_INVALID_STATE;
        m_lock.unlock();
        return rv;
    }

    int32_t submit_request(const nghttp2_nv* nva, size_t nvlen,
        const nghttp2_data_provider* data_prd)
    {
        m_lock.lock();
        int32_t rv = m_session ? nghttp2_submit_request(m_session, nullptr, nva, nvlen, data_prd, nullptr) : NGHTTP2_ERR_INVALID_STATE;
        m_lock.unlock();
        return rv;
    }

    int submit_response(int32_t stream_id, const nghttp2_nv* nva, size_t nvlen,
        const nghttp2_data_provider* data_prd)
    {
        m_lock.lock();
        int rv = m_session ? nghttp2_submit_response(m_session, stream_id, nva, nvlen, data_prd) : NGHTTP2_ERR_INVALID_STATE;
        m_lock.unlock();
        return rv;
    }

    int submit_headers(int32_t stream_id, const nghttp2_nv* nva, size_t nvlen)
    {
        m_lock.lock();
        int rv = m_session ? nghttp2_submit_headers(m_session, NGHTTP2_FLAG_NONE,
            stream_id, nullptr, nva, nvlen, nullptr) : NGHTTP2_ERR_INVALID_STATE;
        m_lock.unlock();
        return rv;
    }

    int submit_trailer(int32_t stream_id, const nghttp2_nv* nva, size_t nvlen)
    {
        m_lock.lock();
        int rv = m_session ? nghttp2_submit_trailer(m_session, stream_id, nva, nvlen) : NGHTTP2_ERR_INVALID_STATE;
        m_lock.unlock();
        return rv;
    }

    int submit_rst_stream(int32_t stream_id, uint32_t error_code)
    {
        m_lock.lock();
        int rv = m_session ? nghttp2_submit_rst_stream(m_session, NGHTTP2_FLAG_NONE, stream_id, error_code) : NGHTTP2_ERR_INVALID_STATE;
        m_lock.unlock();
        return rv;
    }

    int submit_goaway(int32_t last_stream_id, uint32_t error_code,
        const uint8_t* opaque_data = nullptr, size_t opaque_data_len = 0)
    {
        m_lock.lock();
        int rv = m_session ? nghttp2_submit_goaway(m_session, NGHTTP2_FLAG_NONE,
            last_stream_id, error_code, opaque_data, opaque_data_len) : NGHTTP2_ERR_INVALID_STATE;
        m_lock.unlock();
        return rv;
    }

    int resume_data(int32_t stream_id)
    {
        m_lock.lock();
        int rv = m_session ? nghttp2_session_resume_data(m_session, stream_id) : NGHTTP2_ERR_INVALID_STATE;
        m_lock.unlock();
        return rv;
    }

    int consume_stream(int32_t stream_id, size_t len)
    {
        m_lock.lock();
        int rv = m_session ? nghttp2_session_consume_stream(m_session, stream_id, len) : NGHTTP2_ERR_INVALID_STATE;
        m_lock.unlock();
        return rv;
    }

    int set_local_window_size(int32_t stream_id, int32_t window_size)
    {
        m_lock.lock();
        int rv = m_session ? nghttp2_session_set_local_window_size(m_session, NGHTTP2_FLAG_NONE, stream_id, window_size) : NGHTTP2_ERR_INVALID_STATE;
        m_lock.unlock();
        return rv;
    }

    int submit_ping(const uint8_t* opaque_data)
    {
        m_lock.lock();
        int rv = m_session ? nghttp2_submit_ping(m_session, NGHTTP2_FLAG_NONE, opaque_data) : NGHTTP2_ERR_INVALID_STATE;
        m_lock.unlock();
        return rv;
    }

    int32_t get_last_proc_stream_id()
    {
        m_lock.lock();
        int32_t id = m_session ? (int32_t)nghttp2_session_get_last_proc_stream_id(m_session) : 0;
        m_lock.unlock();
        return id;
    }

    ssize_t recv(const uint8_t* data, size_t len)
    {
        // Lock is required: although recv is only called from readLoop,
        // its callbacks (post) post async tasks to the JS thread, and
        // those tasks may call submit_*/collect_output concurrently.
        // All post calls in callbacks are fire-and-forget (post_task),
        // so they never re-acquire m_lock — no deadlock risk.
        m_lock.lock();
        if (!m_session) {
            m_lock.unlock();
            return NGHTTP2_ERR_INVALID_STATE;
        }
        size_t off = 0;
        ssize_t rv = 0;

        while (off < len) {
            rv = nghttp2_session_mem_recv(m_session, data + off, len - off);
            if (rv < 0)
                break;
            if (rv == 0)
                break;
            off += (size_t)rv;
        }

        if (rv >= 0)
            rv = (ssize_t)off;
        m_lock.unlock();
        return rv;
    }

    ssize_t collect_output(exlib::string& output)
    {
        const uint8_t* data;
        ssize_t len;

        m_lock.lock();
        if (!m_session) {
            m_lock.unlock();
            return NGHTTP2_ERR_INVALID_STATE;
        }
        while ((len = nghttp2_session_mem_send(m_session, &data)) > 0)
            output.append((const char*)data, len);
        m_lock.unlock();

        return len;
    }

    uint32_t get_setting(bool remote, int32_t id)
    {
        m_lock.lock();
        uint32_t val = !m_session ? 0 : (remote
            ? nghttp2_session_get_remote_settings(m_session, (nghttp2_settings_id)id)
            : nghttp2_session_get_local_settings(m_session, (nghttp2_settings_id)id));
        m_lock.unlock();
        return val;
    }

    bool want_read()
    {
        m_lock.lock();
        bool want = m_session ? (nghttp2_session_want_read(m_session) != 0) : false;
        m_lock.unlock();
        return want;
    }

    operator bool() const
    {
        m_lock.lock();
        bool ok = m_session != nullptr;
        m_lock.unlock();
        return ok;
    }

private:
    nghttp2_session* m_session;
    mutable exlib::spinlock m_lock;
};

// One ordered chunk of nghttp2 output waiting for the single session writer.
class AsyncFlushItem : public exlib::linkitem {
public:
    AsyncFlushItem(obj_ptr<Buffer_base> buf)
        : m_buf(buf)
    {
    }

    obj_ptr<Buffer_base> m_buf;
};

// Stable storage for one outbound header block. nghttp2 is given the name/
// value pointers with NO_COPY flags; the arena must live until nghttp2 calls
// on_frame_send / on_frame_not_send for the corresponding HEADERS frame.
class Http2HeaderArena {
public:
    std::vector<exlib::string> names;
    std::vector<exlib::string> values;
    std::vector<nghttp2_nv> nva;

    void reserve(size_t n)
    {
        names.reserve(n);
        values.reserve(n);
    }

    void build()
    {
        nva.clear();
        // Names and values must stay in lockstep; all builders add both
        // together. Guard against a future caller breaking that invariant
        // instead of indexing past the shorter vector.
        if (names.size() != values.size())
            return;
        nva.resize(names.size());
        for (size_t i = 0; i < names.size(); i++) {
            nva[i] = {
                (uint8_t*)names[i].c_str(),
                (uint8_t*)values[i].c_str(),
                names[i].length(),
                values[i].length(),
                (uint8_t)(NGHTTP2_NV_FLAG_NO_COPY_NAME | NGHTTP2_NV_FLAG_NO_COPY_VALUE)
            };
        }
    }

    const uint8_t* key() const
    {
        return (!nva.empty() && nva[0].namelen > 0) ? nva[0].name : nullptr;
    }
};

class Http2Session;

// Bounded-timeout notifier for a cooperative write-drain waiter. It never
// blocks: the timer thread removes the waiter on timeout and resumes it with
// ERR_HTTP2_FLUSH_TIMEOUT.
class Http2WriteDrainTimer : public obj_base, public exlib::Task_base {
public:
    Http2WriteDrainTimer(Http2Session* session, uint64_t id, int32_t timeout_ms);
    ~Http2WriteDrainTimer();

    void cancel();
    virtual void resume() override;

private:
    obj_ptr<Http2Session> m_session;
    uint64_t m_id;
    std::atomic<bool> m_cancelled { false };
};

class Http2Session : public Http2Session_base {
    FIBER_FREE();

public:
    struct WriteDrainWaiter {
        uint64_t id = 0;
        AsyncHandle ac;
        obj_ptr<Http2WriteDrainTimer> timer;
        bool ignore_error = false;
    };

    Http2Session(bool is_server)
        : m_is_server(is_server)
    {
    }

    ~Http2Session() { }

public:
    virtual result_t stop()
    {
        return destroy();
    }

    // Http2Session_base
    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func);
    virtual result_t get_remoteSettings(obj_ptr<RemoteSettingsType>& retVal);
    virtual result_t get_localSettings(obj_ptr<LocalSettingsType>& retVal);
    virtual result_t get_destroyed(bool& retVal);
    virtual result_t get_closed(bool& retVal);
    virtual result_t get_alpnProtocol(exlib::string& retVal);
    virtual result_t get_socket(obj_ptr<Stream_base>& retVal);
    virtual result_t request(HeaderMap& headers, Http2RequestOptions* options, obj_ptr<Http2Stream_base>& retVal);
    virtual result_t goaway(int32_t code, int32_t lastStreamId);
    virtual result_t goaway(int32_t code, int32_t lastStreamId, Buffer_base* opaqueData);

    // Pure C++ request interface (no V8 access needed, safe for async threads)
    result_t request(const std::vector<std::pair<exlib::string, exlib::string>>& headers,
        bool endStream, obj_ptr<Http2Stream>& retVal);
    // Submit request with a pre-read body atomically under the session io lock.
    result_t requestWithBody(const std::vector<std::pair<exlib::string, exlib::string>>& headers,
        exlib::string body, obj_ptr<Http2Stream>& retVal);
    virtual result_t ping(int32_t& retVal, AsyncHandle ac);
    virtual result_t settings(Http2Settings* settings);
    virtual result_t close(AsyncHandle ac);
    virtual result_t destroy();

private:
    result_t submitPreparedRequest(std::unique_ptr<Http2HeaderArena> arena,
        bool endStream, exlib::string* body, bool wrap_stream, bool emit_finish,
        obj_ptr<Http2Stream>& retVal);

    // 中断：abort 底层传输 socket，使 readLoop 的 pending read 立刻返回。
    // 只中断，不做 isolate_unref()；释放点：asyncReadLoop 的终态 releaseRef()。
    void abortTransport();
    void abortRawTransport();

public:
    // Initialize session (client or server)
    result_t init(Stream_base* conn);

    // Start read/write loops
    void startLoops();

    // Signal that session readLoop has finished
    void signalDone()
    {
        m_done_lock.lock();
        AsyncHandle ac = std::move(m_done_ac);
        m_done_lock.unlock();
        if (ac)
            ac.post(result_t());
    }

    // Collect pending nghttp2 output into a buffer (no I/O)
    result_t collectPendingData(obj_ptr<Buffer_base>& buf);

    // Collect nghttp2 output and append to the ordered write queue.
    // Caller must hold m_io_lock.
    result_t drainOutputLocked();

    // Drain nghttp2 output into the ordered writer and wait cooperatively for
    // the write queue to become idle. Returns synchronously when already idle
    // (or on a synchronous drain failure unless ignore_error is set); otherwise
    // takes ownership of ac and resumes it when the writer drains/fails or the
    // timeout expires. Never blocks the calling OS thread.
    result_t waitWriteDrain(int32_t timeout_ms, AsyncHandle ac, bool ignore_error = false);

    // Post async flush of pending nghttp2 output (safe from any thread)
    void asyncFlushOutput();

    // Enqueue a write item (starts writer if queue was empty)
    void enqueueFlush(AsyncFlushItem* item);

    // Register a header arena for an already-submitted HEADERS frame; release
    // happens in on_frame_send / on_frame_not_send or at teardown.
    void registerHeaderArena(std::unique_ptr<Http2HeaderArena> arena);

    // Flow control / inbound accounting
    result_t advanceStreamWindow(int32_t stream_id, size_t n);
    void addInboundBytes(size_t n);
    void subInboundBytes(size_t n);
    bool waitForRemoteSettings(int32_t timeout_ms,
        const std::function<bool()>& is_aborted = nullptr,
        bool* out_aborted = nullptr);
    bool hasActiveStreams();

    // Track GOAWAY frames submitted by the application so an internally
    // generated terminating GOAWAY (protocol error) can be distinguished.
    void expectUserGoaway() { m_expected_goaway.fetch_add(1, std::memory_order_relaxed); }
    void onGoawayFrameSent();
    void onGoawayFrameNotSent();

    // Fail the whole session from any thread (idempotent).
    void failSession(result_t err);

    // Late teardown performed on the read loop terminal path (outside m_io_lock).
    void finishTeardown(bool destroyed = true, const result_t& session_err = result_t());

    // Queue JS event emissions from nghttp2 callbacks and flush them
    // outside nghttp2 recv lock to avoid lock inversion and stalls.
    void enqueueHeaderEvent(Http2Stream* stream, NObject* headers);
    void enqueueStreamEvent(Http2Stream* stream, NObject* headers);
    void enqueueTrailerEvent(Http2Stream* stream, NObject* headers);
    void enqueueGoawayEvent(int32_t code, int32_t last_stream_id, obj_ptr<Buffer_base> opaque);
    void enqueueErrorEvent(result_t err);
    void enqueuePingEvent(obj_ptr<Buffer_base> payload);
    void enqueueStreamCloseEvent(Http2Stream* stream, bool hadError);
    void enqueueStreamErrorEvent(Http2Stream* stream, const result_t& err);
    void enqueueStreamFinishEvent(Http2Stream* stream);
    void enqueueCloseEvent();
    void flushPendingEvents();
    void scheduleFlushPendingEvents();
    void ensureSessionEventScope();
    result_t postSessionEvent(exlib::string ev, Variant* args = nullptr, int32_t argCount = 0);
    result_t postSessionError(result_t err);

    struct PendingEvent {
        enum Type {
            kHeaders,
            kStream,
            kTrailers,
            kGoaway,
            kError,
            kPing,
            kStreamClose,
            kStreamError,
            kStreamFinish,
            kClose
        };
        Type type;
        obj_ptr<Http2Stream> stream;
        obj_ptr<NObject> headers;
        obj_ptr<Buffer_base> buffer;
        result_t error;
        int32_t code = 0;
        int32_t last_stream_id = 0;
        bool had_error = false;
    };

    struct PingEntry {
        uint8_t payload[8] = { 0 };
        AsyncHandle ac;
        int32_t* retVal = nullptr;
        std::chrono::steady_clock::time_point sent;
        obj_ptr<obj_base> timer;
    };
    std::list<PingEntry> m_ping_waiters;

    void terminateStreamsBeyond(int32_t last_stream_id, result_t err);
    bool takePendingFail(result_t& err);
    void failAllPings(result_t err);
    void onPingTimeout(const uint8_t* payload);

    // Get stream by ID
    obj_ptr<Http2Stream> getStream(int32_t stream_id);

    // Remove stream from map
    void removeStream(int32_t stream_id);

    // Add stream to map
    void addStream(int32_t stream_id, Http2Stream* stream);

    // Close all streams (notify waiting readers)
    void closeAllStreams(const result_t& session_err = result_t());
    // Called by Http2Stream once its close event has been queued; the session
    // close event waits until every tracked stream has reached this point.
    void onStreamCloseEmitted();
    // Release the JS wrapper root after the queued close event was delivered.
    void scheduleListenerUnpin();

    bool overMemoryBudget() const
    {
        return m_inbound_queued_bytes.load(std::memory_order_relaxed) > m_max_session_memory;
    }

private:
    // Setup nghttp2 callbacks
    void setupCallbacks(nghttp2_session_callbacks* callbacks);

    // The read loop fiber: reads from connection and feeds to nghttp2
    void readLoop();

    // nghttp2 callbacks
    static int on_begin_headers_callback(nghttp2_session* session,
        const nghttp2_frame* frame, void* user_data);
    static int on_header_callback(nghttp2_session* session,
        const nghttp2_frame* frame, const uint8_t* name, size_t namelen,
        const uint8_t* value, size_t valuelen, uint8_t flags, void* user_data);
    static int on_frame_recv_callback(nghttp2_session* session,
        const nghttp2_frame* frame, void* user_data);
    static int on_data_chunk_recv_callback(nghttp2_session* session,
        uint8_t flags, int32_t stream_id, const uint8_t* data, size_t len,
        void* user_data);
    static int on_stream_close_callback(nghttp2_session* session,
        int32_t stream_id, uint32_t error_code, void* user_data);
    static int on_frame_send_callback(nghttp2_session* session,
        const nghttp2_frame* frame, void* user_data);
    static int on_frame_not_send_callback(nghttp2_session* session,
        const nghttp2_frame* frame, int lib_error_code, void* user_data);
    void releaseHeaderArena(const nghttp2_frame* frame);
    void clearHeaderArenas();

    // Write-drain completion paths (protected by m_write_spinlock).
    void wakeWriteWaiters(std::list<WriteDrainWaiter>& waiters, const result_t& result);
    void onWriteDrainTimeout(uint64_t id);
    friend class Http2WriteDrainTimer;

public:
    // Data provider callback for sending DATA frames
    static ssize_t data_source_read_callback(nghttp2_session* session,
        int32_t stream_id, uint8_t* buf, size_t length, uint32_t* data_flags,
        nghttp2_data_source* source, void* user_data);

public:
    bool m_is_server;
    bool m_internal = false; // true when used by HttpClient auto-upgrade (no V8 access)
    std::atomic<bool> m_destroyed { false };
    std::atomic<bool> m_closed { false };
    std::atomic<bool> m_ref_active { false };

    // Serializes all nghttp2 access plus output collection/enqueue ordering.
    std::mutex m_io_lock;

    NgHttp2Handler m_nghttp2;
    obj_ptr<Stream_base> m_conn;

    exlib::spinlock m_stream_lock;
    std::map<int32_t, obj_ptr<Http2Stream>> m_streams;

    // Temporary headers being built during on_header callbacks. All accesses
    // happen while m_io_lock is held (nghttp2 callbacks are invoked inside
    // recv/collect_output), so the session io lock protects this map.
    struct PendingHeaderBlock {
        std::vector<std::pair<exlib::string, exlib::string>> lines;
        size_t total_len = 0;
    };
    std::map<int32_t, PendingHeaderBlock> m_pending_headers;

    // Outbound header arenas awaiting on_frame_send/not_send.
    exlib::spinlock m_arena_lock;
    std::map<const uint8_t*, std::unique_ptr<Http2HeaderArena>> m_out_arenas;

    std::atomic<bool> m_remote_settings_ready { false };
    // True while the read loop is inside nghttp2_session_mem_recv; callbacks
    // during this phase must queue stream close events behind already queued
    // header/trailer events instead of emitting close immediately.
    std::atomic<bool> m_in_read_recv { false };

    // Signaled when readLoop finishes; used by Http2Server to keep
    // the TcpServer handler alive until the session is done.
    exlib::spinlock m_done_lock;
    // Guarded by m_done_lock: installed by Http2Server before startLoops()
    // and taken by signalDone() from the session read-loop thread.
    AsyncHandle m_done_ac;

    // Current input buffer retained for zero-copy DATA slices while recv runs.
    obj_ptr<Buffer_base> m_input_owner;
    const uint8_t* m_input_base = nullptr;

    // Session lifecycle / protocol state
    std::atomic<bool> m_goaway_sent { false };
    std::atomic<bool> m_close_started { false };
    std::atomic<bool> m_close_event_enqueued { false };
    std::atomic<bool> m_close_deferred { false };
    std::atomic<bool> m_graceful_abort_scheduled { false };
    std::atomic<int> m_pending_stream_closes { 0 };
    std::atomic<bool> m_transport_close_started { false };
    std::atomic<bool> m_pending_fail { false };
    result_t m_pending_fail_error;
    std::atomic<int32_t> m_expected_goaway { 0 };
    std::atomic<bool> m_internal_goaway_sent { false };
    std::atomic<int> m_pending_settings_ack { 0 };
    std::atomic<int> m_settings_waiters { 0 };
    uint64_t m_ping_seq = 0;
    int32_t m_peer_goaway_code = 0;

    // Inbound memory accounting (bytes queued in stream receive queues).
    std::atomic<uint64_t> m_inbound_queued_bytes { 0 };
    uint64_t m_max_session_memory = 10ULL * 1024 * 1024;
    bool m_teardown_done = false;
    bool m_failed = false;

    // Serialize all writes to the connection via write queue
    exlib::spinlock m_write_spinlock;
    exlib::List<AsyncFlushItem> m_write_queue;
    bool m_writer_active = false;
    std::atomic<bool> m_write_idle { true };

    std::list<WriteDrainWaiter> m_write_waiters;
    uint64_t m_write_waiter_seq = 0;

    exlib::spinlock m_pending_event_lock;
    std::list<PendingEvent> m_pending_events;
    // Session-level lifecycle events (goaway/error/close) are pumped through
    // one FIFO scope so a later event cannot overtake an earlier one while an
    // EventEmitter listener dispatch yields between listener fibers.
    shared_ptr<EventScope> m_eventScope;
    // Serializes flushPendingEvents() across threads (the read loop and a
    // stream reader may both flush) and allows same-thread reentry from a
    // close event's onCloseEmitted() hook so event posting order is stable.
    std::recursive_mutex m_flush_lock;

    // Keep JS wrapper alive while there are active session-level listeners.
    obj_ptr<ValueHolder> m_listener_holder;
    int32_t m_listener_count = 0;
    std::mutex m_listener_lock;

    // Connection authority info (for auto-filling pseudo-headers in request())
    exlib::string m_authority;
    exlib::string m_scheme;
};

} /* namespace fibjs */
