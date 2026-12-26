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

static constexpr int32_t kSessionCloseDeadlineMs = 5000;
static constexpr int32_t kSessionFlushSafetyMs = 1000;

class Http2SessionTimer : public Http2Timer {
public:
    Http2SessionTimer(Http2Session* session, uint64_t seq,
        Http2SessionState::TimerKind kind)
        : m_session(session)
        , m_seq(seq)
        , m_kind(kind)
    {
    }

protected:
    virtual void onTimeout() override
    {
        if (m_session) {
            if (m_kind == Http2SessionState::TimerKind::SettingsWait)
                m_session->onSettingsWaiterTimeout(m_seq);
            else
                m_session->onSessionTimer(m_seq, m_kind);
        }
    }

private:
    obj_ptr<Http2Session> m_session;
    uint64_t m_seq;
    Http2SessionState::TimerKind m_kind;
};

Http2WriteDrainTimer::Http2WriteDrainTimer(Http2Session* session, uint64_t id)
    : m_session(session)
    , m_id(id)
{
}

void Http2WriteDrainTimer::onTimeout()
{
    if (m_session)
        m_session->onWriteDrainTimeout(m_id);
}

class PingTimer : public Http2Timer {
public:
    PingTimer(Http2Session* session, const uint8_t payload[8])
        : m_session(session)
    {
        memcpy(m_payload, payload, 8);
    }

protected:
    virtual void onTimeout() override
    {
        if (m_session)
            m_session->onPingTimeout(m_payload);
    }

private:
    obj_ptr<Http2Session> m_session;
    uint8_t m_payload[8];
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
    m_conn = conn;

    ensureEventQueue();

    nghttp2_session_callbacks* callbacks = nullptr;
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

    // Submit initial SETTINGS frame (single source of truth for defaults).
    std::vector<nghttp2_settings_entry> iv;
    iv.push_back({ NGHTTP2_SETTINGS_MAX_CONCURRENT_STREAMS, 100 });
    iv.push_back({ NGHTTP2_SETTINGS_INITIAL_WINDOW_SIZE, 1024 * 1024 });
    iv.push_back({ NGHTTP2_SETTINGS_MAX_HEADER_LIST_SIZE, 65535 });
    if (!m_is_server) {
        // The client explicitly disables server push; push is not implemented.
        iv.push_back({ NGHTTP2_SETTINGS_ENABLE_PUSH, 0 });
    }

    result_t init_err;
    {
        int rv;
        {
            NgHttp2Handler::Transaction tx(m_nghttp2);
            if (m_is_server)
                rv = m_nghttp2.init_server_locked(callbacks, this, option);
            else
                rv = m_nghttp2.init_client_locked(callbacks, this, option);
        }
        if (rv != 0) {
            init_err = result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: session creation failed: ") + nghttp2_strerror(rv));
        } else {
            {
                NgHttp2Handler::Transaction tx(m_nghttp2);
                rv = m_nghttp2.submit_settings_locked(iv.data(), iv.size());
                if (rv == 0) {
                    std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
                    m_state.pending_settings_ack++;
                }
            }
            if (rv != 0) {
                init_err = result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: submit settings failed: ") + nghttp2_strerror(rv));
            } else {
                // Enlarge the connection-level flow control window on both client and
                // server so it matches the per-stream window and supports multiplexing.
                {
                    NgHttp2Handler::Transaction tx(m_nghttp2);
                    rv = m_nghttp2.set_local_window_size_locked(0, 16 * 1024 * 1024);
                }
                if (rv != 0)
                    init_err = result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: set connection window failed: ") + nghttp2_strerror(rv));
            }
        }
    }

    if (option)
        nghttp2_option_del(option);
    nghttp2_session_callbacks_del(callbacks);
    return init_err;
}

result_t Http2Session::onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func)
{
    (void)ev;
    (void)func;

    if (type == "newListener")
        ensureEventTargetRoot(this);

    return result_t();
}

void Http2Session::ensureEventQueue()
{
    if (m_eventQueue)
        return;

    Isolate* isolate = get_holder();
    if (!isolate) {
        Isolate* current = Isolate::safe_current();
        if (current)
            isolate = holder(current);
    }

    m_eventQueue = Http2EventQueue::start(isolate);
}

void Http2Session::ensureEventTargetRoot(object_base* target)
{
    if (!m_eventQueue)
        ensureEventQueue();
    if (m_eventQueue)
        m_eventQueue->ensure_root(target);
}

result_t Http2Session::queueEvent(object_base* target, exlib::string ev,
    Variant* args, int32_t argCount, const std::function<void()>& on_done)
{
    if (!m_eventQueue)
        return result_t::invalid_call();
    return m_eventQueue->post(target, std::move(ev), args, argCount, on_done);
}

result_t Http2Session::queueError(object_base* target, result_t err,
    bool only_if_listened)
{
    if (!m_eventQueue)
        return result_t::invalid_call();
    return m_eventQueue->post_error(target, std::move(err), only_if_listened);
}

