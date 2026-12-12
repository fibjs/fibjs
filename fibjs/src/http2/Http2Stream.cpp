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
#include "Buffer.h"
#include "Fiber.h"
#include <nghttp2/nghttp2.h>

namespace fibjs {

// Convert the typed header map to nghttp2's name/value vector. The caller
// owns the two string buffers until submit_headers()/submit_request() returns;
// nghttp2_nv only holds pointers into them.
static void append_header_map(HeaderMap& headers, std::vector<nghttp2_nv>& nva,
    std::vector<exlib::string>& name_bufs, std::vector<exlib::string>& value_bufs)
{
    auto append = [&](const exlib::string& name, const exlib::string& value) {
        name_bufs.push_back(name);
        value_bufs.push_back(value);

        nghttp2_nv nv = {
            (uint8_t*)name_bufs.back().c_str(), (uint8_t*)value_bufs.back().c_str(),
            name_bufs.back().length(), value_bufs.back().length(),
            NGHTTP2_NV_FLAG_NO_COPY_NAME | NGHTTP2_NV_FLAG_NO_COPY_VALUE
        };
        nva.push_back(nv);
    };

    for_each_header_value(headers, append);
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
        exlib::string value;
        item.m_val.toString(value);
        map.set(item.m_pos->first, HeaderMapValue(value));
    }

    retVal = std::move(map);
    return result_t();
}

