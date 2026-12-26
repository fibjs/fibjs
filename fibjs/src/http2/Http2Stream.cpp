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

void Http2WaitTimer::onTimeout()
{
    if (m_headers)
        m_stream->failHeadersTimeout();
    else
        m_stream->failReadTimeout();
}

Http2Stream::Http2Stream(Http2Session* session, int32_t stream_id)
    : m_session(session)
    , m_stream_id(stream_id)
{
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


result_t Http2Stream::onEventChange(exlib::string type, exlib::string ev,
    v8::Local<v8::Function> func)
{
    bool queue_finish = false;
    if (type == "newListener") {
        if (m_session)
            m_session->ensureEventTargetRoot(this);
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        m_state.has_event_listener = true;
        if (ev == "data" || ev == "readable")
            m_state.mode = ReadMode::Stream;
        if (m_state.finish_pending) {
            m_state.finish_pending = false;
            if (m_state.cause == TermCause::None
                && m_state.close != CloseState::Queued
                && m_state.close != CloseState::Deferred
                && m_session && m_session->hasEventQueue())
                queue_finish = true;
        }
    }

    if (queue_finish)
        m_session->queueEvent(this, "finish");
    if (type == "newListener" && m_session)
        progressLifecycle();

    return AsyncStream<Http2Stream_base>::onEventChange(std::move(type), ev, func);
}

bool Http2Stream::deliverEvent(Stream_base* stream, const exlib::string& ev,
    Variant* args, int32_t argCount,
    const std::function<void()>& on_done, result_t& hr)
{
    (void)stream;
    if (!m_session || !m_session->hasEventQueue())
        return false;

    if (ev == "data" || ev == "readable") {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        if (m_state.close == CloseState::Queued) {
            m_state.delivering_data = false;
            hr = result_t::invalid_call();
            return true;
        }
        hr = m_session->queueEvent(this, ev, args, argCount, on_done);
        m_state.delivering_data = false;
        return true;
    }

    hr = m_session->queueEvent(this, ev, args, argCount, on_done);
    return true;
}

bool Http2Stream::deliverError(Stream_base* stream, result_t err,
    bool only_if_listened, result_t& hr)
{
    (void)stream;
    if (!m_session || !m_session->hasEventQueue())
        return false;

    hr = m_session->queueError(this, std::move(err), only_if_listened);
    return true;
}

result_t Http2Stream::resume(obj_ptr<Stream_base>& retVal)
{
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        m_state.mode = ReadMode::Stream;
    }
    return AsyncStream<Http2Stream_base>::resume(retVal);
}

static result_t http2_stream_error(const char* code, const char* message)
{
    return result_t::make(CALL_E_CLOSED)
        .with_type_name(errtype::kError)
        .with_code(code)
        .with_message(message);
}

static result_t http2_closed_error()
{
    return http2_stream_error("ERR_HTTP2_INVALID_STREAM", "Http2Stream: stream is closed.");
}

static result_t http2_reset_error()
{
    return http2_stream_error("ERR_HTTP2_STREAM_ERROR", "Http2Stream: stream reset");
}

static result_t http2_stream_aborted_error()
{
    return http2_stream_error("ERR_HTTP2_STREAM_ABORTED", "Http2Stream: stream aborted");
}

bool Http2Stream::isClosed() const
{
    std::lock_guard<exlib::spinlock> slock(m_state_lock);
    return m_state.cause != TermCause::None || m_state.close != CloseState::Open;
}

bool Http2Stream::isDestroyed() const
{
    std::lock_guard<exlib::spinlock> slock(m_state_lock);
    switch (m_state.cause) {
    case TermCause::PeerReset:
    case TermCause::SessionFail:
    case TermCause::TransportEof:
    case TermCause::LocalReset:
    case TermCause::LocalDestroy:
        return true;
    default:
        return false;
    }
}

bool Http2Stream::isRemoteEnded() const
{
    std::lock_guard<exlib::spinlock> slock(m_state_lock);
    return m_state.read != ReadState::Open;
}

bool Http2Stream::isLocalEnded() const
{
    std::lock_guard<exlib::spinlock> slock(m_state_lock);
    return m_state.write == WriteState::LocalEnded || m_state.write == WriteState::Finished;
}

bool Http2Stream::isReadStarted() const
{
    std::lock_guard<exlib::spinlock> slock(m_state_lock);
    return m_state.mode != ReadMode::Unread;
}

bool Http2Stream::isLocalDestroyed() const
{
    std::lock_guard<exlib::spinlock> slock(m_state_lock);
    return m_state.cause == TermCause::LocalDestroy;
}

bool Http2Stream::hasResponseSent() const
{
    std::lock_guard<exlib::spinlock> slock(m_state_lock);
    return m_state.headers_sent;
}

bool Http2Stream::getCloseError(result_t& err)
{
    std::lock_guard<exlib::spinlock> slock(m_state_lock);
    if (m_state.close_error.failed()) {
        err = m_state.close_error;
        return true;
    }
    return false;
}

void Http2Stream::queueCloseLocked(bool had_error)
{
    if (!m_session || !m_session->hasEventQueue())
        return;
    Variant arg = had_error;
    m_session->queueEvent(this, "close", &arg, 1);
}

void Http2Stream::queueEndLocked()
{
    if (m_session && m_session->hasEventQueue())
        m_session->queueEvent(this, "end");
}

void Http2Stream::queueErrorLocked(result_t err)
{
    if (m_session && m_session->hasEventQueue())
        m_session->queueError(this, std::move(err), true);
}

void Http2Stream::afterCloseQueued()
{
    bool wait_nghttp2 = false;
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        if (m_state.close == CloseState::Queued && !m_state.nghttp2_closed
            && (m_state.cause == TermCause::None
                || m_state.cause == TermCause::LocalCloseGraceful))
            wait_nghttp2 = true;
    }
    if (wait_nghttp2)
        return;
    if (m_session)
        m_session->removeStream(m_stream_id);
    releaseKeepAlive();
}

bool Http2Stream::settleCloseLocked()
{
    if (m_state.cause != TermCause::None)
        return false;
    if (m_state.close != CloseState::Open && m_state.close != CloseState::PeerClosed)
        return false;
    if (m_state.read != ReadState::Ended || !isWriteSettledLocked())
        return false;

    m_state.close = CloseState::Queued;
    queueCloseLocked(false);
    return true;
}