result_t Http2Session::queueJsError(object_base* target, v8::Local<v8::Value> err,
    bool only_if_listened)
{
    if (!m_eventQueue)
        return result_t::invalid_call();
    return m_eventQueue->post_error_value(target, err, only_if_listened);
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
        if (!self->acceptsNewRequests()) {
            // Session is closing/closed or has sent GOAWAY: refuse the new
            // stream like Node (submit RST_STREAM then fail the header block).
            nghttp2_submit_rst_stream(session, NGHTTP2_FLAG_NONE,
                stream_id, NGHTTP2_REFUSED_STREAM);
            return NGHTTP2_ERR_TEMPORAL_CALLBACK_FAILURE;
        }
        obj_ptr<Http2Stream> stream = new Http2Stream(self, stream_id);
        stream->holder(self->get_holder());
        if (!self->addStream(stream_id, stream)) {
            nghttp2_submit_rst_stream(session, NGHTTP2_FLAG_NONE,
                stream_id, NGHTTP2_REFUSED_STREAM);
            return NGHTTP2_ERR_TEMPORAL_CALLBACK_FAILURE;
        }
    } else if (frame->headers.cat == NGHTTP2_HCAT_PUSH_RESPONSE) {
        // Pushed stream was already refused in PUSH_PROMISE handling (or the
        // peer violated ENABLE_PUSH=0). Refuse/ignore its response headers.
        nghttp2_submit_rst_stream(session, NGHTTP2_FLAG_NONE,
            stream_id, NGHTTP2_REFUSED_STREAM);
        return 0;
    }

    // Initialize pending headers for this block (protected by m_headers_lock).
    {
        std::lock_guard<exlib::spinlock> hlock(self->m_headers_lock);
        self->m_pending_headers[stream_id] = PendingHeaderBlock();
    }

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

    // Header callbacks may run on the read-loop thread while other threads
    // inspect pending blocks (for example during teardown), so protect each
    // map operation with the metadata lock.
    PendingHeaderBlock* block = nullptr;
    {
        std::lock_guard<exlib::spinlock> hlock(self->m_headers_lock);
        auto it = self->m_pending_headers.find(stream_id);
        if (it == self->m_pending_headers.end())
            return NGHTTP2_ERR_TEMPORAL_CALLBACK_FAILURE;
        block = &it->second;
        if (block->lines.size() >= 128
            || block->total_len + namelen + valuelen + HTTP2_HEADER_FIELD_OVERHEAD > 65535) {
            // Let nghttp2 turn this into a stream error instead of growing memory.
            return NGHTTP2_ERR_TEMPORAL_CALLBACK_FAILURE;
        }
        if (namelen == 2
            && (name[0] == 't' || name[0] == 'T')
            && (name[1] == 'e' || name[1] == 'E')) {
            if (valuelen != 8 || !http2_valid_te_value(exlib::string((const char*)value, valuelen)))
                return NGHTTP2_ERR_TEMPORAL_CALLBACK_FAILURE;
        }
        block->total_len += namelen + valuelen + HTTP2_HEADER_FIELD_OVERHEAD;
        block->lines.push_back(
            std::make_pair(
                exlib::string((const char*)name, namelen),
                exlib::string((const char*)value, valuelen)));
    }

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
        {
            std::lock_guard<exlib::spinlock> hlock(self->m_headers_lock);
            auto it = self->m_pending_headers.find(stream_id);
            if (it != self->m_pending_headers.end()) {
                header_lines.swap(it->second.lines);
                self->m_pending_headers.erase(it);
            }
        }

        if (!stream)
            return 0;

        // Build NObject with multi-value support so duplicate headers
        // (set-cookie, multiple x-* fields) are preserved.
        obj_ptr<NObject> hdrs = new NObject();
        hdrs->enable_multi_value();
        for (auto& p : header_lines)
            hdrs->add(p.first, p.second);

        self->onSessionHeaders(stream, frame->headers.cat, frame->hd.flags, hdrs);
    } else if (frame->hd.type == NGHTTP2_RST_STREAM) {
        obj_ptr<Http2Stream> stream = self->getStream(frame->hd.stream_id);
        if (stream)
            stream->onPeerReset();
    } else if (frame->hd.type == NGHTTP2_SETTINGS) {
        // Signal that the remote SETTINGS have been received so that
        // nghttp2 now knows the peer's MAX_CONCURRENT_STREAMS limit.
        std::lock_guard<exlib::spinlock> state_lock(self->m_state.lock);
        if (!(frame->hd.flags & NGHTTP2_FLAG_ACK))
            self->m_state.remote_settings_ready = true;
        else if (self->m_state.pending_settings_ack > 0)
            self->m_state.pending_settings_ack--;
    } else if (frame->hd.type == NGHTTP2_GOAWAY) {
        int32_t last_stream_id = frame->goaway.last_stream_id;
        int32_t error_code = (int32_t)frame->goaway.error_code;
        {
            std::lock_guard<exlib::spinlock> state_lock(self->m_state.lock);
            self->m_state.goaway_received = true;
            self->m_state.peer_goaway_code = error_code;
            if (self->m_state.life.load(std::memory_order_acquire) == Http2SessionState::Lifecycle::Ready)
                self->m_state.life.store(Http2SessionState::Lifecycle::Closing, std::memory_order_release);
        }

        obj_ptr<Buffer_base> opaque;
        if (frame->goaway.opaque_data_len > 0)
            opaque = new Buffer((const char*)frame->goaway.opaque_data, frame->goaway.opaque_data_len);
        {
            Variant args[3];
            args[0] = error_code;
            args[1] = last_stream_id;
            if (opaque)
                args[2] = opaque;
            self->queueEvent(self, "goaway", args, 3);
        }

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
        bool need_goaway = false;
        {
            std::lock_guard<exlib::spinlock> state_lock(self->m_state.lock);
            need_goaway = !self->m_state.goaway_sent;
        }
        if (need_goaway) {
            int32_t last_proc = (int32_t)nghttp2_session_get_last_proc_stream_id(session);
            if (nghttp2_submit_goaway(session, NGHTTP2_FLAG_NONE, last_proc,
                    NGHTTP2_NO_ERROR, nullptr, 0) == 0) {
                std::lock_guard<exlib::spinlock> state_lock(self->m_state.lock);
                self->m_state.expected_goaway++;
                self->m_state.goaway_sent = true;
            }
        }

        if (error_code != 0) {
            self->markPendingFail(result_t::make(CALL_E_CLOSED)
                .with_type_name(errtype::kError)
                .with_code("ERR_HTTP2_SESSION_ERROR")
                .with_message(exlib::string("Http2Session: received GOAWAY error code ") + std::to_string(error_code)));
        }
    } else if (frame->hd.type == NGHTTP2_PING) {
        if (frame->hd.flags & NGHTTP2_FLAG_ACK) {
            auto now = std::chrono::steady_clock::now();
            {
                std::lock_guard<exlib::spinlock> plock(self->m_ping_lock);
                for (auto it = self->m_ping_waiters.begin(); it != self->m_ping_waiters.end(); ++it) {
                    if (memcmp(it->payload, frame->ping.opaque_data, 8) == 0) {
                        it->elapsed_ms = (int32_t)std::chrono::duration_cast<std::chrono::milliseconds>(now - it->sent).count();
                        self->m_completed_pings.push_back(std::move(*it));
                        self->m_ping_waiters.erase(it);
                        break;
                    }
                }
            }
        } else {
            obj_ptr<Buffer_base> payload = new Buffer((const char*)frame->ping.opaque_data, 8);
            Variant arg = payload;
            self->queueEvent(self, "ping", &arg, 1);
        }
    }

    // DATA END_STREAM (HEADERS END_STREAM is handled by onSessionHeaders so
    // the frame and its events are decided in one place).
    if (frame->hd.type == NGHTTP2_DATA
        && (frame->hd.flags & NGHTTP2_FLAG_END_STREAM)) {
        obj_ptr<Http2Stream> stream = self->getStream(frame->hd.stream_id);
        if (stream)
            stream->onEnd();
    }

    return 0;
}

void Http2Session::onSessionHeaders(Http2Stream* stream, nghttp2_headers_category cat,
    uint8_t flags, obj_ptr<NObject> hdrs)
{
    if (!stream || !hdrs)
        return;

    int32_t status = 0;
    bool has_status = false;
    for (auto& item : hdrs->m_values) {
        if (item.m_pos->first != ":status")
            continue;
        exlib::string s;
        Variant status_var = item.m_val;
        if (status_var.object()) {
            obj_ptr<NArray> list = NArray::getInstance(status_var.object());
            if (list && list->length() > 0) {
                Variant first;
                list->_indexed_getter(0, first);
                first.toString(s);
            }
        } else {
            status_var.toString(s);
        }
        if (http2_parse_status(s, status))
            has_status = true;
        break;
    }

    bool informational = has_status && status >= 100 && status < 200 && status != 101
        && !(flags & NGHTTP2_FLAG_END_STREAM);
    bool final_response = has_status && !informational;
    bool trailers = !has_status && cat == NGHTTP2_HCAT_HEADERS;

    if (cat == NGHTTP2_HCAT_REQUEST) {
        Variant method_var;
        if (hdrs->get(":method", method_var).has_value())
            stream->setRequestMethod(method_var.string());
        stream->onHeaders(hdrs);
        // For server requests, emit 'stream' first so a listener
        // registered there can also observe the headers event.
        {
            Variant args[2];
            args[0] = stream;
            args[1] = hdrs;
            queueEvent(this, "stream", args, 2);
        }
        enqueueHeaderEvent(stream, hdrs);
    } else if (trailers) {
        stream->onTrailers(hdrs);
    } else if (informational) {
        enqueueHeaderEvent(stream, hdrs);
    } else if (final_response || cat == NGHTTP2_HCAT_RESPONSE) {
        stream->onHeaders(hdrs);
        enqueueHeaderEvent(stream, hdrs);
    } else {
        // Fallback: any other header block is treated as an event only.
        enqueueHeaderEvent(stream, hdrs);
    }

    if (flags & NGHTTP2_FLAG_END_STREAM)
        stream->onEnd();
}