result_t Http2Stream::respond(HeaderMap& headers)
{
    if (m_closed || m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");

    if (!m_session || !m_session->m_nghttp2)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

    std::vector<nghttp2_nv> nva;
    std::vector<exlib::string> name_bufs;
    std::vector<exlib::string> value_bufs;
    name_bufs.reserve(headers.size() + 1);
    value_bufs.reserve(headers.size() + 1);

    // Ensure :status is included. The typed map is searched directly; the
    // converted nghttp2 vector is then built in insertion order.
    if (!headers.has(":status")) {
        name_bufs.push_back(":status");
        value_bufs.push_back("200");
        nghttp2_nv nv = {
            (uint8_t*)name_bufs.back().c_str(), (uint8_t*)value_bufs.back().c_str(),
            name_bufs.back().length(), value_bufs.back().length(),
            NGHTTP2_NV_FLAG_NO_COPY_NAME | NGHTTP2_NV_FLAG_NO_COPY_VALUE
        };
        nva.push_back(nv);
    }

    append_header_map(headers, nva, name_bufs, value_bufs);

    nghttp2_data_provider data_prd;
    data_prd.source.ptr = this;
    data_prd.read_callback = Http2Session::data_source_read_callback;

    int rv = m_session->m_nghttp2.submit_response(m_stream_id, nva.data(), nva.size(), &data_prd);
    if (rv != 0)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message(exlib::string("Http2Stream: submit response failed: ") + nghttp2_strerror(rv));

    m_session->asyncFlushOutput();
    return result_t();
}

result_t Http2Stream::additionalHeaders(HeaderMap& headers)
{
    if (m_closed || m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");

    std::vector<nghttp2_nv> nva;
    std::vector<exlib::string> name_bufs;
    std::vector<exlib::string> value_bufs;
    name_bufs.reserve(headers.size());
    value_bufs.reserve(headers.size());

    append_header_map(headers, nva, name_bufs, value_bufs);

    int rv = m_session->m_nghttp2.submit_headers(m_stream_id, nva.data(), nva.size());
    if (rv < 0)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message(exlib::string("Http2Stream: submit headers failed: ") + nghttp2_strerror(rv));

    m_session->asyncFlushOutput();
    return result_t();
}

result_t Http2Stream::sendTrailers(HeaderMap& headers)
{
    if (m_closed || m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");

    std::vector<nghttp2_nv> nva;
    std::vector<exlib::string> name_bufs;
    std::vector<exlib::string> value_bufs;
    name_bufs.reserve(headers.size());
    value_bufs.reserve(headers.size());

    append_header_map(headers, nva, name_bufs, value_bufs);

    int rv = m_session->m_nghttp2.submit_trailer(m_stream_id, nva.data(), nva.size());
    if (rv != 0)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message(exlib::string("Http2Stream: submit trailers failed: ") + nghttp2_strerror(rv));

    m_session->asyncFlushOutput();
    return result_t();
}

result_t Http2Stream::rstStream(int32_t code)
{
    if (m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is destroyed.");

    if (!m_session || !m_session->m_nghttp2)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

    int rv = m_session->m_nghttp2.submit_rst_stream(m_stream_id, code);
    if (rv != 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP2_ERROR").with_message(exlib::string("Http2Stream: submit rst_stream failed: ") + nghttp2_strerror(rv));

    m_session->asyncFlushOutput();
    return result_t();
}

result_t Http2Stream::get_fd(int32_t& retVal)
{
    return result_t::invalid_call();
}

result_t Http2Stream::readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    class AsyncRead : public AsyncState {
    public:
        AsyncRead(Http2Stream* stream, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_stream(stream)
            , m_retVal(retVal)
        {
            init(try_lock);
        }

        ~AsyncRead()
        {
            if (m_locked)
                m_stream->m_read_lock.unlock(this);
        }

    public:
        ON_STATE(AsyncRead, try_lock)
        {
            m_locked = true;
            return m_stream->m_read_lock.lock(next(read)) ? result_t() : result_t::pending();
        }

        ON_STATE(AsyncRead, read)
        {
            m_stream->m_recv_lock.lock();

            if (!m_stream->m_recv_queue.empty()) {
                m_retVal = m_stream->m_recv_queue.front();
                m_stream->m_recv_queue.pop_front();
                m_stream->m_recv_lock.unlock();
                m_stream->m_read_lock.unlock(this);
                m_locked = false;
                return next();
            }

            if (m_stream->m_recv_end) {
                m_stream->m_recv_lock.unlock();
                m_stream->m_read_lock.unlock(this);
                m_locked = false;
                return next(result_t::return_null());
            }

            if (m_stream->m_closed || m_stream->m_destroyed) {
                m_stream->m_recv_lock.unlock();
                m_stream->m_read_lock.unlock(this);
                m_locked = false;
                if (m_stream->m_error_code != 0)
                    return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream reset");
                return next(result_t::return_null());
            }

            // No data available — register as waiter（锁内登记票，由
            // onData / onEnd / onClose 持票回投）
            m_stream->m_recv_ac = next(data_ready);
            m_stream->m_recv_retVal = &m_retVal;
            m_stream->m_recv_lock.unlock();
            return result_t::pending();
        }

        ON_STATE(AsyncRead, data_ready)
        {
            // Awoken by onData (n=0), onEnd/onClose (n=CALL_RETURN_NULL or error)
            m_stream->m_read_lock.unlock(this);
            m_locked = false;
            if (n.is_return_null())
                return next(result_t::return_null());
            if (n.failed())
                return n;
            return next();
        }

    public:
        obj_ptr<Http2Stream> m_stream;
        obj_ptr<Buffer_base>& m_retVal;
        bool m_locked = false;
    };

    if (ac.isSync())
        return result_t::nosync();

    return (new AsyncRead(this, retVal, std::move(ac)))->post(result_t());
}

result_t Http2Stream::writeBuffer(Buffer_base* data, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    if (m_closed || m_destroyed)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream is closed.");

    if (!m_session || !m_session->m_nghttp2)
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Stream: session is destroyed.");

    // Append data to send buffer
    Buffer* buf = Buffer::Cast(data);
    m_send_lock.lock();
    m_send_data.append((const char*)buf->data(), buf->length());
    m_send_lock.unlock();

    // Signal nghttp2 that data is available via resume
    m_session->m_nghttp2.resume_data(m_stream_id);
    m_session->asyncFlushOutput();
    return result_t();
}

result_t Http2Stream::flush(AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();
    return result_t();
}

result_t Http2Stream::close(AsyncHandle ac)
{
    releaseKeepAlive();

    if (ac.isSync())
        return result_t::nosync();

    if (!m_closed) {
        m_recv_lock.lock();
        m_closed = true;
        m_recv_end = true;
        AsyncHandle rac = std::move(m_recv_ac);
        m_recv_retVal = nullptr;
        m_recv_lock.unlock();
        if (rac)
            rac.apost(result_t::return_null());

        // Signal send-side end so data_source_read_callback returns EOF
        m_send_lock.lock();
        m_send_end = true;
        m_send_lock.unlock();

        // Resume nghttp2 data sending and flush pending data
        if (m_session && m_session->m_nghttp2) {
            m_session->m_nghttp2.resume_data(m_stream_id);
            result_t hr = m_session->sendPendingData();
            return hr;
        }
    }

    return result_t();
}

void Http2Stream::onData(const uint8_t* data, size_t len)
{
    obj_ptr<Buffer_base> buf = new Buffer(data, len);
    m_recv_lock.lock();
    if (m_recv_ac) {
        // A reader is waiting — deliver directly
        *m_recv_retVal = buf;
        AsyncHandle ac = std::move(m_recv_ac);
        m_recv_retVal = nullptr;
        m_recv_lock.unlock();
        ac.apost(result_t());
        return;
    }
    m_recv_queue.push_back(buf);
    m_recv_lock.unlock();
}

void Http2Stream::onHeaders(obj_ptr<NObject> headers)
{
    m_headers_lock.lock();
    m_headers = headers;
    AsyncHandle ac = std::move(m_headers_ac);
    m_headers_lock.unlock();

    if (ac)
        ac.apost(result_t());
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

    if (m_closed || m_destroyed || (m_session && (m_session->m_closed || m_session->m_destroyed))) {
        m_headers_lock.unlock();
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream closed before headers received");
    }

    m_headers_ac = std::move(ac);
    m_headers_lock.unlock();
    return result_t::pending();
}

void Http2Stream::onClose(uint32_t error_code)
{
    m_recv_lock.lock();
    m_closed = true;
    m_error_code = error_code;
    AsyncHandle rac = std::move(m_recv_ac);
    m_recv_retVal = nullptr;
    m_recv_lock.unlock();
    if (rac) {
        if (error_code != 0)
            rac.apost(result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream reset"));
        else
            rac.apost(result_t::return_null());
    }

    m_headers_lock.lock();
    m_closed = true;
    AsyncHandle hac = std::move(m_headers_ac);
    m_headers_lock.unlock();
    if (hac)
        hac.apost(result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_STREAM").with_message("Http2Stream: stream closed before headers received"));

    if (m_session)
        m_session->removeStream(m_stream_id);
}

void Http2Stream::onTrailers(obj_ptr<NObject> headers)
{
    Variant v = headers;
    _emit("trailers", &v, 1);
}

void Http2Stream::onEnd()
{
    m_recv_lock.lock();
    m_recv_end = true;
    AsyncHandle rac = std::move(m_recv_ac);
    m_recv_retVal = nullptr;
    m_recv_lock.unlock();
    if (rac)
        rac.apost(result_t::return_null());
}

} /* namespace fibjs */
