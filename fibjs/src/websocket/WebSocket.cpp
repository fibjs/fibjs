/*
 * WebSocket.cpp
 *
 *  Created on: Feb 16, 2016
 *      Author: lion
 */

#include "object.h"
#include "WebSocket.h"
#include "WebSocketProtocol.h"
#include "WebSocketMessage.h"
#include "EventInfo.h"
#include "EventClasses.h"
#include "HttpMessage.h"
#include "ifs/io.h"
#include "ifs/http.h"
#include "ifs/zlib.h"
#include "crypto_util.h"
#include "openssl/sha.h"
#include "encoding.h"
#include "MemoryStream.h"
#include "HttpClient.h"
#include "Headers.h"
#include <vector>
#include <stdlib.h>

namespace fibjs {

using namespace wsproto;

namespace {

result_t load_protocol_options(WebSocketOptions* opts, exlib::string& protocolHeader)
{
    std::vector<exlib::string> protocols;
    std::vector<exlib::string> normalizedProtocols;

    if (opts != nullptr && opts->protocols)
        protocols = *opts->protocols;
    else if (opts != nullptr && opts->protocol && !opts->protocol->empty())
        protocols.push_back(*opts->protocol);

    result_t hr = normalize_protocols(protocols, normalizedProtocols);
    if (hr.failed())
        return hr;

    protocolHeader = join_protocols(normalizedProtocols);
    return result_t();
}

} // namespace

#define WS_DEFALTE_BUF_SIZE (32 * 1024)

static result_t websocket_closed_error()
{
    return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("websocket: WebSocket is in CLOSED state.");
}

static result_t websocket_buffer_full_error()
{
    return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_BUFFER_FULL").with_message("websocket: send buffer limit exceeded.");
}

result_t http_request2(HttpClient_base* httpClient, exlib::string method, exlib::string url,
    SeekableStream_base* body, Headers_base* headers,
    obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);

static result_t build_ws_frame(WebSocket* ws, int32_t type,
    const uint8_t* data, size_t len, obj_ptr<Buffer_base>& frame)
{
    int32_t headerLen = len < 126 ? 2 : (len < 65536 ? 4 : 10);
    if (ws->m_masked)
        headerLen += 4;

    if (len > (size_t)(0x7fffffff - headerLen))
        return result_t::out_of_range();

    uint8_t maskBytes[4] = { 0, 0, 0, 0 };
    if (ws->m_masked) {
        result_t hr = randomBytes(maskBytes, (int32_t)sizeof(maskBytes));
        if (hr.failed())
            return hr;
    }

    obj_ptr<Buffer> buf = new Buffer(nullptr, headerLen + len);
    uint8_t* p = buf->data();
    int32_t pos = wsproto::write_frame_header(p, type, ws->m_masked, false, (uint64_t)len, maskBytes);

    if (len) {
        memcpy(p + pos, data, len);
        if (ws->m_masked) {
            uint32_t mask;
            memcpy(&mask, maskBytes, sizeof(mask));
            wsproto::xor_mask(p + pos, len, mask, 0);
        }
    }

    frame = buf;
    return result_t();
}

static result_t ws_payload_error()
{
    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PAYLOAD").with_message("WebSocketMessage: payload processing failed.");
}

// Accumulates finalized frame pieces in order without copying them again.
// The sender drains all segments that queued up while m_lockSend was held,
// packing small frames into at most STREAM_BUFF_SIZE writes and writing large
// segments directly as views.
class WsBatchStream : public MemoryStream {
public:
    virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac) override
    {
        if (data) {
            Buffer* buf = Buffer::Cast(data);
            if (buf && buf->length()) {
                obj_ptr<Buffer_base> seg = data;
                m_segments.push_back(std::move(seg));
            }
        }
        return result_t();
    }

    virtual result_t writeBuffer(exlib::string data, AsyncHandle ac) override
    {
        if (!data.empty()) {
            obj_ptr<Buffer_base> buf = new Buffer(data.c_str(), data.length());
            return writeBuffer(buf.get(), std::move(ac));
        }
        return result_t();
    }

    size_t segmentCount() const { return m_segments.size(); }
    Buffer_base* segment(size_t i) const { return m_segments[i].get(); }
    bool empty() const { return m_segments.empty(); }

private:
    std::vector<obj_ptr<Buffer_base>> m_segments;
};


class asyncSend : public AsyncState {
public:
    asyncSend(WebSocket* pThis, exlib::string data, int32_t type = WebSocket_base::C_TEXT)
        : AsyncState(NULL)
        , m_this(pThis)
        , m_type(type)
    {
        if (!m_this->m_compress) {
            obj_ptr<Buffer_base> frame;
            if (build_ws_frame(m_this, type, (const uint8_t*)data.c_str(), data.length(), frame).ok()) {
                m_fastFrame = frame;
                init(fast_start);
                return;
            }
        } else {
            m_source = new Buffer(data.c_str(), data.length());
            init(compressed_start);
            return;
        }

        obj_ptr<Buffer_base> _data = new Buffer(data.c_str(), data.length());
        m_msg = new WebSocketMessage(type, m_this->m_masked, m_this->m_compress, 0);
        bool len;
        m_msg->cc_write(_data, len);

        init(start);
    }