void Http2Session::enqueueHeaderEvent(Http2Stream* stream, NObject* headers)
{
    Variant v = headers;
    queueEvent(stream, "headers", &v, 1);
}

void Http2Session::finishSessionClose()
{
    bool enqueue = false;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        if (!(m_state.life.load(std::memory_order_acquire) == Http2SessionState::Lifecycle::Closed
                || m_state.life.load(std::memory_order_acquire) == Http2SessionState::Lifecycle::Failed)
            || !m_state.teardown_ready || !m_state.streams.empty()
            || m_state.finish_enqueued)
            return;
        m_state.finish_enqueued = true;
        enqueue = m_eventQueue.get() != nullptr;
    }
    if (!enqueue)
        return;
    m_eventQueue->post(this, "close");
    m_eventQueue->finish();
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
        } else if (stream->isClosed() || stream->isDestroyed()) {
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
            // keep making progress.
            if (!stream->isReadStarted()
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

    {
        std::lock_guard<exlib::spinlock> hlock(self->m_headers_lock);
        self->m_pending_headers.erase(stream_id);
    }

    obj_ptr<Http2Stream> stream = self->getStream(stream_id);
    if (stream)
        stream->onPeerClose(error_code);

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

int32_t Http2Session::peerGoawayCode()
{
    std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
    return m_state.goaway_received ? m_state.peer_goaway_code : 0;
}

void Http2Session::onGoawayFrameSent()
{
    std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
    if (m_state.expected_goaway > 0) {
        m_state.expected_goaway--;
        return;
    }

    // GOAWAY generated by nghttp2 itself (not through submit_goaway) means
    // the connection may be terminating due to a protocol error. The read
    // loop combines this with nghttp2_session_want_read() after draining
    // output to distinguish a terminating GOAWAY from a graceful one.
    m_state.internal_goaway_sent = true;
}

void Http2Session::onGoawayFrameNotSent()
{
    std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
    if (m_state.expected_goaway > 0)
        m_state.expected_goaway--;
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
    bool send_ended = stream->isLocalEnded() || stream->isClosed() || stream->isDestroyed();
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
        bool eof = (consumed_all && send_ended);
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

    if (send_ended) {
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
    std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
    auto it = m_state.streams.find(stream_id);
    return (it != m_state.streams.end()) ? it->second : nullptr;
}

void Http2Session::removeStream(int32_t stream_id)
{
    obj_ptr<Http2Stream> removed;
    bool trigger_reconcile = false;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        auto it = m_state.streams.find(stream_id);
        if (it != m_state.streams.end()) {
            removed = it->second;
            m_state.streams.erase(it);
        }
        trigger_reconcile = m_state.streams.empty()
            && m_state.life.load(std::memory_order_acquire) == Http2SessionState::Lifecycle::Closing;
    }
    // Release the removed stream outside the state lock so its destructor
    // never runs while the lock is held.
    removed = nullptr;

    // Session close must follow every stream close event; if teardown already
    // completed and this was the last stream, queue it synchronously.
    finishSessionClose();
    if (trigger_reconcile)
        scheduleReconcile();
}

bool Http2Session::addStream(int32_t stream_id, Http2Stream* stream)
{
    bool dead;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        dead = m_state.life.load(std::memory_order_acquire) != Http2SessionState::Lifecycle::Ready;
        if (!dead)
            m_state.streams[stream_id] = stream;
    }

    if (dead) {
        // Do not insert a stream into a dead session (avoids map retention / ref
        // cycles). Queue its terminal error/close immediately.
        stream->onSessionTerminate(result_t::make(CALL_E_CLOSED)
                .with_type_name(errtype::kError)
                .with_code("ERR_HTTP2_INVALID_STREAM")
                .with_message("Http2Stream: session is closed"));
        return false;
    }
    return true;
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

    NgHttp2Handler::Transaction tx(m_nghttp2);
    if (isDestroyed() || !m_nghttp2.valid_locked())
        return result_t();

    m_nghttp2.consume_stream_locked(stream_id, n);
    return drainOutputLocked();
}

void Http2Session::closeAllStreams(const result_t& session_err)
{
    std::vector<obj_ptr<Http2Stream>> streams;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        streams.reserve(m_state.streams.size());
        for (auto& pair : m_state.streams)
            streams.push_back(pair.second);
    }

    for (auto& stream : streams)
        stream->onSessionTerminate(session_err);
}

void Http2Session::failAllPings(result_t err)
{
    std::list<PingEntry> waiters;
    std::list<PingEntry> completed;
    {
        std::lock_guard<exlib::spinlock> plock(m_ping_lock);
        waiters.swap(m_ping_waiters);
        completed.swap(m_completed_pings);
    }

    result_t wake_err = err.failed() ? err : result_t::make(CALL_E_CLOSED)
        .with_type_name(errtype::kError)
        .with_code("ERR_HTTP2_INVALID_SESSION")
        .with_message("Http2Session: session closed");

    for (auto& e : completed) {
        if (e.retVal)
            *e.retVal = e.elapsed_ms;
        if (e.timer)
            static_cast<PingTimer*>(e.timer.get())->cancel();
        e.ac.apost(result_t());
    }
    for (auto& e : waiters) {
        if (e.timer)
            static_cast<PingTimer*>(e.timer.get())->cancel();
        e.ac.apost(wake_err);
    }
}

void Http2Session::drainCompletedPings()
{
    std::list<PingEntry> completed;
    {
        std::lock_guard<exlib::spinlock> plock(m_ping_lock);
        completed.swap(m_completed_pings);
    }

    for (auto& e : completed) {
        if (e.retVal)
            *e.retVal = e.elapsed_ms;
        if (e.timer)
            static_cast<PingTimer*>(e.timer.get())->cancel();
        e.ac.apost(result_t());
    }
}

void Http2Session::onPingTimeout(const uint8_t* payload)
{
    PingEntry done;
    bool found = false;
    {
        std::lock_guard<exlib::spinlock> plock(m_ping_lock);
        for (auto it = m_ping_waiters.begin(); it != m_ping_waiters.end(); ++it) {
            if (memcmp(it->payload, payload, 8) == 0) {
                done = std::move(*it);
                m_ping_waiters.erase(it);
                found = true;
                break;
            }
        }
    }

    if (!found)
        return;

    done.timer.Release();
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
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        for (auto& pair : m_state.streams) {
            if (pair.first > last_stream_id)
                streams.push_back(pair.second);
        }
    }

    for (auto& stream : streams)
        stream->onSessionTerminate(err);
}

