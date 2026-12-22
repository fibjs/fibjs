/*
 * Http2Stream.cpp
 *
 *  Created on: Mar 21, 2026
 *      Author: lion
 */

#include "object.h"
#include "Http2Stream.h"
#include "Http2Session.h"
#include "HeaderMapUtil.h"
#include "Http2Util.h"
#include "Buffer.h"
#include "EventEmitter.h"
#include "Fiber.h"
#include <nghttp2/nghttp2.h>

namespace fibjs {

enum class HeaderMode {
    Response,
    Informational,
    Trailers
};

static result_t http2_timeout_error()
{
    return result_t::make(CALL_E_TIMEOUT)
        .with_type_name(errtype::kTimeoutError)
        .with_code("TIMEOUT_ERR")
        .with_message("Http2Stream: operation timed out.");
}

static bool http2_is_abort_error(v8::Local<v8::Value> err)
{
    if (err.IsEmpty() || !err->IsObject())
        return false;
    Isolate* isolate = Isolate::current();
    if (!isolate)
        return false;
    v8::Local<v8::Context> ctx = isolate->context();
    v8::Local<v8::Object> obj = err.As<v8::Object>();
    auto read_str = [&](const char* key) -> exlib::string {
        v8::Local<v8::Value> v;
        if (obj->Get(ctx, isolate->NewString(key)).ToLocal(&v) && v->IsString()) {
            exlib::string s;
            if (GetArgumentValue(isolate, v, s).ok())
                return s;
        }
        return exlib::string();
    };
    return read_str("name") == "AbortError" || read_str("code") == "ABORT_ERR";
}

Http2WaitTimer::Http2WaitTimer(Http2Stream* stream, int32_t ms, bool headers)
    : m_stream(stream)
    , m_headers(headers)
{
    Ref();
    exlib::Fiber::sleep(ms, this);
}

void Http2WaitTimer::cancel()
{
    if (m_finished.exchange(true))
        return;
    if (m_cancelled.exchange(true))
        return;
    exlib::Fiber::cancel_sleep(this);
}

void Http2WaitTimer::resume()
{
    bool already_finished = m_finished.exchange(true);
    if (already_finished && m_cancelled.load()) {
        Unref();
        return;
    }
    if (!m_cancelled.load()) {
        if (m_headers)
            m_stream->failHeadersTimeout();
        else
            m_stream->failReadTimeout();
    }
    Unref();
}

Http2Stream::Http2Stream(Http2Session* session, int32_t stream_id)
    : m_session(session)
    , m_stream_id(stream_id)
{
    // HTTP/2 streams are duplex: end() half-closes the local send side but
    // the response/request read side must stay open. AsyncStream's generic
    // autoDestroy would call close() (and cancel the stream) as soon as
    // end() drains with no active reader, so lifecycle is owned here.
    m_autoDestroy = false;
    m_allowHalfOpen = true;
}

static size_t http2_exact_buffer_limit(Http2Session* session)
{
    uint64_t limit = session ? session->m_max_session_memory : 0;
    if (limit == 0)
        limit = 10ULL * 1024 * 1024;
    if (limit > (uint64_t)SIZE_MAX)
        limit = (uint64_t)SIZE_MAX;
    return (size_t)limit;
}

// Expand the typed header map into stable string storage first.  nghttp2_nv
// pointers must not be captured while the backing vectors are still growing:
// exlib::string stores short values inline (SSO), so a vector reallocation
// moves the inline bytes and invalidates every pointer to earlier entries.
// The final nghttp2_nv array is built once in Http2HeaderArena after all
// strings are in place; names/values then use NO_COPY flags and the arena is
// released from on_frame_send / on_frame_not_send.
static result_t append_header_map(HeaderMap& headers,
    std::vector<exlib::string>& name_bufs, std::vector<exlib::string>& value_bufs,
    HeaderMode mode, bool add_default_status = false, int32_t* out_status = nullptr)
{
    result_t err;
    size_t count = 0;
    size_t total_len = 0;
    bool status_seen = false;
    int32_t parsed_status = 0;
    std::vector<exlib::string> pseudo_names, pseudo_values;
    std::vector<exlib::string> regular_names, regular_values;

    auto fail = [&](const char* code, const char* msg) {
        if (err.ok())
            err = result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kError)
                .with_code(code)
                .with_message(msg);
    };

    auto append = [&](const exlib::string& raw_name, const exlib::string& value) {
        exlib::string name = http2_lowercase_name(raw_name);
        count++;
        total_len += name.length() + value.length() + HTTP2_HEADER_FIELD_OVERHEAD;

        if (count > 128 || total_len > 65535) {
            fail("ERR_HTTP2_HEADERS_TOO_LARGE", "Http2Stream: header block exceeds limit.");
            return;
        }
        if (!http2_valid_header_value(value)) {
            fail("ERR_HTTP2_INVALID_HEADER_VALUE", "Http2Stream: invalid header value.");
            return;
        }

        if (name.length() > 0 && name[0] == ':') {
            if (mode == HeaderMode::Trailers) {
                fail("ERR_HTTP2_INVALID_PSEUDOHEADER", "Http2Stream: pseudo-header not allowed in trailers.");
                return;
            }
            if (name != ":status") {
                fail("ERR_HTTP2_INVALID_PSEUDOHEADER", "Http2Stream: invalid pseudo-header in response.");
                return;
            }
            if (status_seen) {
                fail("ERR_HTTP2_INVALID_HEADER_NAME", "Http2Stream: duplicate :status header.");
                return;
            }
            int32_t status = 0;
            if (!http2_parse_status(value, status)) {
                if (mode == HeaderMode::Response)
                    fail("ERR_HTTP2_STATUS_INVALID", "Http2Stream: response :status must be 200-599.");
                else
                    fail("ERR_HTTP2_INVALID_INFO_STATUS", "Http2Stream: informational :status must be 100-199 (except 101).");
                return;
            }
            if (status == 101) {
                if (mode == HeaderMode::Informational)
                    fail("ERR_HTTP2_STATUS_101", "Http2Stream: status 101 is not valid informational headers.");
                else
                    fail("ERR_HTTP2_STATUS_INVALID", "Http2Stream: response :status must be 200-599.");
                return;
            }
            if (mode == HeaderMode::Informational && (status < 100 || status >= 200)) {
                fail("ERR_HTTP2_INVALID_INFO_STATUS", "Http2Stream: informational :status must be 100-199 (except 101).");
                return;
            }
            if (mode == HeaderMode::Response && (status < 200 || status > 599)) {
                fail("ERR_HTTP2_STATUS_INVALID", "Http2Stream: response :status must be 200-599.");
                return;
            }
            parsed_status = status;
            status_seen = true;
            pseudo_names.push_back(std::move(name));
            pseudo_values.push_back(value);
        } else {
            if (!http2_valid_header_name_chars(name)) {
                fail("ERR_HTTP2_INVALID_HEADER_NAME", "Http2Stream: invalid header name.");
                return;
            }
            if (http2_is_forbidden_header(name)) {
                fail("ERR_HTTP2_INVALID_HEADER_NAME", "Http2Stream: connection-specific header is not allowed in HTTP/2.");
                return;
            }
            if (name == "te" && !http2_valid_te_value(value)) {
                fail("ERR_HTTP2_INVALID_HEADER_VALUE", "Http2Stream: te header is only allowed to be trailers.");
                return;
            }
            regular_names.push_back(std::move(name));
            regular_values.push_back(value);
        }
    };

    for_each_header_value(headers, append);