bool Http2Stream::queuePendingTrailersLocked()
{
    if (m_state.trailers != TrailersState::Pending || !m_state.trailer_block)
        return false;
    Variant v = m_state.trailer_block;
    m_state.trailer_block.Release();
    m_state.trailers = TrailersState::Delivered;
    if (m_session && m_session->hasEventQueue())
        m_session->queueEvent(this, "trailers", &v, 1);
    return true;
}

bool Http2Stream::completeReadLocked()
{
    if (m_state.cause != TermCause::None)
        return false;
    if (m_state.read == ReadState::Ended)
        return false;

    m_state.read = ReadState::Ended;
    m_state.delivering_data = false;
    queuePendingTrailersLocked();
    queueEndLocked();
    return settleCloseLocked();
}

void Http2Stream::flushTrailersIfReady()
{
    m_recv_lock.lock();
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        if (m_state.cause == TermCause::None && m_recv_queue.empty())
            queuePendingTrailersLocked();
    }
    m_recv_lock.unlock();
}

void Http2Stream::progressLifecycle()
{
    bool close_queued = false;
    size_t released = 0;

    m_recv_lock.lock();
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        if (m_state.cause == TermCause::None
            && m_state.close != CloseState::Queued
            && isWriteSettledLocked()
            && m_state.read == ReadState::Ended) {
            close_queued = settleCloseLocked();
        } else if (m_state.cause == TermCause::None
            && m_state.close != CloseState::Queued
            && m_state.read == ReadState::RemoteEnded
            && isWriteSettledLocked()
            && m_state.mode != ReadMode::Stream) {
            if (m_session && m_session->m_is_server && m_state.mode == ReadMode::Unread) {
                // Server never read the request body: discard it and settle
                // the readable side with an end event (Node auto-drain).
                if (!m_recv_queue.empty()) {
                    m_recv_queue.clear();
                    m_queued_bytes = 0;
                    m_window_uncredited = 0;
                    released = m_session_accounted_bytes;
                    m_session_accounted_bytes = 0;
                }
                m_wait_exact = false;
                close_queued = completeReadLocked();
            } else if (m_session && !m_session->m_is_server
                && m_state.mode == ReadMode::Unread) {
                // Passive client with an empty body: nothing to consume.
                // Internal HttpClient response bodies have no JS wrapper yet
                // when headers/END_STREAM arrive; settle once a JS listener
                // is registered or the stream is read, so end/close are not
                // delivered before anyone can observe them.
                if (m_recv_queue.empty()
                    && (!m_session->isInternal() || m_state.has_event_listener))
                    close_queued = completeReadLocked();
            } else if (m_state.mode == ReadMode::Pull && m_recv_queue.empty()) {
                // Pull reader consumed the last buffered chunk (or is between
                // reads): settle trailers/end/close now that remote ended.
                m_wait_exact = false;
                close_queued = completeReadLocked();
            }
        }
    }
    m_recv_lock.unlock();

    if (released && m_session)
        m_session->subInboundBytes(released);
    if (close_queued)
        afterCloseQueued();
}

void Http2Stream::markLocalEnded()
{
    std::lock_guard<exlib::spinlock> slock(m_state_lock);
    if (m_state.cause == TermCause::None && m_state.write == WriteState::Open)
        m_state.write = WriteState::LocalEnded;
}

void Http2Stream::queueFinishEvent()
{
    std::lock_guard<exlib::spinlock> slock(m_state_lock);
    if (m_state.cause != TermCause::None)
        return;
    if (m_state.write == WriteState::Finished || m_state.write == WriteState::Failed)
        return;
    m_state.write = WriteState::Finished;
    if (m_session && m_session->hasEventQueue())
        m_session->queueEvent(this, "finish");
}

void Http2Stream::finishWrite()
{
    queueFinishEvent();
    progressLifecycle();
}

void Http2Stream::onRequestSubmitted(bool endStream, bool has_wrapper)
{
    bool queue_finish = false;
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        m_state.headers_sent = true;
        if (endStream && m_state.cause == TermCause::None && m_state.write == WriteState::Open) {
            m_state.write = WriteState::Finished;
            if (m_session && m_session->hasEventQueue()) {
                if (has_wrapper)
                    queue_finish = true;
                else
                    m_state.finish_pending = true;
            }
        }
    }
    if (queue_finish)
        m_session->queueEvent(this, "finish");
}

