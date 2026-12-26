/*
 * Http2Session.h
 *
 *  Created on: Mar 21, 2026
 *      Author: lion
 */

#pragma once

#include "ifs/Http2Session.h"
#include "Http2EventQueue.h"
#include "ifs/Stream.h"
#include "ifs/TLSSocket.h"
#include "Http2Stream.h"
#include "Http2Timer.h"
#include <nghttp2/nghttp2.h>
#include <map>
#include <atomic>
#include <list>
#include <chrono>
#include <functional>
#include <memory>
#include <vector>

namespace fibjs {

// Thread-safe wrapper around nghttp2_session with spinlock protection.
// Public methods take the lock for a single call; multi-call operations must
// create a Transaction and use the corresponding *_locked methods. The
// transaction lock serializes all nghttp2 mutation/output collection; callers
// must never call a public wrapper while holding a Transaction.
class NgHttp2Handler {
public:
    class Transaction {
    public:
        explicit Transaction(NgHttp2Handler& handler);
        ~Transaction();
        Transaction(const Transaction&) = delete;
        Transaction& operator=(const Transaction&) = delete;

    private:
        NgHttp2Handler& m_handler;
    };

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

    bool valid_locked() const
    {
        return m_session != nullptr;
    }

    int init_server_locked(nghttp2_session_callbacks* callbacks, void* user_data, nghttp2_option* option)
    {
        return option ? nghttp2_session_server_new2(&m_session, callbacks, user_data, option)
                      : nghttp2_session_server_new(&m_session, callbacks, user_data);
    }

    int init_client_locked(nghttp2_session_callbacks* callbacks, void* user_data, nghttp2_option* option)
    {
        return option ? nghttp2_session_client_new2(&m_session, callbacks, user_data, option)
                      : nghttp2_session_client_new(&m_session, callbacks, user_data);
    }

    int init_server(nghttp2_session_callbacks* callbacks, void* user_data, nghttp2_option* option)
    {
        Transaction tx(*this);
        return init_server_locked(callbacks, user_data, option);
    }

    int init_client(nghttp2_session_callbacks* callbacks, void* user_data, nghttp2_option* option)
    {
        Transaction tx(*this);
        return init_client_locked(callbacks, user_data, option);
    }

    void del_locked()
    {
        if (m_session) {
            nghttp2_session_del(m_session);
            m_session = nullptr;
        }
    }

    void del()
    {
        Transaction tx(*this);
        del_locked();
    }

    int submit_settings_locked(const nghttp2_settings_entry* iv, size_t niv)
    {
        return m_session ? nghttp2_submit_settings(m_session, NGHTTP2_FLAG_NONE, iv, niv) : NGHTTP2_ERR_INVALID_STATE;
    }

    int submit_settings(const nghttp2_settings_entry* iv, size_t niv)
    {
        Transaction tx(*this);
        return submit_settings_locked(iv, niv);
    }

    int32_t submit_request_locked(const nghttp2_nv* nva, size_t nvlen,
        const nghttp2_data_provider* data_prd)
    {
        return m_session ? nghttp2_submit_request(m_session, nullptr, nva, nvlen, data_prd, nullptr) : NGHTTP2_ERR_INVALID_STATE;
    }

    int32_t submit_request(const nghttp2_nv* nva, size_t nvlen,
        const nghttp2_data_provider* data_prd)
    {
        Transaction tx(*this);
        return submit_request_locked(nva, nvlen, data_prd);
    }

    int submit_response_locked(int32_t stream_id, const nghttp2_nv* nva, size_t nvlen,
        const nghttp2_data_provider* data_prd)
    {
        return m_session ? nghttp2_submit_response(m_session, stream_id, nva, nvlen, data_prd) : NGHTTP2_ERR_INVALID_STATE;
    }