    asyncSend(WebSocket* pThis, Buffer_base* data, int32_t type = WebSocket_base::C_BINARY)
        : AsyncState(NULL)
        , m_this(pThis)
        , m_type(type)
    {
        if (data) {
            Buffer* buf = Buffer::Cast(data);
            if (m_this->m_compress) {
                m_source = new Buffer(buf->data(), buf->length());
                init(compressed_start);
                return;
            }

            obj_ptr<Buffer_base> frame;
            if (build_ws_frame(m_this, type, buf->data(), buf->length(), frame).ok()) {
                m_fastFrame = frame;
                init(fast_start);
                return;
            }
        }

        m_msg = new WebSocketMessage(type, m_this->m_masked, m_this->m_compress, 0);
        bool len;
        m_msg->cc_write(data, len);

        init(start);
    }

    asyncSend(WebSocket* pThis, int32_t code, exlib::string reason, bool errorClose = false)
        : AsyncState(NULL)
        , m_this(pThis)
        , m_type(WebSocket_base::C_CLOSE)
        , m_errorClose(errorClose)
        , m_closeCode(code)
        , m_closeReason(reason)
    {
        exlib::string buf;

        buf.append(1, (code >> 8) & 255);
        buf.append(1, code & 255);
        buf.append(reason);

        obj_ptr<Buffer_base> data = new Buffer(buf.c_str(), buf.length());

        m_msg = new WebSocketMessage(WebSocket_base::C_CLOSE, m_this->m_masked, m_this->m_compress, 0);
        bool len;
        m_msg->cc_write(data, len);

        init(start);
    }

    asyncSend(WebSocket* pThis, SeekableStream_base* body, int32_t type)
        : AsyncState(NULL)
        , m_this(pThis)
        , m_type(type)
    {
        m_msg = new WebSocketMessage(type, m_this->m_masked, m_this->m_compress, 0);
        if (body)
            m_msg->set_body(body);

        init(start);
    }

    ~asyncSend()
    {
        detachDeflate();
        m_this->releaseSend(m_reserved);
        if (m_lockBufferOwned) {
            m_this->m_lockBuffer.unlock(this);
            m_lockBufferOwned = false;
        }
        if (m_lockEncodeOwned) {
            m_this->m_lockEncode.unlock(this);
            m_lockEncodeOwned = false;
        }
        if (m_lockSendOwned) {
            m_this->m_lockSend.unlock(this);
            m_lockSendOwned = false;
        }
        m_this->free_mem();
    }

    void set_reserved(int64_t bytes) { m_reserved = bytes; }
    void post_reserved(result_t hr)
    {
        post(hr);
    }

    ON_STATE(asyncSend, compressed_start)
    {
        return lock(m_this->m_lockEncode, next(compressed_encode));
    }

    ON_STATE(asyncSend, compressed_encode)
    {
        m_lockEncodeOwned = true;

        obj_ptr<ZlibStream> deflate = m_this->m_deflate.load();
        if (!deflate) {
            deflate = new defraw(NULL);
            m_this->m_deflate = deflate;
        }
        m_deflate = deflate;
        m_out = new MemoryStream();
        m_deflate->attach(m_out.get());
        m_deflateAttached = true;

        Buffer* src = m_source ? Buffer::Cast(m_source) : nullptr;
        m_sourceEmpty = !src || src->length() == 0;
        if (m_sourceEmpty)
            return next(compressed_flush);
        return m_deflate->writeBuffer(src, next(compressed_flush));
    }

    ON_STATE(asyncSend, compressed_flush)
    {
        m_source = nullptr;
        return m_deflate->flush(next(compressed_frame));
    }

    ON_STATE(asyncSend, compressed_frame)
    {
        detachDeflate();

        if (!m_out)
            return ws_payload_error();

        int64_t total = m_out->buffered_size();
        int64_t payloadLen;
        bool emptyPayload = false;

        if (m_sourceEmpty && total <= 5) {
            // A sync-flushed deflate context emits either 5 bytes (tail plus
            // an empty stored block), 4 bytes (tail only), or nothing for an
            // empty message. Normalize all of them to the single 0x00 octet
            // required by permessage-deflate.
            payloadLen = 1;
            emptyPayload = true;
        } else {
            if (total < 4)
                return ws_payload_error();
            payloadLen = total - 4;
            if (payloadLen == 0) {
                payloadLen = 1;
                emptyPayload = true;
            }
        }

        int32_t headerLen = payloadLen < 126 ? 2 : (payloadLen < 65536 ? 4 : 10);
        if (m_this->m_masked)
            headerLen += 4;
        if (payloadLen > (int64_t)(0x7fffffff - headerLen))
            return result_t::out_of_range();

        uint8_t maskBytes[4] = { 0, 0, 0, 0 };
        if (m_this->m_masked) {
            result_t hr = randomBytes(maskBytes, (int32_t)sizeof(maskBytes));
            if (hr.failed())
                return hr;
        }

        obj_ptr<Buffer> frame = new Buffer(nullptr, (size_t)headerLen + (size_t)payloadLen);
        uint8_t* p = frame->data();
        int32_t pos = wsproto::write_frame_header(p, m_type, m_this->m_masked, true,
            (uint64_t)payloadLen, maskBytes);

        if (emptyPayload)
            p[pos] = 0;
        else {
            m_out->rewind();
            if (m_out->readInto((char*)p + pos, payloadLen) != payloadLen)
                return ws_payload_error();
        }

        if (m_this->m_masked) {
            uint32_t mask;
            memcpy(&mask, maskBytes, sizeof(mask));
            wsproto::xor_mask(p + pos, (size_t)payloadLen, mask, 0);
        }

        m_fastFrame = frame;
        m_out = nullptr;
        return next(fast_encoded);
    }