    if (err.ok() && mode != HeaderMode::Trailers && !status_seen) {
        if (add_default_status) {
            count++;
            total_len += 7 + 3 + HTTP2_HEADER_FIELD_OVERHEAD;
            if (count > 128 || total_len > 65535) {
                fail("ERR_HTTP2_HEADERS_TOO_LARGE", "Http2Stream: header block exceeds limit.");
            } else {
                pseudo_names.push_back(":status");
                pseudo_values.push_back("200");
                parsed_status = 200;
                status_seen = true;
            }
        } else if (mode == HeaderMode::Informational) {
            fail("ERR_HTTP2_INVALID_HEADER_VALUE", "Http2Stream: informational headers require :status.");
        }
    }

    if (err.failed())
        return err;

    if (out_status && status_seen)
        *out_status = parsed_status;

    // Pseudo-headers must always precede regular headers on the wire,
    // regardless of their insertion order in the JS header map.
    for (size_t i = 0; i < pseudo_names.size(); i++) {
        name_bufs.push_back(std::move(pseudo_names[i]));
        value_bufs.push_back(std::move(pseudo_values[i]));
    }
    for (size_t i = 0; i < regular_names.size(); i++) {
        name_bufs.push_back(std::move(regular_names[i]));
        value_bufs.push_back(std::move(regular_values[i]));
    }

    return result_t();
}

Http2Stream::~Http2Stream()
{
    cancelReadTimer();
    cancelHeadersTimer();
    if (m_session)
        drainRecvQueue();
}

bool Http2Stream::shouldEmitCloseAfterReadEnd()
{
    return m_send_end.load(std::memory_order_acquire);
}

bool Http2Stream::shouldEmitCloseAfterEnd()
{
    return m_send_end.load(std::memory_order_acquire)
        && (m_recv_end.load(std::memory_order_acquire) || m_closed.load(std::memory_order_acquire));
}

void Http2Stream::emitCloseAfterEnd(Stream_base* stream, bool hadError)
{
    if (!reader) {
        bool has_data;
        m_recv_lock.lock();
        has_data = !m_recv_queue.empty();
        m_recv_lock.unlock();
        if (has_data) {
            if (m_session && m_session->m_is_server
                && !m_read_started.load(std::memory_order_acquire)) {
                // A server request whose body nobody read is drained instead of
                // keeping the closed stream alive forever.
                autoDrainUnreadRequest();
            } else if (!m_destroyed.load(std::memory_order_acquire)) {
                // Buffered response data keeps the close pending until the
                // readable side consumes it (Node passive semantics).
                return;
            }
        }
    }
    // A queued headers/trailers event may still be pending on the session
    // event queue; route close through the ordered path so it cannot finish
    // the EventScope ahead of those events.
    emitCloseOrdered(hadError);
}

void Http2Stream::autoDrainUnreadRequest()
{
    if (m_auto_drained.exchange(true, std::memory_order_acq_rel))
        return;
    drainRecvQueue();
    postEvent("end");
}

void Http2Stream::beforeQueueStreamEvent(Stream_base* stream)
{
    if (m_session)
        m_session->flushPendingEvents();
}

bool Http2Stream::postDataEvent(Stream_base* stream, Variant& data,
    std::function<void()> on_done)
{
    obj_ptr<EventScope> scope = m_streamScope.load();
    if (!scope || scope->closed())
        return false;
    return scope->post("data", &data, 1, std::move(on_done)).ok();
}

bool Http2Stream::shouldEmitCloseAfterEndHadError()
{
    return m_has_close_error.load(std::memory_order_acquire)
        || m_error_code.load(std::memory_order_acquire) != 0;
}

void Http2Stream::onCloseEmitted()
{
    if (m_session_close_tracked.exchange(false, std::memory_order_acq_rel)) {
        obj_ptr<Http2Session> session = m_session;
        if (session)
            session->onStreamCloseEmitted();
    }
}

size_t Http2Stream::queuedBytes()
{
    m_recv_lock.lock();
    size_t n = m_queued_bytes;
    m_recv_lock.unlock();
    return n;
}

void Http2Stream::emitCloseNow(bool hadError)
{
    emitClose(this, hadError);
}

result_t Http2Stream::completeLocalClose(bool had_rac, result_t ret)
{
    // R6-01: local close() completes the write side, so the stream must emit
    // 'finish' before 'close'. Explicit end()/no-body respond() already set
    // the one-shot flag; emitFinish() is a CAS and keeps that single emission.
    emitFinish(this);
    if (!reader && !had_rac)
        emitClose(this, ret.failed());
    return ret;
}

void Http2Stream::emitFinishEvent()
{
    m_finish_scheduled.store(false, std::memory_order_release);
    if (m_session && m_session->m_internal)
        return;
    emitFinish(this);
    // A pull/passive consumer may have deferred close while finish was queued
    // (R6-02). Deliver close now that finish has been emitted once.
    if (!reader)
        tryEmitCloseAfterRead(m_has_close_error.load(std::memory_order_acquire)
            || m_error_code.load(std::memory_order_acquire) != 0);
}

void Http2Stream::emitStreamError(const result_t& err)
{
    if (m_session && m_session->m_internal)
        return;
    if (!err.failed())
        return;

    postErrorEvent(err, true);
}

bool Http2Stream::getCloseError(result_t& err)
{
    m_recv_lock.lock();
    bool has = m_has_close_error.load(std::memory_order_acquire);
    if (has)
        err = m_close_error;
    m_recv_lock.unlock();
    return has;
}

void Http2Stream::emitCloseOrdered(bool hadError)
{
    // While nghttp2 callbacks are running inside recv() (or close is emitted
    // from drainOutputLocked right after recv), headers/trailers events may
    // still be queued on the session event queue. Queue close behind them so
    // trailers always precede close for pull and passive listeners (R3-07,
    // R5-03).
    bool in_recv = m_session && m_session->m_in_read_recv.load(std::memory_order_acquire);
    bool trailers_queued = m_trailers_queued.load(std::memory_order_acquire);
    if (!reader && m_session && (in_recv || trailers_queued)) {
        std::lock_guard<exlib::spinlock> emit_lock(m_trailers_emit_lock);
        emitPendingTrailersLocked();
        if (!m_close_enqueued.exchange(true, std::memory_order_acq_rel)) {
            m_session->enqueueStreamCloseEvent(this, hadError);
            if (!in_recv)
                m_session->scheduleFlushPendingEvents();
        }
        return;
    }
    {
        std::lock_guard<exlib::spinlock> emit_lock(m_trailers_emit_lock);
        emitPendingTrailersLocked();
        emitClose(this, hadError);
    }
}

bool Http2Stream::hasReadableOrClosed()
{
    m_recv_lock.lock();
    bool ready = !m_recv_queue.empty()
        || m_recv_end.load(std::memory_order_acquire)
        || m_closed.load(std::memory_order_acquire)
        || m_destroyed.load(std::memory_order_acquire);
    m_recv_lock.unlock();
    return ready;
}

void Http2Stream::tryEmitCloseAfterRead(bool hadError)
{
    // Event-mode readers emit close after end/finish/error in their own
    // delivery order; only handle pull/passive consumers here.
    if (reader)
        return;

    // A pending trailers block always terminates the received stream. Once
    // all DATA has been consumed, deliver trailers before any queued
    // finish/close event (the next read call used to emit them after close).
    emitPendingTrailers();

    // The write side is in end()'s shutdownWrite() and has not emitted
    // 'finish' yet, or an endStream request's finish event is still queued.
    // Let the pending finish (R6-02) or AsyncEndEmitter (R3-07) emit close
    // after finish.
    if (m_finishEmitted.value() == 0
        && (m_writeFinished.value() != 0
            || m_finish_scheduled.load(std::memory_order_acquire)))
        return;

    if (!m_closed.load(std::memory_order_acquire)
        && !(m_send_end.load(std::memory_order_acquire)
            && m_recv_end.load(std::memory_order_acquire)))
        return;

    bool has_data;
    m_recv_lock.lock();
    has_data = !m_recv_queue.empty();
    m_recv_lock.unlock();
    if (has_data && !m_destroyed.load(std::memory_order_acquire))
        return;

    bool err = hadError
        || m_has_close_error.load(std::memory_order_acquire)
        || m_error_code.load(std::memory_order_acquire) != 0;
    emitCloseOrdered(err);
}