void Http2Session::markPendingFail(const result_t& err)
{
    std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
    auto life = m_state.life.load(std::memory_order_acquire);
    if (life == Http2SessionState::Lifecycle::Closed
        || life == Http2SessionState::Lifecycle::Failed)
        return;
    if (m_state.pending_fail)
        return;
    m_state.pending_fail = true;
    m_state.pending_fail_error = err.failed() ? err
        : result_t::make(CALL_E_CLOSED)
              .with_type_name(errtype::kError)
              .with_code("ERR_HTTP2_ERROR")
              .with_message("Http2Session: HTTP/2 protocol error");
    if (life == Http2SessionState::Lifecycle::Ready)
        m_state.life.store(Http2SessionState::Lifecycle::Closing, std::memory_order_release);
}

bool Http2Session::getPendingFail(result_t& err)
{
    std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
    if (!m_state.pending_fail)
        return false;
    err = m_state.pending_fail_error;
    return true;
}

void Http2Session::destroySession(const result_t& err)
{
    bool first = false;
    obj_ptr<obj_base> timer;
    result_t old_error;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        auto life = m_state.life.load(std::memory_order_acquire);
        if (life == Http2SessionState::Lifecycle::Closed
            || life == Http2SessionState::Lifecycle::Failed) {
            first = false;
        } else {
            first = true;
            m_state.life.store(err.failed()
                    ? Http2SessionState::Lifecycle::Failed
                    : Http2SessionState::Lifecycle::Closed,
                std::memory_order_release);
            m_state.pending_fail = false;
            old_error = std::move(m_state.pending_fail_error);
            m_state.pending_fail_error = result_t();
            if (m_state.timer) {
                timer = std::move(m_state.timer);
                m_state.timer = nullptr;
                m_state.timer_kind = Http2SessionState::TimerKind::None;
            }
        }
    }
    // Release any replaced error object outside the state spinlock.
    old_error = result_t();

    if (timer)
        static_cast<Http2SessionTimer*>(timer.get())->cancel();
    timer = nullptr;

    if (!first) {
        abortTransport();
        return;
    }

    if (err.failed())
        queueError(this, err, true);

    // Delete nghttp2 before notifying streams so no further callbacks can be
    // generated; the lifecycle snapshot already reports destroyed to all
    // concurrent callers.
    {
        NgHttp2Handler::Transaction tx(m_nghttp2);
        m_nghttp2.del_locked();
    }
    {
        std::map<int32_t, PendingHeaderBlock> old_headers;
        {
            std::lock_guard<exlib::spinlock> hlock(m_headers_lock);
            old_headers.swap(m_pending_headers);
        }
    }
    clearHeaderArenas();
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        m_state.teardown_ready = true;
    }

    failAllPings(err);
    // Session close must follow every active stream's close event. Streams
    // remove themselves from m_state.streams once their close event is queued
    // (afterCloseQueued); deferred streams stay in the map until the active
    // reader drains received DATA and finalizes the terminal close.
    closeAllStreams(err.failed() ? err : result_t());
    finishSessionClose();
    abortTransport();
    wakeSettingsWaiters();
    wakeDestroyedWaiters();
}

// -- causal close / wait evaluation --

result_t Http2Session::checkAndDrainOutput(bool& idle)
{
    idle = true;
    bool want_write = false;
    {
        NgHttp2Handler::Transaction tx(m_nghttp2);
        if (isDestroyed())
            return result_t();
        result_t hr = drainOutputLocked();
        if (hr.failed())
            return hr;
        want_write = m_nghttp2.valid_locked() && m_nghttp2.want_write_locked();
    }
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        idle = !want_write && m_state.writer_idle;
    }
    return result_t();
}

void Http2Session::scheduleTimer(Http2SessionState::TimerKind kind, int32_t timeout_ms)
{
    if (timeout_ms < 0)
        return;

    obj_ptr<obj_base> old_timer;
    uint64_t seq = 0;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        auto life = m_state.life.load(std::memory_order_acquire);
        if (life == Http2SessionState::Lifecycle::Closed
            || life == Http2SessionState::Lifecycle::Failed)
            return;
        if (m_state.timer) {
            // Fail-flush is the urgent bound; otherwise the earliest existing
            // safety/deadline timer is sufficient.
            if (kind != Http2SessionState::TimerKind::FailFlush
                || m_state.timer_kind == Http2SessionState::TimerKind::FailFlush)
                return;
            old_timer = std::move(m_state.timer);
            m_state.timer = nullptr;
            m_state.timer_kind = Http2SessionState::TimerKind::None;
        }
        seq = ++m_state.timer_seq;
    }

    if (old_timer)
        static_cast<Http2SessionTimer*>(old_timer.get())->cancel();

    obj_ptr<Http2SessionTimer> timer = new Http2SessionTimer(this, seq, kind);
    bool stored = false;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        auto life = m_state.life.load(std::memory_order_acquire);
        if ((life == Http2SessionState::Lifecycle::Closed
                || life == Http2SessionState::Lifecycle::Failed)
            || m_state.timer_seq != seq) {
            stored = false;
        } else {
            m_state.timer = timer;
            m_state.timer_kind = kind;
            stored = true;
        }
    }
    if (stored)
        timer->armTimer(timeout_ms);
}

void Http2Session::onSessionTimer(uint64_t seq, Http2SessionState::TimerKind kind)
{
    obj_ptr<obj_base> old_timer;
    bool fail = false;
    result_t err;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        if (m_state.timer_seq != seq
            || m_state.timer_kind != kind
            || m_state.timer_kind == Http2SessionState::TimerKind::None)
            return;
        old_timer = std::move(m_state.timer);
        m_state.timer = nullptr;
        m_state.timer_kind = Http2SessionState::TimerKind::None;
        auto life = m_state.life.load(std::memory_order_acquire);
        if (life == Http2SessionState::Lifecycle::Closed
            || life == Http2SessionState::Lifecycle::Failed)
            return;
        if (m_state.pending_fail) {
            fail = true;
            err = m_state.pending_fail_error;
        } else if (life == Http2SessionState::Lifecycle::Closing) {
            fail = true;
            err = result_t();
        }
    }
    // old_timer stays alive until after the callback returns via its own Ref.
    old_timer = nullptr;
    if (fail)
        destroySession(err);
}

void Http2Session::maybeDestroySession()
{
    for (;;) {
        bool closing;
        bool pending_fail;
        bool streams_empty;
        result_t pending_err;
        {
            std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
            auto life = m_state.life.load(std::memory_order_acquire);
            if (life == Http2SessionState::Lifecycle::Closed
                || life == Http2SessionState::Lifecycle::Failed)
                return;
            closing = (life == Http2SessionState::Lifecycle::Closing);
            pending_fail = m_state.pending_fail;
            pending_err = m_state.pending_fail_error;
            streams_empty = m_state.streams.empty();
        }

        if (pending_fail) {
            bool idle = false;
            result_t hr = checkAndDrainOutput(idle);
            if (isDestroyed())
                return;
            if (hr.failed()) {
                destroySession(pending_err.failed() ? pending_err : hr);
                return;
            }
            if (idle) {
                destroySession(pending_err);
                return;
            }
            scheduleTimer(Http2SessionState::TimerKind::FailFlush, kSessionFlushSafetyMs);
            return;
        }

        if (!closing || !streams_empty)
            return;

        bool idle = false;
        result_t hr = checkAndDrainOutput(idle);
        if (isDestroyed())
            return;
        if (hr.failed()) {
            destroySession(hr);
            return;
        }

        // State may have changed while draining output; re-evaluate latest.
        bool changed = false;
        {
            std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
            auto life = m_state.life.load(std::memory_order_acquire);
            changed = m_state.pending_fail
                || life != Http2SessionState::Lifecycle::Closing
                || !m_state.streams.empty();
        }
        if (changed)
            continue;

        if (idle) {
            destroySession(result_t());
            return;
        }
        scheduleTimer(Http2SessionState::TimerKind::GracefulFlush, kSessionCloseDeadlineMs);
        return;
    }
}