void Http2Stream::beginTerminate(TermCause cause, result_t err,
    bool has_js_error, TerminateOutcome& out)
{
    if (cause == TermCause::None) {
        out.skip = true;
        return;
    }

    m_recv_lock.lock();
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);

        if (m_state.cause != TermCause::None || m_state.close == CloseState::Queued) {
            out.skip = true;
        } else {
            m_state.cause = cause;
            if (err.failed())
                m_state.close_error = err;

            if (cause == TermCause::LocalCloseGraceful && m_state.write != WriteState::Finished) {
                m_state.write = WriteState::Finished;
                out.finish_event = true;
            } else if (m_state.write != WriteState::Finished) {
                m_state.write = WriteState::Failed;
            }

            bool clean_eof_end = (cause == TermCause::TransportEof
                && m_state.read == ReadState::RemoteEnded
                && m_state.mode == ReadMode::Stream);
            bool preserve = clean_eof_end
                || ((cause == TermCause::PeerReset
                        || cause == TermCause::SessionFail
                        || cause == TermCause::TransportEof)
                    && m_state.mode == ReadMode::Stream
                    && (!m_recv_queue.empty() || m_state.delivering_data));

            if (!clean_eof_end) {
                m_state.trailers = TrailersState::None;
                m_state.trailer_block.Release();
            }

            if (preserve) {
                m_state.close = CloseState::Deferred;
                m_wait_exact = false;
                m_window_uncredited = 0;
                out.rac = std::move(m_recv_ac);
                if (out.rac) {
                    out.wake_rac = true;
                    out.rac_ok = result_t();
                }
            } else {
                m_state.close = CloseState::Queued;
                m_state.delivering_data = false;
                // A clean transport EOF after END_STREAM already arrived is a
                // completed response: keep already buffered payload readable
                // for pull/passive consumers while queueing close now.
                bool keep_eof_data = (cause == TermCause::TransportEof
                    && m_state.read == ReadState::RemoteEnded
                    && !m_recv_queue.empty());
                bool had_recv_data = !m_recv_queue.empty();
                if (!keep_eof_data && had_recv_data) {
                    m_recv_queue.clear();
                    m_queued_bytes = 0;
                }
                if (had_recv_data) {
                    m_window_uncredited = 0;
                    out.released = m_session_accounted_bytes;
                    m_session_accounted_bytes = 0;
                }
                m_wait_exact = false;

                if (m_state.close_error.failed()
                    && (cause == TermCause::PeerReset
                        || cause == TermCause::SessionFail
                        || cause == TermCause::LocalReset))
                    out.queue_error = true;
                if (cause == TermCause::LocalDestroy && has_js_error)
                    out.queue_js_error = true;

                out.close_queued = true;

                out.rac = std::move(m_recv_ac);
                if (out.rac) {
                    out.wake_rac = true;
                    if (cause == TermCause::LocalDestroy
                        || cause == TermCause::TransportEof
                        || cause == TermCause::LocalCloseGraceful
                        || cause == TermCause::LocalCloseCancel)
                        out.rac_ok = result_t::return_null();
                    else if (m_state.close_error.failed())
                        out.rac_ok = m_state.close_error;
                    else
                        out.rac_ok = result_t::return_null();
                }
            }

            out.recv_timer = std::move(m_recv_timer);
            out.close_error = m_state.close_error;
        }
    }
    m_recv_lock.unlock();

    if (out.skip)
        return;

    {
        std::lock_guard<exlib::spinlock> hlock(m_headers_lock);
        out.hac = std::move(m_headers_ac);
        out.headers_timer = std::move(m_headers_timer);
    }

    bool preserve_outgoing = (cause == TermCause::LocalCloseGraceful);
    {
        std::lock_guard<exlib::spinlock> slock(m_send_lock);
        out.send_waiters.swap(m_send_waiters);
        if (!preserve_outgoing) {
            m_send_data.clear();
            m_send_offset = 0;
            m_send_trailers.reset();
            m_trailers_set = false;
            m_trailers_ready = false;
            m_trailers_submitted = false;
        }
    }

    out.ok_send = (cause == TermCause::LocalCloseGraceful
        || cause == TermCause::LocalCloseCancel);
}

void Http2Stream::deliverTerminate(v8::Local<v8::Value> js_err,
    TerminateOutcome& out)
{
    if (out.skip)
        return;

    if (out.finish_event && m_session && m_session->hasEventQueue())
        m_session->queueEvent(this, "finish");
    if (out.queue_error && m_session && m_session->hasEventQueue())
        m_session->queueError(this, out.close_error, true);
    if (out.queue_js_error && m_session)
        m_session->queueJsError(this, js_err, true);
    if (out.close_queued && m_session && m_session->hasEventQueue()) {
        Variant arg = out.close_error.failed();
        m_session->queueEvent(this, "close", &arg, 1);
    }

    if (out.recv_timer)
        out.recv_timer->cancel();
    if (out.headers_timer)
        out.headers_timer->cancel();
    out.recv_timer = nullptr;
    out.headers_timer = nullptr;

    result_t closed_err = http2_closed_error();
    result_t err_obj = out.close_error;
    result_t wake_err = err_obj.failed() ? err_obj : closed_err;

    if (out.wake_rac)
        out.rac.apost(out.rac_ok);
    if (out.hac)
        out.hac.apost(err_obj.failed() ? err_obj : closed_err);
    for (auto& w : out.send_waiters)
        w.apost(out.ok_send ? result_t() : wake_err);
    out.send_waiters.clear();

    if (out.released && m_session)
        m_session->subInboundBytes(out.released);

    releaseKeepAlive();
    if (out.close_queued)
        afterCloseQueued();
}

void Http2Stream::terminate(TermCause cause, result_t err,
    bool has_js_error, v8::Local<v8::Value> js_err)
{
    TerminateOutcome out;
    beginTerminate(cause, err, has_js_error, out);
    deliverTerminate(js_err, out);
}

void Http2Stream::onPeerReset()
{
    std::lock_guard<exlib::spinlock> slock(m_state_lock);
    m_state.peer_reset = true;
}

void Http2Stream::onPeerClose(uint32_t error_code)
{
    bool cleanup_only = false;
    bool wait_cleanup = false;
    bool peer_reset = false;
    bool readable_ended = false;
    bool set_clean_reset = false;
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        m_state.nghttp2_closed = true;
        peer_reset = m_state.peer_reset;
        if (m_state.close == CloseState::Queued) {
            if (m_state.cause == TermCause::None
                || m_state.cause == TermCause::LocalCloseGraceful) {
                // A peer RST_STREAM other than NO_ERROR cancels the stream even
                // when the local lifecycle already queued a clean close.
                if (peer_reset && error_code != NGHTTP2_NO_ERROR)
                    m_state.cause = TermCause::PeerReset;
                cleanup_only = true;
            } else
                wait_cleanup = true;
        } else if (m_state.cause != TermCause::None
            || m_state.close == CloseState::Deferred)
            return;
        else {
            if (m_state.close == CloseState::Open)
                m_state.close = CloseState::PeerClosed;
            readable_ended = m_state.read != ReadState::Open;
            // A peer RST_STREAM(NO_ERROR) is not a clean END_STREAM.
            if (!peer_reset && error_code == 0 && m_state.read == ReadState::Open)
                m_state.read = ReadState::RemoteEnded;
            // Clean peer reset after the response END_STREAM: keep the
            // buffered response readable, discard the request write side and
            // let the normal read->end->close path settle without an error.
            if (peer_reset && readable_ended
                && error_code == NGHTTP2_NO_ERROR) {
                m_state.clean_request_reset = true;
                set_clean_reset = true;
            }
        }
    }

    if (wait_cleanup)
        return;
    if (cleanup_only) {
        afterCloseQueued();
        return;
    }

    if (set_clean_reset) {
        // Drop pending outgoing payload/trailers and wake backpressure
        // waiters successfully (Node settleWrite semantics). Keep any already
        // queued response data untouched for readers to consume.
        std::list<AsyncHandle> send_waiters;
        {
            std::lock_guard<exlib::spinlock> slock(m_send_lock);
            send_waiters.swap(m_send_waiters);
            m_send_data.clear();
            m_send_offset = 0;
            m_send_trailers.reset();
            m_trailers_set = false;
            m_trailers_ready = false;
            m_trailers_submitted = false;
        }
        for (auto& w : send_waiters)
            w.apost(result_t());
        progressLifecycle();
        return;
    }

    if (peer_reset && !readable_ended) {
        bool clean_code = (error_code == NGHTTP2_NO_ERROR || error_code == NGHTTP2_CANCEL);
        terminate(TermCause::PeerReset,
            clean_code ? http2_stream_aborted_error() : http2_reset_error());
        return;
    }

    if (error_code == 0) {
        progressLifecycle();
        return;
    }

    terminate(TermCause::PeerReset, http2_reset_error());
}