void Http2Stream::cancelReadTimer()
{
    obj_ptr<Http2WaitTimer> timer;
    m_recv_lock.lock();
    timer = std::move(m_recv_timer);
    m_recv_lock.unlock();
    if (timer)
        timer->cancel();
}

void Http2Stream::cancelHeadersTimer()
{
    obj_ptr<Http2WaitTimer> timer;
    m_headers_lock.lock();
    timer = std::move(m_headers_timer);
    m_headers_lock.unlock();
    if (timer)
        timer->cancel();
}

void Http2Stream::failReadTimeout()
{
    AsyncHandle ac;
    obj_ptr<Http2WaitTimer> timer;
    m_recv_lock.lock();
    ac = std::move(m_recv_ac);
    m_wait_exact = false;
    timer = std::move(m_recv_timer);
    m_recv_lock.unlock();
    if (timer)
        timer->cancel();
    if (ac)
        ac.apost(http2_timeout_error());
    if (!m_closed.load(std::memory_order_acquire) && !m_destroyed.load(std::memory_order_acquire))
        abortStream(NGHTTP2_CANCEL);
}

void Http2Stream::failHeadersTimeout()
{
    AsyncHandle ac;
    obj_ptr<Http2WaitTimer> timer;
    m_headers_lock.lock();
    ac = std::move(m_headers_ac);
    timer = std::move(m_headers_timer);
    m_headers_lock.unlock();
    if (timer)
        timer->cancel();
    if (ac)
        ac.apost(http2_timeout_error());
    if (!m_closed.load(std::memory_order_acquire) && !m_destroyed.load(std::memory_order_acquire))
        abortStream(NGHTTP2_CANCEL);
}