    int submit_response(int32_t stream_id, const nghttp2_nv* nva, size_t nvlen,
        const nghttp2_data_provider* data_prd)
    {
        Transaction tx(*this);
        return submit_response_locked(stream_id, nva, nvlen, data_prd);
    }

    int submit_headers_locked(int32_t stream_id, const nghttp2_nv* nva, size_t nvlen)
    {
        return m_session ? nghttp2_submit_headers(m_session, NGHTTP2_FLAG_NONE,
                   stream_id, nullptr, nva, nvlen, nullptr)
                         : NGHTTP2_ERR_INVALID_STATE;
    }

    int submit_headers(int32_t stream_id, const nghttp2_nv* nva, size_t nvlen)
    {
        Transaction tx(*this);
        return submit_headers_locked(stream_id, nva, nvlen);
    }

    int submit_trailer_locked(int32_t stream_id, const nghttp2_nv* nva, size_t nvlen)
    {
        return m_session ? nghttp2_submit_trailer(m_session, stream_id, nva, nvlen) : NGHTTP2_ERR_INVALID_STATE;
    }

    int submit_trailer(int32_t stream_id, const nghttp2_nv* nva, size_t nvlen)
    {
        Transaction tx(*this);
        return submit_trailer_locked(stream_id, nva, nvlen);
    }

    int submit_rst_stream_locked(int32_t stream_id, uint32_t error_code)
    {
        return m_session ? nghttp2_submit_rst_stream(m_session, NGHTTP2_FLAG_NONE, stream_id, error_code) : NGHTTP2_ERR_INVALID_STATE;
    }

    int submit_rst_stream(int32_t stream_id, uint32_t error_code)
    {
        Transaction tx(*this);
        return submit_rst_stream_locked(stream_id, error_code);
    }

    int submit_goaway_locked(int32_t last_stream_id, uint32_t error_code,
        const uint8_t* opaque_data = nullptr, size_t opaque_data_len = 0)
    {
        return m_session ? nghttp2_submit_goaway(m_session, NGHTTP2_FLAG_NONE,
                   last_stream_id, error_code, opaque_data, opaque_data_len)
                         : NGHTTP2_ERR_INVALID_STATE;
    }

    int submit_goaway(int32_t last_stream_id, uint32_t error_code,
        const uint8_t* opaque_data = nullptr, size_t opaque_data_len = 0)
    {
        Transaction tx(*this);
        return submit_goaway_locked(last_stream_id, error_code, opaque_data, opaque_data_len);
    }

    int resume_data_locked(int32_t stream_id)
    {
        return m_session ? nghttp2_session_resume_data(m_session, stream_id) : NGHTTP2_ERR_INVALID_STATE;
    }

    int resume_data(int32_t stream_id)
    {
        Transaction tx(*this);
        return resume_data_locked(stream_id);
    }

    int consume_stream_locked(int32_t stream_id, size_t len)
    {
        return m_session ? nghttp2_session_consume_stream(m_session, stream_id, len) : NGHTTP2_ERR_INVALID_STATE;
    }

    int consume_stream(int32_t stream_id, size_t len)
    {
        Transaction tx(*this);
        return consume_stream_locked(stream_id, len);
    }

    int set_local_window_size_locked(int32_t stream_id, int32_t window_size)
    {
        return m_session ? nghttp2_session_set_local_window_size(m_session, NGHTTP2_FLAG_NONE, stream_id, window_size) : NGHTTP2_ERR_INVALID_STATE;
    }

    int set_local_window_size(int32_t stream_id, int32_t window_size)
    {
        Transaction tx(*this);
        return set_local_window_size_locked(stream_id, window_size);
    }

    int submit_ping_locked(const uint8_t* opaque_data)
    {
        return m_session ? nghttp2_submit_ping(m_session, NGHTTP2_FLAG_NONE, opaque_data) : NGHTTP2_ERR_INVALID_STATE;
    }

    int submit_ping(const uint8_t* opaque_data)
    {
        Transaction tx(*this);
        return submit_ping_locked(opaque_data);
    }