void Http2Stream::onSessionTerminate(const result_t& err)
{
    bool already_queued = false;
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        m_state.nghttp2_closed = true;
        already_queued = (m_state.close == CloseState::Queued
            && (m_state.cause == TermCause::None
                || m_state.cause == TermCause::LocalCloseGraceful));
    }
    if (already_queued) {
        afterCloseQueued();
        return;
    }
    if (err.failed())
        terminate(TermCause::SessionFail, err);
    else
        terminate(TermCause::TransportEof, result_t());
}

void Http2Stream::terminateLocalReset(int32_t code, result_t err)
{
    if (code == 0 && !err.failed())
        terminate(TermCause::LocalReset, result_t());
    else
        terminate(TermCause::LocalReset,
            err.failed() ? err : http2_reset_error());
}

void Http2Stream::onTrailers(obj_ptr<NObject> headers)
{
    std::lock_guard<exlib::spinlock> slock(m_state_lock);
    if (m_state.cause != TermCause::None || m_state.trailers != TrailersState::None)
        return;

    m_state.trailer_block = headers;
    m_state.trailers = TrailersState::Pending;
    if (m_state.mode == ReadMode::Unread)
        queuePendingTrailersLocked();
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

void Http2Stream::onEnd()
{
    bool changed = false;
    AsyncHandle rac;
    obj_ptr<Http2WaitTimer> timer;

    m_recv_lock.lock();
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        if (m_state.cause == TermCause::None && m_state.read == ReadState::Open) {
            m_state.read = ReadState::RemoteEnded;
            changed = true;
        }
    }
    m_wait_exact = false;
    rac = std::move(m_recv_ac);
    timer = std::move(m_recv_timer);
    m_recv_lock.unlock();

    if (timer)
        timer->cancel();
    if (rac)
        rac.apost(result_t::return_null());
    if (changed)
        progressLifecycle();
}

size_t Http2Stream::queuedBytes()
{
    m_recv_lock.lock();
    size_t n = m_queued_bytes;
    m_recv_lock.unlock();
    return n;
}

bool Http2Stream::hasReadableOrClosed()
{
    m_recv_lock.lock();
    bool ready;
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        ready = !m_recv_queue.empty()
            || m_state.read != ReadState::Open
            || m_state.cause != TermCause::None
            || m_state.close != CloseState::Open;
    }
    m_recv_lock.unlock();
    return ready;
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

void Http2Stream::failTimeout(bool headers)
{
    result_t err = http2_timeout_error();
    AsyncHandle ac;
    obj_ptr<Http2WaitTimer> timer;
    if (headers) {
        m_headers_lock.lock();
        ac = std::move(m_headers_ac);
        timer = std::move(m_headers_timer);
        m_headers_lock.unlock();
    } else {
        m_recv_lock.lock();
        ac = std::move(m_recv_ac);
        m_wait_exact = false;
        timer = std::move(m_recv_timer);
        m_recv_lock.unlock();
    }
    if (timer)
        timer->cancel();
    if (ac)
        ac.apost(err);
    if (isClosed())
        return;

    terminateLocalReset(NGHTTP2_CANCEL, err);
    if (!m_session)
        return;
    NgHttp2Handler::Transaction tx(m_session->m_nghttp2);
    if (!m_session->isDestroyed() && m_session->m_nghttp2.valid_locked()) {
        m_session->m_nghttp2.submit_rst_stream_locked(m_stream_id, NGHTTP2_CANCEL);
        m_session->drainOutputLocked();
    }
}

void Http2Stream::failReadTimeout()
{
    failTimeout(false);
}

void Http2Stream::failHeadersTimeout()
{
    failTimeout(true);
}

result_t Http2Stream::ensureResponseLocked(bool* finish_queued)
{
    if (hasResponseSent())
        return result_t();

    if (!m_session || !m_session->m_is_server)
        return result_t();

    if (isClosed() || !m_session->m_nghttp2.valid_locked() || m_session->isDestroyed())
        return http2_closed_error();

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
    int rv = m_session->m_nghttp2.submit_response_locked(m_stream_id, arena->nva.data(), arena->nva.size(),
        no_body ? nullptr : &data_prd);
    if (rv != 0)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message(exlib::string("Http2Stream: submit response failed: ") + nghttp2_strerror(rv));

    m_session->registerHeaderArena(std::move(arena));
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        m_state.headers_sent = true;
        if (no_body && m_state.cause == TermCause::None && m_state.write == WriteState::Open)
            m_state.write = WriteState::LocalEnded;
    }
    if (no_body) {
        queueFinishEvent();
        if (finish_queued)
            *finish_queued = true;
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
    std::lock_guard<exlib::spinlock> slock(m_state_lock);
    retVal = m_state.cause != TermCause::None || m_state.close != CloseState::Open;
    return result_t();
}

