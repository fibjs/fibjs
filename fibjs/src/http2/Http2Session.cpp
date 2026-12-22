/*
 * Http2Session.cpp
 *
 *  Created on: Mar 21, 2026
 *      Author: lion
 */

#include "object.h"
#include "Http2Session.h"
#include "Http2Stream.h"
#include "HeaderMapUtil.h"
#include "Http2Util.h"
#include "Buffer.h"
#include "Fiber.h"
#include "ifs/TLSSocket.h"
#include "TLSSocket.h"
#include "ifs/Socket.h"
#include <nghttp2/nghttp2.h>
#include <cstdint>
#include <climits>


namespace fibjs {

Http2WriteDrainTimer::Http2WriteDrainTimer(Http2Session* session, uint64_t id, int32_t timeout_ms)
    : m_session(session)
    , m_id(id)
{
    Ref();
    exlib::Fiber::sleep(timeout_ms, this);
}

Http2WriteDrainTimer::~Http2WriteDrainTimer()
{
}

void Http2WriteDrainTimer::cancel()
{
    if (m_cancelled.exchange(true, std::memory_order_acq_rel))
        return;
    exlib::Fiber::cancel_sleep(this);
}

void Http2WriteDrainTimer::resume()
{
    if (!m_cancelled.load(std::memory_order_acquire) && m_session)
        m_session->onWriteDrainTimeout(m_id);
    Unref();
}

class PingTimer : public obj_base, public exlib::Task_base {
public:
    PingTimer(Http2Session* session, const uint8_t payload[8], int32_t timeout)
        : m_session(session)
    {
        memcpy(m_payload, payload, 8);
        Ref();
        exlib::Fiber::sleep(timeout, this);
    }

    void cancel()
    {
        if (m_finished.exchange(true))
            return;
        if (m_cancelled.exchange(true))
            return;
        exlib::Fiber::cancel_sleep(this);
    }