void Http2Session::reconcileSessionState()
{
    bool wake_settings = false;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        auto life = m_state.life.load(std::memory_order_acquire);
        wake_settings = m_state.settings_waiter_count > 0
            && (m_state.remote_settings_ready
                || life != Http2SessionState::Lifecycle::Ready);
    }
    if (wake_settings)
        wakeSettingsWaiters();

    if (isDestroyed()) {
        finishSessionClose();
        return;
    }
    maybeDestroySession();
}

void Http2Session::scheduleReconcile()
{
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        if (m_state.reconcile_scheduled)
            return;
        m_state.reconcile_scheduled = true;
    }

    class asyncReconcile : public AsyncState {
    public:
        asyncReconcile(Http2Session* session)
            : AsyncState(NULL)
            , m_session(session)
        {
            init(run);
        }

        ON_STATE(asyncReconcile, run)
        {
            {
                std::lock_guard<exlib::spinlock> state_lock(m_session->m_state.lock);
                m_session->m_state.reconcile_scheduled = false;
            }
            m_session->reconcileSessionState();
            return next(result_t::return_null());
        }

    private:
        obj_ptr<Http2Session> m_session;
    };

    (new asyncReconcile(this))->apost(result_t());
}

result_t Http2Session::waitDestroyed(AsyncHandle ac)
{
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        auto life = m_state.life.load(std::memory_order_acquire);
        if (life == Http2SessionState::Lifecycle::Closed
            || life == Http2SessionState::Lifecycle::Failed)
            return result_t();
        m_state.destroy_waiters.push_back(std::move(ac));
    }
    return result_t::pending();
}

void Http2Session::wakeDestroyedWaiters()
{
    std::list<AsyncHandle> waiters;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        waiters.swap(m_state.destroy_waiters);
    }
    for (auto& waiter : waiters) {
        if (waiter)
            waiter.apost(result_t());
    }
}

bool Http2Session::isRemoteSettingsReady()
{
    std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
    return m_state.remote_settings_ready;
}

int Http2Session::addSettingsWaiter()
{
    std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
    return ++m_state.settings_waiter_count;
}

int Http2Session::removeSettingsWaiter()
{
    std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
    if (m_state.settings_waiter_count > 0)
        m_state.settings_waiter_count--;
    return m_state.settings_waiter_count;
}

result_t Http2Session::waitForRemoteSettings(int32_t timeout_ms, AsyncHandle ac)
{
    uint64_t id = 0;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        auto life = m_state.life.load(std::memory_order_acquire);
        if (m_state.remote_settings_ready
            || life != Http2SessionState::Lifecycle::Ready)
            return result_t();
        id = ++m_state.settings_waiter_seq;
        Http2SessionState::SettingsWaiter waiter;
        waiter.id = id;
        waiter.ac = std::move(ac);
        m_state.settings_waiters.push_back(std::move(waiter));
    }

    if (timeout_ms >= 0) {
        obj_ptr<Http2SessionTimer> timer = new Http2SessionTimer(this, id,
            Http2SessionState::TimerKind::SettingsWait);
        bool attached = false;
        {
            std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
            for (auto& waiter : m_state.settings_waiters) {
                if (waiter.id == id) {
                    waiter.timer = timer;
                    attached = true;
                    break;
                }
            }
        }
        if (attached)
            timer->armTimer(timeout_ms);
    }
    return result_t::pending();
}

void Http2Session::wakeSettingsWaiters()
{
    std::list<Http2SessionState::SettingsWaiter> waiters;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        waiters.swap(m_state.settings_waiters);
    }
    for (auto& waiter : waiters) {
        if (waiter.timer)
            static_cast<Http2SessionTimer*>(waiter.timer.get())->cancel();
        waiter.timer = nullptr;
        if (waiter.ac)
            waiter.ac.apost(result_t());
    }
}

void Http2Session::onSettingsWaiterTimeout(uint64_t id)
{
    AsyncHandle ac;
    obj_ptr<obj_base> timer;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        for (auto it = m_state.settings_waiters.begin(); it != m_state.settings_waiters.end(); ++it) {
            if (it->id == id) {
                ac = std::move(it->ac);
                timer = std::move(it->timer);
                m_state.settings_waiters.erase(it);
                break;
            }
        }
    }
    // Release the timer reference outside the state spinlock.
    timer = nullptr;
    if (ac)
        ac.apost(result_t());
}

// -- I/O loops --