result_t Http2Stream::get_destroyed(bool& retVal)
{
    retVal = isDestroyed();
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
    if (isClosed())
        return http2_closed_error();

    if (!m_session || !m_session->m_nghttp2)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

    if (!m_session->m_is_server)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: respond() is only available on server streams.");

    if (hasResponseSent())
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

    bool no_body = (status == 204 || status == 205 || status == 304 || m_request_method == "HEAD");
    result_t drain_hr;
    {
        NgHttp2Handler::Transaction tx(m_session->m_nghttp2);
        if (isClosed() || !m_session || !m_session->m_nghttp2.valid_locked() || m_session->isDestroyed())
            return http2_closed_error();
        if (hasResponseSent())
            return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_HEADERS_SENT").with_message("Http2Stream: headers already sent.");

        // Node auto-ends final responses that cannot carry a payload: HEAD, 204,
        // 205 and 304. Sending HEADERS without a data provider produces
        // END_STREAM and makes subsequent write() fail with
        // ERR_STREAM_WRITE_AFTER_END. Emit finish once before draining so a
        // close event triggered by END_STREAM cannot overtake it.
        nghttp2_data_provider data_prd;
        data_prd.source.ptr = this;
        data_prd.read_callback = Http2Session::data_source_read_callback;

        int rv;
        if (no_body) {
            rv = m_session->m_nghttp2.submit_response_locked(m_stream_id, arena->nva.data(), arena->nva.size(), nullptr);
        } else {
            rv = m_session->m_nghttp2.submit_response_locked(m_stream_id, arena->nva.data(), arena->nva.size(), &data_prd);
        }
        if (rv != 0)
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message(exlib::string("Http2Stream: submit response failed: ") + nghttp2_strerror(rv));

        m_session->registerHeaderArena(std::move(arena));
        {
            std::lock_guard<exlib::spinlock> slock(m_state_lock);
            m_state.headers_sent = true;
            if (no_body && m_state.cause == TermCause::None && m_state.write == WriteState::Open)
                m_state.write = WriteState::LocalEnded;
        }
        if (no_body)
            queueFinishEvent();
        drain_hr = m_session->drainOutputLocked();
    }
    if (no_body)
        progressLifecycle();
    return drain_hr;
}

result_t Http2Stream::additionalHeaders(HeaderMap& headers)
{
    if (isClosed())
        return http2_closed_error();

    if (!m_session || !m_session->m_is_server)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: additionalHeaders() is only available on server streams.");

    if (hasResponseSent())
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_HEADERS_AFTER_RESPOND").with_message("Http2Stream: informational headers must be sent before respond().");

    if (!headers.has(":status"))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_VALUE").with_message("Http2Stream: informational headers require :status.");

    std::unique_ptr<Http2HeaderArena> arena(new Http2HeaderArena());
    arena->reserve(headers.size());

    result_t vr = append_header_map(headers, arena->names, arena->values, HeaderMode::Informational);
    if (vr.failed())
        return vr;
    arena->build();

    NgHttp2Handler::Transaction tx(m_session->m_nghttp2);
    if (isClosed() || !m_session || !m_session->m_nghttp2.valid_locked() || m_session->isDestroyed())
        return http2_closed_error();
    if (hasResponseSent())
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_HEADERS_AFTER_RESPOND").with_message("Http2Stream: informational headers must be sent before respond().");

    int rv = m_session->m_nghttp2.submit_headers_locked(m_stream_id, arena->nva.data(), arena->nva.size());
    if (rv < 0)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message(exlib::string("Http2Stream: submit headers failed: ") + nghttp2_strerror(rv));

    m_session->registerHeaderArena(std::move(arena));
    return m_session->drainOutputLocked();
}

result_t Http2Stream::sendTrailers(HeaderMap& headers)
{
    {
        std::lock_guard<exlib::spinlock> send_lock(m_send_lock);
        if (m_trailers_set)
            return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_TRAILERS_ALREADY_SENT").with_message("Http2Stream: trailers already sent.");
    }

    if (isClosed())
        return http2_closed_error();

    if (!m_session) return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

    // Server streams must have response headers first. Client request streams
    // already submitted request headers, so they can send trailers directly.
    if (m_session->m_is_server && !hasResponseSent())
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_TRAILERS_NOT_READY").with_message("Http2Stream: trailers require respond() first.");

    std::unique_ptr<Http2HeaderArena> arena(new Http2HeaderArena());
    arena->reserve(headers.size());

    result_t vr = append_header_map(headers, arena->names, arena->values, HeaderMode::Trailers);
    if (vr.failed())
        return vr;
    arena->build();

    result_t hr;
    {
        NgHttp2Handler::Transaction tx(m_session->m_nghttp2);
        if (isClosed() || !m_session || !m_session->m_nghttp2.valid_locked() || m_session->isDestroyed())
            return http2_closed_error();
        if (m_session->m_is_server && !hasResponseSent())
            return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_TRAILERS_NOT_READY").with_message("Http2Stream: trailers require respond() first.");

        {
            std::lock_guard<exlib::spinlock> send_lock(m_send_lock);
            if (m_trailers_set)
                return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_TRAILERS_ALREADY_SENT").with_message("Http2Stream: trailers already sent.");
            if (isLocalEnded())
                return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");

            m_send_trailers = std::move(arena);
            m_trailers_set = true;
            m_trailers_ready = false;
            m_trailers_submitted = false;
        }

        markLocalEnded();
        m_session->m_nghttp2.resume_data_locked(m_stream_id);
        hr = m_session->drainOutputLocked();
    }
    finishWrite();
    return hr;
}

bool Http2Stream::takeReadyTrailers(std::unique_ptr<Http2HeaderArena>& arena)
{
    std::lock_guard<exlib::spinlock> send_lock(m_send_lock);
    if (!m_trailers_ready || m_trailers_submitted || !m_send_trailers
        || !m_session || m_session->isDestroyed())
        return false;
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        if (m_state.cause != TermCause::None
            && m_state.cause != TermCause::LocalCloseGraceful)
            return false;
    }

    arena = std::move(m_send_trailers);
    m_trailers_ready = false;
    m_trailers_submitted = true;
    return true;
}