    int32_t get_last_proc_stream_id_locked()
    {
        return m_session ? (int32_t)nghttp2_session_get_last_proc_stream_id(m_session) : 0;
    }

    int32_t get_last_proc_stream_id()
    {
        Transaction tx(*this);
        return get_last_proc_stream_id_locked();
    }

    ssize_t recv_locked(const uint8_t* data, size_t len)
    {
        if (!m_session)
            return NGHTTP2_ERR_INVALID_STATE;
        size_t off = 0;
        ssize_t rv = 0;

        // All callbacks invoked inside mem_recv run with the transaction lock
        // held. They must not call public wrapper methods (non-recursive
        // spinlock); fire-and-forget async tasks cannot re-enter here.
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
        return rv;
    }

    ssize_t recv(const uint8_t* data, size_t len)
    {
        Transaction tx(*this);
        return recv_locked(data, len);
    }

    ssize_t collect_output_locked(exlib::string& output)
    {
        const uint8_t* data;
        ssize_t len;

        if (!m_session)
            return NGHTTP2_ERR_INVALID_STATE;
        while ((len = nghttp2_session_mem_send(m_session, &data)) > 0)
            output.append((const char*)data, len);

        return len;
    }

    ssize_t collect_output(exlib::string& output)
    {
        Transaction tx(*this);
        return collect_output_locked(output);
    }

    uint32_t get_setting_locked(bool remote, int32_t id)
    {
        return !m_session ? 0 : (remote
            ? nghttp2_session_get_remote_settings(m_session, (nghttp2_settings_id)id)
            : nghttp2_session_get_local_settings(m_session, (nghttp2_settings_id)id));
    }

    uint32_t get_setting(bool remote, int32_t id)
    {
        Transaction tx(*this);
        return get_setting_locked(remote, id);
    }

    bool want_read_locked()
    {
        return m_session ? (nghttp2_session_want_read(m_session) != 0) : false;
    }

    bool want_read()
    {
        Transaction tx(*this);
        return want_read_locked();
    }

    bool want_write_locked()
    {
        return m_session ? (nghttp2_session_want_write(m_session) != 0) : false;
    }