result_t Http2Session::drainOutputLocked()
{
    // Caller must hold the NgHttp2Handler transaction lock.
    if (isDestroyed())
        return result_t();

    exlib::string pending;
    for (;;) {
        exlib::string chunk;
        ssize_t len = m_nghttp2.collect_output_locked(chunk);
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
        {
            std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
            for (auto& pair : m_state.streams)
                streams.push_back(pair.second);
        }

        for (auto& stream : streams) {
            std::unique_ptr<Http2HeaderArena> arena;
            if (!stream->takeReadyTrailers(arena))
                continue;

            int rv = m_nghttp2.submit_trailer_locked(stream->m_stream_id,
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
    exlib::string pending;
    ssize_t len;
    {
        NgHttp2Handler::Transaction tx(m_nghttp2);
        len = m_nghttp2.collect_output_locked(pending);
    }

    if (len < 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: mem_send failed: ") + nghttp2_strerror((int)len));

    if (!pending.empty())
        buf = new Buffer(pending.c_str(), pending.length());
    else
        buf = nullptr;

    return result_t();
}

result_t Http2Session::waitWriteDrain(int32_t timeout_ms, AsyncHandle ac)
{
    if (isDestroyed())
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is destroyed.");

    {
        NgHttp2Handler::Transaction tx(m_nghttp2);
        if (isDestroyed())
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is destroyed.");

        result_t hr = drainOutputLocked();
        if (hr.failed())
            return hr;
    }

    m_write_spinlock.lock();
    bool destroyed;
    bool idle;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        destroyed = isDestroyed();
        idle = m_state.writer_idle;
    }
    if (destroyed) {
        m_write_spinlock.unlock();
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is destroyed.");
    }
    if (idle) {
        m_write_spinlock.unlock();
        return result_t();
    }

    WriteDrainWaiter waiter;
    waiter.id = ++m_write_waiter_seq;
    waiter.ac = std::move(ac);
    obj_ptr<Http2WriteDrainTimer> timer;
    if (timeout_ms >= 0) {
        timer = new Http2WriteDrainTimer(this, waiter.id);
        waiter.timer = timer;
    }
    m_write_waiters.push_back(std::move(waiter));
    m_write_spinlock.unlock();
    if (timer)
        timer->armTimer(timeout_ms);
    return result_t::pending();
}

void Http2Session::wakeWriteWaiters(std::list<WriteDrainWaiter>& waiters, const result_t& result)
{
    for (auto& waiter : waiters) {
        if (waiter.timer)
            waiter.timer->cancel();
        if (waiter.ac)
            waiter.ac.apost(result);
    }
}

void Http2Session::onWriteDrainTimeout(uint64_t id)
{
    AsyncHandle ac;

    m_write_spinlock.lock();
    for (auto it = m_write_waiters.begin(); it != m_write_waiters.end(); ++it) {
        if (it->id == id) {
            ac = std::move(it->ac);
            it->timer.Release();
            m_write_waiters.erase(it);
            break;
        }
    }
    m_write_spinlock.unlock();

    if (ac)
        ac.apost(result_t::make(CALL_E_TIMEOUT).with_type_name(errtype::kError)
            .with_code("ERR_HTTP2_FLUSH_TIMEOUT")
            .with_message("Http2Session: timed out waiting for pending writes."));
}

void Http2Session::asyncFlushOutput()
{
    NgHttp2Handler::Transaction tx(m_nghttp2);
    if (isDestroyed())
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
                {
                    std::lock_guard<exlib::spinlock> state_lock(m_session->m_state.lock);
                    m_session->m_state.writer_active = false;
                    m_session->m_state.writer_idle = true;
                }
                std::list<Http2Session::WriteDrainWaiter> waiters;
                waiters.swap(m_session->m_write_waiters);
                m_session->m_write_spinlock.unlock();
                m_session->wakeWriteWaiters(waiters, result_t());
                m_session->reconcileSessionState();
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
                {
                    std::lock_guard<exlib::spinlock> state_lock(m_session->m_state.lock);
                    m_session->m_state.writer_active = false;
                    m_session->m_state.writer_idle = true;
                }
                waiters.swap(m_session->m_write_waiters);
            }
            m_session->m_write_spinlock.unlock();
            if (!has_more) {
                m_session->wakeWriteWaiters(waiters, result_t());
                m_session->reconcileSessionState();
            }

            if (has_more)
                return next(do_write);
            return next(result_t::return_null());
        }

        virtual result_t error(result_t v)
        {
            m_batch.clear();
            m_combined.Release();

            // Fail the session first while writer_idle is still false, so no
            // concurrent reconcile can race a clean destroy ahead of this
            // write failure; then drain/wake remaining write waiters.
            m_session->destroySession(v);

            // Drain entire queue on error. Items are deleted outside the
            // spinlock because releasing their buffers may drop the last ref.
            std::list<Http2Session::WriteDrainWaiter> waiters;
            for (;;) {
                m_session->m_write_spinlock.lock();
                if (m_session->m_write_queue.empty()) {
                    {
                        std::lock_guard<exlib::spinlock> state_lock(m_session->m_state.lock);
                        m_session->m_state.writer_active = false;
                        m_session->m_state.writer_idle = true;
                    }
                    waiters.swap(m_session->m_write_waiters);
                    m_session->m_write_spinlock.unlock();
                    break;
                }
                AsyncFlushItem* item = m_session->m_write_queue.getHead();
                m_session->m_write_spinlock.unlock();
                delete item;
            }
            m_session->wakeWriteWaiters(waiters, v);
            m_session->scheduleReconcile();

            return next(result_t::return_null());
        }

    private:
        obj_ptr<Http2Session> m_session;
        std::vector<AsyncFlushItem*> m_batch;
        obj_ptr<Buffer_base> m_combined;
    };

    if (isDestroyed()) {
        delete item;
        return;
    }

    bool should_start = false;
    m_write_spinlock.lock();
    m_write_queue.putTail(item);
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        m_state.writer_idle = false;
        if (!m_state.writer_active) {
            m_state.writer_active = true;
            should_start = true;
        }
    }
    m_write_spinlock.unlock();

    if (should_start)
        (new asyncWriter(this))->apost(result_t());
}

void Http2Session::acquireLoopRef()
{
    if (!m_ref_isolate || m_ref_active)
        return;
    isolate_ref();
    m_ref_active = true;
}