result_t Http2Stream::rstStream(int32_t code)
{
    if (isDestroyed())
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is destroyed.");

    if (!m_session)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

    result_t hr;
    TerminateOutcome out;
    {
        NgHttp2Handler::Transaction tx(m_session->m_nghttp2);
        if (!m_session->m_nghttp2.valid_locked() || m_session->isDestroyed())
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

        int rv = m_session->m_nghttp2.submit_rst_stream_locked(m_stream_id, code);
        if (rv != 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Stream: submit rst_stream failed: ") + nghttp2_strerror(rv));

        // Publish the terminated state while nghttp2 is still serialized so
        // callbacks raised by draining the RST cannot settle another path.
        result_t term_err = (code == 0) ? result_t() : http2_reset_error();
        beginTerminate(TermCause::LocalReset, term_err, false, out);
        hr = m_session->drainOutputLocked();
    }
    // Event queueing, timer cancellation, waiter wakeups and stream removal
    // happen outside the session transaction lock.
    deliverTerminate(v8::Local<v8::Value>(), out);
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
            // Local destroy()/close() ends the readable side with null; the
            // error (if any) was delivered through the stream event queue.
            if (m_stream->isLocalDestroyed())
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
            m_stream->flushTrailersIfReady();
            m_stream->m_recv_lock.lock();

            if (!m_stream->m_recv_queue.empty()) {
                size_t total = 0;
                for (auto& b : m_stream->m_recv_queue)
                    total += Buffer::Cast(b)->length();

                bool can_wait_exact = false;
                {
                    std::lock_guard<exlib::spinlock> slock(m_stream->m_state_lock);
                    can_wait_exact = m_stream->m_state.cause == TermCause::None
                        && m_stream->m_state.read == ReadState::Open
                        && m_stream->m_state.close == CloseState::Open;
                }

                // Exact byte read: wait until enough bytes are queued (or EOF)
                // so read(n) does not return a short chunk while the peer is
                // still sending.
                if (m_bytes > 0 && total < (size_t)m_bytes && can_wait_exact) {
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
                        obj_ptr<Http2WaitTimer> timer;
                        int32_t timeout_ms = m_stream->m_timeout_ms;
                        if (timeout_ms > 0) {
                            timer = new Http2WaitTimer(m_stream, false);
                            m_stream->m_recv_timer = timer;
                        }
                        m_stream->m_recv_lock.unlock();
                        if (timer)
                            timer->armTimer(timeout_ms);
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

                size_t window_credit = 0;
                bool close_queued = false;
                {
                    std::lock_guard<exlib::spinlock> slock(m_stream->m_state_lock);
                    StreamState& st = m_stream->m_state;
                    bool stream_mode = (st.mode == ReadMode::Stream);
                    if (stream_mode)
                        st.delivering_data = true;
                    if (st.cause == TermCause::None) {
                        window_credit = std::min(taken, m_stream->m_window_uncredited);
                        m_stream->m_window_uncredited -= window_credit;
                    } else {
                        m_stream->m_window_uncredited = 0;
                    }
                    if (!stream_mode && m_stream->m_recv_queue.empty()
                        && st.cause == TermCause::None && st.read != ReadState::Open)
                        close_queued = m_stream->completeReadLocked();
                }

                size_t session_release = std::min(charged, m_stream->m_session_accounted_bytes);
                m_stream->m_session_accounted_bytes -= session_release;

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
                if (close_queued)
                    m_stream->afterCloseQueued();
                return next();
            }

            m_stream->m_wait_exact = false;

            bool close_queued = false;
            bool terminal = false;
            bool complete_read = false;
            result_t term_ret = result_t::return_null();
            {
                std::lock_guard<exlib::spinlock> slock(m_stream->m_state_lock);
                StreamState& st = m_stream->m_state;
                if (st.cause != TermCause::None) {
                    terminal = true;
                    if (st.close == CloseState::Deferred) {
                        // Active event reader drained all already received DATA
                        // before this terminal error/close.
                        st.close = CloseState::Queued;
                        st.delivering_data = false;
                        bool clean_eof_end = (st.cause == TermCause::TransportEof
                            && st.read == ReadState::RemoteEnded);
                        if (!clean_eof_end) {
                            if (st.trailers != TrailersState::None) {
                                st.trailers = TrailersState::None;
                                st.trailer_block.Release();
                            }
                        } else if (st.trailers == TrailersState::Pending && st.trailer_block) {
                            Variant v = st.trailer_block;
                            st.trailer_block.Release();
                            st.trailers = TrailersState::Delivered;
                            if (m_stream->m_session && m_stream->m_session->hasEventQueue())
                                m_stream->m_session->queueEvent(m_stream, "trailers", &v, 1);
                        }
                        if (st.close_error.failed())
                            m_stream->queueErrorLocked(st.close_error);
                        if (clean_eof_end) {
                            st.read = ReadState::Ended;
                            m_stream->queueEndLocked();
                        }
                        m_stream->queueCloseLocked(st.close_error.failed());
                        close_queued = true;
                        if (st.cause == TermCause::LocalDestroy
                            || st.cause == TermCause::TransportEof
                            || st.cause == TermCause::LocalCloseGraceful
                            || st.cause == TermCause::LocalCloseCancel)
                            term_ret = result_t::return_null();
                        else if (st.close_error.failed())
                            term_ret = st.close_error;
                        else
                            term_ret = result_t::return_null();
                    } else if (st.close == CloseState::Queued) {
                        if (st.cause == TermCause::LocalDestroy
                            || st.cause == TermCause::TransportEof
                            || st.cause == TermCause::LocalCloseGraceful
                            || st.cause == TermCause::LocalCloseCancel)
                            term_ret = result_t::return_null();
                        else if (st.close_error.failed())
                            term_ret = st.close_error;
                        else
                            term_ret = result_t::return_null();
                    } else {
                        term_ret = st.close_error.failed() ? st.close_error : result_t::return_null();
                    }
                } else if (st.read != ReadState::Open) {
                    terminal = true;
                    complete_read = true;
                    close_queued = m_stream->completeReadLocked();
                }
            }

            if (terminal) {
                m_stream->m_recv_lock.unlock();
                m_stream->m_read_lock.unlock(this);
                m_locked = false;
                if (close_queued)
                    m_stream->afterCloseQueued();
                if (complete_read || !term_ret.failed())
                    return next(term_ret);
                return term_ret;
            }

            // No data available — register as waiter (woken by onData/onEnd/terminate)
            m_stream->m_wait_exact = (m_bytes > 0);
            m_stream->m_recv_ac = next(data_ready);
            obj_ptr<Http2WaitTimer> timer;
            int32_t timeout_ms = m_stream->m_timeout_ms;
            if (timeout_ms > 0) {
                timer = new Http2WaitTimer(m_stream, false);
                m_stream->m_recv_timer = timer;
            }
            m_stream->m_recv_lock.unlock();
            if (timer)
                timer->armTimer(timeout_ms);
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
                // destroy()/destroy(err) ends the readable side with null;
                // the error (if any) was delivered through the 'error' event.
                if (m_stream->isLocalDestroyed())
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

    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        if (m_state.mode == ReadMode::Unread)
            m_state.mode = ReadMode::Pull;
    }
    return (new AsyncRead(this, bytes, retVal, std::move(ac)))->post(result_t());
}

result_t Http2Stream::writeBuffer(Buffer_base* data, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        if (m_state.clean_request_reset)
            return result_t();
    }

    if (isLocalEnded())
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_STREAM_WRITE_AFTER_END").with_message("Http2Stream: write after end.");

    if (isDestroyed())
        return http2_closed_error();

    if (!m_session)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

    Buffer* buf = Buffer::Cast(data);
    result_t write_hr;
    bool wait_for_watermark = false;
    bool finish_queued = false;

    {
        NgHttp2Handler::Transaction tx(m_session->m_nghttp2);
        {
            std::lock_guard<exlib::spinlock> slock(m_state_lock);
            if (m_state.clean_request_reset)
                return result_t();
        }
        if (isLocalEnded()) {
            write_hr = result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_STREAM_WRITE_AFTER_END").with_message("Http2Stream: write after end.");
        } else if (isDestroyed() || isClosed() || m_session->isDestroyed() || !m_session->m_nghttp2.valid_locked()) {
            write_hr = http2_closed_error();
        } else {
            result_t resp_hr = ensureResponseLocked(&finish_queued);
            if (resp_hr.failed()) {
                write_hr = resp_hr;
            } else {
                m_send_lock.lock();
                if (isLocalEnded()) {
                    m_send_lock.unlock();
                    write_hr = result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_STREAM_WRITE_AFTER_END").with_message("Http2Stream: write after end.");
                } else {
                    m_send_data.append((const char*)buf->data(), buf->length());
                    m_send_lock.unlock();

                    m_session->m_nghttp2.resume_data_locked(m_stream_id);
                    write_hr = m_session->drainOutputLocked();
                }
            }
        }
    }

    if (finish_queued)
        progressLifecycle();
    if (write_hr.ok()) {
        // Decide backpressure outside the nghttp2 transaction. The send lock
        // is shared with data_source_read_callback, so a concurrent consumption
        // either makes queued low before we check or observes the parked waiter
        // and wakes it. Check the terminal state under the same lock so a
        // concurrent terminate() cannot clear the waiter set before we park.
        m_send_lock.lock();
        size_t queued = m_send_data.length() - m_send_offset;
        if (queued > 1024 * 1024) {
            bool can_wait = false;
            {
                std::lock_guard<exlib::spinlock> slock(m_state_lock);
                bool write_open = m_state.write != WriteState::Finished
                    && m_state.write != WriteState::LocalEnded;
                bool active = m_state.cause == TermCause::None
                    && m_state.close != CloseState::Queued
                    && m_state.close != CloseState::Deferred;
                can_wait = write_open && active;
            }
            if (can_wait) {
                m_send_waiters.push_back(std::move(ac));
                wait_for_watermark = true;
            }
        }
        m_send_lock.unlock();
    }
    if (write_hr.failed())
        return write_hr;
    if (wait_for_watermark)
        return result_t::pending();
    return result_t();
}