    bool want_write()
    {
        Transaction tx(*this);
        return want_write_locked();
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

inline NgHttp2Handler::Transaction::Transaction(NgHttp2Handler& handler)
    : m_handler(handler)
{
    m_handler.m_lock.lock();
}

inline NgHttp2Handler::Transaction::~Transaction()
{
    m_handler.m_lock.unlock();
}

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

// Single source of truth for session lifecycle/protocol state. All fields are
// guarded by lock except the lock-free lifecycle snapshot in life.
struct Http2SessionState {
    enum class Lifecycle : uint8_t { Ready = 0, Closing, Closed, Failed };
    enum class TimerKind : uint8_t { None = 0, CloseDeadline, GracefulFlush, FailFlush, SettingsWait };

    struct SettingsWaiter {
        uint64_t id = 0;
        AsyncHandle ac;
        obj_ptr<obj_base> timer;
    };

    // Lock order: NgHttp2Handler transaction lock -> metadata/stream locks
    // (m_state.lock, m_headers_lock, m_ping_lock, m_arena_lock,
    // m_write_spinlock, stream locks). Metadata locks never acquire the
    // transaction lock. Every critical section is short in-memory state;
    // destructors of moved obj_ptr members are released after unlocking.
    exlib::spinlock lock;
    std::atomic<Lifecycle> life { Lifecycle::Ready };

    // Live streams. Streams remove themselves only after their close event is
    // queued; deferred streams stay until their final close is queued.
    std::map<int32_t, obj_ptr<Http2Stream>> streams;

    // GOAWAY / terminal failure state.
    bool goaway_sent = false;
    int32_t expected_goaway = 0;
    bool internal_goaway_sent = false;
    bool goaway_received = false;
    int32_t peer_goaway_code = 0;
    bool pending_fail = false;
    result_t pending_fail_error;

    // Teardown/close event state.
    bool teardown_ready = false;
    bool finish_enqueued = false;
    bool transport_close_started = false;

    // SETTINGS / waiter state.
    int pending_settings_ack = 0;
    bool remote_settings_ready = false;
    int settings_waiter_count = 0;
    uint64_t settings_waiter_seq = 0;
    std::list<SettingsWaiter> settings_waiters;
    std::list<AsyncHandle> destroy_waiters;

    // Ordered writer state (queue itself remains under m_write_spinlock).
    bool writer_active = false;
    bool writer_idle = true;

    bool reconcile_scheduled = false;

    // One safety/API deadline timer for the session.
    uint64_t timer_seq = 0;
    TimerKind timer_kind = TimerKind::None;
    obj_ptr<obj_base> timer;
};

// Bounded-timeout notifier for a cooperative write-drain waiter. It never
// blocks: the timer thread removes the waiter on timeout and resumes it with
// ERR_HTTP2_FLUSH_TIMEOUT.
class Http2WriteDrainTimer : public Http2Timer {
public:
    Http2WriteDrainTimer(Http2Session* session, uint64_t id);

protected:
    virtual void onTimeout() override;

private:
    obj_ptr<Http2Session> m_session;
    uint64_t m_id;
};

class Http2Session : public Http2Session_base {
    FIBER_FREE();

public:
    // Explicit caller flush()/close() semantics; never used to order session
    // shutdown (session state is event-driven).
    static constexpr int32_t kWriteDrainTimeoutMs = 5000;

    struct WriteDrainWaiter {
        uint64_t id = 0;
        AsyncHandle ac;
        obj_ptr<Http2WriteDrainTimer> timer;
    };

    Http2Session(bool is_server, bool internal = false)
        : m_is_server(is_server)
        , m_ref_isolate(!internal)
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
        bool endStream, exlib::string* body, bool wrap_stream,
        obj_ptr<Http2Stream>& retVal);

    // 中断：abort 底层传输 socket，使 readLoop 的 pending read 立刻返回。
    // 只中断，不做 isolate_unref()；释放点：asyncReadLoop 的终态 releaseLoopRef()。
    void abortTransport();
    void abortRawTransport();

public:
    // Initialize session (client or server)
    result_t init(Stream_base* conn);

    // Start read/write loops
    void startLoops();

    // Isolate liveness for the read loop; internal sessions are owned by the
    // HttpClient operation and do not pin the isolate.
    void acquireLoopRef();
    void releaseLoopRef();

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
    // Caller must hold the NgHttp2Handler transaction lock.
    result_t drainOutputLocked();

    // Drain nghttp2 output into the ordered writer and wait cooperatively for
    // the write queue to become idle. Returns synchronously when already idle
    // (or on a synchronous drain failure); otherwise takes ownership of ac and
    // resumes it when the writer drains/fails or the timeout expires. Never
    // blocks the calling OS thread.
    result_t waitWriteDrain(int32_t timeout_ms, AsyncHandle ac);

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

    // Event-driven remote SETTINGS waiter. Returns pending while registered;
    // the continuation is woken on SETTINGS arrival, close/destroy, explicit
    // wake (abort) or timeout, and re-checks the state/deadline.
    result_t waitForRemoteSettings(int32_t timeout_ms, AsyncHandle ac);
    void wakeSettingsWaiters();
    void onSettingsWaiterTimeout(uint64_t id);
    int addSettingsWaiter();
    int removeSettingsWaiter();
    bool isRemoteSettingsReady();

    bool hasActiveStreams();

    // Lifecycle snapshots (lock-free single source: SessionState::life).
    bool isClosed() const
    {
        return m_state.life.load(std::memory_order_acquire) != Http2SessionState::Lifecycle::Ready;
    }
    bool isDestroyed() const
    {
        auto life = m_state.life.load(std::memory_order_acquire);
        return life == Http2SessionState::Lifecycle::Closed
            || life == Http2SessionState::Lifecycle::Failed;
    }
    bool isClosing() const
    {
        return m_state.life.load(std::memory_order_acquire) == Http2SessionState::Lifecycle::Closing;
    }
    // Internal sessions (HttpClient auto-upgrade) share the event queue for
    // JS-visible response streams but do not pin the isolate for their read
    // loop and may expose a stream only after the response is returned.
    bool isInternal() const { return !m_ref_isolate; }
    int32_t peerGoawayCode();
    bool acceptsNewRequests();

    // Track GOAWAY frames submitted by the application so an internally
    // generated terminating GOAWAY (protocol error) can be distinguished.
    void onGoawayFrameSent();
    void onGoawayFrameNotSent();

    // Single terminal teardown entry (clean when err is empty, failed otherwise).
    // Idempotent; wakes waiters, tears down nghttp2/streams, and queues the
    // session close event only after every stream close has been queued.
    void destroySession(const result_t& err = result_t());

    // Causal evaluation of graceful close / pending failure / pending close
    // event, driven by frame callbacks, stream removal and writer idle.
    void reconcileSessionState();
    void scheduleReconcile();
    void maybeDestroySession();
    void finishSessionClose();

    // Pending terminal failure detected inside a callback/recv (wait for the
    // reciprocal GOAWAY output to flush, then destroy with this error).
    void markPendingFail(const result_t& err);
    bool getPendingFail(result_t& err);

    // Wait until the session reaches Closed/Failed (event-driven).
    result_t waitDestroyed(AsyncHandle ac);

    // API/teardown safety timer callback.
    void onSessionTimer(uint64_t seq, Http2SessionState::TimerKind kind);

    // Queue JS events into this session's single ordered event dispatcher.
    void ensureEventQueue();
    bool hasEventQueue() const { return m_eventQueue.get() != nullptr; }
    void ensureEventTargetRoot(object_base* target);
    result_t queueEvent(object_base* target, exlib::string ev,
        Variant* args = nullptr, int32_t argCount = 0,
        const std::function<void()>& on_done = nullptr);
    result_t queueError(object_base* target, result_t err,
        bool only_if_listened = false);
    result_t queueJsError(object_base* target, v8::Local<v8::Value> err,
        bool only_if_listened = false);

    // Queue JS event emissions from nghttp2 callbacks and local state
    // transitions into the session's ordered event queue.
    void enqueueHeaderEvent(Http2Stream* stream, NObject* headers);
    void onSessionHeaders(Http2Stream* stream, nghttp2_headers_category cat,
        uint8_t flags, obj_ptr<NObject> hdrs);

    struct PingEntry {
        uint8_t payload[8] = { 0 };
        AsyncHandle ac;
        int32_t* retVal = nullptr;
        std::chrono::steady_clock::time_point sent;
        int32_t elapsed_ms = 0;
        obj_ptr<obj_base> timer;
    };
    // Protected by m_ping_lock. ACK/timeout/fail paths remove an entry under
    // the lock and only cancel timers / post continuations after unlocking.
    std::list<PingEntry> m_ping_waiters;
    // ACK callbacks move completed entries here under m_ping_lock; timers and
    // continuations are delivered outside nghttp2 callbacks by
    // drainCompletedPings() (or by failAllPings() during teardown).
    std::list<PingEntry> m_completed_pings;

    void terminateStreamsBeyond(int32_t last_stream_id, result_t err);
    void failAllPings(result_t err);
    void drainCompletedPings();
    void onPingTimeout(const uint8_t* payload);

    // Get stream by ID
    obj_ptr<Http2Stream> getStream(int32_t stream_id);

    // Remove stream from map
    void removeStream(int32_t stream_id);

    // Add stream to map; returns false when the session is no longer ready
    // (the caller must refuse the stream at the protocol layer).
    bool addStream(int32_t stream_id, Http2Stream* stream);

    // Close all streams (notify waiting readers)
    void closeAllStreams(const result_t& session_err = result_t());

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

    result_t checkAndDrainOutput(bool& idle);
    void scheduleTimer(Http2SessionState::TimerKind kind, int32_t timeout_ms);
    void wakeDestroyedWaiters();

public:
    // Data provider callback for sending DATA frames
    static ssize_t data_source_read_callback(nghttp2_session* session,
        int32_t stream_id, uint8_t* buf, size_t length, uint32_t* data_flags,
        nghttp2_data_source* source, void* user_data);

public:
    bool m_is_server;
    // Internal sessions (HttpClient auto-upgrade) do not pin the isolate for
    // the lifetime of the read loop; stream events still use the session's
    // ordered event queue once the owning isolate is attached.
    bool m_ref_isolate;
    std::atomic<bool> m_ref_active { false };

    // Single source of truth for session lifecycle/protocol/waiter state.
    Http2SessionState m_state;

    // All nghttp2 access and output collection/enqueue ordering is serialized
    // by the NgHttp2Handler transaction lock. Metadata uses its own short
    // locks; no session-wide io mutex remains.
    NgHttp2Handler m_nghttp2;
    obj_ptr<Stream_base> m_conn;

    // Temporary headers being built during on_header callbacks. Protected by
    // m_headers_lock; every access is a short map/vector operation and never
    // calls into nghttp2 or acquires another session lock.
    struct PendingHeaderBlock {
        std::vector<std::pair<exlib::string, exlib::string>> lines;
        size_t total_len = 0;
    };
    exlib::spinlock m_headers_lock;
    std::map<int32_t, PendingHeaderBlock> m_pending_headers;

    // Outbound header arenas awaiting on_frame_send/not_send.
    exlib::spinlock m_arena_lock;
    std::map<const uint8_t*, std::unique_ptr<Http2HeaderArena>> m_out_arenas;

    // Signaled when readLoop finishes; used by Http2Server to keep
    // the TcpServer handler alive until the session is done.
    exlib::spinlock m_done_lock;
    // Guarded by m_done_lock: installed by Http2Server before startLoops()
    // and taken by signalDone() from the session read-loop thread.
    AsyncHandle m_done_ac;

    // Current input buffer retained for zero-copy DATA slices while recv runs.
    // Owned exclusively by the single read-loop fiber during recv; callbacks
    // may read these fields only while that recv call is active.
    obj_ptr<Buffer_base> m_input_owner;
    const uint8_t* m_input_base = nullptr;

    // Protected by m_ping_lock (waiters, in-flight reservations and sequence);
    // never held across timer cancellation, async continuation posting or
    // nghttp2 calls.
    exlib::spinlock m_ping_lock;
    uint64_t m_ping_seq = 0;
    int m_ping_reserved = 0;

    // Inbound memory accounting (bytes queued in stream receive queues).
    std::atomic<uint64_t> m_inbound_queued_bytes { 0 };
    uint64_t m_max_session_memory = 10ULL * 1024 * 1024;

    // Serialize all writes to the connection via write queue
    exlib::spinlock m_write_spinlock;
    exlib::List<AsyncFlushItem> m_write_queue;

    std::list<WriteDrainWaiter> m_write_waiters;
    uint64_t m_write_waiter_seq = 0;

    // Single ordered session event dispatcher. All JS-visible HTTP/2 events
    // (session and stream targets) are enqueued here and dispatched on the JS
    // thread by one pump so cross-event order is global FIFO.
    obj_ptr<Http2EventQueue> m_eventQueue;

    // Connection authority info (for auto-filling pseudo-headers in request())
    exlib::string m_authority;
    exlib::string m_scheme;
};

} /* namespace fibjs */