    virtual void resume() override
    {
        bool already_finished = m_finished.exchange(true);
        if (already_finished && m_cancelled.load()) {
            Unref();
            return;
        }
        if (!m_cancelled.load() && m_session)
            m_session->onPingTimeout(m_payload);
        Unref();
    }

private:
    obj_ptr<Http2Session> m_session;
    uint8_t m_payload[8];
    std::atomic<bool> m_cancelled { false };
    std::atomic<bool> m_finished { false };
};

static void abort_transport_raw(Stream_base* conn)
{
    if (!conn)
        return;

    Socket_base* sock = Socket_base::getInstance(conn);
    if (sock) {
        sock->abort();
        return;
    }

    TLSSocket* tls = (TLSSocket*)TLSSocket_base::getInstance(conn);
    if (tls) {
        obj_ptr<Stream_base> inner = tls->stream_snapshot();
        if (inner) {
            sock = Socket_base::getInstance(inner.get());
            if (sock)
                sock->abort();
        }
    }
}

static obj_ptr<Stream_base> raw_transport_stream(Stream_base* conn)
{
    if (!conn)
        return nullptr;

    if (Socket_base::getInstance(conn))
        return conn;

    TLSSocket* tls = (TLSSocket*)TLSSocket_base::getInstance(conn);
    if (tls) {
        obj_ptr<Stream_base> inner = tls->stream_snapshot();
        if (inner)
            return inner;
    }

    return conn;
}

result_t Http2Session::init(Stream_base* conn)
{
    std::lock_guard<std::mutex> lock(m_io_lock);

    m_conn = conn;

    nghttp2_session_callbacks* callbacks;
    nghttp2_session_callbacks_new(&callbacks);
    setupCallbacks(callbacks);

    nghttp2_option* option = nullptr;
    if (nghttp2_option_new(&option) == 0 && option) {
        // Manual flow control: consume data only when the application reads it.
        nghttp2_option_set_no_auto_window_update(option, 1);
        nghttp2_option_set_no_closed_streams(option, 1);
        nghttp2_option_set_peer_max_concurrent_streams(option, 100);
        nghttp2_option_set_max_deflate_dynamic_table_size(option, 4096);
        nghttp2_option_set_max_outbound_ack(option, 1000);
        nghttp2_option_set_max_settings(option, 10);
        nghttp2_option_set_max_continuations(option, 8);
        nghttp2_option_set_max_send_header_block_length(option, 65535);
        nghttp2_option_set_stream_reset_rate_limit(option, 1000, 33);
        nghttp2_option_set_max_reserved_remote_streams(option, 0);
    }

    int rv;
    if (m_is_server)
        rv = m_nghttp2.init_server(callbacks, this, option);
    else
        rv = m_nghttp2.init_client(callbacks, this, option);

    if (option)
        nghttp2_option_del(option);
    nghttp2_session_callbacks_del(callbacks);

    if (rv != 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: session creation failed: ") + nghttp2_strerror(rv));

    // Submit initial SETTINGS frame (single source of truth for defaults).
    std::vector<nghttp2_settings_entry> iv;
    iv.push_back({ NGHTTP2_SETTINGS_MAX_CONCURRENT_STREAMS, 100 });
    iv.push_back({ NGHTTP2_SETTINGS_INITIAL_WINDOW_SIZE, 1024 * 1024 });
    iv.push_back({ NGHTTP2_SETTINGS_MAX_HEADER_LIST_SIZE, 65535 });
    if (!m_is_server) {
        // The client explicitly disables server push; push is not implemented.
        iv.push_back({ NGHTTP2_SETTINGS_ENABLE_PUSH, 0 });
    }

    rv = m_nghttp2.submit_settings(iv.data(), iv.size());
    if (rv != 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: submit settings failed: ") + nghttp2_strerror(rv));
    m_pending_settings_ack.fetch_add(1, std::memory_order_acq_rel);

    // Enlarge the connection-level flow control window on both client and
    // server so it matches the per-stream window and supports multiplexing.
    rv = m_nghttp2.set_local_window_size(0, 16 * 1024 * 1024);
    if (rv != 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: set connection window failed: ") + nghttp2_strerror(rv));

    return result_t();
}

result_t Http2Session::onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func)
{
    (void)ev;
    (void)func;

    if (m_internal)
        return result_t();

    if (type == "newListener")
        ensureSessionEventScope();

    std::lock_guard<std::mutex> lock(m_listener_lock);
    // Event listeners live on the JS wrapper's event table, while the native
    // session is kept alive by its I/O loops. Root the wrapper for as long as
    // any listener is registered so error/close/goaway events are not lost
    // to a GC between asynchronous event deliveries.
    if (type == "newListener") {
        m_listener_count++;
        if (m_listener_holder == NULL)
            m_listener_holder = new ValueHolder(wrap());
    } else if (type == "removeListener") {
        if (m_listener_count > 0)
            m_listener_count--;
        if (m_listener_count == 0 && m_listener_holder != NULL)
            m_listener_holder.Release();
    }

    return result_t();
}

void Http2Session::scheduleListenerUnpin()
{
    Isolate* isolate = get_holder();
    if (!isolate || !isolate->m_isolate || isolate->is_terminating())
        return;
    {
        std::lock_guard<std::mutex> lock(m_listener_lock);
        if (m_listener_holder == NULL)
            return;
    }

    // emitCloseEvent() queues the "close" async event first; unpinning in
    // a subsequent isolate job keeps the JS wrapper (and its listeners) alive
    // until that event has actually been delivered.
    obj_ptr<Http2Session> self = this;
    isolate->sync([self]() {
        std::lock_guard<std::mutex> lock(self->m_listener_lock);
        self->m_listener_holder.Release();
    });
}

void Http2Session::setupCallbacks(nghttp2_session_callbacks* callbacks)
{
    nghttp2_session_callbacks_set_on_begin_headers_callback(callbacks, on_begin_headers_callback);
    nghttp2_session_callbacks_set_on_header_callback(callbacks, on_header_callback);
    nghttp2_session_callbacks_set_on_frame_recv_callback(callbacks, on_frame_recv_callback);
    nghttp2_session_callbacks_set_on_data_chunk_recv_callback(callbacks, on_data_chunk_recv_callback);
    nghttp2_session_callbacks_set_on_stream_close_callback(callbacks, on_stream_close_callback);
    nghttp2_session_callbacks_set_on_frame_send_callback(callbacks, on_frame_send_callback);
    nghttp2_session_callbacks_set_on_frame_not_send_callback(callbacks, on_frame_not_send_callback);
}

// -- nghttp2 callbacks --

static bool get_header_status(const std::vector<std::pair<exlib::string, exlib::string>>& hs, int32_t& status)
{
    for (auto& p : hs) {
        if (p.first == ":status") {
            status = atoi(p.second.c_str());
            return true;
        }
    }
    return false;
}

template <typename GetName, typename GetValue>
static result_t validate_request_lines_gen(size_t count, GetName get_name, GetValue get_value)
{
    size_t total_len = 0;
    bool seen_method = false, seen_scheme = false, seen_authority = false, seen_path = false;
    bool seen_protocol = false;
    bool seen_regular = false;
    bool seen_host = false;
    exlib::string method;

    if (count > 128)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_HEADERS_TOO_LARGE").with_message("Http2Session: too many request headers.");

    for (size_t i = 0; i < count; i++) {
        const exlib::string& name = get_name(i);
        const exlib::string& value = get_value(i);
        total_len += name.length() + value.length() + HTTP2_HEADER_FIELD_OVERHEAD;
        if (total_len > 65535)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_HEADERS_TOO_LARGE").with_message("Http2Session: request header block exceeds limit.");
        if (!http2_valid_header_value(value))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_VALUE").with_message("Http2Session: invalid header value.");

        if (name.length() > 0 && name[0] == ':') {
            if (seen_regular)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_NAME").with_message("Http2Session: pseudo-headers must precede regular headers.");
            if (name == ":method") {
                if (seen_method)
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_NAME").with_message("Http2Session: duplicate :method header.");
                seen_method = true;
                method = value;
                if (value.empty())
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_VALUE").with_message("Http2Session: empty :method header.");
            } else if (name == ":scheme") {
                if (seen_scheme)
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_NAME").with_message("Http2Session: duplicate :scheme header.");
                seen_scheme = true;
            } else if (name == ":authority") {
                if (seen_authority)
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_NAME").with_message("Http2Session: duplicate :authority header.");
                seen_authority = true;
            } else if (name == ":path") {
                if (seen_path)
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_NAME").with_message("Http2Session: duplicate :path header.");
                seen_path = true;
            } else if (name == ":protocol") {
                if (seen_protocol)
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_NAME").with_message("Http2Session: duplicate :protocol header.");
                if (value.empty())
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_VALUE").with_message("Http2Session: empty :protocol header.");
                seen_protocol = true;
            } else {
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_NAME").with_message("Http2Session: invalid pseudo-header.");
            }
        } else {
            seen_regular = true;
            if (name != http2_lowercase_name(name) || !http2_valid_header_name_chars(name))
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_NAME").with_message("Http2Session: invalid header name.");
            if (http2_is_forbidden_header(name))
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_NAME").with_message("Http2Session: connection-specific header is not allowed in HTTP/2.");
            if (name == "te" && !http2_valid_te_value(value))
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_VALUE").with_message("Http2Session: te header is only allowed to be trailers.");
            if (name == "host")
                seen_host = true;
        }
    }

    if (!seen_method)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_NAME").with_message("Http2Session: missing required pseudo-header.");

    if (method == "CONNECT" && !seen_protocol) {
        // RFC 9113 §8.5: a standard CONNECT request carries only :method and
        // :authority (no :scheme/:path). Match Node's error codes.
        if (!seen_authority)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_CONNECT_AUTHORITY").with_message("Http2Session: CONNECT requires :authority.");
        if (seen_scheme)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_CONNECT_SCHEME").with_message("Http2Session: CONNECT must not include :scheme.");
        if (seen_path)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_CONNECT_PATH").with_message("Http2Session: CONNECT must not include :path.");
        return result_t();
    }

    if (!seen_scheme || (!seen_authority && !seen_host) || !seen_path)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_HEADER_NAME").with_message("Http2Session: missing required pseudo-header.");

    return result_t();
}

static result_t validate_request_lines(const std::vector<std::pair<exlib::string, exlib::string>>& lines)
{
    return validate_request_lines_gen(lines.size(),
        [&](size_t i) -> const exlib::string& { return lines[i].first; },
        [&](size_t i) -> const exlib::string& { return lines[i].second; });
}

static result_t validate_request_lines(const std::vector<exlib::string>& names,
    const std::vector<exlib::string>& values)
{
    return validate_request_lines_gen(names.size(),
        [&](size_t i) -> const exlib::string& { return names[i]; },
        [&](size_t i) -> const exlib::string& { return values[i]; });
}

static result_t build_request_arena(
    const std::vector<std::pair<exlib::string, exlib::string>>& headers,
    std::unique_ptr<Http2HeaderArena>& arena)
{
    result_t vhr = validate_request_lines(headers);
    if (vhr.failed())
        return vhr;

    arena.reset(new Http2HeaderArena());
    arena->reserve(headers.size());
    for (auto& p : headers) {
        arena->names.push_back(p.first);
        arena->values.push_back(p.second);
    }
    arena->build();
    return result_t();
}

int Http2Session::on_begin_headers_callback(nghttp2_session* session,
    const nghttp2_frame* frame, void* user_data)
{
    Http2Session* self = static_cast<Http2Session*>(user_data);

    if (frame->hd.type == NGHTTP2_PUSH_PROMISE) {
        // Server push is not implemented; refuse the promised stream.
        nghttp2_submit_rst_stream(session, NGHTTP2_FLAG_NONE,
            frame->push_promise.promised_stream_id, NGHTTP2_REFUSED_STREAM);
        return 0;
    }

    if (frame->hd.type != NGHTTP2_HEADERS)
        return 0;

    int32_t stream_id = frame->hd.stream_id;

    if (frame->headers.cat == NGHTTP2_HCAT_REQUEST) {
        // Server-side: create stream for incoming request.
        // Do not use sync() here because it's non-blocking and the stream
        // must exist before on_frame_recv_callback calls findStream().
        obj_ptr<Http2Stream> stream = new Http2Stream(self, stream_id);
        stream->holder(self->get_holder());
        self->addStream(stream_id, stream);
    } else if (frame->headers.cat == NGHTTP2_HCAT_PUSH_RESPONSE) {
        // Pushed stream was already refused in PUSH_PROMISE handling (or the
        // peer violated ENABLE_PUSH=0). Refuse/ignore its response headers.
        nghttp2_submit_rst_stream(session, NGHTTP2_FLAG_NONE,
            stream_id, NGHTTP2_REFUSED_STREAM);
        return 0;
    }

    // Initialize pending headers for this block (protected by m_io_lock).
    self->m_pending_headers[stream_id] = PendingHeaderBlock();

    return 0;
}

int Http2Session::on_header_callback(nghttp2_session* session,
    const nghttp2_frame* frame, const uint8_t* name, size_t namelen,
    const uint8_t* value, size_t valuelen, uint8_t flags, void* user_data)
{
    Http2Session* self = static_cast<Http2Session*>(user_data);

    if (frame->hd.type != NGHTTP2_HEADERS)
        return 0;

    if (frame->headers.cat == NGHTTP2_HCAT_PUSH_RESPONSE)
        return 0;

    int32_t stream_id = frame->hd.stream_id;

    // All header callbacks run while m_io_lock is held around recv().
    auto& block = self->m_pending_headers[stream_id];
    if (block.lines.size() >= 128
        || block.total_len + namelen + valuelen + HTTP2_HEADER_FIELD_OVERHEAD > 65535) {
        // Let nghttp2 turn this into a stream error instead of growing memory.
        return NGHTTP2_ERR_TEMPORAL_CALLBACK_FAILURE;
    }
    block.total_len += namelen + valuelen + HTTP2_HEADER_FIELD_OVERHEAD;
    if (namelen == 2
        && (name[0] == 't' || name[0] == 'T')
        && (name[1] == 'e' || name[1] == 'E')) {
        if (valuelen != 8 || !http2_valid_te_value(exlib::string((const char*)value, valuelen)))
            return NGHTTP2_ERR_TEMPORAL_CALLBACK_FAILURE;
    }
    block.lines.push_back(
        std::make_pair(
            exlib::string((const char*)name, namelen),
            exlib::string((const char*)value, valuelen)));

    return 0;
}

int Http2Session::on_frame_recv_callback(nghttp2_session* session,
    const nghttp2_frame* frame, void* user_data)
{
    Http2Session* self = static_cast<Http2Session*>(user_data);

    if (frame->hd.type == NGHTTP2_HEADERS) {
        int32_t stream_id = frame->hd.stream_id;
        obj_ptr<Http2Stream> stream = self->getStream(stream_id);

        // Always remove the temporary header block, including for unknown or
        // rejected streams, so a peer cannot leak m_pending_headers entries.
        std::vector<std::pair<exlib::string, exlib::string>> header_lines;
        auto it = self->m_pending_headers.find(stream_id);
        if (it != self->m_pending_headers.end()) {
            header_lines.swap(it->second.lines);
            self->m_pending_headers.erase(it);
        }

        if (!stream)
            return 0;

        // Build NObject with multi-value support so duplicate headers
        // (set-cookie, multiple x-* fields) are preserved.
        obj_ptr<NObject> hdrs = new NObject();
        hdrs->enable_multi_value();
        for (auto& p : header_lines)
            hdrs->add(p.first, p.second);

        int32_t status = 0;
        bool has_status = get_header_status(header_lines, status);
        auto cat = frame->headers.cat;

        bool informational = has_status && status >= 100 && status < 200 && status != 101
            && !(frame->hd.flags & NGHTTP2_FLAG_END_STREAM);
        bool final_response = has_status && !informational;
        bool trailers = !has_status && cat == NGHTTP2_HCAT_HEADERS;

        if (cat == NGHTTP2_HCAT_REQUEST) {
            Variant method_var;
            if (hdrs->get(":method", method_var).has_value())
                stream->setRequestMethod(method_var.string());
            stream->onHeaders(hdrs);
            if (!self->m_internal) {
                // For server requests, emit 'stream' first so a listener
                // registered there can also observe the headers event.
                self->enqueueStreamEvent(stream, hdrs);
                self->enqueueHeaderEvent(stream, hdrs);
            }
        } else if (trailers) {
            if (!self->m_internal)
                stream->onTrailers(hdrs);
        } else if (informational) {
            if (!self->m_internal)
                self->enqueueHeaderEvent(stream, hdrs);
        } else if (final_response || cat == NGHTTP2_HCAT_RESPONSE) {
            stream->onHeaders(hdrs);
            if (!self->m_internal)
                self->enqueueHeaderEvent(stream, hdrs);
        } else {
            // Fallback: any other header block is treated as an event only.
            if (!self->m_internal)
                self->enqueueHeaderEvent(stream, hdrs);
        }
    } else if (frame->hd.type == NGHTTP2_SETTINGS) {
        // Signal that the remote SETTINGS have been received so that
        // nghttp2 now knows the peer's MAX_CONCURRENT_STREAMS limit.
        if (!(frame->hd.flags & NGHTTP2_FLAG_ACK))
            self->m_remote_settings_ready.store(true, std::memory_order_release);
        else {
            int pending = self->m_pending_settings_ack.load(std::memory_order_acquire);
            while (pending > 0
                && !self->m_pending_settings_ack.compare_exchange_weak(pending, pending - 1,
                    std::memory_order_acq_rel, std::memory_order_acquire)) {
            }
        }
    } else if (frame->hd.type == NGHTTP2_GOAWAY) {
        int32_t last_stream_id = frame->goaway.last_stream_id;
        int32_t error_code = (int32_t)frame->goaway.error_code;
        self->m_closed = true;
        self->m_peer_goaway_code = error_code;

        obj_ptr<Buffer_base> opaque;
        if (frame->goaway.opaque_data_len > 0)
            opaque = new Buffer((const char*)frame->goaway.opaque_data, frame->goaway.opaque_data_len);
        self->enqueueGoawayEvent(error_code, last_stream_id, opaque);

        result_t goaway_err = result_t::make(CALL_E_CLOSED)
            .with_type_name(errtype::kError)
            .with_code("ERR_HTTP2_STREAM_ERROR")
            .with_message("Http2Stream: stream closed with error code NGHTTP2_REFUSED_STREAM");

        // Streams above last_stream_id were not processed by the peer.
        // A GOAWAY's last_stream_id refers to streams initiated by the sender
        // of the GOAWAY, so only the client cancels its own request streams
        // when receiving GOAWAY from a server. A server receiving GOAWAY from a
        // client must keep processing the client's already-opened requests.
        if (!self->m_is_server)
            self->terminateStreamsBeyond(last_stream_id, goaway_err);

        // Node.js replies to a received GOAWAY: NO_ERROR triggers a graceful
        // close (GOAWAY NO_ERROR), error codes destroy the session after
        // sending GOAWAY NO_ERROR. We are inside nghttp2 recv(), so call the
        // raw session API directly; the output is drained after recv returns.
        if (!self->m_goaway_sent.load(std::memory_order_acquire)) {
            int32_t last_proc = (int32_t)nghttp2_session_get_last_proc_stream_id(session);
            if (nghttp2_submit_goaway(session, NGHTTP2_FLAG_NONE, last_proc,
                    NGHTTP2_NO_ERROR, nullptr, 0) == 0) {
                self->expectUserGoaway();
                self->m_goaway_sent.store(true, std::memory_order_release);
            }
        }

        if (error_code != 0) {
            self->m_pending_fail_error = result_t::make(CALL_E_CLOSED)
                .with_type_name(errtype::kError)
                .with_code("ERR_HTTP2_SESSION_ERROR")
                .with_message(exlib::string("Http2Session: received GOAWAY error code ") + std::to_string(error_code));
            self->m_pending_fail.store(true);
        }
    } else if (frame->hd.type == NGHTTP2_PING) {
        if (frame->hd.flags & NGHTTP2_FLAG_ACK) {
            auto now = std::chrono::steady_clock::now();
            std::list<PingEntry> done;
            for (auto it = self->m_ping_waiters.begin(); it != self->m_ping_waiters.end(); ++it) {
                if (memcmp(it->payload, frame->ping.opaque_data, 8) == 0) {
                    auto ms = std::chrono::duration_cast<std::chrono::milliseconds>(now - it->sent).count();
                    if (it->retVal)
                        *it->retVal = (int32_t)ms;
                    done.push_back(std::move(*it));
                    self->m_ping_waiters.erase(it);
                    break;
                }
            }
            for (auto& e : done) {
                if (e.timer)
                    static_cast<PingTimer*>(e.timer.get())->cancel();
                e.ac.apost(result_t());
            }
        } else {
            obj_ptr<Buffer_base> payload = new Buffer((const char*)frame->ping.opaque_data, 8);
            self->enqueuePingEvent(payload);
        }
    }

    // END_STREAM signals no more data from the remote side
    if ((frame->hd.type == NGHTTP2_HEADERS || frame->hd.type == NGHTTP2_DATA)
        && (frame->hd.flags & NGHTTP2_FLAG_END_STREAM)) {
        obj_ptr<Http2Stream> stream = self->getStream(frame->hd.stream_id);
        if (stream)
            stream->onEnd();
    }

    return 0;
}

void Http2Session::enqueueHeaderEvent(Http2Stream* stream, NObject* headers)
{
    m_pending_event_lock.lock();
    m_pending_events.push_back({ PendingEvent::kHeaders, stream, headers });
    m_pending_event_lock.unlock();
}

void Http2Session::enqueueStreamEvent(Http2Stream* stream, NObject* headers)
{
    m_pending_event_lock.lock();
    m_pending_events.push_back({ PendingEvent::kStream, stream, headers });
    m_pending_event_lock.unlock();
}

void Http2Session::enqueueTrailerEvent(Http2Stream* stream, NObject* headers)
{
    m_pending_event_lock.lock();
    m_pending_events.push_back({ PendingEvent::kTrailers, stream, headers });
    m_pending_event_lock.unlock();
}

void Http2Session::enqueueGoawayEvent(int32_t code, int32_t last_stream_id, obj_ptr<Buffer_base> opaque)
{
    PendingEvent ev;
    ev.type = PendingEvent::kGoaway;
    ev.code = code;
    ev.last_stream_id = last_stream_id;
    ev.buffer = opaque;
    m_pending_event_lock.lock();
    m_pending_events.push_back(std::move(ev));
    m_pending_event_lock.unlock();
}

void Http2Session::enqueueErrorEvent(result_t err)
{
    PendingEvent ev;
    ev.type = PendingEvent::kError;
    ev.error = err;
    m_pending_event_lock.lock();
    m_pending_events.push_back(std::move(ev));
    m_pending_event_lock.unlock();
}

void Http2Session::enqueuePingEvent(obj_ptr<Buffer_base> payload)
{
    PendingEvent ev;
    ev.type = PendingEvent::kPing;
    ev.buffer = payload;
    m_pending_event_lock.lock();
    m_pending_events.push_back(std::move(ev));
    m_pending_event_lock.unlock();
}

void Http2Session::enqueueStreamCloseEvent(Http2Stream* stream, bool hadError)
{
    PendingEvent ev;
    ev.type = PendingEvent::kStreamClose;
    ev.stream = stream;
    ev.had_error = hadError;
    m_pending_event_lock.lock();
    m_pending_events.push_back(std::move(ev));
    m_pending_event_lock.unlock();
}

void Http2Session::enqueueStreamErrorEvent(Http2Stream* stream, const result_t& err)
{
    PendingEvent ev;
    ev.type = PendingEvent::kStreamError;
    ev.stream = stream;
    ev.error = err;
    m_pending_event_lock.lock();
    m_pending_events.push_back(std::move(ev));
    m_pending_event_lock.unlock();
}

void Http2Session::enqueueStreamFinishEvent(Http2Stream* stream)
{
    PendingEvent ev;
    ev.type = PendingEvent::kStreamFinish;
    ev.stream = stream;
    m_pending_event_lock.lock();
    m_pending_events.push_back(std::move(ev));
    m_pending_event_lock.unlock();
}

void Http2Session::enqueueCloseEvent()
{
    if (m_close_event_enqueued.exchange(true))
        return;
    PendingEvent ev;
    ev.type = PendingEvent::kClose;
    m_pending_event_lock.lock();
    m_pending_events.push_back(std::move(ev));
    m_pending_event_lock.unlock();
}

void Http2Session::scheduleFlushPendingEvents()
{
    obj_ptr<Http2Session> self = this;
    Isolate* isolate = holder();
    if (isolate && !isolate->is_terminating()) {
        isolate->sync([self]() {
            JSFiber::EnterJsScope s;
            self->flushPendingEvents();
        });
        return;
    }
    flushPendingEvents();
}

void Http2Session::ensureSessionEventScope()
{
    if (m_eventScope.load())
        return;
    Isolate* isolate = get_holder();
    if (!isolate || !isolate->m_isolate || Isolate::safe_current() != isolate)
        return;
    if (!hasJSHandle())
        return;
    obj_ptr<EventScope> scope = EventScope::start(this, EventScope::DeliveryMode::Emit);
    if (scope)
        m_eventScope = scope;
}

result_t Http2Session::postSessionEvent(exlib::string ev, Variant* args, int32_t argCount)
{
    obj_ptr<EventScope> scope = m_eventScope.load();
    if (scope && !scope->closed() && !scope->cancelled()) {
        result_t hr = scope->post(ev, args, argCount);
        if (hr.ok() || scope->cancelled())
            return hr;
    }
    return post(std::move(ev), args, argCount);
}

result_t Http2Session::postSessionError(result_t err)
{
    obj_ptr<EventScope> scope = m_eventScope.load();
    if (scope && !scope->closed() && !scope->cancelled()) {
        result_t hr = scope->post_error(err, true);
        if (hr.ok() || scope->cancelled())
            return hr;
    }
    return post_error(err, true);
}

void Http2Session::flushPendingEvents()
{
    std::lock_guard<std::recursive_mutex> flush_lock(m_flush_lock);
    std::list<PendingEvent> events;

    m_pending_event_lock.lock();
    if (!m_pending_events.empty())
        events.swap(m_pending_events);
    m_pending_event_lock.unlock();

    for (auto& ev : events) {
        switch (ev.type) {
        case PendingEvent::kHeaders: {
            Variant v = ev.headers;
            ev.stream->postEvent("headers", &v, 1);
            break;
        }
        case PendingEvent::kStream: {
            Variant args[2];
            args[0] = ev.stream;
            args[1] = ev.headers;
            post("stream", args, 2);
            break;
        }
        case PendingEvent::kTrailers: {
            Variant v = ev.headers;
            ev.stream->postEvent("trailers", &v, 1);
            ev.stream->m_trailers_queued.store(false, std::memory_order_release);
            break;
        }
        case PendingEvent::kGoaway: {
            Variant args[3];
            args[0] = ev.code;
            args[1] = ev.last_stream_id;
            if (ev.buffer)
                args[2] = ev.buffer;
            postSessionEvent("goaway", args, 3);
            break;
        }
        case PendingEvent::kError: {
            postSessionError(ev.error);
            break;
        }
        case PendingEvent::kPing: {
            Variant arg = ev.buffer;
            post("ping", &arg, 1);
            break;
        }
        case PendingEvent::kStreamClose:
            if (ev.stream)
                ev.stream->emitCloseNow(ev.had_error);
            break;
        case PendingEvent::kStreamError:
            if (ev.stream)
                ev.stream->emitStreamError(ev.error);
            break;
        case PendingEvent::kStreamFinish:
            if (ev.stream)
                ev.stream->emitFinishEvent();
            break;
        case PendingEvent::kClose: {
            postSessionEvent("close");
            obj_ptr<EventScope> scope = m_eventScope.load();
            if (scope && !scope->closed())
                scope->finish();
            scheduleListenerUnpin();
            break;
        }
        }
    }
}

int Http2Session::on_data_chunk_recv_callback(nghttp2_session* session,
    uint8_t flags, int32_t stream_id, const uint8_t* data, size_t len,
    void* user_data)
{
    Http2Session* self = static_cast<Http2Session*>(user_data);

    // Connection window is consumed immediately so one paused stream cannot
    // block progress on other streams; the per-stream window is consumed only
    // when the application actually reads (or drains) the data.
    if (len > 0) {
        int rv = nghttp2_session_consume_connection(session, len);
        if (rv != 0 && rv != NGHTTP2_ERR_INVALID_STATE)
            return rv;
    }

    obj_ptr<Http2Stream> stream = self->getStream(stream_id);
    if (stream && len > 0) {
        if (stream->m_memory_reset_sent.load(std::memory_order_acquire)) {
            // Stream is being reset for exceeding the session memory budget;
            // drop further chunks without charging or granting window credit.
        } else if (stream->m_closed || stream->m_destroyed) {
            // The application side is already closed; consume the stream
            // window immediately instead of retaining data nobody can read.
            nghttp2_session_consume_stream(session, stream_id, len);
        } else {
            // Charge a small per-chunk overhead as well as the payload.
            self->addInboundBytes(len + 128);

            // Zero-copy slice from the transport buffer when the DATA chunk
            // covers a substantial part of it; small chunks fall back to a
            // copy so a tiny slice cannot pin a large backing store.
            obj_ptr<Buffer_base> slice;
            if (self->m_input_owner && self->m_input_base) {
                Buffer* owner = Buffer::Cast(self->m_input_owner.get());
                size_t owner_len = owner->length();
                uintptr_t base = (uintptr_t)self->m_input_base;
                uintptr_t addr = (uintptr_t)data;
                if (len <= SIZE_MAX / 2 && len * 2 >= owner_len
                    && len <= owner_len && addr >= base
                    && addr - base <= owner_len - len) {
                    size_t off = (size_t)(addr - base);
                    if (off <= (size_t)INT32_MAX && len <= (size_t)INT32_MAX
                        && off + len <= (size_t)INT32_MAX) {
                        result_t hr = owner->subarray((int32_t)off, (int32_t)(off + len), slice);
                        if (hr.failed())
                            slice.Release();
                    }
                }
            }

            size_t credit = 0;
            if (slice)
                credit = stream->onDataBuffer(slice);
            else
                credit = stream->onData(data, len);

            // If an exact read is waiting for more bytes, the stream returns
            // the newly queued payload to be credited to nghttp2's stream
            // window immediately. This lets the peer continue past the 1 MiB
            // initial window without waiting for readBuffer() to return.
            if (credit > 0)
                nghttp2_session_consume_stream(session, stream_id, credit);

            // Session memory budget: once unread queued payload exceeds the
            // budget, reset an unread stream whose queue has grown beyond a
            // small residual instead of allowing unbounded buffering. Active
            // readers and small streams are left alone so unrelated streams
            // (R-01) keep making progress.
            if (!stream->m_read_started.load(std::memory_order_acquire)
                && self->overMemoryBudget()
                && stream->queuedBytes() > 16 * 1024) {
                if (!stream->m_memory_reset_sent.exchange(true, std::memory_order_acq_rel))
                    nghttp2_submit_rst_stream(session, NGHTTP2_FLAG_NONE,
                        stream_id, NGHTTP2_ENHANCE_YOUR_CALM);
            }
        }
    }

    return 0;
}

int Http2Session::on_stream_close_callback(nghttp2_session* session,
    int32_t stream_id, uint32_t error_code, void* user_data)
{
    Http2Session* self = static_cast<Http2Session*>(user_data);

    self->m_pending_headers.erase(stream_id);

    obj_ptr<Http2Stream> stream = self->getStream(stream_id);
    if (stream)
        stream->onClose(error_code);

    return 0;
}

int Http2Session::on_frame_send_callback(nghttp2_session* session,
    const nghttp2_frame* frame, void* user_data)
{
    Http2Session* self = static_cast<Http2Session*>(user_data);
    if (frame->hd.type == NGHTTP2_GOAWAY)
        self->onGoawayFrameSent();
    self->releaseHeaderArena(frame);
    return 0;
}

int Http2Session::on_frame_not_send_callback(nghttp2_session* session,
    const nghttp2_frame* frame, int lib_error_code, void* user_data)
{
    Http2Session* self = static_cast<Http2Session*>(user_data);
    if (frame->hd.type == NGHTTP2_GOAWAY)
        self->onGoawayFrameNotSent();
    self->releaseHeaderArena(frame);
    return 0;
}

void Http2Session::onGoawayFrameSent()
{
    int32_t expected = m_expected_goaway.load(std::memory_order_relaxed);
    while (expected > 0) {
        if (m_expected_goaway.compare_exchange_weak(expected, expected - 1,
                std::memory_order_relaxed))
            return;
    }

    // GOAWAY generated by nghttp2 itself (not through submit_goaway) means
    // the connection may be terminating due to a protocol error. The read
    // loop combines this with nghttp2_session_want_read() after draining
    // output to distinguish a terminating GOAWAY from a graceful one.
    m_internal_goaway_sent.store(true, std::memory_order_release);
}

void Http2Session::onGoawayFrameNotSent()
{
    int32_t expected = m_expected_goaway.load(std::memory_order_relaxed);
    while (expected > 0) {
        if (m_expected_goaway.compare_exchange_weak(expected, expected - 1,
                std::memory_order_relaxed))
            return;
    }
}

void Http2Session::registerHeaderArena(std::unique_ptr<Http2HeaderArena> arena)
{
    if (!arena)
        return;
    const uint8_t* key = arena->key();
    if (!key)
        return;

    m_arena_lock.lock();
    m_out_arenas[key] = std::move(arena);
    m_arena_lock.unlock();
}

void Http2Session::releaseHeaderArena(const nghttp2_frame* frame)
{
    if (!frame || frame->hd.type != NGHTTP2_HEADERS)
        return;
    if (!frame->headers.nva || frame->headers.nvlen == 0)
        return;

    const uint8_t* key = frame->headers.nva[0].name;
    if (!key)
        return;

    std::unique_ptr<Http2HeaderArena> released;
    m_arena_lock.lock();
    auto it = m_out_arenas.find(key);
    if (it != m_out_arenas.end()) {
        released = std::move(it->second);
        m_out_arenas.erase(it);
    }
    m_arena_lock.unlock();
    // released is destroyed here, after the nghttp2 callback has finished
    // using the name/value pointers (lifetime ends at on_frame_send/not_send).
}

void Http2Session::clearHeaderArenas()
{
    m_arena_lock.lock();
    m_out_arenas.clear();
    m_arena_lock.unlock();
}


ssize_t Http2Session::data_source_read_callback(nghttp2_session* session,
    int32_t stream_id, uint8_t* buf, size_t length, uint32_t* data_flags,
    nghttp2_data_source* source, void* user_data)
{
    Http2Session* self = static_cast<Http2Session*>(user_data);

    obj_ptr<Http2Stream> stream = self->getStream(stream_id);
    if (!stream) {
        // Tell nghttp2 to reset rather than sending an empty DATA frame with
        // END_STREAM (which would prematurely finish the request).
        return NGHTTP2_ERR_TEMPORAL_CALLBACK_FAILURE;
    }

    std::list<AsyncHandle> wake_send;
    stream->m_send_lock.lock();

    if (stream->m_send_offset > stream->m_send_data.length())
        stream->m_send_offset = stream->m_send_data.length();

    bool has_trailers = stream->m_trailers_set && stream->m_send_trailers
        && !stream->m_trailers_submitted;
    size_t avail = stream->m_send_data.length() - stream->m_send_offset;
    if (avail > 0) {
        size_t to_copy = std::min(avail, length);
        memcpy(buf, stream->m_send_data.c_str() + stream->m_send_offset, to_copy);
        stream->m_send_offset += to_copy;

        bool consumed_all = (stream->m_send_offset >= stream->m_send_data.length());
        bool eof = (consumed_all && stream->m_send_end);
        if (eof) {
            if (has_trailers) {
                // Trailer HEADERS will be submitted by drainOutputLocked()
                // after this final DATA frame has been collected. Do not let
                // END_STREAM close the stream before the trailer frame.
                *data_flags |= NGHTTP2_DATA_FLAG_EOF | NGHTTP2_DATA_FLAG_NO_END_STREAM;
                stream->m_trailers_ready = true;
            } else {
                *data_flags |= NGHTTP2_DATA_FLAG_EOF;
            }
        }

        // Release consumed data promptly (including the EOF chunk): once
        // copied into nghttp2's send buffer, the application bytes are no
        // longer needed and must not stay retained until stream destruction.
        if (consumed_all) {
            stream->m_send_data.clear();
            stream->m_send_offset = 0;
        }

        // Wake write waiters once the queued backlog drops below half our cap.
        size_t queued = stream->m_send_data.length() - stream->m_send_offset;
        if (queued <= 512 * 1024) {
            while (!stream->m_send_waiters.empty()) {
                wake_send.push_back(std::move(stream->m_send_waiters.front()));
                stream->m_send_waiters.pop_front();
            }
        }

        stream->m_send_lock.unlock();
        for (auto& ac : wake_send)
            ac.apost(result_t());
        return (ssize_t)to_copy;
    }

    if (stream->m_send_end) {
        stream->m_send_data.clear();
        stream->m_send_offset = 0;
        if (has_trailers) {
            *data_flags |= NGHTTP2_DATA_FLAG_EOF | NGHTTP2_DATA_FLAG_NO_END_STREAM;
            stream->m_trailers_ready = true;
            stream->m_send_lock.unlock();
            return 0;
        }
        stream->m_send_lock.unlock();
        *data_flags |= NGHTTP2_DATA_FLAG_EOF;
        return 0;
    }

    stream->m_send_lock.unlock();
    return NGHTTP2_ERR_DEFERRED;
}

// -- stream map management --

obj_ptr<Http2Stream> Http2Session::getStream(int32_t stream_id)
{
    m_stream_lock.lock();
    auto it = m_streams.find(stream_id);
    obj_ptr<Http2Stream> stream = (it != m_streams.end()) ? it->second : nullptr;
    m_stream_lock.unlock();
    return stream;
}

void Http2Session::removeStream(int32_t stream_id)
{
    bool empty;
    obj_ptr<Http2Stream> removed;
    {
        m_stream_lock.lock();
        auto it = m_streams.find(stream_id);
        if (it != m_streams.end()) {
            removed = it->second;
            m_streams.erase(it);
        }
        empty = m_streams.empty();
        m_stream_lock.unlock();
    }
    // Release the removed stream outside m_stream_lock so its destructor (and
    // any session/lock teardown it triggers) never runs while the map lock is
    // held.
    removed = nullptr;

    // Received GOAWAY(NO_ERROR) put the session into graceful-closing state.
    // Once the last trailing stream is gone, flush any final response frames
    // (the close callback can run while collect_output() is still building
    // them) before aborting the transport so the peer receives the last DATA.
    if (empty && m_closed.load(std::memory_order_acquire)
        && !m_destroyed.load(std::memory_order_acquire)
        && !m_close_started.load(std::memory_order_acquire)
        && !m_in_read_recv.load(std::memory_order_acquire)
        && !m_graceful_abort_scheduled.exchange(true, std::memory_order_acq_rel)) {
        class asyncGracefulAbort : public AsyncState {
        public:
            asyncGracefulAbort(Http2Session* session)
                : AsyncState(NULL)
                , m_session(session)
            {
                init(flush);
            }

            ON_STATE(asyncGracefulAbort, flush)
            {
                if (m_session->m_destroyed)
                    return next(abort);
                // Ignore flush timeouts/errors, matching the previous
                // (void)sendPendingData() behavior; always abort afterwards.
                return m_session->waitWriteDrain(5000, next(abort), true);
            }

            ON_STATE(asyncGracefulAbort, abort)
            {
                if (!m_session->m_destroyed)
                    m_session->abortTransport();
                return next();
            }

            virtual result_t error(result_t v) override
            {
                if (!m_session->m_destroyed)
                    m_session->abortTransport();
                return next();
            }

        private:
            obj_ptr<Http2Session> m_session;
        };
        (new asyncGracefulAbort(this))->apost(result_t());
    }
}

void Http2Session::addStream(int32_t stream_id, Http2Stream* stream)
{
    bool dead;
    {
        m_stream_lock.lock();
        dead = m_closed.load() || m_destroyed.load();
        if (!dead) {
            stream->m_session_close_tracked.store(true, std::memory_order_release);
            m_streams[stream_id] = stream;
            m_pending_stream_closes.fetch_add(1, std::memory_order_acq_rel);
        }
        m_stream_lock.unlock();
    }

    if (dead) {
        // Do not insert a stream into a dead session (avoids map retention / ref
        // cycles). Wake its waiters immediately with a closed error.
        stream->failWaiters(result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: session is closed"));
    }
}

void Http2Session::onStreamCloseEmitted()
{
    int cur = m_pending_stream_closes.load(std::memory_order_acquire);
    while (cur > 0) {
        if (m_pending_stream_closes.compare_exchange_weak(cur, cur - 1,
                std::memory_order_acq_rel, std::memory_order_acquire)) {
            if (cur == 1 && m_close_deferred.exchange(false, std::memory_order_acq_rel)) {
                enqueueCloseEvent();
                flushPendingEvents();
            }
            return;
        }
    }
}

void Http2Session::addInboundBytes(size_t n)
{
    m_inbound_queued_bytes.fetch_add(n);
}

void Http2Session::subInboundBytes(size_t n)
{
    uint64_t cur = m_inbound_queued_bytes.load();
    while (cur > 0 && n > 0) {
        uint64_t take = std::min<uint64_t>(cur, n);
        if (m_inbound_queued_bytes.compare_exchange_weak(cur, cur - take)) {
            n -= (size_t)take;
            break;
        }
    }
}

result_t Http2Session::advanceStreamWindow(int32_t stream_id, size_t n)
{
    if (n == 0)
        return result_t();

    std::lock_guard<std::mutex> lock(m_io_lock);
    if (m_destroyed || !m_nghttp2)
        return result_t();

    m_nghttp2.consume_stream(stream_id, n);
    return drainOutputLocked();
}

void Http2Session::closeAllStreams(const result_t& session_err)
{
    std::vector<obj_ptr<Http2Stream>> streams;

    m_stream_lock.lock();
    streams.reserve(m_streams.size());
    for (auto& pair : m_streams)
        streams.push_back(pair.second);
    m_stream_lock.unlock();

    for (auto& stream : streams) {
        if (session_err.failed())
            stream->onCloseError(session_err);
        else {
            stream->m_destroyed = true;
            stream->onClose(0);
        }
    }
}

void Http2Session::failAllPings(result_t err)
{
    std::list<PingEntry> waiters;
    {
        std::lock_guard<std::mutex> lock(m_io_lock);
        waiters.swap(m_ping_waiters);
    }

    result_t wake_err = err.failed() ? err : result_t::make(CALL_E_CLOSED)
        .with_type_name(errtype::kError)
        .with_code("ERR_HTTP2_INVALID_SESSION")
        .with_message("Http2Session: session closed");

    for (auto& e : waiters) {
        if (e.timer)
            static_cast<PingTimer*>(e.timer.get())->cancel();
        e.ac.apost(wake_err);
    }
}

void Http2Session::onPingTimeout(const uint8_t* payload)
{
    PingEntry done;
    bool found = false;
    {
        std::lock_guard<std::mutex> lock(m_io_lock);
        for (auto it = m_ping_waiters.begin(); it != m_ping_waiters.end(); ++it) {
            if (memcmp(it->payload, payload, 8) == 0) {
                done = std::move(*it);
                done.timer.Release();
                m_ping_waiters.erase(it);
                found = true;
                break;
            }
        }
    }

    if (!found)
        return;

    result_t err = result_t::make(CALL_E_CLOSED)
        .with_type_name(errtype::kError)
        .with_code("ERR_HTTP2_PING_CANCEL")
        .with_message("Http2Session: ping timeout");
    if (done.retVal)
        *done.retVal = 0;
    done.ac.apost(err);
}

void Http2Session::terminateStreamsBeyond(int32_t last_stream_id, result_t err)
{
    std::vector<obj_ptr<Http2Stream>> streams;

    m_stream_lock.lock();
    for (auto it = m_streams.begin(); it != m_streams.end();) {
        if (it->first > last_stream_id) {
            streams.push_back(it->second);
            it = m_streams.erase(it);
        } else {
            ++it;
        }
    }
    m_stream_lock.unlock();

    for (auto& stream : streams) {
        stream->m_error_code = NGHTTP2_REFUSED_STREAM;
        // Use the full error teardown so passive listeners receive an error
        // and close event (failWaiters alone leaves them hanging), while
        // active readers/waiters get ERR_HTTP2_STREAM_ERROR.
        stream->onCloseError(err);
    }
}

bool Http2Session::takePendingFail(result_t& err)
{
    std::lock_guard<std::mutex> lock(m_io_lock);
    if (!m_pending_fail.exchange(false))
        return false;
    err = m_pending_fail_error;
    return true;
}

void Http2Session::failSession(result_t err)
{
    bool first = false;
    {
        std::lock_guard<std::mutex> lock(m_io_lock);
        if (!m_failed) {
            m_failed = true;
            first = true;
        }
        m_closed.store(true);
        m_destroyed.store(true);
    }

    if (first && err.failed())
        enqueueErrorEvent(err);

    failAllPings(err);
    finishTeardown(true, err.failed() ? err : result_t());
    abortTransport();
}

void Http2Session::finishTeardown(bool destroyed, const result_t& session_err)
{
    bool run = false;
    result_t close_err = session_err;
    {
        std::lock_guard<std::mutex> lock(m_io_lock);
        m_closed.store(true);
        m_destroyed.store(true);
        if (!m_teardown_done) {
            m_teardown_done = true;
            run = true;
            m_nghttp2.del();
            m_pending_headers.clear();
            clearHeaderArenas();
        }
    }
    if (!run)
        return;

    failAllPings(result_t());
    // Session close must follow every active stream's close event (and any
    // end/finish events queued before it). Streams notify onStreamCloseEmitted()
    // from AsyncStreamBase::emitClose(); if all streams are already closed the
    // close event is enqueued right away, otherwise the last stream does it.
    m_close_deferred.store(true, std::memory_order_release);
    closeAllStreams(close_err);
    std::vector<obj_ptr<Http2Stream>> stale_streams;
    {
        m_stream_lock.lock();
        stale_streams.reserve(m_streams.size());
        for (auto& pair : m_streams)
            stale_streams.push_back(pair.second);
        m_streams.clear();
        m_stream_lock.unlock();
    }
    // Snapshot first and drop the references after the lock: clearing the map
    // under m_stream_lock must not run Http2Stream destructors inline.
    stale_streams.clear();
    if (m_pending_stream_closes.load(std::memory_order_acquire) == 0) {
        if (m_close_deferred.exchange(false, std::memory_order_acq_rel))
            enqueueCloseEvent();
    }
}

// -- I/O loops --

result_t Http2Session::drainOutputLocked()
{
    if (m_destroyed)
        return result_t();

    exlib::string pending;
    for (;;) {
        exlib::string chunk;
        ssize_t len = m_nghttp2.collect_output(chunk);
        if (len < 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: mem_send failed: ") + nghttp2_strerror((int)len));
        if (!chunk.empty())
            pending.append(chunk);

        // Once a stream's data provider has reported EOF with pending
        // trailers, submit the trailer HEADERS frame. This must happen
        // outside the data callback because collect_output() holds the
        // nghttp2 handler lock while invoking it.
        bool submitted = false;
        std::vector<obj_ptr<Http2Stream>> streams;
        m_stream_lock.lock();
        for (auto& pair : m_streams)
            streams.push_back(pair.second);
        m_stream_lock.unlock();

        for (auto& stream : streams) {
            std::unique_ptr<Http2HeaderArena> arena;
            if (!stream->takeReadyTrailers(arena))
                continue;

            int rv = m_nghttp2.submit_trailer(stream->m_stream_id,
                arena->nva.data(), arena->nva.size());
            if (rv == 0) {
                registerHeaderArena(std::move(arena));
                submitted = true;
            } else {
                // The stream may have been closed concurrently; drop the
                // trailer rather than failing unrelated streams. Real memory
                // or argument errors still surface as a stream/session error.
                if (rv == NGHTTP2_ERR_NOMEM || rv == NGHTTP2_ERR_CALLBACK_FAILURE)
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: submit trailers failed: ") + nghttp2_strerror(rv));
            }
        }

        if (!submitted)
            break;
    }

    if (!pending.empty()) {
        obj_ptr<Buffer_base> buf = new Buffer(pending.c_str(), pending.length());
        enqueueFlush(new AsyncFlushItem(buf));
    }

    return result_t();
}

result_t Http2Session::collectPendingData(obj_ptr<Buffer_base>& buf)
{
    std::lock_guard<std::mutex> lock(m_io_lock);

    exlib::string pending;
    ssize_t len = m_nghttp2.collect_output(pending);

    if (len < 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: mem_send failed: ") + nghttp2_strerror((int)len));

    if (!pending.empty())
        buf = new Buffer(pending.c_str(), pending.length());
    else
        buf = nullptr;

    return result_t();
}

result_t Http2Session::waitWriteDrain(int32_t timeout_ms, AsyncHandle ac, bool ignore_error)
{
    auto drain_failed = [ignore_error](result_t hr) -> result_t {
        if (ignore_error)
            return result_t();
        return hr;
    };

    if (m_destroyed)
        return drain_failed(result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is destroyed."));

    {
        std::lock_guard<std::mutex> lock(m_io_lock);
        if (m_destroyed)
            return drain_failed(result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is destroyed."));

        result_t hr = drainOutputLocked();
        if (hr.failed())
            return drain_failed(hr);
    }

    m_write_spinlock.lock();
    if (m_write_idle.load(std::memory_order_acquire)) {
        m_write_spinlock.unlock();
        return result_t();
    }

    WriteDrainWaiter waiter;
    waiter.id = ++m_write_waiter_seq;
    waiter.ac = std::move(ac);
    waiter.ignore_error = ignore_error;
    if (timeout_ms >= 0)
        waiter.timer = new Http2WriteDrainTimer(this, waiter.id, timeout_ms);
    m_write_waiters.push_back(std::move(waiter));
    m_write_spinlock.unlock();
    return result_t::pending();
}

void Http2Session::wakeWriteWaiters(std::list<WriteDrainWaiter>& waiters, const result_t& result)
{
    for (auto& waiter : waiters) {
        if (waiter.timer)
            waiter.timer->cancel();
        if (waiter.ac)
            waiter.ac.apost(waiter.ignore_error ? result_t() : result);
    }
}

void Http2Session::onWriteDrainTimeout(uint64_t id)
{
    AsyncHandle ac;
    bool ignore_error = false;

    m_write_spinlock.lock();
    for (auto it = m_write_waiters.begin(); it != m_write_waiters.end(); ++it) {
        if (it->id == id) {
            ac = std::move(it->ac);
            ignore_error = it->ignore_error;
            it->timer.Release();
            m_write_waiters.erase(it);
            break;
        }
    }
    m_write_spinlock.unlock();

    if (ac) {
        if (ignore_error)
            ac.apost(result_t());
        else
            ac.apost(result_t::make(CALL_E_TIMEOUT).with_type_name(errtype::kError)
                .with_code("ERR_HTTP2_FLUSH_TIMEOUT")
                .with_message("Http2Session: timed out waiting for pending writes."));
    }
}

void Http2Session::asyncFlushOutput()
{
    std::lock_guard<std::mutex> lock(m_io_lock);
    if (m_destroyed)
        return;
    drainOutputLocked();
}

void Http2Session::enqueueFlush(AsyncFlushItem* item)
{
    class asyncWriter : public AsyncState {
    public:
        asyncWriter(Http2Session* session)
            : AsyncState(NULL)
            , m_session(session)
        {
            init(do_write);
        }

    public:
        ON_STATE(asyncWriter, do_write)
        {
            std::vector<AsyncFlushItem*> batch;
            size_t total = 0;

            m_session->m_write_spinlock.lock();
            if (m_session->m_write_queue.empty()) {
                m_session->m_writer_active = false;
                m_session->m_write_idle.store(true, std::memory_order_release);
                std::list<Http2Session::WriteDrainWaiter> waiters;
                waiters.swap(m_session->m_write_waiters);
                m_session->m_write_spinlock.unlock();
                m_session->wakeWriteWaiters(waiters, result_t());
                return next(result_t::return_null());
            }

            AsyncFlushItem* head = m_session->m_write_queue.head();
            if (head) {
                // Coalesce adjacent queued buffers into one write (bounded in
                // bytes and item count) so bursts of small frames do not turn
                // into one syscall/TLS record per frame.
                for (AsyncFlushItem* p = head; p && batch.size() < 32;
                     p = (AsyncFlushItem*)p->m_next) {
                    size_t len = Buffer::Cast(p->m_buf)->length();
                    if (!batch.empty() && total + len > 64 * 1024)
                        break;
                    batch.push_back(p);
                    total += len;
                    if (total >= 64 * 1024)
                        break;
                }
            }
            m_session->m_write_spinlock.unlock();

            if (batch.empty())
                return next(write_done);

            m_batch = std::move(batch);
            if (m_batch.size() == 1) {
                m_combined.Release();
                return m_session->m_conn->writeBuffer(m_batch[0]->m_buf, next(write_done));
            }

            obj_ptr<Buffer_base> combined = new Buffer(NULL, total);
            uint8_t* dst = Buffer::Cast(combined)->data();
            for (auto* item : m_batch) {
                Buffer* b = Buffer::Cast(item->m_buf);
                size_t len = b->length();
                if (len) {
                    memcpy(dst, b->data(), len);
                    dst += len;
                }
            }
            m_combined = combined;
            return m_session->m_conn->writeBuffer(m_combined, next(write_done));
        }

        ON_STATE(asyncWriter, write_done)
        {
            std::vector<AsyncFlushItem*> batch = std::move(m_batch);
            m_batch.clear();
            m_combined.Release();

            m_session->m_write_spinlock.lock();
            for (size_t i = 0; i < batch.size(); i++) {
                AsyncFlushItem* item = m_session->m_write_queue.getHead();
                if (!item)
                    break;
                delete item;
            }
            bool has_more = !m_session->m_write_queue.empty();
            std::list<Http2Session::WriteDrainWaiter> waiters;
            if (!has_more) {
                m_session->m_writer_active = false;
                m_session->m_write_idle.store(true, std::memory_order_release);
                waiters.swap(m_session->m_write_waiters);
            }
            m_session->m_write_spinlock.unlock();
            if (!has_more)
                m_session->wakeWriteWaiters(waiters, result_t());

            if (has_more)
                return next(do_write);
            return next(result_t::return_null());
        }

        virtual result_t error(result_t v)
        {
            m_batch.clear();
            m_combined.Release();

            // Drain entire queue on error. Items are deleted outside the
            // spinlock because releasing their buffers may drop the last ref.
            std::list<Http2Session::WriteDrainWaiter> waiters;
            for (;;) {
                m_session->m_write_spinlock.lock();
                if (m_session->m_write_queue.empty()) {
                    m_session->m_writer_active = false;
                    m_session->m_write_idle.store(true, std::memory_order_release);
                    waiters.swap(m_session->m_write_waiters);
                    m_session->m_write_spinlock.unlock();
                    break;
                }
                AsyncFlushItem* item = m_session->m_write_queue.getHead();
                m_session->m_write_spinlock.unlock();
                delete item;
            }
            m_session->wakeWriteWaiters(waiters, v);

            // Write-path failures (e.g. broken pipe) make the session unusable.
            m_session->failSession(v);

            return next(result_t::return_null());
        }

    private:
        obj_ptr<Http2Session> m_session;
        std::vector<AsyncFlushItem*> m_batch;
        obj_ptr<Buffer_base> m_combined;
    };

    m_write_spinlock.lock();
    m_write_queue.putTail(item);
    m_write_idle.store(false, std::memory_order_release);
    bool should_start = false;
    if (!m_writer_active) {
        m_writer_active = true;
        should_start = true;
    }
    m_write_spinlock.unlock();

    if (should_start)
        (new asyncWriter(this))->apost(result_t());
}

void Http2Session::startLoops()
{
    // Flush any pending data (e.g. server initial SETTINGS) before reading
    asyncFlushOutput();

    // Start the read loop as an async state machine
    class asyncReadLoop : public AsyncState {
    public:
        asyncReadLoop(Http2Session* session)
            : AsyncState(NULL)
            , m_session(session)
        {
            if (!m_session->m_internal) {
                m_session->isolate_ref();
                m_session->m_ref_active = true;
            }
            init(read);
        }

        void releaseRef()
        {
            if (m_session->m_ref_active) {
                m_session->m_ref_active = false;
                m_session->isolate_unref();
            }
        }

    public:
        ON_STATE(asyncReadLoop, read)
        {
            if (m_session->m_destroyed) {
                m_session->finishTeardown();
                m_session->flushPendingEvents();
                releaseRef();
                m_session->signalDone();
                return next(result_t::return_null());
            }

            // After GOAWAY/close (m_closed=true), continue reading only while
            // there are active streams that may still receive data.
            if (m_session->m_closed) {
                m_session->m_stream_lock.lock();
                bool has_streams = !m_session->m_streams.empty();
                m_session->m_stream_lock.unlock();
                if (!has_streams) {
                    // A received GOAWAY queues a reciprocal GOAWAY frame just
                    // before the last stream closes; give the ordered writer a
                    // short chance to flush it before tearing down the socket.
                    return m_session->waitWriteDrain(200, next(closed_teardown), true);
                }
            }

            // Drain buffered input first. If nghttp2 previously consumed only
            // part of the bytes, blocking on socket read here can stall forever.
            if (!m_pending_input.empty()) {
                m_buf = obj_ptr<Buffer_base>();
                return next(process);
            }

            return m_session->m_conn->readBuffer(-1, m_buf, next(process));
        }

        ON_STATE(asyncReadLoop, process)
        {
            if (n.is_return_null() || m_session->m_destroyed || (!m_buf && m_pending_input.empty())) {
                m_session->finishTeardown(m_session->m_destroyed.load());
                m_session->flushPendingEvents();
                releaseRef();
                m_session->signalDone();
                return next(result_t::return_null());
            }

            Buffer* buf = m_buf ? Buffer::Cast(m_buf) : nullptr;

            const uint8_t* input_data;
            size_t input_len;
            bool from_pending;

            if (m_pending_input.empty() && buf) {
                // Normal path: feed the received buffer directly, no copy.
                input_data = buf->data();
                input_len = buf->length();
                from_pending = false;
            } else {
                if (buf)
                    m_pending_input.append((const char*)buf->data(), buf->length());
                input_data = !m_pending_input.empty()
                    ? (const uint8_t*)m_pending_input.c_str()
                    : nullptr;
                input_len = m_pending_input.length();
                from_pending = true;
            }

            ssize_t rv;
            result_t drain_hr;
            bool protocol_terminated = false;
            {
                std::lock_guard<std::mutex> lock(m_session->m_io_lock);
                if (m_session->m_destroyed) {
                    rv = NGHTTP2_ERR_INVALID_STATE;
                } else {
                    if (!from_pending && buf) {
                        m_session->m_input_owner = m_buf;
                        m_session->m_input_base = buf->data();
                    } else {
                        m_session->m_input_owner.Release();
                        m_session->m_input_base = nullptr;
                    }
                    m_session->m_in_read_recv.store(true, std::memory_order_release);
                    rv = m_session->m_nghttp2.recv(input_data, input_len);
                    m_session->m_in_read_recv.store(false, std::memory_order_release);
                    m_session->m_input_owner.Release();
                    m_session->m_input_base = nullptr;
                    if (rv >= 0)
                        drain_hr = m_session->drainOutputLocked();
                    protocol_terminated = rv >= 0 && !drain_hr.failed()
                        && m_session->m_internal_goaway_sent.load(std::memory_order_acquire)
                        && !m_session->m_nghttp2.want_read();
                }
            }

            if (rv >= 0 && !drain_hr.failed() && protocol_terminated) {
                // nghttp2 queued and sent a terminating GOAWAY after a
                // connection-level protocol error. Give the ordered writer a
                // short chance to flush GOAWAY before tearing the transport
                // down, then fail the session and every active stream.
                m_buf = obj_ptr<Buffer_base>();
                return m_session->waitWriteDrain(1000, next(protocol_error_teardown), true);
            }

            if (rv < 0) {
                m_buf = obj_ptr<Buffer_base>();
                m_session->failSession(result_t::make(CALL_E_CLOSED)
                    .with_type_name(errtype::kError)
                    .with_code("ERR_HTTP2_PROTOCOL_ERROR")
                    .with_message(exlib::string("Http2Session: recv failed: ") + nghttp2_strerror((int)rv)));
                m_session->flushPendingEvents();
                releaseRef();
                m_session->signalDone();
                return next(result_t::return_null());
            }

            if (drain_hr.failed()) {
                m_buf = obj_ptr<Buffer_base>();
                m_session->failSession(drain_hr);
                m_session->flushPendingEvents();
                releaseRef();
                m_session->signalDone();
                return next(result_t::return_null());
            }

            if ((size_t)rv < input_len) {
                exlib::string left;
                left.assign((const char*)input_data + rv, input_len - rv);
                m_pending_input = std::move(left);
            } else {
                if (from_pending)
                    m_pending_input.resize(0);
            }

            m_buf = obj_ptr<Buffer_base>();

            // Emit queued JS events only after recv() returns and nghttp2 lock
            // is released, so event handlers can safely call submit_* APIs.
            m_session->flushPendingEvents();

            result_t fail_err;
            if (m_session->takePendingFail(fail_err)) {
                // Give the reciprocal GOAWAY queued during recv a chance to
                // flush before aborting the transport.
                m_fail_err = fail_err;
                return m_session->waitWriteDrain(1000, next(pending_fail_teardown), true);
            }

            if (!m_pending_input.empty())
                return next(process);

            return next(read);
        }

        ON_STATE(asyncReadLoop, closed_teardown)
        {
            m_session->finishTeardown(false);
            m_session->flushPendingEvents();
            releaseRef();
            m_session->signalDone();
            m_session->abortTransport();
            return next(result_t::return_null());
        }

        ON_STATE(asyncReadLoop, protocol_error_teardown)
        {
            m_session->failSession(result_t::make(CALL_E_CLOSED)
                .with_type_name(errtype::kError)
                .with_code("ERR_HTTP2_ERROR")
                .with_message("Http2Session: HTTP/2 protocol error"));
            m_session->flushPendingEvents();
            releaseRef();
            m_session->signalDone();
            return next(result_t::return_null());
        }

        ON_STATE(asyncReadLoop, pending_fail_teardown)
        {
            m_session->failSession(m_fail_err);
            m_session->flushPendingEvents();
            releaseRef();
            m_session->signalDone();
            return next(result_t::return_null());
        }

        virtual result_t error(result_t v)
        {
            if (m_session->m_closed && !m_session->m_destroyed)
                m_session->finishTeardown(false);
            else
                m_session->failSession(v);
            m_session->flushPendingEvents();
            releaseRef();
            m_session->signalDone();
            return next(result_t::return_null());
        }

    private:
        obj_ptr<Http2Session> m_session;
        obj_ptr<Buffer_base> m_buf;
        exlib::string m_pending_input;
        result_t m_fail_err;
    };

    (new asyncReadLoop(this))->apost(result_t());
}

// -- property getters --

template <class T>
static result_t build_settings_object(NgHttp2Handler& handler, bool remote, obj_ptr<T>& retVal)
{
    retVal = new T();

    retVal->headerTableSize = handler.get_setting(remote, NGHTTP2_SETTINGS_HEADER_TABLE_SIZE);
    retVal->enablePush = handler.get_setting(remote, NGHTTP2_SETTINGS_ENABLE_PUSH) != 0;
    retVal->maxConcurrentStreams = handler.get_setting(remote, NGHTTP2_SETTINGS_MAX_CONCURRENT_STREAMS);
    retVal->initialWindowSize = handler.get_setting(remote, NGHTTP2_SETTINGS_INITIAL_WINDOW_SIZE);
    retVal->maxFrameSize = handler.get_setting(remote, NGHTTP2_SETTINGS_MAX_FRAME_SIZE);
    retVal->maxHeaderListSize = handler.get_setting(remote, NGHTTP2_SETTINGS_MAX_HEADER_LIST_SIZE);
    retVal->enableConnectProtocol = handler.get_setting(remote, NGHTTP2_SETTINGS_ENABLE_CONNECT_PROTOCOL) != 0;

    return result_t();
}

result_t Http2Session::get_remoteSettings(obj_ptr<RemoteSettingsType>& retVal)
{
    if (!m_nghttp2)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is destroyed.");

    return build_settings_object(m_nghttp2, true, retVal);
}

result_t Http2Session::get_localSettings(obj_ptr<LocalSettingsType>& retVal)
{
    if (!m_nghttp2)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is destroyed.");

    return build_settings_object(m_nghttp2, false, retVal);
}

result_t Http2Session::get_destroyed(bool& retVal)
{
    retVal = m_destroyed;
    return result_t();
}

result_t Http2Session::get_closed(bool& retVal)
{
    retVal = m_closed;
    return result_t();
}

result_t Http2Session::get_alpnProtocol(exlib::string& retVal)
{
    obj_ptr<TLSSocket_base> tls = TLSSocket_base::getInstance(m_conn);
    if (tls) {
        exlib::string alpn;
        result_t hr = tls->get_alpnProtocol(alpn);
        if (hr.failed() || hr.is_return_undefined())
            return hr;

        retVal = alpn;
        return result_t();
    }

    // HTTP/2 sessions are TLS-only; a non-TLS transport has no negotiated
    // protocol (matches the IDL: 'h2' or undefined, never 'h2c').
    return result_t::return_undefined();
}

bool Http2Session::waitForRemoteSettings(int32_t timeout_ms,
    const std::function<bool()>& is_aborted, bool* out_aborted)
{
    if (out_aborted)
        *out_aborted = false;
    if (m_remote_settings_ready.load(std::memory_order_acquire))
        return true;

    auto start = std::chrono::steady_clock::now();
    while (true) {
        if (is_aborted && is_aborted()) {
            if (out_aborted)
                *out_aborted = true;
            return false;
        }
        if (m_remote_settings_ready.load(std::memory_order_acquire))
            return true;
        if (m_closed.load() || m_destroyed.load())
            return false;
        if (timeout_ms >= 0
            && std::chrono::duration_cast<std::chrono::milliseconds>(
                   std::chrono::steady_clock::now() - start)
                       .count() >= timeout_ms)
            return false;
        exlib::Fiber::sleep(1);
    }
}

bool Http2Session::hasActiveStreams()
{
    std::lock_guard<exlib::spinlock> lock(m_stream_lock);
    return !m_streams.empty();
}

result_t Http2Session::get_socket(obj_ptr<Stream_base>& retVal)
{
    retVal = m_conn;
    return result_t();
}

// -- methods --

result_t Http2Session::request(HeaderMap& headers,
    Http2RequestOptions* options, obj_ptr<Http2Stream_base>& retVal)
{
    if (m_is_server)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: request() is only available on client sessions.");

    if (m_destroyed || m_closed || m_goaway_sent)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is closed.");

    // Separate pseudo-headers from regular headers (pseudo must come first per RFC 7540)
    std::vector<exlib::string> pseudo_names, pseudo_values;
    std::vector<exlib::string> regular_names, regular_values;

    bool has_scheme = false, has_authority = false, has_method = false, has_path = false;
    bool has_protocol = false;
    bool has_host = false;
    exlib::string method;

    auto add_header = [&](const exlib::string& raw_key, const exlib::string& v) {
        exlib::string k = http2_lowercase_name(raw_key);
        if (k == ":scheme")
            has_scheme = true;
        else if (k == ":authority")
            has_authority = true;
        else if (k == ":method") {
            has_method = true;
            method = v;
        } else if (k == ":path")
            has_path = true;
        else if (k == ":protocol")
            has_protocol = true;
        else if (k == "host")
            has_host = true;

        if (k.length() > 0 && k[0] == ':') {
            pseudo_names.push_back(k);
            pseudo_values.push_back(v);
        } else {
            regular_names.push_back(k);
            regular_values.push_back(v);
        }
    };

    for_each_header_value(headers, add_header);

    if (has_method && method == "CONNECT" && !has_protocol) {
        // Standard CONNECT: keep only :method and :authority. Explicit
        // :scheme/:path are protocol errors and missing :authority is
        // invalid (Node ERR_HTTP2_CONNECT_AUTHORITY/SCHEME/PATH).
        if (!has_authority)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_CONNECT_AUTHORITY").with_message("Http2Session: CONNECT requires :authority.");
        if (has_scheme)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_CONNECT_SCHEME").with_message("Http2Session: CONNECT must not include :scheme.");
        if (has_path)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_CONNECT_PATH").with_message("Http2Session: CONNECT must not include :path.");
    } else {
        // Auto-fill missing pseudo-headers (standard HTTP requests and
        // extended CONNECT with :protocol).
        if (!has_method) {
            pseudo_names.push_back(":method");
            pseudo_values.push_back("GET");
            method = "GET";
        }
        if (!has_path) {
            pseudo_names.push_back(":path");
            pseudo_values.push_back("/");
        }
        if (!has_scheme) {
            pseudo_names.push_back(":scheme");
            pseudo_values.push_back(m_scheme);
        }
        // Node treats a regular host header as the :authority fallback and
        // does not add the session default authority alongside it (R5-05).
        if (!has_authority && !has_host) {
            pseudo_names.push_back(":authority");
            pseudo_values.push_back(m_authority);
        }
    }

    // Merge: pseudo-headers first, then regular headers
    std::vector<exlib::string> name_bufs;
    std::vector<exlib::string> value_bufs;
    name_bufs.reserve(pseudo_names.size() + regular_names.size());
    value_bufs.reserve(pseudo_values.size() + regular_values.size());

    for (size_t i = 0; i < pseudo_names.size(); i++) {
        name_bufs.push_back(std::move(pseudo_names[i]));
        value_bufs.push_back(std::move(pseudo_values[i]));
    }
    for (size_t i = 0; i < regular_names.size(); i++) {
        name_bufs.push_back(std::move(regular_names[i]));
        value_bufs.push_back(std::move(regular_values[i]));
    }

    {
        result_t vhr = validate_request_lines(name_bufs, value_bufs);
        if (vhr.failed())
            return vhr;
    }

    // Build nghttp2_nv array over arena-owned strings (NO_COPY lifecycle is
    // tracked via on_frame_send / on_frame_not_send).
    std::unique_ptr<Http2HeaderArena> arena(new Http2HeaderArena());
    arena->names = std::move(name_bufs);
    arena->values = std::move(value_bufs);
    arena->build();

    // Check endStream option; default true for GET/HEAD/DELETE (Node's
    // isPayloadMeaningless set).
    bool endStream = (method == "GET" || method == "HEAD" || method == "DELETE");
    if (options->endStream.has_value())
        endStream = options->endStream.value();

    obj_ptr<Http2Stream> stream;
    result_t hr = submitPreparedRequest(std::move(arena), endStream, nullptr,
        true, true, stream);
    if (stream)
        retVal = stream;
    return hr;
}

result_t Http2Session::submitPreparedRequest(std::unique_ptr<Http2HeaderArena> arena,
    bool endStream, exlib::string* body, bool wrap_stream, bool emit_finish,
    obj_ptr<Http2Stream>& retVal)
{
    nghttp2_data_provider data_prd;
    data_prd.source.ptr = nullptr;
    data_prd.read_callback = data_source_read_callback;

    bool has_body = body != nullptr;
    bool need_finish_flush = false;
    result_t drain_hr;

    // All nghttp2 mutation + output collection + enqueue happens under the
    // session io lock, preserving HPACK/frame order across threads.
    {
        std::lock_guard<std::mutex> lock(m_io_lock);
        if (m_destroyed || m_closed || m_goaway_sent)
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is closed.");

        int32_t stream_id;
        if (has_body || !endStream)
            stream_id = m_nghttp2.submit_request(arena->nva.data(), arena->nva.size(), &data_prd);
        else
            stream_id = m_nghttp2.submit_request(arena->nva.data(), arena->nva.size(), nullptr);

        if (stream_id < 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: submit request failed: ") + nghttp2_strerror(stream_id));

        registerHeaderArena(std::move(arena));

        obj_ptr<Http2Stream> stream = new Http2Stream(this, stream_id);
        if (has_body) {
            stream->m_send_lock.lock();
            if (body && !body->empty())
                stream->m_send_data = std::move(*body);
            stream->m_send_end.store(true, std::memory_order_release);
            stream->m_send_lock.unlock();
        } else {
            stream->m_send_end.store(endStream, std::memory_order_release);
        }
        if (wrap_stream)
            stream->wrap();
        addStream(stream_id, stream);

        // R6-02: a client request submitted with endStream=true finishes its
        // write side immediately. Queue 'finish' before draining headers so
        // it is delivered after request() returns (listeners can attach) and
        // before response data/end/close. Internal HttpClient sessions have no
        // JS listeners and skip this path.
        if (emit_finish && endStream && !m_internal) {
            stream->m_writeFinished = true;
            stream->m_finished = true;
            stream->m_finish_scheduled.store(true, std::memory_order_release);
            enqueueStreamFinishEvent(stream);
            need_finish_flush = true;
        }

        if (has_body)
            m_nghttp2.resume_data(stream_id);

        drain_hr = drainOutputLocked();
        retVal = stream;
    }

    if (need_finish_flush)
        scheduleFlushPendingEvents();

    return drain_hr;
}

result_t Http2Session::request(const std::vector<std::pair<exlib::string, exlib::string>>& headers,
    bool endStream, obj_ptr<Http2Stream>& retVal)
{
    if (m_is_server)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: request() is only available on client sessions.");

    if (m_destroyed || m_closed || m_goaway_sent)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is closed.");

    std::unique_ptr<Http2HeaderArena> arena;
    result_t vhr = build_request_arena(headers, arena);
    if (vhr.failed())
        return vhr;

    return submitPreparedRequest(std::move(arena), endStream, nullptr,
        false, false, retVal);
}

result_t Http2Session::requestWithBody(const std::vector<std::pair<exlib::string, exlib::string>>& headers,
    exlib::string body, obj_ptr<Http2Stream>& retVal)
{
    if (m_is_server)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: request() is only available on client sessions.");

    if (m_destroyed || m_closed || m_goaway_sent)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is closed.");

    std::unique_ptr<Http2HeaderArena> arena;
    result_t vhr = build_request_arena(headers, arena);
    if (vhr.failed())
        return vhr;

    return submitPreparedRequest(std::move(arena), true, &body,
        false, false, retVal);
}

result_t Http2Session::goaway(int32_t code, int32_t lastStreamId)
{
    return goaway(code, lastStreamId, nullptr);
}

result_t Http2Session::goaway(int32_t code, int32_t lastStreamId, Buffer_base* opaqueData)
{
    std::lock_guard<std::mutex> lock(m_io_lock);
    if (m_destroyed || !m_nghttp2)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is destroyed.");

    int32_t last_proc = m_nghttp2.get_last_proc_stream_id();
    // GOAWAY last-stream-id must use the peer's stream-id parity; nghttp2
    // rejects a my-stream id with NGHTTP2_ERR_INVALID_ARGUMENT. Clamp wrong
    // side / out-of-range values to the last processed stream as documented
    // (R5-08).
    bool wrong_side = lastStreamId > 0
        && (((lastStreamId & 1) == 0) == m_is_server);
    if (lastStreamId <= 0 || lastStreamId > last_proc || wrong_side)
        lastStreamId = last_proc;

    const uint8_t* opaque = nullptr;
    size_t opaque_len = 0;
    Buffer* opaque_buf = nullptr;
    if (opaqueData) {
        opaque_buf = Buffer::Cast(opaqueData);
        if (opaque_buf && opaque_buf->length() > 0) {
            opaque = (const uint8_t*)opaque_buf->data();
            opaque_len = (size_t)opaque_buf->length();
        }
    }

    int rv = m_nghttp2.submit_goaway(lastStreamId, (uint32_t)code, opaque, opaque_len);
    if (rv != 0)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message(exlib::string("Http2Session: submit goaway failed: ") + nghttp2_strerror(rv));

    expectUserGoaway();
    m_goaway_sent.store(true);
    return drainOutputLocked();
}

result_t Http2Session::ping(int32_t& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    std::lock_guard<std::mutex> lock(m_io_lock);
    if (m_destroyed || m_closed || !m_nghttp2)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is closed.");

    if (m_ping_waiters.size() >= 10)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_TOO_MANY_PINGS").with_message("Http2Session: too many outstanding pings.");

    uint8_t payload[8];
    uint64_t seq = ++m_ping_seq;
    uint64_t stamp = (uint64_t)std::chrono::duration_cast<std::chrono::nanoseconds>(
        std::chrono::steady_clock::now().time_since_epoch()).count();
    memcpy(payload, &seq, sizeof(seq));
    memcpy(payload + sizeof(seq), &stamp, sizeof(payload) - sizeof(seq));

    int rv = m_nghttp2.submit_ping(payload);
    if (rv != 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: submit ping failed: ") + nghttp2_strerror(rv));

    PingEntry entry;
    memcpy(entry.payload, payload, 8);
    entry.ac = std::move(ac);
    entry.retVal = &retVal;
    entry.sent = std::chrono::steady_clock::now();
    entry.timer = new PingTimer(this, payload, 10000);

    result_t hr = drainOutputLocked();
    if (hr.failed()) {
        static_cast<PingTimer*>(entry.timer.get())->cancel();
        return hr;
    }

    m_ping_waiters.push_back(std::move(entry));
    retVal = 0;
    return result_t::pending();
}

result_t Http2Session::settings(Http2Settings* settings)
{
    // Node throws ERR_HTTP2_INVALID_SESSION when settings() is called after
    // the session has been destroyed (R5-07).
    if (m_destroyed || !m_nghttp2)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is destroyed.");

    std::vector<nghttp2_settings_entry> iv;

    if (settings->headerTableSize.has_value()) {
        if (settings->headerTableSize.value() < 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kRangeError).with_code("ERR_HTTP2_INVALID_SETTINGS").with_message("Http2Session: headerTableSize out of range.");
        iv.push_back({ NGHTTP2_SETTINGS_HEADER_TABLE_SIZE, (uint32_t)settings->headerTableSize.value() });
    }

    // enablePush is a boolean in the Node API and a 0/1 wire value; both forms
    // are accepted, the union keeps the numeric form of the old options object.
    if (settings->enablePush.has_value()) {
        auto& v = settings->enablePush.value();
        uint32_t value;
        if (std::holds_alternative<int32_t>(v)) {
            int32_t n = std::get<int32_t>(v);
            if (n != 0 && n != 1)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kRangeError).with_code("ERR_HTTP2_INVALID_SETTINGS").with_message("Http2Session: enablePush must be 0 or 1.");
            value = (uint32_t)n;
        } else {
            value = std::get<bool>(v) ? 1u : 0u;
        }
        if (m_is_server && value == 1)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kRangeError).with_code("ERR_HTTP2_INVALID_SETTINGS").with_message("Http2Session: server must not enable push.");
        iv.push_back({ NGHTTP2_SETTINGS_ENABLE_PUSH, value });
    }

    if (settings->initialWindowSize.has_value()) {
        int32_t v = settings->initialWindowSize.value();
        if (v < 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kRangeError).with_code("ERR_HTTP2_INVALID_SETTINGS").with_message("Http2Session: initialWindowSize out of range.");
        iv.push_back({ NGHTTP2_SETTINGS_INITIAL_WINDOW_SIZE, (uint32_t)v });
    }
    if (settings->maxFrameSize.has_value()) {
        int32_t v = settings->maxFrameSize.value();
        if (v < 16384 || v > 16777215)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kRangeError).with_code("ERR_HTTP2_INVALID_SETTINGS").with_message("Http2Session: maxFrameSize out of range.");
        iv.push_back({ NGHTTP2_SETTINGS_MAX_FRAME_SIZE, (uint32_t)v });
    }
    if (settings->maxConcurrentStreams.has_value()) {
        if (settings->maxConcurrentStreams.value() < 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kRangeError).with_code("ERR_HTTP2_INVALID_SETTINGS").with_message("Http2Session: maxConcurrentStreams out of range.");
        iv.push_back({ NGHTTP2_SETTINGS_MAX_CONCURRENT_STREAMS, (uint32_t)settings->maxConcurrentStreams.value() });
    }
    if (settings->maxHeaderListSize.has_value()) {
        if (settings->maxHeaderListSize.value() < 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kRangeError).with_code("ERR_HTTP2_INVALID_SETTINGS").with_message("Http2Session: maxHeaderListSize out of range.");
        iv.push_back({ NGHTTP2_SETTINGS_MAX_HEADER_LIST_SIZE, (uint32_t)settings->maxHeaderListSize.value() });
    }
    if (settings->enableConnectProtocol.has_value())
        iv.push_back({ NGHTTP2_SETTINGS_ENABLE_CONNECT_PROTOCOL, settings->enableConnectProtocol.value() ? 1u : 0u });

    std::unique_lock<std::mutex> lock(m_io_lock);
    if (m_destroyed || !m_nghttp2)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is destroyed.");

    // Node native binding caps unacknowledged SETTINGS frames; exceeding the
    // limit destroys the session with ERR_HTTP2_MAX_PENDING_SETTINGS_ACK.
    constexpr int kMaxPendingSettingsAck = 10;
    if (m_pending_settings_ack.load(std::memory_order_acquire) >= kMaxPendingSettingsAck) {
        result_t err = result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kError)
            .with_code("ERR_HTTP2_MAX_PENDING_SETTINGS_ACK")
            .with_message("Http2Session: maximum pending SETTINGS acknowledgements exceeded.");
        lock.unlock();
        failSession(err);
        flushPendingEvents();
        return result_t();
    }

    int rv = m_nghttp2.submit_settings(iv.data(), iv.size());
    if (rv != 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: submit settings failed: ") + nghttp2_strerror(rv));
    m_pending_settings_ack.fetch_add(1, std::memory_order_acq_rel);

    return drainOutputLocked();
}

result_t Http2Session::close(AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    if (m_close_started.exchange(true))
        return result_t();

    class asyncClose : public AsyncState {
    public:
        asyncClose(Http2Session* session, AsyncHandle ac)
            : AsyncState(ac)
            , m_session(session)
        {
            init(flush_goaway);
        }

        ON_STATE(asyncClose, flush_goaway)
        {
            result_t drain_hr;
            {
                std::lock_guard<std::mutex> lock(m_session->m_io_lock);
                if (m_session->m_nghttp2 && !m_session->m_destroyed) {
                    if (!m_session->m_goaway_sent) {
                        int32_t last = m_session->m_nghttp2.get_last_proc_stream_id();
                        if (m_session->m_nghttp2.submit_goaway(last, NGHTTP2_NO_ERROR) == 0)
                            m_session->expectUserGoaway();
                        m_session->m_goaway_sent.store(true);
                    }
                    drain_hr = m_session->drainOutputLocked();
                }
                m_session->m_closed = true;
            }

            if (drain_hr.failed())
                return drain_hr;

            // Flush GOAWAY through the ordered write queue with a bounded wait
            // so a stalled peer/transport cannot block close() before the
            // drain deadline starts.
            m_deadline = std::chrono::steady_clock::now() + std::chrono::milliseconds(5000);
            return m_session->waitWriteDrain(5000, next(wait_streams));
        }

        ON_STATE(asyncClose, wait_streams)
        {
            if (m_session->m_destroyed)
                return next(close_conn);

            bool empty;
            m_session->m_stream_lock.lock();
            empty = m_session->m_streams.empty();
            m_session->m_stream_lock.unlock();
            if (empty || std::chrono::steady_clock::now() >= m_deadline)
                return next(close_conn);

            // Give in-flight streams a bounded grace period to complete and
            // deliver their remaining data before the transport is torn down.
            exlib::Fiber::sleep(5);
            return next(wait_streams);
        }

        ON_STATE(asyncClose, close_conn)
        {
            if (!m_session->m_conn)
                return next(abort_socket);
            return m_session->m_conn->close(next(abort_socket));
        }

        ON_STATE(asyncClose, abort_socket)
        {
            // Abort underlying TCP socket so readLoop unblocks immediately.
            // TLSSocket::close() only sends close_notify, it does not
            // close the transport socket.
            m_session->abortTransport();
            return next();
        }

        virtual result_t error(result_t v)
        {
            // Ignore write/close errors during close (e.g. broken pipe if the
            // remote side already closed the connection).
            if (at(flush_goaway))
                return next(close_conn);
            if (at(wait_streams))
                return next(close_conn);
            if (at(close_conn) || at(abort_socket))
                return next();
            return v;
        }

    private:
        obj_ptr<Http2Session> m_session;
        std::chrono::steady_clock::time_point m_deadline;
    };

    return (new asyncClose(this, std::move(ac)))->post(result_t());
}

result_t Http2Session::destroy()
{
    if (!m_destroyed.load()) {
        failSession(result_t());
        return result_t();
    }

    // Teardown already happened (for example via a graceful close); still make
    // sure the underlying transport gets closed and pending I/O is woken.
    abortTransport();
    return result_t();
}

void Http2Session::abortRawTransport()
{
    if (m_conn)
        abort_transport_raw(m_conn);
}

void Http2Session::abortTransport()
{
    // Wake pending reads/writes immediately so the read loop can terminate.
    abortRawTransport();

    if (m_transport_close_started.exchange(true))
        return;

    obj_ptr<Stream_base> conn = m_conn;
    if (!conn)
        return;

    class asyncCloseTransport : public AsyncState {
    public:
        asyncCloseTransport(Http2Session* session, Stream_base* conn)
            : AsyncState(NULL)
            , m_session(session)
            , m_conn(conn)
            , m_raw(raw_transport_stream(conn))
        {
            init(close_conn);
        }

        ON_STATE(asyncCloseTransport, close_conn)
        {
            if (!m_conn)
                return next();
            return m_conn->close(next(abort_raw));
        }

        ON_STATE(asyncCloseTransport, abort_raw)
        {
            m_session->abortRawTransport();
            return next();
        }

        ON_STATE(asyncCloseTransport, close_raw)
        {
            m_session->abortRawTransport();
            if (m_raw && m_raw != m_conn)
                return m_raw->close(next());
            return next();
        }

        virtual result_t error(result_t v) override
        {
            // A graceful TLS/transport close can fail when the peer is already
            // gone; force-close the raw transport so the descriptor is still
            // released and the peer observes EOF.
            if (at(close_raw)) {
                m_session->abortRawTransport();
                return next();
            }
            return next(close_raw);
        }

    private:
        obj_ptr<Http2Session> m_session;
        obj_ptr<Stream_base> m_conn;
        obj_ptr<Stream_base> m_raw;
    };

    (new asyncCloseTransport(this, conn.get()))->apost(result_t());
}

} /* namespace fibjs */