result_t Http2Stream::shutdownWrite(AsyncHandle ac)
{
    if (isDestroyed())
        return http2_closed_error();

    if (!m_session)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

    {
        bool clean_reset = false;
        bool close_queued = false;
        {
            std::lock_guard<exlib::spinlock> slock(m_state_lock);
            clean_reset = m_state.clean_request_reset;
            close_queued = m_state.close == CloseState::Queued;
        }
        if (clean_reset) {
            // Node _final completes immediately after CLEAN_REQUEST_RESET; the
            // stream is already closed at the protocol layer. Preserve the
            // one-shot finish ordering only when close has not been queued yet.
            if (!close_queued)
                finishWrite();
            return result_t();
        }
    }

    result_t hr;
    bool finish_after_drain = false;
    bool finish_queued = false;
    {
        NgHttp2Handler::Transaction tx(m_session->m_nghttp2);
        if (isDestroyed() || m_session->isDestroyed() || !m_session->m_nghttp2.valid_locked())
            return http2_closed_error();

        if (isLocalEnded())
            return result_t();

        // A local close already settled the send side; keep end()/shutdownWrite
        // idempotent in that case.
        if (isClosed())
            return result_t();

        markLocalEnded();

        // A server stream that ends without respond() implicitly sends a 200
        // response (Node.js compatible) instead of leaving the peer waiting
        // for response headers forever.
        hr = ensureResponseLocked(&finish_queued);
        if (hr.ok()) {
            // Resume the provider so nghttp2 emits the remaining DATA and END_STREAM.
            m_session->m_nghttp2.resume_data_locked(m_stream_id);
            hr = m_session->drainOutputLocked();
            finish_after_drain = true;
        }
    }

    if (finish_after_drain)
        finishWrite();
    else if (finish_queued)
        progressLifecycle();
    return hr;
}

result_t Http2Stream::flush(AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();
    if (!m_session)
        return result_t();
    return m_session->waitWriteDrain(Http2Session::kWriteDrainTimeoutMs, std::move(ac));
}