result_t Http2Stream::ensureResponseLocked()
{
    if (m_response_sent.load(std::memory_order_acquire))
        return result_t();

    if (!m_session || !m_session->m_is_server)
        return result_t();

    if (m_closed || m_destroyed || !m_session->m_nghttp2 || m_session->m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");

    std::unique_ptr<Http2HeaderArena> arena(new Http2HeaderArena());
    arena->names.push_back(":status");
    arena->values.push_back("200");
    arena->build();

    nghttp2_data_provider data_prd;
    data_prd.source.ptr = this;
    data_prd.read_callback = Http2Session::data_source_read_callback;

    // A HEAD request cannot have a payload: send HEADERS with END_STREAM and
    // mark the send side ended (subsequent writes fail with WRITE_AFTER_END).
    bool no_body = (m_request_method == "HEAD");
    int rv = m_session->m_nghttp2.submit_response(m_stream_id, arena->nva.data(), arena->nva.size(),
        no_body ? nullptr : &data_prd);
    if (rv != 0)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message(exlib::string("Http2Stream: submit response failed: ") + nghttp2_strerror(rv));

    m_session->registerHeaderArena(std::move(arena));
    m_response_sent.store(true, std::memory_order_release);
    if (no_body) {
        m_send_lock.lock();
        m_send_end.store(true, std::memory_order_release);
        m_send_lock.unlock();
    }
    return result_t();
}

result_t Http2Stream::get_id(int32_t& retVal)
{
    retVal = m_stream_id;
    return result_t();
}

result_t Http2Stream::get_closed(bool& retVal)
{
    retVal = m_closed;
    return result_t();
}

result_t Http2Stream::get_destroyed(bool& retVal)
{
    retVal = m_destroyed;
    return result_t();
}

result_t Http2Stream::get_headers(HeaderMap& retVal)
{
    m_headers_lock.lock();
    obj_ptr<NObject> headers = m_headers;
    m_headers_lock.unlock();

    if (!headers)
        return result_t::return_null();

    // The received header block is stored as an NObject of strings so the
    // events can share it; the property reports the typed map instead of
    // making the caller deal with a duck-typed object.
    HeaderMap map;

    for (auto& item : headers->m_values) {
        const exlib::string& key = item.m_pos->first;
        if (item.m_val.object()) {
            obj_ptr<NArray> list = NArray::getInstance(item.m_val.object());
            if (list) {
                std::vector<exlib::string> values;
                int32_t n = list->length();
                for (int32_t i = 0; i < n; i++) {
                    Variant v;
                    list->_indexed_getter(i, v);
                    exlib::string s;
                    v.toString(s);
                    values.push_back(std::move(s));
                }
                map.set(key, HeaderMapValue(std::move(values)));
                continue;
            }
        }

        exlib::string value;
        item.m_val.toString(value);
        map.set(key, HeaderMapValue(value));
    }

    retVal = std::move(map);
    return result_t();
}

obj_ptr<NObject> Http2Stream::getHeadersSnapshot()
{
    m_headers_lock.lock();
    obj_ptr<NObject> headers = m_headers;
    m_headers_lock.unlock();
    return headers;
}

result_t Http2Stream::respond(HeaderMap& headers)
{
    if (m_closed || m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");

    if (!m_session || !m_session->m_nghttp2)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

    if (!m_session->m_is_server)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: respond() is only available on server streams.");

    if (m_response_sent.load(std::memory_order_acquire))
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_HEADERS_SENT").with_message("Http2Stream: headers already sent.");

    std::unique_ptr<Http2HeaderArena> arena(new Http2HeaderArena());
    arena->reserve(headers.size() + 1);

    // Expand all lines first, then build nva once the storage is final
    // (see append_header_map above). A missing :status defaults to 200 and
    // pseudo-headers are emitted before regular headers.
    int32_t status = 0;
    result_t hr = append_header_map(headers, arena->names, arena->values, HeaderMode::Response, true, &status);
    if (hr.failed())
        return hr;
    arena->build();

    std::unique_lock<std::mutex> lock(m_session->m_io_lock);
    if (m_closed || m_destroyed || !m_session || !m_session->m_nghttp2 || m_session->m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");
    if (m_response_sent.load(std::memory_order_acquire))
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_HEADERS_SENT").with_message("Http2Stream: headers already sent.");

    // Node auto-ends final responses that cannot carry a payload: HEAD, 204,
    // 205 and 304. Sending HEADERS without a data provider produces
    // END_STREAM and makes subsequent write() fail with
    // ERR_STREAM_WRITE_AFTER_END. Emit finish once before draining so a
    // close event triggered by END_STREAM cannot overtake it (R5-01/R5-02).
    bool no_body = (status == 204 || status == 205 || status == 304 || m_request_method == "HEAD");

    nghttp2_data_provider data_prd;
    data_prd.source.ptr = this;
    data_prd.read_callback = Http2Session::data_source_read_callback;

    int rv;
    if (no_body) {
        rv = m_session->m_nghttp2.submit_response(m_stream_id, arena->nva.data(), arena->nva.size(), nullptr);
    } else {
        rv = m_session->m_nghttp2.submit_response(m_stream_id, arena->nva.data(), arena->nva.size(), &data_prd);
    }
    if (rv != 0)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message(exlib::string("Http2Stream: submit response failed: ") + nghttp2_strerror(rv));

    m_session->registerHeaderArena(std::move(arena));
    m_response_sent.store(true, std::memory_order_release);
    if (no_body) {
        m_send_lock.lock();
        m_send_end.store(true, std::memory_order_release);
        m_send_lock.unlock();
        // Emit finish outside m_io_lock: a JS listener may re-enter stream
        // methods that take the same lock.
        lock.unlock();
        emitFinish(this);
        lock.lock();
        if (m_closed || m_destroyed || !m_session || !m_session->m_nghttp2 || m_session->m_destroyed)
            return result_t();
    }
    return m_session->drainOutputLocked();
}

result_t Http2Stream::additionalHeaders(HeaderMap& headers)
{
    if (m_closed || m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");

    if (!m_session || !m_session->m_is_server)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: additionalHeaders() is only available on server streams.");

    if (m_response_sent.load(std::memory_order_acquire))
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_HEADERS_AFTER_RESPOND").with_message("Http2Stream: informational headers must be sent before respond().");

    if (!headers.has(":status"))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_VALUE").with_message("Http2Stream: informational headers require :status.");

    std::unique_ptr<Http2HeaderArena> arena(new Http2HeaderArena());
    arena->reserve(headers.size());

    result_t vr = append_header_map(headers, arena->names, arena->values, HeaderMode::Informational);
    if (vr.failed())
        return vr;
    arena->build();

    std::lock_guard<std::mutex> lock(m_session->m_io_lock);
    if (m_closed || m_destroyed || !m_session || !m_session->m_nghttp2 || m_session->m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");
    if (m_response_sent.load(std::memory_order_acquire))
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_HEADERS_AFTER_RESPOND").with_message("Http2Stream: informational headers must be sent before respond().");

    int rv = m_session->m_nghttp2.submit_headers(m_stream_id, arena->nva.data(), arena->nva.size());
    if (rv < 0)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message(exlib::string("Http2Stream: submit headers failed: ") + nghttp2_strerror(rv));

    m_session->registerHeaderArena(std::move(arena));
    return m_session->drainOutputLocked();
}

result_t Http2Stream::sendTrailers(HeaderMap& headers)
{
    if (m_closed || m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");

    if (!m_session) return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

    // Server streams must have response headers first. Client request streams
    // already submitted request headers, so they can send trailers directly.
    if (m_session->m_is_server && !m_response_sent.load(std::memory_order_acquire))
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_TRAILERS_NOT_READY").with_message("Http2Stream: trailers require respond() first.");

    std::unique_ptr<Http2HeaderArena> arena(new Http2HeaderArena());
    arena->reserve(headers.size());

    result_t vr = append_header_map(headers, arena->names, arena->values, HeaderMode::Trailers);
    if (vr.failed())
        return vr;
    arena->build();

    std::unique_lock<std::mutex> lock(m_session->m_io_lock);
    if (m_closed || m_destroyed || !m_session || !m_session->m_nghttp2 || m_session->m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");
    if (m_session->m_is_server && !m_response_sent.load(std::memory_order_acquire))
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_TRAILERS_NOT_READY").with_message("Http2Stream: trailers require respond() first.");

    bool need_finish = false;
    {
        std::lock_guard<exlib::spinlock> send_lock(m_send_lock);
        if (m_trailers_set)
            return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_TRAILERS_ALREADY_SENT").with_message("Http2Stream: trailers already sent.");
        if (m_send_end.load(std::memory_order_acquire))
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");

        m_send_trailers = std::move(arena);
        m_trailers_set = true;
        m_trailers_ready = false;
        m_trailers_submitted = false;
        // Trailers carry END_STREAM: no more body writes are allowed once
        // they are queued. The data provider flushes queued body bytes with
        // DATA_FLAG_NO_END_STREAM and the drain loop submits the trailer.
        m_send_end.store(true, std::memory_order_release);

        // Sending trailers ends the write side (END_STREAM), so queue a
        // one-shot finish before any close that drainOutputLocked() may
        // trigger (R6-01).
        if (!m_session->m_internal
            && !m_finish_scheduled.exchange(true, std::memory_order_acq_rel)) {
            m_finished = true;
            m_writeFinished = true;
            need_finish = true;
        }
    }

    if (need_finish)
        m_session->enqueueStreamFinishEvent(this);
    m_session->m_nghttp2.resume_data(m_stream_id);
    result_t hr = m_session->drainOutputLocked();
    lock.unlock();
    if (need_finish)
        m_session->scheduleFlushPendingEvents();
    return hr;
}

bool Http2Stream::takeReadyTrailers(std::unique_ptr<Http2HeaderArena>& arena)
{
    std::lock_guard<exlib::spinlock> send_lock(m_send_lock);
    if (!m_trailers_ready || m_trailers_submitted || !m_send_trailers
        || m_closed || m_destroyed || !m_session || m_session->m_destroyed)
        return false;

    arena = std::move(m_send_trailers);
    m_trailers_ready = false;
    m_trailers_submitted = true;
    return true;
}

result_t Http2Stream::rstStream(int32_t code)
{
    if (m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is destroyed.");

    if (!m_session)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

    result_t hr;
    {
        std::lock_guard<std::mutex> lock(m_session->m_io_lock);
        if (!m_session->m_nghttp2 || m_session->m_destroyed)
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

        int rv = m_session->m_nghttp2.submit_rst_stream(m_stream_id, code);
        if (rv != 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Stream: submit rst_stream failed: ") + nghttp2_strerror(rv));

        m_closed = true;
        m_destroyed = true;
        m_error_code = code;
        hr = m_session->drainOutputLocked();
    }

    failWaiters(code != 0
        ? result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_STREAM_ERROR").with_message("Http2Stream: stream reset")
        : result_t());
    if (m_session)
        m_session->removeStream(m_stream_id);
    return hr;
}

result_t Http2Stream::get_fd(int32_t& retVal)
{
    return result_t::invalid_call();
}

result_t Http2Stream::readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    class AsyncRead : public AsyncState {
    public:
        AsyncRead(Http2Stream* stream, int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_stream(stream)
            , m_bytes(bytes)
            , m_retVal(retVal)
        {
            init(try_lock);
        }

        ~AsyncRead()
        {
            if (m_locked) {
                obj_ptr<Http2WaitTimer> timer;
                m_stream->m_recv_lock.lock();
                m_stream->m_wait_exact = false;
                timer = std::move(m_stream->m_recv_timer);
                m_stream->m_recv_lock.unlock();
                if (timer)
                    timer->cancel();
                m_stream->m_read_lock.unlock(this);
            }
        }

        virtual result_t error(result_t v) override
        {
            if (m_locked) {
                m_stream->m_recv_lock.lock();
                m_stream->m_wait_exact = false;
                m_stream->m_recv_lock.unlock();
                m_stream->m_read_lock.unlock(this);
                m_locked = false;
            }
            bool local_destroy = m_stream->m_local_destroy.load(std::memory_order_acquire);
            m_stream->tryEmitCloseAfterRead(true);
            // Local destroy()/destroy(err) ends the readable side with null;
            // the error (if any) was delivered through the 'error' event. An
            // in-flight blocked read used to receive the local RST's reset
            // error instead (R6-05).
            if (local_destroy)
                return result_t::return_null();
            return v;
        }

    public:
        ON_STATE(AsyncRead, try_lock)
        {
            m_locked = true;
            return m_stream->m_read_lock.lock(next(read)) ? result_t() : result_t::pending();
        }

        ON_STATE(AsyncRead, read)
        {
            m_stream->cancelReadTimer();

            m_stream->emitPendingTrailers();
            m_stream->m_recv_lock.lock();

            if (!m_stream->m_recv_queue.empty()) {
                size_t total = 0;
                for (auto& b : m_stream->m_recv_queue)
                    total += Buffer::Cast(b)->length();

                // Exact byte read: wait until enough bytes are queued (or EOF)
                // so read(n) does not return a short chunk while the peer is
                // still sending.
                if (m_bytes > 0 && total < (size_t)m_bytes
                    && !m_stream->m_recv_end && !m_stream->m_closed && !m_stream->m_destroyed) {
                    // Cap the amount buffered for one exact-read wait. Beyond
                    // the cap return a short read instead of crediting more
                    // stream window, so one reader cannot grow its queue
                    // without bound while other streams keep making progress.
                    if (total < http2_exact_buffer_limit(m_stream->m_session)) {
                        // An exact reader is actively waiting: advance the
                        // stream window for already queued payload now, and
                        // let onDataBuffer() credit newly arriving payload
                        // while the wait remains parked. Without this the peer
                        // stops at the 1 MiB stream window and both sides wait
                        // forever.
                        m_stream->m_wait_exact = true;
                        size_t credit = m_stream->m_window_uncredited;
                        m_stream->m_window_uncredited = 0;
                        m_stream->m_recv_ac = next(data_ready);
                        if (m_stream->m_timeout_ms > 0)
                            m_stream->m_recv_timer = new Http2WaitTimer(m_stream, m_stream->m_timeout_ms, false);
                        m_stream->m_recv_lock.unlock();
                        if (credit && m_stream->m_session)
                            m_stream->m_session->advanceStreamWindow(m_stream->m_stream_id, credit);
                        return result_t::pending();
                    }
                    // Buffer cap reached; fall through and return the queued
                    // bytes as a short read so the caller can drain/release.
                }

                m_stream->m_wait_exact = false;

                size_t overhead = 0;
                size_t taken = 0;
                obj_ptr<Buffer_base> out;

                if (m_bytes > 0) {
                    size_t want = std::min((size_t)m_bytes, total);
                    Buffer* first = Buffer::Cast(m_stream->m_recv_queue.front());
                    if (first->length() >= want) {
                        // Single-chunk read: slice zero-copy, keeping the rest
                        // as a view over the same backing store.
                        if (first->length() == want) {
                            out = m_stream->m_recv_queue.front();
                            m_stream->m_recv_queue.pop_front();
                            overhead = 128;
                        } else {
                            obj_ptr<Buffer_base> rem;
                            first->subarray(0, (int32_t)want, out);
                            first->subarray((int32_t)want, (int32_t)first->length(), rem);
                            m_stream->m_recv_queue.front() = rem;
                        }
                        taken = want;
                    } else {
                        exlib::string acc;
                        acc.resize(want);
                        char* acc_data = const_cast<char*>(acc.c_str());
                        size_t done = 0;
                        while (done < want) {
                            obj_ptr<Buffer_base>& front = m_stream->m_recv_queue.front();
                            Buffer* b = Buffer::Cast(front);
                            size_t blen = b->length();
                            size_t need = want - done;
                            if (blen <= need) {
                                memcpy(acc_data + done, b->data(), blen);
                                done += blen;
                                overhead += 128;
                                m_stream->m_recv_queue.pop_front();
                            } else {
                                memcpy(acc_data + done, b->data(), need);
                                done += need;
                                m_stream->m_recv_queue.front() = new Buffer(b->data() + need, blen - need);
                                break;
                            }
                        }
                        taken = want;
                        out = new Buffer(acc.c_str(), want);
                    }
                } else {
                    obj_ptr<Buffer_base> front = m_stream->m_recv_queue.front();
                    m_stream->m_recv_queue.pop_front();
                    taken = Buffer::Cast(front)->length();
                    overhead = 128;
                    out = front;
                }

                size_t charged = taken + overhead;
                if (m_stream->m_queued_bytes >= taken)
                    m_stream->m_queued_bytes -= taken;
                else
                    m_stream->m_queued_bytes = 0;

                size_t window_credit = std::min(taken, m_stream->m_window_uncredited);
                m_stream->m_window_uncredited -= window_credit;

                size_t session_release = std::min(charged, m_stream->m_session_accounted_bytes);
                m_stream->m_session_accounted_bytes -= session_release;

                bool queue_empty = m_stream->m_recv_queue.empty();
                m_stream->m_recv_lock.unlock();
                m_stream->m_read_lock.unlock(this);
                m_locked = false;
                m_retVal = out;

                if (m_stream->m_session) {
                    if (window_credit)
                        m_stream->m_session->advanceStreamWindow(m_stream->m_stream_id, window_credit);
                    if (session_release)
                        m_stream->m_session->subInboundBytes(session_release);
                }
                if (queue_empty) {
                    bool had_err = m_stream->m_has_close_error.load(std::memory_order_acquire)
                        || m_stream->m_error_code.load(std::memory_order_acquire) != 0;
                    m_stream->tryEmitCloseAfterRead(had_err);
                }
                return next();
            }

            m_stream->m_wait_exact = false;

            if (m_stream->m_recv_end) {
                m_stream->m_recv_lock.unlock();
                m_stream->m_read_lock.unlock(this);
                m_locked = false;
                // Trailers may have become pending after the entry check
                // above (onTrailers + onEnd racing with this read); deliver
                // them before the reader reports EOF/close.
                m_stream->emitPendingTrailers();
                m_stream->tryEmitCloseAfterRead(false);
                return next(result_t::return_null());
            }

            if (m_stream->m_closed || m_stream->m_destroyed) {
                uint32_t code = m_stream->m_error_code.load();
                bool has_term_error = m_stream->m_has_close_error.load(std::memory_order_acquire);
                bool local_destroy = m_stream->m_local_destroy.load(std::memory_order_acquire);
                result_t term_error = m_stream->m_close_error;
                m_stream->m_recv_lock.unlock();
                m_stream->m_read_lock.unlock(this);
                m_locked = false;
                // Same race as the EOF branch: pending trailers must precede
                // the terminal close/error.
                m_stream->emitPendingTrailers();
                bool had_error = code != 0 || has_term_error;
                m_stream->tryEmitCloseAfterRead(had_error);
                // Node's destroy() ends the readable side with null even when
                // an error was passed to destroy(err) (the error is delivered
                // through the stream 'error' event / RST_STREAM).
                if (local_destroy)
                    return next(result_t::return_null());
                if (has_term_error && term_error.failed())
                    return term_error;
                if (code != 0)
                    return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_STREAM_ERROR").with_message("Http2Stream: stream reset");
                return next(result_t::return_null());
            }

            // No data available — register as waiter (woken by onData/onEnd/onClose)
            m_stream->m_wait_exact = (m_bytes > 0);
            m_stream->m_recv_ac = next(data_ready);
            if (m_stream->m_timeout_ms > 0)
                m_stream->m_recv_timer = new Http2WaitTimer(m_stream, m_stream->m_timeout_ms, false);
            m_stream->m_recv_lock.unlock();
            return result_t::pending();
        }

        ON_STATE(AsyncRead, data_ready)
        {
            if (n.failed()) {
                m_stream->m_recv_lock.lock();
                m_stream->m_wait_exact = false;
                m_stream->m_recv_lock.unlock();
                m_stream->m_read_lock.unlock(this);
                m_locked = false;
                bool local_destroy = m_stream->m_local_destroy.load(std::memory_order_acquire);
                m_stream->tryEmitCloseAfterRead(true);
                // destroy()/destroy(err) ends the readable side with null;
                // the error (if any) was delivered through the 'error' event.
                // Without this an in-flight blocked read raced with the local
                // RST callback's onClose() and threw ERR_HTTP2_STREAM_ERROR
                // instead of returning null (R6-05).
                if (local_destroy)
                    return next(result_t::return_null());
                return n;
            }
            // Data or EOF arrived; re-check the queue/state in read.
            return next(read);
        }

    public:
        obj_ptr<Http2Stream> m_stream;
        int32_t m_bytes;
        obj_ptr<Buffer_base>& m_retVal;
        bool m_locked = false;
    };

    if (ac.isSync())
        return result_t::nosync();

    // Stream.read(0) contract: return null immediately without consuming data
    // or waiting for more.
    if (bytes == 0)
        return result_t::return_null();

    m_read_started.store(true, std::memory_order_release);
    return (new AsyncRead(this, bytes, retVal, std::move(ac)))->post(result_t());
}

result_t Http2Stream::writeBuffer(Buffer_base* data, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    if (m_send_end.load(std::memory_order_acquire))
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_STREAM_WRITE_AFTER_END").with_message("Http2Stream: write after end.");

    if (m_closed || m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");

    if (!m_session)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

    Buffer* buf = Buffer::Cast(data);
    result_t drain_hr;
    bool wait_for_watermark = false;

    {
        std::lock_guard<std::mutex> lock(m_session->m_io_lock);
        if (m_send_end.load(std::memory_order_acquire))
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_STREAM_WRITE_AFTER_END").with_message("Http2Stream: write after end.");
        if (m_closed || m_destroyed || m_session->m_destroyed || !m_session->m_nghttp2)
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");

        result_t resp_hr = ensureResponseLocked();
        if (resp_hr.failed())
            return resp_hr;

        m_send_lock.lock();
        if (m_send_end.load(std::memory_order_acquire)) {
            m_send_lock.unlock();
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_STREAM_WRITE_AFTER_END").with_message("Http2Stream: write after end.");
        }
        m_send_data.append((const char*)buf->data(), buf->length());
        m_send_lock.unlock();

        m_session->m_nghttp2.resume_data(m_stream_id);
        drain_hr = m_session->drainOutputLocked();
        if (drain_hr.failed())
            return drain_hr;

        // Decide backpressure AFTER draining: data_source_read_callback may
        // have consumed the whole appended chunk during drainOutputLocked().
        // Parking the continuation before that check used to lose the wakeup.
        m_send_lock.lock();
        size_t queued = m_send_data.length() - m_send_offset;
        if (queued > 1024 * 1024 && !m_send_end.load(std::memory_order_acquire)) {
            m_send_waiters.push_back(std::move(ac));
            wait_for_watermark = true;
        }
        m_send_lock.unlock();
    }

    if (wait_for_watermark)
        return result_t::pending();
    return result_t();
}

result_t Http2Stream::shutdownWrite(AsyncHandle ac)
{
    if (m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is destroyed.");

    if (!m_session)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

    result_t hr;
    {
        std::lock_guard<std::mutex> lock(m_session->m_io_lock);
        if (m_destroyed || m_session->m_destroyed || !m_session->m_nghttp2)
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");

        m_send_lock.lock();
        if (m_send_end.load(std::memory_order_acquire)) {
            m_send_lock.unlock();
            return result_t();
        }
        m_send_end.store(true, std::memory_order_release);
        m_send_lock.unlock();

        // A server stream that ends without respond() implicitly sends a 200
        // response (Node.js compatible) instead of leaving the peer waiting
        // for response headers forever.
        hr = ensureResponseLocked();
        if (hr.ok()) {
            // Resume the provider so nghttp2 emits the remaining DATA and END_STREAM.
            m_session->m_nghttp2.resume_data(m_stream_id);
            hr = m_session->drainOutputLocked();
        }
    }

    return hr;
}

result_t Http2Stream::flush(AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();
    if (!m_session)
        return result_t();
    return m_session->waitWriteDrain(5000, std::move(ac));
}

result_t Http2Stream::close(AsyncHandle ac)
{
    releaseKeepAlive();

    if (ac.isSync())
        return result_t::nosync();

    if (m_closed)
        return result_t();

    AsyncHandle rac, hac;
    std::list<AsyncHandle> send_waiters;
    obj_ptr<Http2WaitTimer> recv_timer, headers_timer;
    result_t drain_hr;
    bool cancel = false;

    {
        std::unique_lock<std::mutex> lock;
        if (m_session)
            lock = std::unique_lock<std::mutex>(m_session->m_io_lock);

        m_recv_lock.lock();
        m_closed = true;
        bool was_recv_end = m_recv_end;
        m_recv_end = true;
        m_wait_exact = false;
        rac = std::move(m_recv_ac);
        recv_timer = std::move(m_recv_timer);
        m_recv_lock.unlock();

        m_headers_lock.lock();
        hac = std::move(m_headers_ac);
        headers_timer = std::move(m_headers_timer);
        m_headers_lock.unlock();

        m_send_lock.lock();
        m_send_end.store(true, std::memory_order_release);
        send_waiters.swap(m_send_waiters);
        m_send_lock.unlock();

        // Client-initiated close() before the response finished cancels the
        // stream; server close() finishes the response write side gracefully
        // (existing respond(); write(); close() pattern).
        cancel = m_session && !m_session->m_is_server && !was_recv_end;

        // Mark the write side finished before sending END_STREAM/RST so an
        // synchronous onClose() triggered by drainOutputLocked() cannot emit
        // close before close() emits finish (R6-01).
        if (!cancel) {
            m_finished = true;
            m_writeFinished = true;
        }

        if (m_session && !m_session->m_destroyed && m_session->m_nghttp2) {
            if (cancel) {
                m_send_lock.lock();
                m_send_trailers.reset();
                m_trailers_ready = false;
                m_send_lock.unlock();
                m_session->m_nghttp2.submit_rst_stream(m_stream_id, NGHTTP2_NO_ERROR);
                drain_hr = m_session->drainOutputLocked();
            } else {
                drain_hr = ensureResponseLocked();
                if (drain_hr.ok()) {
                    m_session->m_nghttp2.resume_data(m_stream_id);
                    drain_hr = m_session->drainOutputLocked();
                }
            }
        }
    }

    if (recv_timer)
        recv_timer->cancel();
    if (headers_timer)
        headers_timer->cancel();

    bool had_rac = false;
    if (rac) {
        had_rac = true;
        rac.apost(result_t::return_null());
    }
    if (hac)
        hac.apost(result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream closed before headers received"));
    for (auto& w : send_waiters)
        w.apost(result_t());

    if (cancel && m_session)
        m_session->removeStream(m_stream_id);

    result_t ret = drain_hr;
    if (ret.ok() && m_session && !m_session->m_destroyed.load()) {
        // Flush the final RST/GOAWAY/response bytes cooperatively before
        // emitting finish/close; the state resumes the original close()
        // continuation with the resulting status.
        class asyncCloseFlush : public AsyncState {
        public:
            asyncCloseFlush(Http2Stream* stream, AsyncHandle ac, result_t ret, bool had_rac)
                : AsyncState(ac)
                , m_stream(stream)
                , m_ret(ret)
                , m_had_rac(had_rac)
            {
                init(flush);
            }

            ON_STATE(asyncCloseFlush, flush)
            {
                if (!m_stream->m_session || m_stream->m_session->m_destroyed.load())
                    return next(after_flush);
                return m_stream->m_session->waitWriteDrain(5000, next(after_flush));
            }

            ON_STATE(asyncCloseFlush, after_flush)
            {
                return next(m_stream->completeLocalClose(m_had_rac, m_ret));
            }

            virtual result_t error(result_t v) override
            {
                if (at(flush)) {
                    if (v.failed() && m_stream->m_session && !m_stream->m_session->m_destroyed.load())
                        m_ret = v;
                    return next(after_flush);
                }
                return v;
            }

        private:
            obj_ptr<Http2Stream> m_stream;
            result_t m_ret;
            bool m_had_rac;
        };

        (new asyncCloseFlush(this, std::move(ac), ret, had_rac))->apost(result_t());
        return result_t::pending();
    }

    return completeLocalClose(had_rac, ret);
}

void Http2Stream::destroyInternal(uint32_t rst_code, bool had_error)
{
    m_local_destroy.store(true, std::memory_order_release);
    m_closed = true;
    m_destroyed = true;
    m_error_code = rst_code;

    if (m_session) {
        std::lock_guard<std::mutex> lock(m_session->m_io_lock);
        if (!m_session->m_destroyed && m_session->m_nghttp2) {
            m_session->m_nghttp2.submit_rst_stream(m_stream_id, rst_code);
            m_session->drainOutputLocked();
        }
    }

    failWaiters(had_error
        ? result_t::make(CALL_E_CLOSED)
              .with_type_name(errtype::kError)
              .with_code("ERR_HTTP2_STREAM_ABORTED")
              .with_message("Http2Stream: stream destroyed")
        : result_t());

    if (m_session)
        m_session->removeStream(m_stream_id);
}

result_t Http2Stream::destroy(v8::Local<v8::Value> err, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    releaseKeepAlive();

    bool first = !m_destroyed.load();
    if (first) {
        bool has_err = !err.IsEmpty() && !err->IsUndefined() && !err->IsNull();
        uint32_t rst_code = NGHTTP2_NO_ERROR;
        if (has_err) {
            if (m_session && m_session->m_peer_goaway_code != 0)
                rst_code = (uint32_t)m_session->m_peer_goaway_code;
            else if (http2_is_abort_error(err))
                rst_code = NGHTTP2_CANCEL;
            else
                rst_code = NGHTTP2_INTERNAL_ERROR;
        }

        // Queue the error asynchronously so destroy(err) never throws
        // synchronously when no 'error' listener is registered. When there is
        // no listener at destroy() time, skip emission instead of raising an
        // unhandled exception from the async event job.
        //
        // Use the v8::Local async path: post_js snapshots the JS value into a
        // Global before the queued job runs; a Variant carrying a JS value only
        // holds the raw handle slot, invalidated before delivery.
        if (has_err) {
            Isolate* isolate = holder();
            int32_t count = 0;
            if (isolate && !isolate->is_terminating())
                listenerCount(isolate->NewString("error"), count);
            if (count > 0)
                post_js("error", &err, 1);
        }

        destroyInternal(rst_code, has_err);
    }

    if (ac.isSync()) {
        retVal = this;
        return result_t::nosync();
    }

    class AsyncDestroyEmitter : public AsyncState {
    public:
        AsyncDestroyEmitter(Http2Stream* stream, AsyncHandle ac)
            : AsyncState(ac)
            , m_stream(stream)
        {
            init(done);
        }

        ON_STATE(AsyncDestroyEmitter, done)
        {
            if (m_stream->m_finish_scheduled.load(std::memory_order_acquire))
                m_stream->emitFinishEvent();
            bool hadError = m_stream->m_has_close_error.load(std::memory_order_acquire)
                || m_stream->m_error_code.load(std::memory_order_acquire) != 0;
            m_stream->emitCloseNow(hadError);
            return next(0);
        }

    private:
        obj_ptr<Http2Stream> m_stream;
    };

    retVal = this;
    (new AsyncDestroyEmitter(this, std::move(ac)))->apost(result_t());
    return result_t::pending();
}

void Http2Stream::failWaiters(result_t err)
{
    AsyncHandle rac, hac;
    std::list<AsyncHandle> send_waiters;
    obj_ptr<Http2WaitTimer> recv_timer, headers_timer;
    result_t closed_err = result_t::make(CALL_E_CLOSED)
        .with_type_name(errtype::kError)
        .with_code("ERR_HTTP2_INVALID_STREAM")
        .with_message("Http2Stream: stream closed");

    m_recv_lock.lock();
    m_closed = true;
    m_wait_exact = false;
    rac = std::move(m_recv_ac);
    recv_timer = std::move(m_recv_timer);
    m_recv_lock.unlock();

    m_headers_lock.lock();
    hac = std::move(m_headers_ac);
    headers_timer = std::move(m_headers_timer);
    m_headers_lock.unlock();

    if (recv_timer)
        recv_timer->cancel();
    if (headers_timer)
        headers_timer->cancel();

    m_send_lock.lock();
    send_waiters.swap(m_send_waiters);
    m_send_data.clear();
    m_send_offset = 0;
    m_send_end.store(true, std::memory_order_release);
    m_send_trailers.reset();
    m_trailers_ready = false;
    m_send_lock.unlock();

    if (rac)
        rac.apost(err.failed() ? err : result_t::return_null());
    if (hac)
        hac.apost(err.failed() ? err : closed_err);
    for (auto& ac : send_waiters)
        ac.apost(err.failed() ? err : closed_err);

    drainRecvQueue();
    releaseKeepAlive();
}

void Http2Stream::drainRecvQueue()
{
    size_t released = 0;
    obj_ptr<Http2WaitTimer> timer;
    m_recv_lock.lock();
    m_recv_queue.clear();
    m_queued_bytes = 0;
    m_window_uncredited = 0;
    m_wait_exact = false;
    m_pending_trailers.Release();
    m_trailers_pending = false;
    timer = std::move(m_recv_timer);
    released = m_session_accounted_bytes;
    m_session_accounted_bytes = 0;
    m_recv_lock.unlock();

    if (timer)
        timer->cancel();
    if (released && m_session)
        m_session->subInboundBytes(released);
}

size_t Http2Stream::onData(const uint8_t* data, size_t len)
{
    return onDataBuffer(new Buffer(data, len));
}

size_t Http2Stream::onDataBuffer(obj_ptr<Buffer_base> buf)
{
    AsyncHandle ac;
    obj_ptr<Http2WaitTimer> timer;
    size_t credit = 0;
    size_t len = Buffer::Cast(buf)->length();

    m_recv_lock.lock();
    m_session_accounted_bytes += len + 128;
    m_queued_bytes += len;
    m_window_uncredited += len;
    m_recv_queue.push_back(buf);
    if (m_wait_exact && m_window_uncredited > 0
        && m_queued_bytes < http2_exact_buffer_limit(m_session)) {
        credit = m_window_uncredited;
        m_window_uncredited = 0;
    }
    ac = std::move(m_recv_ac);
    timer = std::move(m_recv_timer);
    m_recv_lock.unlock();

    if (timer)
        timer->cancel();
    if (ac)
        ac.apost(result_t());
    return credit;
}

void Http2Stream::onHeaders(obj_ptr<NObject> headers)
{
    m_headers_lock.lock();
    m_headers = headers;
    AsyncHandle ac = std::move(m_headers_ac);
    obj_ptr<Http2WaitTimer> timer = std::move(m_headers_timer);
    m_headers_lock.unlock();

    if (timer)
        timer->cancel();
    if (ac)
        ac.apost(result_t());
}

void Http2Stream::onTrailers(obj_ptr<NObject> headers)
{
    if (reader || m_read_started.load(std::memory_order_acquire)) {
        m_recv_lock.lock();
        m_pending_trailers = headers;
        m_trailers_pending = true;
        m_recv_lock.unlock();
        return;
    }

    if (m_session) {
        m_trailers_queued.store(true, std::memory_order_release);
        m_session->enqueueTrailerEvent(this, headers);
    }
}

bool Http2Stream::emitPendingTrailers()
{
    std::lock_guard<exlib::spinlock> emit_lock(m_trailers_emit_lock);
    return emitPendingTrailersLocked();
}

bool Http2Stream::emitPendingTrailersLocked()
{
    obj_ptr<NObject> trailers;
    m_recv_lock.lock();
    if (m_recv_queue.empty() && m_trailers_pending) {
        trailers = m_pending_trailers;
        m_pending_trailers.Release();
        m_trailers_pending = false;
    }
    m_recv_lock.unlock();
    if (!trailers)
        return false;
    Variant v = trailers;
    postEvent("trailers", &v, 1);
    return true;
}

result_t Http2Stream::waitHeaders(AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    m_headers_lock.lock();

    if (m_headers) {
        m_headers_lock.unlock();
        return result_t();
    }

    if (m_closed || m_destroyed || (m_session && m_session->m_destroyed)) {
        m_headers_lock.unlock();
        result_t term_error;
        if (getCloseError(term_error) && term_error.failed())
            return term_error;
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream closed before headers received");
    }

    m_headers_ac = std::move(ac);
    if (m_timeout_ms > 0)
        m_headers_timer = new Http2WaitTimer(this, m_timeout_ms, true);
    m_headers_lock.unlock();
    return result_t::pending();
}

void Http2Stream::abortStream(int32_t code)
{
    if (m_destroyed.load(std::memory_order_acquire))
        return;
    if (code == 0)
        code = NGHTTP2_CANCEL;

    if (m_session && !m_closed.load(std::memory_order_acquire)) {
        std::lock_guard<std::mutex> lock(m_session->m_io_lock);
        if (!m_session->m_destroyed && m_session->m_nghttp2 && !m_closed.load(std::memory_order_acquire))
            m_session->m_nghttp2.submit_rst_stream(m_stream_id, code);
        m_session->drainOutputLocked();
    }

    onClose((uint32_t)code);
}

void Http2Stream::onClose(uint32_t error_code)
{
    AsyncHandle rac, hac;
    std::list<AsyncHandle> send_waiters;
    obj_ptr<Http2WaitTimer> recv_timer, headers_timer;

    m_closed = true;
    if (error_code != 0) {
        m_destroyed = true;
        if (m_error_code.load() == 0)
            m_error_code = error_code;
    }
    uint32_t code = error_code != 0 ? error_code : m_error_code.load();
    // Capture before waking any waiter: a reader may run inline and detach
    // itself during rac.apost(), and must not change the close decision below.
    bool has_reader = reader.value() != nullptr;

    bool has_term_error = false;
    bool drop_unread_request = false;
    result_t term_error;
    bool has_data = false;
    m_recv_lock.lock();
    m_wait_exact = false;
    rac = std::move(m_recv_ac);
    recv_timer = std::move(m_recv_timer);
    has_term_error = m_has_close_error.load(std::memory_order_acquire);
    if (has_term_error)
        term_error = m_close_error;
    has_data = !m_recv_queue.empty();
    if (code == 0 && has_data && m_session && m_session->m_is_server
        && !rac && !has_reader
        && !m_read_started.load(std::memory_order_acquire)) {
        // A server request stream closed normally without any consumer ever
        // reading its body (for example, an early response). Nobody can drain
        // the buffered request payload now, so release it deterministically
        // instead of waiting for GC to destroy the stream object.
        drop_unread_request = true;
    }
    if (code != 0) {
        // Keep already received DATA for delivery before the error (R3-08);
        // only trailers/window credit are discarded on an error close. The
        // queued bytes stay charged to the session budget until drained.
        m_window_uncredited = 0;
        m_pending_trailers.Release();
        m_trailers_pending = false;
    }
    m_recv_lock.unlock();

    if (drop_unread_request)
        autoDrainUnreadRequest();

    m_headers_lock.lock();
    hac = std::move(m_headers_ac);
    headers_timer = std::move(m_headers_timer);
    m_headers_lock.unlock();

    if (recv_timer)
        recv_timer->cancel();
    if (headers_timer)
        headers_timer->cancel();

    bool had_error = code != 0 || has_term_error;
    result_t reset_err = has_term_error && term_error.failed()
        ? term_error
        : result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_STREAM_ERROR").with_message("Http2Stream: stream reset");

    bool had_rac = false;
    if (rac) {
        had_rac = true;
        if (had_error && !has_data)
            rac.apost(reset_err);
        else
            rac.apost(result_t::return_null());
    }

    if (hac)
        hac.apost(had_error ? reset_err
            : result_t::make(CALL_E_CLOSED)
                  .with_type_name(errtype::kError)
                  .with_code("ERR_HTTP2_INVALID_STREAM")
                  .with_message("Http2Stream: stream closed before headers received"));

    m_send_lock.lock();
    send_waiters.swap(m_send_waiters);
    if (code != 0) {
        m_send_data.clear();
        m_send_offset = 0;
    }
    m_send_end.store(true, std::memory_order_release);
    m_send_trailers.reset();
    m_trailers_ready = false;
    m_send_lock.unlock();
    for (auto& ac : send_waiters)
        ac.apost(had_error ? reset_err : result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream closed"));

    releaseKeepAlive();

    if (m_session)
        m_session->removeStream(m_stream_id);

    if (!has_reader && !had_rac)
        tryEmitCloseAfterRead(had_error);
}

void Http2Stream::onCloseError(const result_t& err)
{
    AsyncHandle rac, hac;
    std::list<AsyncHandle> send_waiters;
    obj_ptr<Http2WaitTimer> recv_timer, headers_timer;

    m_closed = true;
    m_destroyed = true;
    m_has_close_error.store(true, std::memory_order_release);
    // Capture before waking rac: a reader may run inline and detach itself in
    // rac.apost(), which would otherwise look like a non-reader stream and
    // emit a duplicate stream error event.
    bool has_reader = reader.value() != nullptr;

    bool has_data = false;
    m_recv_lock.lock();
    m_close_error = err;
    m_wait_exact = false;
    rac = std::move(m_recv_ac);
    recv_timer = std::move(m_recv_timer);
    has_data = !m_recv_queue.empty();
    m_window_uncredited = 0;
    m_pending_trailers.Release();
    m_trailers_pending = false;
    m_recv_lock.unlock();

    m_headers_lock.lock();
    hac = std::move(m_headers_ac);
    headers_timer = std::move(m_headers_timer);
    m_headers_lock.unlock();

    if (recv_timer)
        recv_timer->cancel();
    if (headers_timer)
        headers_timer->cancel();

    result_t wake_err = err.failed() ? err
        : result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream closed");

    bool had_rac = false;
    if (rac) {
        had_rac = true;
        if (has_data)
            rac.apost(result_t());
        else
            rac.apost(wake_err);
    }

    if (hac)
        hac.apost(wake_err);

    m_send_lock.lock();
    send_waiters.swap(m_send_waiters);
    m_send_data.clear();
    m_send_offset = 0;
    m_send_end.store(true, std::memory_order_release);
    m_send_trailers.reset();
    m_trailers_ready = false;
    m_send_lock.unlock();
    for (auto& ac : send_waiters)
        ac.apost(wake_err);

    releaseKeepAlive();

    if (m_session)
        m_session->removeStream(m_stream_id);

    if (!has_reader) {
        // While nghttp2 callbacks are running inside recv(), emitting JS
        // error listeners directly would run under the session/io locks.
        // Queue the error behind pending events instead (flush outside recv).
        if (m_session && m_session->m_in_read_recv.load(std::memory_order_acquire))
            m_session->enqueueStreamErrorEvent(this, wake_err);
        else
            emitStreamError(wake_err);
    }

    if (!has_reader && !had_rac)
        tryEmitCloseAfterRead(true);
}

void Http2Stream::onEnd()
{
    AsyncHandle rac;
    obj_ptr<Http2WaitTimer> timer;
    m_recv_lock.lock();
    m_recv_end = true;
    m_wait_exact = false;
    rac = std::move(m_recv_ac);
    timer = std::move(m_recv_timer);
    m_recv_lock.unlock();
    if (timer)
        timer->cancel();
    if (rac)
        rac.apost(result_t::return_null());
}

} /* namespace fibjs */