void Http2Session::releaseLoopRef()
{
    if (!m_ref_active)
        return;
    m_ref_active = false;
    isolate_unref();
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
            m_session->acquireLoopRef();
            init(read);
        }

        void cleanupAndDone()
        {
            m_session->releaseLoopRef();
            m_session->signalDone();
        }

    public:
        ON_STATE(asyncReadLoop, read)
        {
            if (m_session->isDestroyed()) {
                cleanupAndDone();
                return next(result_t::return_null());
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
            if (n.is_return_null() || m_session->isDestroyed()
                || (!m_buf && m_pending_input.empty())) {
                if (!m_session->isDestroyed()) {
                    result_t pending_err;
                    if (m_session->getPendingFail(pending_err))
                        m_session->destroySession(pending_err);
                    else
                        m_session->destroySession(result_t());
                }
                cleanupAndDone();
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

            ssize_t rv = 0;
            result_t drain_hr;
            bool protocol_terminated = false;
            bool destroyed_inside = false;
            {
                NgHttp2Handler::Transaction tx(m_session->m_nghttp2);
                if (m_session->isDestroyed()) {
                    destroyed_inside = true;
                } else if (!m_session->m_nghttp2.valid_locked()) {
                    destroyed_inside = true;
                } else {
                    if (!from_pending && buf) {
                        m_session->m_input_owner = m_buf;
                        m_session->m_input_base = buf->data();
                    } else {
                        m_session->m_input_owner.Release();
                        m_session->m_input_base = nullptr;
                    }
                    rv = m_session->m_nghttp2.recv_locked(input_data, input_len);
                    m_session->m_input_owner.Release();
                    m_session->m_input_base = nullptr;
                    if (rv >= 0)
                        drain_hr = m_session->drainOutputLocked();
                    if (rv >= 0 && !drain_hr.failed()) {
                        bool internal_goaway;
                        {
                            std::lock_guard<exlib::spinlock> state_lock(m_session->m_state.lock);
                            internal_goaway = m_session->m_state.internal_goaway_sent;
                        }
                        protocol_terminated = internal_goaway
                            && !m_session->m_nghttp2.want_read_locked();
                        if (protocol_terminated) {
                            m_session->markPendingFail(result_t::make(CALL_E_CLOSED)
                                .with_type_name(errtype::kError)
                                .with_code("ERR_HTTP2_ERROR")
                                .with_message("Http2Session: HTTP/2 protocol error"));
                        }
                    }
                }
            }

            // Deliver ping ACK completions collected by recv callbacks after
            // releasing the io lock; teardown paths also drain the list.
            m_session->drainCompletedPings();

            if (destroyed_inside) {
                m_buf = obj_ptr<Buffer_base>();
                cleanupAndDone();
                return next(result_t::return_null());
            }

            if (protocol_terminated) {
                m_buf = obj_ptr<Buffer_base>();
                m_session->scheduleReconcile();
                return m_session->waitDestroyed(next(loop_done));
            }

            if (rv < 0) {
                m_buf = obj_ptr<Buffer_base>();
                m_session->destroySession(result_t::make(CALL_E_CLOSED)
                    .with_type_name(errtype::kError)
                    .with_code("ERR_HTTP2_PROTOCOL_ERROR")
                    .with_message(exlib::string("Http2Session: recv failed: ") + nghttp2_strerror((int)rv)));
                cleanupAndDone();
                return next(result_t::return_null());
            }

            if (drain_hr.failed()) {
                m_buf = obj_ptr<Buffer_base>();
                m_session->destroySession(drain_hr);
                cleanupAndDone();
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

            result_t fail_err;
            if (m_session->getPendingFail(fail_err)) {
                m_session->scheduleReconcile();
                return m_session->waitDestroyed(next(loop_done));
            }

            // SETTINGS/GOAWAY/state transitions observed during recv are
            // evaluated causally outside the io lock.
            m_session->reconcileSessionState();
            if (m_session->isDestroyed()) {
                cleanupAndDone();
                return next(result_t::return_null());
            }

            if (!m_pending_input.empty())
                return next(process);

            return next(read);
        }

        ON_STATE(asyncReadLoop, loop_done)
        {
            cleanupAndDone();
            return next(result_t::return_null());
        }

        virtual result_t error(result_t v)
        {
            if (!m_session->isDestroyed()) {
                result_t pending_err;
                if (m_session->getPendingFail(pending_err))
                    m_session->destroySession(pending_err);
                else if (m_session->isClosing())
                    m_session->destroySession(result_t());
                else
                    m_session->destroySession(v);
            }
            cleanupAndDone();
            return next(result_t::return_null());
        }

    private:
        obj_ptr<Http2Session> m_session;
        obj_ptr<Buffer_base> m_buf;
        exlib::string m_pending_input;
    };

    (new asyncReadLoop(this))->apost(result_t());
}

// -- property getters --

template <class T>
static result_t build_settings_object(NgHttp2Handler& handler, bool remote, obj_ptr<T>& retVal)
{
    retVal = new T();

    NgHttp2Handler::Transaction tx(handler);
    retVal->headerTableSize = handler.get_setting_locked(remote, NGHTTP2_SETTINGS_HEADER_TABLE_SIZE);
    retVal->enablePush = handler.get_setting_locked(remote, NGHTTP2_SETTINGS_ENABLE_PUSH) != 0;
    retVal->maxConcurrentStreams = handler.get_setting_locked(remote, NGHTTP2_SETTINGS_MAX_CONCURRENT_STREAMS);
    retVal->initialWindowSize = handler.get_setting_locked(remote, NGHTTP2_SETTINGS_INITIAL_WINDOW_SIZE);
    retVal->maxFrameSize = handler.get_setting_locked(remote, NGHTTP2_SETTINGS_MAX_FRAME_SIZE);
    retVal->maxHeaderListSize = handler.get_setting_locked(remote, NGHTTP2_SETTINGS_MAX_HEADER_LIST_SIZE);
    retVal->enableConnectProtocol = handler.get_setting_locked(remote, NGHTTP2_SETTINGS_ENABLE_CONNECT_PROTOCOL) != 0;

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
    retVal = isDestroyed();
    return result_t();
}

result_t Http2Session::get_closed(bool& retVal)
{
    retVal = isClosed();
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

bool Http2Session::hasActiveStreams()
{
    std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
    return !m_state.streams.empty();
}

result_t Http2Session::get_socket(obj_ptr<Stream_base>& retVal)
{
    retVal = m_conn;
    return result_t();
}

bool Http2Session::acceptsNewRequests()
{
    std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
    return m_state.life.load(std::memory_order_acquire) == Http2SessionState::Lifecycle::Ready
        && !m_state.goaway_sent;
}

// -- methods --

result_t Http2Session::request(HeaderMap& headers,
    Http2RequestOptions* options, obj_ptr<Http2Stream_base>& retVal)
{
    if (m_is_server)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: request() is only available on client sessions.");

    if (!acceptsNewRequests())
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
        // does not add the session default authority alongside it.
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
        true, stream);
    if (stream)
        retVal = stream;
    return hr;
}

result_t Http2Session::submitPreparedRequest(std::unique_ptr<Http2HeaderArena> arena,
    bool endStream, exlib::string* body, bool wrap_stream,
    obj_ptr<Http2Stream>& retVal)
{
    nghttp2_data_provider data_prd;
    data_prd.source.ptr = nullptr;
    data_prd.read_callback = data_source_read_callback;

    bool has_body = body != nullptr;
    obj_ptr<Http2Stream> stream = new Http2Stream(this, 0);
    if (has_body) {
        stream->m_send_lock.lock();
        if (body && !body->empty())
            stream->m_send_data = std::move(*body);
        stream->m_send_lock.unlock();
    }

    result_t drain_hr;

    // All nghttp2 mutation + output collection + enqueue happens under the
    // session transaction lock, preserving HPACK/frame order across threads.
    {
        NgHttp2Handler::Transaction tx(m_nghttp2);
        if (!acceptsNewRequests())
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is closed.");

        int32_t stream_id;
        if (has_body || !endStream)
            stream_id = m_nghttp2.submit_request_locked(arena->nva.data(), arena->nva.size(), &data_prd);
        else
            stream_id = m_nghttp2.submit_request_locked(arena->nva.data(), arena->nva.size(), nullptr);

        if (stream_id < 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: submit request failed: ") + nghttp2_strerror(stream_id));

        registerHeaderArena(std::move(arena));

        stream->m_stream_id = stream_id;
        addStream(stream_id, stream);

        // Record headers_sent and settle the write side in one place. A
        // request with an inline body always ends its write side too.
        // The wrapper is created after the transaction lock is released; pass
        // the intended handle state so finish/queue ordering stays unchanged.
        stream->onRequestSubmitted(endStream || has_body,
            wrap_stream || stream->hasJSHandle());

        if (has_body)
            m_nghttp2.resume_data_locked(stream_id);

        drain_hr = drainOutputLocked();
        retVal = stream;
    }

    // V8 wrapper creation happens outside the transaction lock (wrap can
    // allocate/GC).
    if (wrap_stream && retVal)
        retVal->wrap();

    return drain_hr;
}

result_t Http2Session::request(const std::vector<std::pair<exlib::string, exlib::string>>& headers,
    bool endStream, obj_ptr<Http2Stream>& retVal)
{
    if (m_is_server)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: request() is only available on client sessions.");

    if (!acceptsNewRequests())
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is closed.");

    std::unique_ptr<Http2HeaderArena> arena;
    result_t vhr = build_request_arena(headers, arena);
    if (vhr.failed())
        return vhr;

    return submitPreparedRequest(std::move(arena), endStream, nullptr,
        false, retVal);
}

result_t Http2Session::requestWithBody(const std::vector<std::pair<exlib::string, exlib::string>>& headers,
    exlib::string body, obj_ptr<Http2Stream>& retVal)
{
    if (m_is_server)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: request() is only available on client sessions.");

    if (!acceptsNewRequests())
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is closed.");

    std::unique_ptr<Http2HeaderArena> arena;
    result_t vhr = build_request_arena(headers, arena);
    if (vhr.failed())
        return vhr;

    return submitPreparedRequest(std::move(arena), true, &body,
        false, retVal);
}

result_t Http2Session::goaway(int32_t code, int32_t lastStreamId)
{
    return goaway(code, lastStreamId, nullptr);
}

result_t Http2Session::goaway(int32_t code, int32_t lastStreamId, Buffer_base* opaqueData)
{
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

    NgHttp2Handler::Transaction tx(m_nghttp2);
    if (isDestroyed() || !m_nghttp2.valid_locked())
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is destroyed.");

    int32_t last_proc = m_nghttp2.get_last_proc_stream_id_locked();
    // GOAWAY last-stream-id must use the peer's stream-id parity; nghttp2
    // rejects a my-stream id with NGHTTP2_ERR_INVALID_ARGUMENT. Clamp wrong
    // side / out-of-range values to the last processed stream.
    bool wrong_side = lastStreamId > 0
        && (((lastStreamId & 1) == 0) == m_is_server);
    if (lastStreamId <= 0 || lastStreamId > last_proc || wrong_side)
        lastStreamId = last_proc;

    int rv = m_nghttp2.submit_goaway_locked(lastStreamId, (uint32_t)code, opaque, opaque_len);
    if (rv != 0)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message(exlib::string("Http2Session: submit goaway failed: ") + nghttp2_strerror(rv));

    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        m_state.expected_goaway++;
        m_state.goaway_sent = true;
    }
    return drainOutputLocked();
}

result_t Http2Session::ping(int32_t& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    uint8_t payload[8];
    uint64_t seq = 0;
    uint64_t stamp = (uint64_t)std::chrono::duration_cast<std::chrono::nanoseconds>(
        std::chrono::steady_clock::now().time_since_epoch()).count();
    {
        std::lock_guard<exlib::spinlock> plock(m_ping_lock);
        if (m_ping_waiters.size() + (size_t)m_ping_reserved >= 10)
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_TOO_MANY_PINGS").with_message("Http2Session: too many outstanding pings.");
        m_ping_reserved++;
        seq = ++m_ping_seq;
    }

    auto release_reservation = [this]() {
        std::lock_guard<exlib::spinlock> plock(m_ping_lock);
        if (m_ping_reserved > 0)
            m_ping_reserved--;
    };

    memcpy(payload, &seq, sizeof(seq));
    memcpy(payload + sizeof(seq), &stamp, sizeof(payload) - sizeof(seq));

    obj_ptr<PingTimer> timer(new PingTimer(this, payload));
    PingEntry entry;
    memcpy(entry.payload, payload, 8);
    entry.ac = std::move(ac);
    entry.retVal = &retVal;
    entry.sent = std::chrono::steady_clock::now();
    entry.timer = timer;

    {
        NgHttp2Handler::Transaction tx(m_nghttp2);
        if (isDestroyed() || isClosed() || !m_nghttp2.valid_locked()) {
            release_reservation();
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is closed.");
        }

        int rv = m_nghttp2.submit_ping_locked(payload);
        if (rv != 0) {
            release_reservation();
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: submit ping failed: ") + nghttp2_strerror(rv));
        }

        result_t hr = drainOutputLocked();
        if (hr.failed()) {
            release_reservation();
            return hr;
        }

        {
            std::lock_guard<exlib::spinlock> plock(m_ping_lock);
            m_ping_waiters.push_back(std::move(entry));
            if (m_ping_reserved > 0)
                m_ping_reserved--;
        }
        // Publish the initial return value before releasing the transaction
        // so an ACK completion can only overwrite it after initialization.
        retVal = 0;
    }

    // Arm outside the transaction lock; ACK/teardown may cancel before arming,
    // which Http2Timer supports by publishing the cancellation before the arm.
    timer->armTimer(10000);
    return result_t::pending();
}

result_t Http2Session::settings(Http2Settings* settings)
{
    // Node throws ERR_HTTP2_INVALID_SESSION when settings() is called after
    // the session has been destroyed.
    if (isDestroyed() || !m_nghttp2)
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

    // Node native binding caps unacknowledged SETTINGS frames; exceeding the
    // limit destroys the session with ERR_HTTP2_MAX_PENDING_SETTINGS_ACK.
    constexpr int kMaxPendingSettingsAck = 10;
    bool too_many_ack = false;
    result_t result;
    {
        NgHttp2Handler::Transaction tx(m_nghttp2);
        if (isDestroyed() || !m_nghttp2.valid_locked()) {
            result = result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session is destroyed.");
        } else {
            {
                std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
                too_many_ack = m_state.pending_settings_ack >= kMaxPendingSettingsAck;
            }
            if (!too_many_ack) {
                int rv = m_nghttp2.submit_settings_locked(iv.data(), iv.size());
                if (rv != 0) {
                    result = result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Session: submit settings failed: ") + nghttp2_strerror(rv));
                } else {
                    {
                        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
                        m_state.pending_settings_ack++;
                    }
                    result = drainOutputLocked();
                }
            }
        }
    }
    if (too_many_ack) {
        result_t err = result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kError)
            .with_code("ERR_HTTP2_MAX_PENDING_SETTINGS_ACK")
            .with_message("Http2Session: maximum pending SETTINGS acknowledgements exceeded.");
        destroySession(err);
        return result_t();
    }
    return result;
}