result_t Http2Stream::close(AsyncHandle ac)
{
    releaseKeepAlive();

    if (ac.isSync())
        return result_t::nosync();

    bool already_settled = false;
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        already_settled = m_state.cause != TermCause::None
            || m_state.close == CloseState::Queued
            || m_state.close == CloseState::Deferred;
    }
    if (already_settled)
        return result_t();

    {
        bool clean_reset = false;
        {
            std::lock_guard<exlib::spinlock> slock(m_state_lock);
            clean_reset = m_state.clean_request_reset;
        }
        if (clean_reset) {
            // The peer already reset the request side cleanly; do not send
            // another RST_STREAM or drop buffered response data.
            progressLifecycle();
            return result_t();
        }
    }

    result_t drain_hr;
    if (!m_session) {
        terminate(TermCause::LocalCloseCancel, result_t());
        return result_t();
    }

    if (!m_session->m_is_server) {
        // Client-initiated close() before the response finished cancels the
        // stream. Decide the terminal cause first so an on_stream_close
        // callback from drainOutputLocked() cannot settle a different path.
        terminate(TermCause::LocalCloseCancel, result_t());
        {
            NgHttp2Handler::Transaction tx(m_session->m_nghttp2);
            if (!m_session->isDestroyed() && m_session->m_nghttp2.valid_locked()) {
                m_session->m_nghttp2.submit_rst_stream_locked(m_stream_id, NGHTTP2_NO_ERROR);
                drain_hr = m_session->drainOutputLocked();
            }
        }
        if (m_session && !m_session->isDestroyed()) {
            result_t wr = m_session->waitWriteDrain(Http2Session::kWriteDrainTimeoutMs, std::move(ac));
            // A pending wait has already handed the continuation to the
            // session's write waiters; failed() is true for CALL_E_PENDDING too,
            // so only a real teardown error may short-circuit the close.
            if (wr.failed() && !wr.is_pending() && drain_hr.ok() && m_session->isDestroyed())
                return result_t();
            return wr;
        }
        return drain_hr;
    }

    // Server close() finishes the response write side gracefully (existing
    // respond(); write(); close() pattern). Events are decided synchronously
    // by terminate(); close() does not wait for network flush before enqueueing.
    bool finish_queued = false;
    {
        NgHttp2Handler::Transaction tx(m_session->m_nghttp2);
        if (!m_session->isDestroyed() && m_session->m_nghttp2.valid_locked()) {
            if (!isLocalEnded())
                markLocalEnded();
            drain_hr = ensureResponseLocked(&finish_queued);
            if (drain_hr.ok()) {
                m_session->m_nghttp2.resume_data_locked(m_stream_id);
                drain_hr = m_session->drainOutputLocked();
            }
        }
    }
    if (finish_queued)
        progressLifecycle();
    terminate(TermCause::LocalCloseGraceful, drain_hr);
    if (!m_session->isDestroyed()) {
        result_t wr = m_session->waitWriteDrain(Http2Session::kWriteDrainTimeoutMs, std::move(ac));
        // Closing the last stream of a GOAWAY-closing session can tear the
        // session down concurrently; the close itself already succeeded. A
        // pending wait keeps its registered waiter (failed() is true for
        // CALL_E_PENDDING), so it must be delivered by the writer/timeout
        // rather than abandoned here.
        if (wr.failed() && !wr.is_pending() && drain_hr.ok() && m_session->isDestroyed())
            return result_t();
        return wr;
    }
    return drain_hr;
}

result_t Http2Stream::destroy(v8::Local<v8::Value> err, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    releaseKeepAlive();
    retVal = this;

    bool first = !isClosed();
    if (first) {
        bool has_err = !err.IsEmpty() && !err->IsUndefined() && !err->IsNull();
        uint32_t rst_code = NGHTTP2_NO_ERROR;
        if (has_err) {
            int32_t peer_goaway = m_session ? m_session->peerGoawayCode() : 0;
            if (peer_goaway != 0)
                rst_code = (uint32_t)peer_goaway;
            else if (http2_is_abort_error(err))
                rst_code = NGHTTP2_CANCEL;
            else
                rst_code = NGHTTP2_INTERNAL_ERROR;
        }

        result_t marker;
        if (has_err) {
            marker = result_t::make(CALL_E_CLOSED)
                         .with_type_name(errtype::kError)
                         .with_code("ERR_HTTP2_STREAM_ABORTED")
                         .with_message("Http2Stream: stream destroyed");
        }

        // queueJsError only_if_listened=true: destroy(err) never throws when no
        // 'error' listener is registered.
        terminate(TermCause::LocalDestroy, marker, has_err, err);

        if (m_session) {
            NgHttp2Handler::Transaction tx(m_session->m_nghttp2);
            if (!m_session->isDestroyed() && m_session->m_nghttp2.valid_locked()) {
                m_session->m_nghttp2.submit_rst_stream_locked(m_stream_id, rst_code);
                m_session->drainOutputLocked();
            }
        }
    }

    if (ac.isSync())
        return result_t::nosync();
    return result_t();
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
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        m_state.trailer_block.Release();
        m_state.trailers = TrailersState::None;
        m_state.delivering_data = false;
    }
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
    bool discard = false;
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        discard = m_state.cause != TermCause::None
            || m_state.close == CloseState::Queued
            || m_state.read == ReadState::Ended;
    }
    if (discard) {
        m_recv_lock.unlock();
        return 0;
    }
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

result_t Http2Stream::waitHeaders(AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    m_headers_lock.lock();

    if (m_headers) {
        m_headers_lock.unlock();
        return result_t();
    }

    if (isClosed() || isDestroyed() || (m_session && m_session->isDestroyed())) {
        m_headers_lock.unlock();
        result_t term_error;
        if (getCloseError(term_error) && term_error.failed())
            return term_error;
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream closed before headers received");
    }

    m_headers_ac = std::move(ac);
    obj_ptr<Http2WaitTimer> timer;
    if (m_timeout_ms > 0) {
        timer = new Http2WaitTimer(this, true);
        m_headers_timer = timer;
    }
    m_headers_lock.unlock();
    if (timer)
        timer->armTimer(m_timeout_ms);
    return result_t::pending();
}

void Http2Stream::abortStream(int32_t code)
{
    if (isDestroyed())
        return;
    if (code == 0)
        code = NGHTTP2_CANCEL;

    bool settled = false;
    {
        std::lock_guard<exlib::spinlock> slock(m_state_lock);
        settled = m_state.cause != TermCause::None
            || m_state.close == CloseState::Queued
            || m_state.close == CloseState::Deferred;
    }
    if (settled)
        return;

    terminateLocalReset(code, http2_reset_error());

    if (m_session) {
        NgHttp2Handler::Transaction tx(m_session->m_nghttp2);
        if (!m_session->isDestroyed() && m_session->m_nghttp2.valid_locked()) {
            m_session->m_nghttp2.submit_rst_stream_locked(m_stream_id, code);
            m_session->drainOutputLocked();
        }
    }
}

} /* namespace fibjs */