    ON_STATE(asyncSend, fast_start)
    {
        return lock(m_this->m_lockEncode, next(fast_encoded));
    }

    ON_STATE(asyncSend, fast_encoded)
    {
        m_lockEncodeOwned = true;
        return next(append_lock_buffer);
    }

    ON_STATE(asyncSend, append_lock_buffer)
    {
        return lock(m_this->m_lockBuffer, next(append_frame));
    }

    ON_STATE(asyncSend, append_frame)
    {
        m_lockBufferOwned = true;
        obj_ptr<SeekableStream_base> buffer = m_this->m_buffer.load();

        // If no batch is pending and the transport is idle, write this frame
        // directly. When another write is in flight (or a batch is already
        // queued) the frame joins the shared batch so consecutive frames are
        // coalesced into the same writes, as in the original asyncSend queue.
        if (!buffer && m_this->m_lockSend.trylock(this)) {
            m_lockSendOwned = true;
            m_this->m_lockBuffer.unlock(this);
            m_lockBufferOwned = false;
            m_this->m_lockEncode.unlock(this);
            m_lockEncodeOwned = false;

            m_outStream = m_this->m_stream.load();
            if (!m_outStream)
                return next(result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_STREAM_CLOSED").with_message("WebSocket: stream is closed."));
            return m_outStream->writeBuffer(m_fastFrame, next(ok));
        }

        if (!buffer) {
            buffer = new WsBatchStream();
            m_this->m_buffer = buffer;
        }
        result_t hr = buffer->writeBuffer(m_fastFrame.get(), nullptr);
        if (hr.failed())
            return hr;
        m_fastFrame = nullptr;
        return next(encode_ok);
    }

    ON_STATE(asyncSend, start)
    {
        return lock(m_this->m_lockEncode, next(lock_buffer_for_encode));
    }

    ON_STATE(asyncSend, lock_buffer_for_encode)
    {
        m_lockEncodeOwned = true;
        return lock(m_this->m_lockBuffer, next(encode));
    }

    ON_STATE(asyncSend, encode)
    {
        m_lockBufferOwned = true;
        obj_ptr<SeekableStream_base> buffer = m_this->m_buffer.load();
        if (!buffer) {
            buffer = new WsBatchStream();
            m_this->m_buffer = buffer;
        }

        if (m_this->m_compress && !m_this->m_deflate.load()) {
            obj_ptr<ZlibStream> deflate = new defraw(NULL);
            m_this->m_deflate = deflate;
        }

        return m_msg->sendTo(buffer.get(), m_this, next(encode_ok));
    }

    ON_STATE(asyncSend, encode_ok)
    {
        m_this->m_lockBuffer.unlock(this);
        m_lockBufferOwned = false;
        m_this->m_lockEncode.unlock(this);
        m_lockEncodeOwned = false;

        return lock(m_this->m_lockSend, next(lock_buffer_for_send));
    }

    ON_STATE(asyncSend, lock_buffer_for_send)
    {
        m_lockSendOwned = true;
        return lock(m_this->m_lockBuffer, next(send));
    }

    ON_STATE(asyncSend, send)
    {
        m_lockBufferOwned = true;
        obj_ptr<SeekableStream_base> buffer = m_this->m_buffer.load();
        m_this->m_buffer = nullptr;
        m_this->m_lockBuffer.unlock(this);
        m_lockBufferOwned = false;

        if (!buffer)
            return next(ok);

        m_outStream = m_this->m_stream.load();
        if (!m_outStream)
            return next(result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_STREAM_CLOSED").with_message("WebSocket: stream is closed."));

        if (typeid(*buffer.get()) != typeid(WsBatchStream)) {
            buffer->rewind();
            return buffer->copyTo(m_outStream.get(), -1, m_size, next(ok));
        }

        m_batch = static_cast<WsBatchStream*>(buffer.get());
        if (m_batch->empty())
            return next(ok);

        if (m_batch->segmentCount() == 1) {
            obj_ptr<Buffer_base> seg = m_batch->segment(0);
            return m_outStream->writeBuffer(seg.get(), next(ok));
        }

        m_segIndex = 0;
        m_segOffset = 0;
        return next(batch_write);
    }

    ON_STATE(asyncSend, batch_write)
    {
        while (m_segIndex < m_batch->segmentCount()) {
            Buffer* seg = Buffer::Cast(m_batch->segment(m_segIndex));
            int32_t len = seg ? (int32_t)seg->length() : 0;
            if (m_segOffset >= len) {
                m_segIndex++;
                m_segOffset = 0;
                continue;
            }

            int32_t remain = len - m_segOffset;
            if (remain >= (int32_t)STREAM_BUFF_SIZE) {
                obj_ptr<Buffer> view = new Buffer(seg->backingStore(), (size_t)m_segOffset, (size_t)STREAM_BUFF_SIZE);
                m_segOffset += STREAM_BUFF_SIZE;
                if (m_segOffset >= len) {
                    m_segIndex++;
                    m_segOffset = 0;
                }
                return m_outStream->writeBuffer(view.get(), next(batch_write));
            }

            obj_ptr<Buffer> chunk = new Buffer(nullptr, (size_t)STREAM_BUFF_SIZE);
            int32_t used = 0;
            while (m_segIndex < m_batch->segmentCount() && used < (int32_t)STREAM_BUFF_SIZE) {
                Buffer* cur = Buffer::Cast(m_batch->segment(m_segIndex));
                int32_t clen = cur ? (int32_t)cur->length() : 0;
                if (m_segOffset >= clen) {
                    m_segIndex++;
                    m_segOffset = 0;
                    continue;
                }
                int32_t take = clen - m_segOffset;
                if (take > (int32_t)STREAM_BUFF_SIZE - used)
                    take = (int32_t)STREAM_BUFF_SIZE - used;
                memcpy(chunk->data() + used, cur->data() + m_segOffset, (size_t)take);
                used += take;
                m_segOffset += take;
                if (m_segOffset >= clen) {
                    m_segIndex++;
                    m_segOffset = 0;
                }
            }
            if (used == 0)
                continue;
            chunk->resize((size_t)used);
            m_chunk = chunk;
            return m_outStream->writeBuffer(m_chunk, next(batch_write));
        }

        return next(ok);
    }

    ON_STATE(asyncSend, ok)
    {
        if (m_type == WebSocket_base::C_CLOSE) {
            if (m_errorClose)
                m_this->endConnect(m_closeCode, m_closeReason);
            else {
                obj_ptr<Stream_base> body;

                m_msg->get_body(body);
                m_this->endConnect(SeekableStream_base::getInstance(body));
            }
        }
        return next();
    }

    virtual result_t error(result_t v)
    {
        m_this->endConnect(1001, "");
        return v;
    }

    result_t lock(exlib::Locker& l, AsyncEvent* pThis)
    {
        return l.lock(pThis) ? result_t() : result_t::pending();
    }

    void detachDeflate()
    {
        if (m_deflateAttached && m_deflate) {
            m_deflate->attach(NULL);
            m_deflateAttached = false;
        }
    }

private:
    obj_ptr<WebSocketMessage> m_msg;
    obj_ptr<WebSocket> m_this;
    obj_ptr<WsBatchStream> m_batch;
    obj_ptr<Stream_base> m_outStream;
    obj_ptr<Buffer> m_chunk;
    obj_ptr<Buffer_base> m_fastFrame;
    obj_ptr<Buffer_base> m_source;
    obj_ptr<MemoryStream> m_out;
    obj_ptr<ZlibStream> m_deflate;
    size_t m_segIndex = 0;
    int32_t m_segOffset = 0;
    int32_t m_type;
    int64_t m_size = 0;
    bool m_lockEncodeOwned = false;
    bool m_lockBufferOwned = false;
    bool m_lockSendOwned = false;
    bool m_errorClose = false;
    bool m_deflateAttached = false;
    bool m_sourceEmpty = false;
    int32_t m_closeCode = 0;
    exlib::string m_closeReason;
    int64_t m_reserved = 0;
};

result_t WebSocket_base::_new(exlib::string url, exlib::string protocol,
    exlib::string origin, obj_ptr<WebSocket_base>& retVal,
    v8::Local<v8::Object> This)
{
    obj_ptr<WebSocketOptions> opts = new WebSocketOptions();
    opts->protocol = protocol;
    opts->origin = origin;

    return WebSocket_base::_new(url, opts.get(), retVal, This);
}

result_t WebSocket_base::_new(exlib::string url, std::vector<exlib::string>& protocols,
    exlib::string origin, obj_ptr<WebSocket_base>& retVal,
    v8::Local<v8::Object> This)
{
    obj_ptr<WebSocketOptions> opts = new WebSocketOptions();
    opts->protocols = protocols;
    opts->origin = origin;

    return WebSocket_base::_new(url, opts.get(), retVal, This);
}

result_t WebSocket_base::_new(exlib::string url, WebSocketOptions* opts,
    obj_ptr<WebSocket_base>& retVal,
    v8::Local<v8::Object> This)
{
    class asyncConnect : public AsyncState {
    public:
        asyncConnect(WebSocket* pThis, obj_ptr<Headers_base> headers, HttpClient_base* hc, Isolate* isolate)
            : AsyncState(NULL)
            , m_this(pThis)
            , m_headers(headers)
            , m_hc(hc)
        {
            m_isolate = isolate;
            m_this->isolate_ref();
            init(handshake);
        }

        virtual Isolate* isolate()
        {
            ex_assert(m_isolate);
            return m_isolate;
        }

        ON_STATE(asyncConnect, handshake)
        {
            exlib::string url;

            if (!qstricmp(m_this->m_url.c_str(), "wss://", 6))
                url = "https://" + m_this->m_url.substr(6);
            else if (!qstricmp(m_this->m_url.c_str(), "ws://", 5))
                url = "http://" + m_this->m_url.substr(5);
            else {
                m_this->endConnect(1002, "unknown protocol");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: unknown protocol");
            }

            m_headers->set("Upgrade", "websocket");
            m_headers->set("Connection", "Upgrade");
            m_headers->set("Sec-WebSocket-Version", "13");

            if (m_this->m_enableCompress)
                m_headers->set("Sec-WebSocket-Extensions", "permessage-deflate");
            else
                (void)m_headers->remove("Sec-WebSocket-Extensions");

            if (!m_this->m_origin.empty())
                m_headers->set("Origin", m_this->m_origin);

            if (!m_this->m_protocols.empty())
                m_headers->set("Sec-WebSocket-Protocol", m_this->m_protocols);
            else
                (void)m_headers->remove("Sec-WebSocket-Protocol");

            unsigned char keys[16];
            result_t rhr = randomBytes(keys, (int32_t)sizeof(keys));
            if (rhr.failed()) {
                m_this->endConnect(1002, "random error.");
                return rhr;
            }

            exlib::string key;
            base64Encode((const char*)keys, sizeof(keys), false, key);

            m_headers->set("Sec-WebSocket-Key", key);

            key.append("258EAFA5-E914-47DA-95CA-C5AB0DC85B11");

            unsigned char output[20];
            SHA1((const unsigned char*)key.c_str(), key.length(), output);

            base64Encode((const char*)output, 20, false, m_accept);

            return http_request2(m_hc, "GET", url, NULL, m_headers,
                m_httprep, next(response));
        }

        ON_STATE(asyncConnect, response)
        {
            exlib::string v;
            result_t hr;
            int32_t status;

            m_httprep->get_statusCode(status);
            if (status != 101) {
                m_this->endConnect(1002, "server error.");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: server error.");
            }

            hr = firstHeaderValue(m_httprep, "Upgrade", v);
            if (hr.failed())
                return hr;

            if (hr.is_return_null()) {
                m_this->endConnect(1002, "missing Upgrade header.");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: missing Upgrade header.");
            }

            if (!header_has_token(v, "websocket")) {
                m_this->endConnect(1002, "invalid Upgrade header.");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: invalid Upgrade header.");
            }

            bool bUpgrade;
            m_httprep->get_upgrade(bUpgrade);
            if (!bUpgrade) {
                m_this->endConnect(1002, "invalid connection header.");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: invalid connection header.");
            }

            hr = firstHeaderValue(m_httprep, "Sec-WebSocket-Accept", v);
            if (hr.failed())
                return hr;

            if (hr.is_return_null()) {
                m_this->endConnect(1002, "missing Sec-WebSocket-Accept header.");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: missing Sec-WebSocket-Accept header.");
            }

            if (v != m_accept) {
                m_this->endConnect(1002, "invalid Sec-WebSocket-Accept header.");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: invalid Sec-WebSocket-Accept header.");
            }

            hr = firstHeaderValue(m_httprep, "Sec-WebSocket-Protocol", v);
            if (hr.failed())
                return hr;

            if (!m_this->m_protocols.empty()) {
                std::vector<exlib::string> requested;
                split_protocol_header(m_this->m_protocols, requested);

                if (hr.is_return_null()) {
                    m_this->endConnect(1002, "missing Sec-WebSocket-Protocol header.");
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: missing Sec-WebSocket-Protocol header.");
                }

                std::vector<exlib::string> selected;
                split_protocol_header(v, selected);
                if (selected.size() != 1 || !contains_protocol(requested, selected[0])) {
                    m_this->endConnect(1002, "invalid Sec-WebSocket-Protocol header.");
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: invalid Sec-WebSocket-Protocol header.");
                }

                m_this->m_protocol = selected[0];
            } else if (!hr.is_return_null()) {
                m_this->endConnect(1002, "unexpected Sec-WebSocket-Protocol header.");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: unexpected Sec-WebSocket-Protocol header.");
            }

            hr = firstHeaderValue(m_httprep, "Sec-WebSocket-Extensions", v);
            if (hr.failed())
                return hr;

            if (!hr.is_return_null()) {
                if (!m_this->m_enableCompress || !match_deflate_response(v)) {
                    m_this->endConnect(1002, "invalid Sec-WebSocket-Extensions header.");
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: invalid Sec-WebSocket-Extensions header.");
                }
                m_this->enableCompress();
            }

            obj_ptr<Stream_base> stream;
            result_t stream_hr = m_httprep->get_stream(stream);
            if (stream_hr.failed())
                return stream_hr;
            m_this->m_stream = stream;

            m_this->m_readyState = WebSocket_base::C_OPEN;
            m_this->postEvent("open");

            m_this->startRecv(m_isolate);

            return next(0);
        }

        virtual result_t error(result_t v)
        {
            m_this->endConnect(1002, "");
            m_this->isolate_unref();
            return v;
        }

    private:
        Isolate* m_isolate;
        obj_ptr<WebSocket> m_this;
        obj_ptr<HttpResponse_base> m_httprep;
        obj_ptr<Headers_base> m_headers;
        obj_ptr<HttpClient_base> m_hc;
        exlib::string m_accept;
    };

    exlib::string origin = opts != nullptr ? opts->origin.value_or("") : "";
    exlib::string protocols = "";
    bool perMessageDeflate = opts != nullptr && opts->perMessageDeflate.value_or(false);
    int32_t maxPayload = opts != nullptr && opts->maxPayload ? *opts->maxPayload : WS_DEF_SIZE;
    obj_ptr<Headers_base> headers = new Headers();
    obj_ptr<HttpClient_base> hc = NULL;
    result_t hr;

    if (maxPayload < 0)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_format("maxPayload must be non-negative, received %d.", maxPayload).with_result(result_t::out_of_range());

    if (opts != nullptr && opts->headers) {
        if (std::holds_alternative<obj_ptr<Headers_base>>(*opts->headers)) {
            Headers* source = static_cast<Headers*>((Headers_base*)std::get<obj_ptr<Headers_base>>(*opts->headers));
            headers = source->clone_snapshot();
        } else {
            obj_ptr<Headers> hdrs = new Headers();
            result_t hhr = hdrs->append(std::get<HeaderMap>(*opts->headers));
            if (hhr.failed())
                return hhr;
            headers = hdrs;
        }
    }

    hr = load_protocol_options(opts, protocols);
    if (hr.failed())
        return hr;

    if (opts != nullptr && opts->httpClient)
        hc = *opts->httpClient;

    obj_ptr<WebSocket> sock = new WebSocket(url, protocols, origin, perMessageDeflate, maxPayload);
    sock->wrap(This);
    if (!sock->ensureScope())
        return result_t::invalid_call();

    (new asyncConnect(sock, headers, hc, sock->holder()))->apost(result_t());

    retVal = sock;

    return result_t();
}

WebSocket::~WebSocket()
{
    cancelEventScope();

    if (m_closeState.xchg(WebSocket_base::C_CLOSED) != WebSocket_base::C_CLOSED) {
        obj_ptr<Stream_base> stream = m_stream.load();
        if (stream)
            stream->cc_close();

        if (m_ac)
            m_ac.post(result_t::return_null());
    }

    free_mem();
}

bool WebSocket::acquire_io()
{
    std::lock_guard<exlib::spinlock> lock(m_stateLock);
    if (m_ioReleased)
        return false;

    m_ioState++;
    return true;
}

bool WebSocket::reserveSend(int64_t bytes)
{
    const int64_t kMaxPendingSendBytes = 128LL * 1024 * 1024;
    if (bytes <= 0)
        return true;
    if (bytes > kMaxPendingSendBytes)
        return false;

    intptr_t cur = m_pendingSendBytes;
    for (;;) {
        if ((int64_t)cur > kMaxPendingSendBytes - bytes)
            return false;

        intptr_t old = m_pendingSendBytes.CompareAndSwap(cur, cur + (intptr_t)bytes);
        if (old == cur)
            return true;
        cur = old;
    }
}

void WebSocket::releaseSend(int64_t bytes)
{
    if (bytes <= 0)
        return;

    intptr_t cur = m_pendingSendBytes;
    for (;;) {
        intptr_t next = cur - (intptr_t)bytes;
        if (next < 0)
            next = 0;

        intptr_t old = m_pendingSendBytes.CompareAndSwap(cur, next);
        if (old == cur)
            break;
        cur = old;
    }
}

bool WebSocket::ensureScope()
{
    if (m_scope.load())
        return true;
    if (!hasJSHandle())
        return false;

    obj_ptr<EventScope> created = EventScope::start(this);
    if (!created)
        return false;

    bool installed = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_stateLock);
        if (!m_scope.load()) {
            m_scope = created;
            installed = true;
        }
    }
    if (!installed)
        created->cancel();