result_t Http2Session::close(AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    if (isDestroyed())
        return result_t();

    bool goaway_needed = false;
    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        auto life = m_state.life.load(std::memory_order_acquire);
        if (life == Http2SessionState::Lifecycle::Closed
            || life == Http2SessionState::Lifecycle::Failed)
            return result_t();
        if (life == Http2SessionState::Lifecycle::Ready)
            m_state.life.store(Http2SessionState::Lifecycle::Closing, std::memory_order_release);
        goaway_needed = !m_state.goaway_sent;
    }

    if (goaway_needed) {
        result_t drain_hr;
        {
            if (!isDestroyed()) {
                NgHttp2Handler::Transaction tx(m_nghttp2);
                if (!isDestroyed() && m_nghttp2.valid_locked()) {
                    bool still_needed = false;
                    {
                        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
                        still_needed = !m_state.goaway_sent;
                    }
                    if (still_needed) {
                        int32_t last = m_nghttp2.get_last_proc_stream_id_locked();
                        if (m_nghttp2.submit_goaway_locked(last, NGHTTP2_NO_ERROR) == 0) {
                            std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
                            m_state.expected_goaway++;
                            m_state.goaway_sent = true;
                        }
                    }
                    drain_hr = drainOutputLocked();
                }
            }
        }
        if (drain_hr.failed()) {
            destroySession(result_t());
            return result_t();
        }
    }

    // Event-driven graceful close: reconcile destroys after active streams reach
    // zero and pending output drains; the deadline is only a safety/API bound.
    scheduleTimer(Http2SessionState::TimerKind::CloseDeadline, kSessionCloseDeadlineMs);
    scheduleReconcile();
    return waitDestroyed(std::move(ac));
}

result_t Http2Session::destroy()
{
    if (!isDestroyed()) {
        destroySession(result_t());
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

    {
        std::lock_guard<exlib::spinlock> state_lock(m_state.lock);
        if (m_state.transport_close_started)
            return;
        m_state.transport_close_started = true;
    }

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