    return true;
}

void WebSocket::finishEventScope()
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->finish();
}

void WebSocket::cancelEventScope()
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->cancel();
}

void WebSocket::postEvent(exlib::string ev, Variant* args, int32_t argCount)
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->post(std::move(ev), args, argCount);
}

void WebSocket::replyPing(Buffer_base* body)
{
    if (!body || !acquire_io())
        return;

    (new asyncSend(this, body, WebSocket_base::C_PONG))->post(result_t());
}

void WebSocket::waitScopeCapacity(int64_t bytes)
{
    const int32_t kMaxPendingEvents = 1024;
    const int64_t kMaxPendingBytes = 8 * 1024 * 1024;
    int32_t limit = kMaxPendingEvents;

    if (bytes > 0) {
        int64_t byBytes = kMaxPendingBytes / bytes;
        if (byBytes < 1)
            byBytes = 1;
        if (byBytes < limit)
            limit = (int32_t)byBytes;
    }

    obj_ptr<EventScope> scope = m_scope.load();
    if (!scope || scope->closed() || scope->cancelled() || scope->pending() < limit)
        return;

    if (!m_scopeWake)
        m_scopeWake = std::make_shared<WsBackpressureWake>();
    std::shared_ptr<WsBackpressureWake> wake = m_scopeWake;

    for (;;) {
        scope = m_scope.load();
        if (!scope || scope->closed() || scope->cancelled()
            || scope->pending() < limit
            || m_readyState == WebSocket_base::C_CLOSED)
            break;

        if (!wake->armed.exchange(true)) {
            scope->on_idle([wake]() {
                wake->armed.store(false);
                wake->sem.post(1);
            });
        }

        wake->sem.wait(20);
        while (wake->sem.trywait()) {
        }
    }
}

void WebSocket::free_mem()
{
    obj_ptr<ZlibStream> deflate;
    obj_ptr<ZlibStream> inflate;
    obj_ptr<Buffer_base> flushTail;
    obj_ptr<SeekableStream_base> buffer;
    bool uncharge = false;
    bool released = false;

    {
        std::lock_guard<exlib::spinlock> lock(m_stateLock);
        if (m_ioReleased)
            return;

        if (--m_ioState != 0)
            return;

        m_ioReleased = true;
        released = true;
        deflate = m_deflate.load();
        inflate = m_inflate.load();
        flushTail = m_flushTail.load();
        buffer = m_buffer.load();

        m_deflate = nullptr;
        m_inflate = nullptr;
        m_flushTail = nullptr;
        m_buffer = nullptr;
        uncharge = m_compress;
    }

    // Old references were moved to local snapshots; release them outside the
    // leaf lock.
    if (uncharge)
        extMemory(-WS_DEFALTE_BUF_SIZE);

    if (released)
        finishEventScope();
}

void WebSocket::startRecv(Isolate* isolate)
{
    class asyncRead : public AsyncState {
    public:
        asyncRead(WebSocket* pThis, Isolate* isolate)
            : AsyncState(NULL)
            , m_this(pThis)
        {
            m_this->ensureScope();
            m_isolate = isolate;
            init(recv);
        }

        ~asyncRead()
        {
            m_this->free_mem();
            m_this->isolate_unref();
        }

        ON_STATE(asyncRead, recv)
        {
            if (m_this->m_compress && !m_this->m_inflate.load()) {
                obj_ptr<ZlibStream> inflate = new infraw(NULL, m_this->m_maxSize);
                m_this->m_inflate = inflate;
            }

            m_msg = new WebSocketMessage(WebSocket_base::C_TEXT, false, false, m_this->m_maxSize);
            obj_ptr<Stream_base> stream = m_this->m_stream.load();
            if (!stream)
                return next(result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_STREAM_CLOSED").with_message("WebSocket: stream is closed."));
            return m_msg->readFrom(stream.get(), m_this, next(event));
        }

        ON_STATE(asyncRead, event)
        {
            if (m_isolate->is_terminating()) {
                m_this->endConnect(1001, "");
                return next(0);
            }

            bool masked;
            m_msg->get_masked(masked);
            if (masked == m_this->m_masked) {
                m_msg->m_error = 1002;
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("WebSocketHandler: Payload data is not masked.");
            }

            int32_t type;
            m_msg->get_type(type);

            switch (type) {
            case WebSocket_base::C_PING: {
                obj_ptr<Stream_base> body;
                m_msg->get_body(body);
                if (m_this->acquire_io())
                    (new asyncSend(m_this, SeekableStream_base::getInstance(body), WebSocket_base::C_PONG))->post(result_t());
                break;
            }
            case WebSocket_base::C_CLOSE: {
                obj_ptr<Stream_base> body;
                m_msg->get_body(body);

                if (m_this->m_closeState.CompareAndSwap(WebSocket_base::C_OPEN, WebSocket_base::C_CLOSING) == WebSocket_base::C_OPEN) {
                    if (m_this->acquire_io())
                        (new asyncSend(m_this, SeekableStream_base::getInstance(body), WebSocket_base::C_CLOSE))->post(result_t());
                    else
                        m_this->endConnect(SeekableStream_base::getInstance(body));
                } else
                    m_this->endConnect(SeekableStream_base::getInstance(body));

                return next(0);
            }
            case WebSocket_base::C_TEXT:
            case WebSocket_base::C_BINARY:
                {
                    int64_t len = 0;
                    m_msg->get_length(len);
                    m_this->waitScopeCapacity(len);

                    Variant msgArg = Variant(m_msg);
                    m_this->postEvent("message", &msgArg, 1);
                }
            }

            return next(recv);
        }

        virtual result_t error(result_t v)
        {
            if (m_isolate->is_terminating()) {
                m_this->endConnect(1001, "");
                return v;
            }

            int32_t code = m_msg ? m_msg->m_error : 0;

            if (code == 1002 || code == 1007 || code == 1009) {
                if (m_this->acquire_io()) {
                    (new asyncSend(m_this, code, "", true))->post(result_t());
                    return v;
                }
            }

            if (code)
                m_this->endConnect(code, "");
            else
                m_this->endConnect(1001, "Going Away");

            return v;
        }

    private:
        Isolate* m_isolate;
        obj_ptr<WebSocket> m_this;
        obj_ptr<WebSocketMessage> m_msg;
    };

    obj_ptr<Stream_base> stream = m_stream.load();
    if (stream && m_readState.xchg(WebSocket_base::C_OPEN) != WebSocket_base::C_OPEN)
        (new asyncRead(this, isolate))->apost(result_t());
}

void WebSocket::finishClose(int32_t code, exlib::string reason, bool clean)
{
    if (m_closeState.xchg(WebSocket_base::C_CLOSED) != WebSocket_base::C_CLOSED) {
        m_readyState.xchg(WebSocket_base::C_CLOSED);

        Isolate* isolate = holder();
        if (isolate) {
            if (!clean && code > 1000 && code < 3000) {
                m_code = 1006;
                m_reason = "Abnormal Closure";

                obj_ptr<ErrorEvent> err = new ErrorEvent("error", false, false, false,
                    reason, "", 0, 0);
                err->enable_auto_error(code);
                err->set_target(this);
                err->add_extra("code", (int32_t)code);
                err->add_extra("reason", reason);
                err->add_extra("errno", 0);
                err->add_extra("syscall", "");
                err->add_extra("hostname", "");
                Variant errArg = Variant(err);
                postEvent("error", &errArg, 1);
            } else {
                m_code = code;
                m_reason = reason;
            }

            obj_ptr<CloseEvent> ev = new CloseEvent("close", false, false, false,
                m_code, m_reason, m_code != 1006);
            ev->set_target(this);
            Variant closeArg = Variant(ev);
            postEvent("close", &closeArg, 1);
            finishEventScope();
        }

        obj_ptr<Stream_base> stream = m_stream.load();
        if (stream)
            stream->cc_close();

        if (m_ac)
            m_ac.post(result_t::return_null());
    }
}

void WebSocket::endConnect(int32_t code, exlib::string reason)
{
    finishClose(code, reason, code == 1005);
}

void WebSocket::endClose(int32_t code, exlib::string reason)
{
    finishClose(code, reason, true);
}

void WebSocket::endConnect(SeekableStream_base* body)
{
    obj_ptr<Buffer_base> buf;
    exlib::string reason;

    if (body) {
        body->rewind();
        obj_ptr<Buffer_base> all;
        body->cc_readAll(all);
        buf = all;
    }

    if (!buf) {
        endClose(1005, "");
        return;
    }

    exlib::string str;
    buf->toString(str);

    if (str.length() == 1) {
        endConnect(1002, "Protocol error");
        return;
    }

    if (str.length() < 2) {
        endClose(1005, "");
        return;
    }

    const unsigned char* data = (const unsigned char*)str.c_str();
    int32_t code = ((int32_t)data[0] << 8) + data[1];
    reason = str.substr(2);

    if (!is_valid_close_code((uint32_t)code)) {
        endConnect(1002, "Protocol error");
        return;
    }

    if (!validate_utf8(reason.c_str(), reason.length())) {
        endConnect(1007, "Invalid UTF-8");
        return;
    }

    endClose(code, reason);
}

void WebSocket::enableCompress()
{
    m_compress = true;
    m_flushTail = new Buffer("\x0\x0\xff\xff", 4);
    extMemory(WS_DEFALTE_BUF_SIZE);
}

result_t WebSocket::get_url(exlib::string& retVal)
{
    retVal = m_url;
    return result_t();
}

result_t WebSocket::get_protocol(exlib::string& retVal)
{
    retVal = m_protocol;
    return result_t();
}

result_t WebSocket::get_origin(exlib::string& retVal)
{
    retVal = m_origin;
    return result_t();
}

result_t WebSocket::get_readyState(int32_t& retVal)
{
    retVal = (int32_t)m_readyState;
    return result_t();
}

result_t WebSocket::stop()
{
    m_readyState.xchg(WebSocket_base::C_CLOSED);

    if (m_closeState.xchg(WebSocket_base::C_CLOSED) == WebSocket_base::C_CLOSED)
        return result_t();

    cancelEventScope();

    obj_ptr<Stream_base> stream = m_stream.load();
    if (stream)
        stream->cc_close();

    if (m_ac)
        m_ac.post(result_t::return_null());

    return result_t();
}

result_t WebSocket::close(int32_t code, exlib::string reason)
{
    if (code != 1000 && (code < 3000 || code > 4999))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: The code must be either 1000, or between 3000 and 4999.");

    if (reason.length() > 123)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: The reason must not be longer than 123 bytes.");

    if (m_readyState.CompareAndSwap(WebSocket_base::C_OPEN, WebSocket_base::C_CLOSING) != WebSocket_base::C_OPEN)
        return result_t();

    if (m_closeState.CompareAndSwap(WebSocket_base::C_OPEN, WebSocket_base::C_CLOSING) != WebSocket_base::C_OPEN)
        return result_t();

    if (!acquire_io()) {
        m_closeState.xchg(WebSocket_base::C_CLOSED);
        m_readyState.xchg(WebSocket_base::C_CLOSED);
        return result_t();
    }

    (new asyncSend(this, code, reason))->post(result_t());
    return result_t();
}

result_t WebSocket::send_text(exlib::string data)
{
    switch (m_readyState) {
    case WebSocket_base::C_CONNECTING:
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("websocket: WebSocket is in CONNECTING state.");
    case WebSocket_base::C_CLOSING:
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("websocket: WebSocket is in CLOSING state.");
    case WebSocket_base::C_CLOSED:
        return websocket_closed_error();
    }

    if (!acquire_io())
        return websocket_closed_error();

    int64_t bytes = (int64_t)data.length();
    if (!reserveSend(bytes)) {
        free_mem();
        return websocket_buffer_full_error();
    }

    asyncSend* send = new asyncSend(this, std::move(data));
    send->set_reserved(bytes);
    send->post_reserved(result_t());
    return result_t();
}

result_t WebSocket::send_binary(Buffer_base* data)
{
    switch (m_readyState) {
    case WebSocket_base::C_CONNECTING:
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("websocket: WebSocket is in CONNECTING state.");
    case WebSocket_base::C_CLOSING:
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("websocket: WebSocket is in CLOSING state.");
    case WebSocket_base::C_CLOSED:
        return websocket_closed_error();
    }

    if (!acquire_io())
        return websocket_closed_error();

    int32_t dataLen = 0;
    if (data)
        data->get_length(dataLen);
    int64_t bytes = (int64_t)dataLen;
    if (!reserveSend(bytes)) {
        free_mem();
        return websocket_buffer_full_error();
    }

    asyncSend* send = new asyncSend(this, data);
    send->set_reserved(bytes);
    send->post_reserved(result_t());
    return result_t();
}

// binary data is sent as it is; every other value is rendered with its string
// form, the way the DOM WebSocket and the ws module of node render it:
// send(123) sends the text "123", send(null) sends "null". An array is not
// binary data here, so send([1, 2]) sends the text "1,2".
result_t WebSocket::send(v8::Local<v8::Value> data)
{
    Isolate* isolate = holder();
    obj_ptr<Buffer_base> buf;

    if (!data->IsArray() && GetArgumentValue(isolate, data, buf).ok())
        return send_binary(buf.get());

    // a value that is not binary data is sent as its string form
    exlib::string str;
    result_t hr = GetDOMStringValue(data, str);
    if (hr.failed())
        return hr;

    return send_text(std::move(str));
}

result_t WebSocket::ref(obj_ptr<WebSocket_base>& retVal)
{
    isolate_keepalive_ref();
    retVal = this;
    return result_t();
}

result_t WebSocket::unref(obj_ptr<WebSocket_base>& retVal)
{
    isolate_keepalive_unref();
    retVal = this;
    return result_t();
}
}
