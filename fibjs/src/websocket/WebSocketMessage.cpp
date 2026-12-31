/*
 * WebSocketMessage.cpp
 *
 *  Created on: Sep 10, 2015
 *      Author: lion
 */

#include "object.h"
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <vector>
#include "ifs/io.h"
#include "ifs/zlib.h"
#include "WebSocketMessage.h"
#include "WebSocketProtocol.h"
#include "crypto_util.h"
#include "Buffer.h"
#include "MemoryStream.h"
#include "Isolate.h"

namespace fibjs {

using wsproto::xor_mask;

static bool ws_validate_close_payload(const uint8_t* data, size_t len, int32_t& err)
{
    if (len == 0)
        return true;

    if (len == 1 || len > 125) {
        err = 1002;
        return false;
    }

    uint32_t code = ((uint32_t)data[0] << 8) | data[1];
    if (!wsproto::is_valid_close_code(code)) {
        err = 1002;
        return false;
    }

    if (!wsproto::validate_utf8((const char*)data + 2, len - 2)) {
        err = 1007;
        return false;
    }

    return true;
}

result_t WebSocketMessage_base::_new(int32_t type, bool masked, bool compress, int32_t maxSize,
    obj_ptr<WebSocketMessage_base>& retVal,
    v8::Local<v8::Object> This)
{
    retVal = new WebSocketMessage(type, masked, compress, maxSize);
    return result_t();
}

result_t WebSocketMessage::get_sent(bool& retVal)
{
    return m_message->get_sent(retVal);
}

result_t WebSocketMessage::get_value(exlib::string& retVal)
{
    return m_message->get_value(retVal);
}

result_t WebSocketMessage::set_value(exlib::string newVal)
{
    return m_message->set_value(newVal);
}

result_t WebSocketMessage::get_params(obj_ptr<NArray>& retVal)
{
    return m_message->get_params(retVal);
}

result_t WebSocketMessage::get_body(obj_ptr<Stream_base>& retVal)
{
    return m_message->get_body(retVal);
}

result_t WebSocketMessage::set_body(Stream_base* newVal)
{
    return m_message->set_body(newVal);
}

result_t WebSocketMessage::read(int32_t bytes, obj_ptr<Buffer_base>& retVal,
    AsyncHandle ac)
{
    return m_message->read(bytes, retVal, std::move(ac));
}

result_t WebSocketMessage::readAll(obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    return m_message->readAll(retVal, std::move(ac));
}

result_t WebSocketMessage::setEncoding(exlib::string encoding, obj_ptr<Message_base>& retVal)
{
    obj_ptr<Message_base> r;
    m_message->setEncoding(encoding, r);

    retVal = this;
    return result_t();
}

result_t WebSocketMessage::write(Union_write_data data, bool& retVal, AsyncHandle ac)
{
    if (std::holds_alternative<obj_ptr<Buffer_base>>(data))
        return write(std::get<obj_ptr<Buffer_base>>(data).get(), retVal, std::move(ac));

    return write(std::get<exlib::string>(data), retVal, std::move(ac));
}

result_t WebSocketMessage::write(Buffer_base* data, bool& retVal, AsyncHandle ac)
{
    return m_message->write(data, retVal, std::move(ac));
}

result_t WebSocketMessage::write(exlib::string data, bool& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<Buffer_base> buf;
    result_t hr = Buffer_base::from(data, "utf8", buf);
    if (hr.failed())
        return hr;

    return m_message->write(buf.get(), retVal, std::move(ac));
}

result_t WebSocketMessage::text(exlib::string data, AsyncHandle ac)
{
    // `text` has a value overload and a read overload with the same arity; moving
    // the payload names the value one (the read form takes a non-const lvalue)
    return m_message->text(std::move(data), std::move(ac));
}

result_t WebSocketMessage::text(exlib::string& retVal, AsyncHandle ac)
{
    auto fn = static_cast<result_t (Message::*)(exlib::string&, AsyncHandle)>(&Message::text);
    return (m_message.get()->*fn)(retVal, std::move(ac));
}

result_t WebSocketMessage::arrayBuffer(std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac)
{
    return m_message->arrayBuffer(retVal, std::move(ac));
}

result_t WebSocketMessage::json(v8::Local<v8::Value> data, AsyncHandle ac)
{
    return m_message->json(data, std::move(ac));
}

result_t WebSocketMessage::json(Variant& retVal, AsyncHandle ac)
{
    return m_message->json(retVal, std::move(ac));
}

result_t WebSocketMessage::pack(v8::Local<v8::Value> data, AsyncHandle ac)
{
    return m_message->pack(data, std::move(ac));
}

result_t WebSocketMessage::pack(Variant& retVal, AsyncHandle ac)
{
    return m_message->pack(retVal, std::move(ac));
}

result_t WebSocketMessage::blob(exlib::string type, obj_ptr<Blob_base>& retVal, AsyncHandle ac)
{
    return m_message->blob(type, retVal, std::move(ac));
}

result_t WebSocketMessage::bytes(obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    return m_message->bytes(retVal, std::move(ac));
}

result_t WebSocketMessage::get_length(int64_t& retVal)
{
    return m_message->get_length(retVal);
}

result_t WebSocketMessage::get_lastError(exlib::string& retVal)
{
    return m_message->get_lastError(retVal);
}

result_t WebSocketMessage::set_lastError(exlib::string newVal)
{
    return m_message->set_lastError(newVal);
}

result_t WebSocketMessage::end(obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    result_t hr = m_message->end(retVal, std::move(ac));
    // the inner message wrote itself into the slot; the caller keeps the message
    retVal = this;
    return hr;
}

result_t WebSocketMessage::end(Buffer_base* data, obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    result_t hr = m_message->end(data, retVal, std::move(ac));
    retVal = this;
    return hr;
}

result_t WebSocketMessage::end(Buffer_base* data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    result_t hr = m_message->end(data, encoding, retVal, std::move(ac));
    retVal = this;
    return hr;
}

result_t WebSocketMessage::end(exlib::string data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    result_t hr = m_message->end(data, encoding, retVal, std::move(ac));
    retVal = this;
    return hr;
}

result_t WebSocketMessage::isEnded(bool& retVal)
{
    return m_message->isEnded(retVal);
}

result_t WebSocketMessage::clear()
{
    m_message = new Message();
    // clear() rebuilt the inner message, so the frame type went back to the
    // default; keep that behaviour now that the type is owned by this object
    m_type = WebSocket_base::C_BINARY;
    m_error = 0;
    m_stm = nullptr;
    return result_t();
}

result_t WebSocketMessage::copy(Stream_base* from, Stream_base* to, int64_t bytes, uint32_t mask, AsyncHandle ac)
{
    class asyncCopy : public AsyncState {
    public:
        asyncCopy(Stream_base* from, Stream_base* to, int64_t bytes, uint32_t mask, AsyncHandle ac)
            : AsyncState(ac)
            , m_from(from)
            , m_to(to)
            , m_bytes(bytes)
            , m_mask(mask)
            , m_copyed(0)
        {
            init(read);
        }

        ON_STATE(asyncCopy, read)
        {
            int64_t len;

            if (m_bytes == 0)
                return next();

            if (m_bytes > STREAM_BUFF_SIZE)
                len = STREAM_BUFF_SIZE;
            else
                len = m_bytes;

            m_buf = obj_ptr<Buffer_base>();
            return m_from->readBuffer((int32_t)len, m_buf, next(write));
        }

        ON_STATE(asyncCopy, write)
        {
            int32_t blen;

            if (n.is_return_null())
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PAYLOAD").with_message("WebSocketMessage: payload processing failed.");

            Buffer* buf = Buffer::Cast(m_buf);
            if (m_mask != 0)
                xor_mask(buf->data(), buf->length(), m_mask, m_copyed);

            blen = buf->length();
            m_copyed += blen;

            if (m_bytes > 0)
                m_bytes -= blen;

            return m_to->writeBuffer(m_buf, next(read));
        }

    public:
        obj_ptr<Stream_base> m_from;
        obj_ptr<Stream_base> m_to;
        int64_t m_bytes;
        uint32_t m_mask;
        int64_t m_copyed;
        obj_ptr<Buffer_base> m_buf;
    };

    if (ac.isSync())
        return result_t::nosync();

    return (new asyncCopy(from, to, bytes, mask, std::move(ac)))->post(result_t());
}

result_t WebSocketMessage::sendTo(Stream_base* stm, WebSocket* wss, AsyncHandle ac)
{
    class asyncSendTo : public AsyncState {
    public:
        asyncSendTo(WebSocketMessage* pThis, Stream_base* stm, WebSocket* wss, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_stm(stm)
            , m_wss(wss)
            , m_mask(0)
            , m_take_over(false)
        {
            obj_ptr<Stream_base> _body_stream;
            m_pThis->get_body(_body_stream);
            m_body = _body_stream ? SeekableStream_base::getInstance(_body_stream) : nullptr;

            if (m_pThis->m_compress) {
                m_data = new MemoryStream();

                if (m_wss && m_wss->m_compress) {
                    m_deflate = m_wss->m_deflate.load();
                    if (m_deflate) {
                        m_take_over = true;
                        m_deflate->attach(m_data);
                        m_zip = m_deflate;
                    } else
                        zlib_base::createDeflateRaw(m_data, m_zip);
                } else
                    zlib_base::createDeflateRaw(m_data, m_zip);

                init(deflate);
            } else {
                m_data = m_body;
                init(head);
            }
        }

        ON_STATE(asyncSendTo, deflate)
        {
            if (!m_body)
                return next(flush);
            m_body->rewind();
            return m_body->copyTo(m_zip, -1, m_size, next(flush));
        }

        ON_STATE(asyncSendTo, flush)
        {
            return m_zip->flush(next(head));
        }

        ON_STATE(asyncSendTo, head)
        {
            if (m_take_over && m_deflate)
                m_deflate->attach(NULL);

            int64_t size = 0;
            if (m_data)
                m_data->size(size);
            if (m_pThis->m_compress) {
                if (size < 4)
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PAYLOAD").with_message("WebSocketMessage: payload processing failed.");
                size -= 4;
            }
            m_size = size;

            uint8_t buf[16];
            uint8_t maskBytes[4] = { 0, 0, 0, 0 };
            int32_t type;
            m_pThis->get_type(type);

            if (m_pThis->m_masked) {
                result_t hr = randomBytes(maskBytes, (int32_t)sizeof(maskBytes));
                if (hr.failed())
                    return hr;
                memcpy(&m_mask, maskBytes, sizeof(m_mask));
            } else
                m_mask = 0;

            int32_t pos = wsproto::write_frame_header(buf, type, m_pThis->m_masked,
                m_pThis->m_compress, (uint64_t)size, maskBytes);

            m_buffer = new Buffer((const char*)buf, pos);
            return m_stm->writeBuffer(m_buffer, next(sendData));
        }

        ON_STATE(asyncSendTo, sendData)
        {
            if (!m_data || m_size == 0)
                return next();

            m_data->rewind();
            return copy(m_data, m_stm, m_size, m_mask, next());
        }

        virtual result_t error(result_t v)
        {
            if (m_take_over && m_deflate)
                m_deflate->attach(NULL);
            return v;
        }

    public:
        obj_ptr<Stream_base> m_zip;
        obj_ptr<ZlibStream> m_deflate;
        obj_ptr<SeekableStream_base> m_data;
        obj_ptr<WebSocketMessage> m_pThis;
        obj_ptr<Stream_base> m_stm;
        obj_ptr<WebSocket> m_wss;
        obj_ptr<SeekableStream_base> m_body;
        int64_t m_size;
        uint32_t m_mask;
        obj_ptr<Buffer_base> m_buffer;
        bool m_take_over;
    };

    if (ac.isSync())
        return result_t::nosync();

    return (new asyncSendTo(this, stm, wss, std::move(ac)))->post(result_t());
}

result_t WebSocketMessage::sendTo(Stream_base* stm, Options_Message_sendTo_options* options, AsyncHandle ac)
{
    return sendTo(stm, (WebSocket*)nullptr, std::move(ac));
}

result_t WebSocketMessage::readFrom(Stream_base* stm, WebSocket* wss, AsyncHandle ac)
{
    class asyncReadFrom : public AsyncState {
    public:
        asyncReadFrom(WebSocketMessage* pThis, Stream_base* stm, WebSocket* wss, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_stm(stm)
            , m_wss(wss)
            , m_fin(false)
            , m_masked(false)
            , m_fragmented(false)
            , m_size(0)
            , m_fullsize(0)
            , m_mask(0)
            , m_take_over(false)
            , m_need(0)
            , m_headerNext(nullptr)
            , m_ctrlOpcode(0)
            , m_ctrlLen(0)
            , m_utf8Checked(false)
        {
            m_body = m_pThis->m_message->ensure_body();
            m_zip = m_body;
            m_flush_tail = m_wss ? m_wss->m_flushTail.load() : nullptr;
            init(head);
        }

    private:
        result_t fail(int32_t code, const char* msg)
        {
            m_pThis->m_error = code;
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PAYLOAD").with_message(msg);
        }

        bool withinMaxSize() const
        {
            return !(m_size < 0 || m_pThis->m_maxSize < 0 || m_fullsize < 0
                || m_fullsize > (int64_t)m_pThis->m_maxSize
                || m_size > (int64_t)m_pThis->m_maxSize - m_fullsize);
        }

        result_t payloadFailed()
        {
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PAYLOAD").with_message("WebSocketMessage: payload processing failed.");
        }

        result_t startHeader(int32_t need, result_t (*nextState)(AsyncState*, result_t))
        {
            m_header.clear();
            m_need = need;
            m_headerNext = nextState;
            return continueHeader();
        }

        result_t continueHeader()
        {
            int32_t remain = m_need - (int32_t)m_header.length();
            if (remain <= 0)
                return m_headerNext(this, result_t());

            m_buffer = obj_ptr<Buffer_base>();
            return m_stm->readBuffer(remain, m_buffer, next(readHeaderChunk));
        }

        bool validateBodyUtf8()
        {
            MemoryStream* ms = as_memory_stream(m_body.get());
            if (!ms)
                return true;

            ms->rewind();
            std::vector<char> buf(4096);
            wsproto::Utf8Validator v;

            for (;;) {
                int64_t n = ms->readInto(buf.data(), buf.size());
                if (n <= 0)
                    break;
                if (!v.feed((const uint8_t*)buf.data(), (size_t)n))
                    return false;
            }

            return v.complete();
        }

    public:
        ON_STATE(asyncReadFrom, head)
        {
            return startHeader(2, extHead);
        }

        ON_STATE(asyncReadFrom, readHeaderChunk)
        {
            if (n.is_return_null()) {
                if (m_header.empty() && m_need == 2)
                    return fail(1001, "WebSocketMessage: payload processing failed.");
                return fail(1001, "WebSocketMessage: truncated frame header.");
            }

            if (n.failed())
                return n;

            if (!m_buffer)
                return fail(1002, "WebSocketMessage: malformed frame header.");

            Buffer* buf = Buffer::Cast(m_buffer);
            int32_t len = buf ? buf->length() : 0;
            int32_t remain = m_need - (int32_t)m_header.length();

            if (len <= 0 || len > remain)
                return fail(1002, "WebSocketMessage: malformed frame header.");

            m_header.append((const char*)buf->data(), len);

            if ((int32_t)m_header.length() < m_need)
                return continueHeader();

            return m_headerNext(this, result_t());
        }

        ON_STATE(asyncReadFrom, extHead)
        {
            if (m_header.length() != 2)
                return fail(1002, "WebSocketMessage: malformed frame header.");

            const uint8_t* data = (const uint8_t*)m_header.data();
            uint8_t ch = data[0];
            uint8_t lenByte = data[1];
            uint8_t opcode = ch & 0x0f;
            bool isControl = (opcode & 0x08) != 0;
            bool compressed = (ch & 0x40) != 0;

            m_fin = (ch & 0x80) != 0;

            if (ch & 0x30)
                return fail(1002, "WebSocketMessage: non-zero RSV values.");

            if (opcode != WebSocket_base::C_CONTINUE
                && opcode != WebSocket_base::C_TEXT
                && opcode != WebSocket_base::C_BINARY
                && !isControl)
                return fail(1002, "WebSocketMessage: invalid opcode.");

            if (isControl && opcode != WebSocket_base::C_CLOSE
                && opcode != WebSocket_base::C_PING
                && opcode != WebSocket_base::C_PONG)
                return fail(1002, "WebSocketMessage: invalid control opcode.");

            if (isControl) {
                if (!m_fin)
                    return fail(1002, "WebSocketMessage: fragmented control frame.");
                if (compressed)
                    return fail(1002, "WebSocketMessage: compressed control frame.");
                if ((lenByte & 0x7f) > 125)
                    return fail(1002, "WebSocketMessage: control frame too large.");
            }

            if (m_fragmented) {
                if (!isControl) {
                    if (opcode != WebSocket_base::C_CONTINUE)
                        return fail(1002, "WebSocketMessage: unexpected frame during fragmentation.");
                    if (compressed)
                        return fail(1002, "WebSocketMessage: compressed continuation frame.");
                }
            } else {
                if (opcode == WebSocket_base::C_CONTINUE)
                    return fail(1002, "WebSocketMessage: unexpected continuation frame.");
                m_pThis->set_type(opcode);
            }

            bool masked = (lenByte & 0x80) != 0;
            if (m_fragmented) {
                if (m_masked != masked)
                    return fail(1002, "WebSocketMessage: inconsistent masking.");
                m_pThis->m_masked = masked;
            } else
                m_masked = m_pThis->m_masked = masked;

            if (m_fragmented && isControl) {
                m_ctrlOpcode = opcode;
                m_ctrlLen = lenByte & 0x7f;
                if (masked)
                    return startHeader(4, ctrlMaskReady);
                m_mask = 0;
                return startHeader(m_ctrlLen, ctrlBodyReady);
            }

            if (compressed) {
                if (m_wss && !m_wss->m_compress)
                    return fail(1002, "WebSocketMessage: unexpected compressed frame.");

                if (m_wss && m_wss->m_compress) {
                    m_inflate = m_wss->m_inflate.load();
                    if (m_inflate) {
                        m_take_over = true;
                        m_inflate->attach(m_body);
                        m_zip = m_inflate;
                    } else
                        zlib_base::createInflateRaw(m_body, m_pThis->m_maxSize, m_zip);
                } else
                    zlib_base::createInflateRaw(m_body, m_pThis->m_maxSize, m_zip);

                if (!m_flush_tail && m_wss)
                    m_flush_tail = m_wss->m_flushTail.load();

                m_pThis->m_compress = true;
            }

            m_size = lenByte & 0x7f;
            if (!m_fragmented && !isControl && m_fin && (lenByte & 0x7f) < 126) {
                if (!withinMaxSize())
                    return fail(1009, "WebSocketMessage: Message Too Big.");

                if (m_pThis->m_compress) {
                    if (m_masked)
                        return m_stm->readBuffer(4 + (int32_t)m_size, m_buffer, next(compressed_combined_payload));
                    m_mask = 0;
                    if (m_size == 0)
                        return next(copy_end);
                    return m_stm->readBuffer((int32_t)m_size, m_buffer, next(compressed_payload));
                }

                if (m_masked)
                    return m_stm->readBuffer(4 + (int32_t)m_size, m_buffer, next(fast_combined_payload));

                m_mask = 0;
                if (m_size == 0) {
                    if (m_pThis->m_type == WebSocket_base::C_TEXT)
                        m_utf8Checked = true;
                    return next(body_end);
                }
                return m_stm->readBuffer((int32_t)m_size, m_buffer, next(fast_payload));
            }

            int32_t sz = m_masked ? 4 : 0;
            if (m_size == 126)
                sz += 2;
            else if (m_size == 127)
                sz += 8;

            if (sz)
                return startHeader(sz, extReady);

            m_mask = 0;
            return next(copy);
        }

        ON_STATE(asyncReadFrom, ctrlMaskReady)
        {
            if (m_header.length() != 4)
                return fail(1002, "WebSocketMessage: truncated control frame.");
            memcpy(&m_mask, m_header.data(), 4);
            return startHeader(m_ctrlLen, ctrlBodyReady);
        }

        ON_STATE(asyncReadFrom, ctrlBodyReady)
        {
            if ((int32_t)m_header.length() != m_ctrlLen)
                return fail(1002, "WebSocketMessage: truncated control frame.");

            obj_ptr<Buffer> buf = new Buffer(m_header.c_str(), m_header.length());
            if (m_mask != 0)
                xor_mask(buf->data(), buf->length(), m_mask, 0);

            if (m_ctrlOpcode == WebSocket_base::C_PING) {
                if (m_wss)
                    m_wss->replyPing(buf.get());
                return next(head);
            }

            if (m_ctrlOpcode == WebSocket_base::C_CLOSE) {
                int32_t err = 1002;
                if (!ws_validate_close_payload(buf->data(), buf->length(), err))
                    return fail(err, err == 1007 ? "WebSocketMessage: invalid UTF-8 close reason." : "WebSocketMessage: invalid close frame.");

                if (m_take_over && m_inflate)
                    m_inflate->attach(NULL);

                obj_ptr<MemoryStream> closeBody = new MemoryStream();
                if (buf->length())
                    closeBody->writeBuffer(buf.get(), nullptr);

                m_pThis->m_message->set_body(closeBody.get());
                m_pThis->set_type(WebSocket_base::C_CLOSE);
                m_pThis->m_compress = false;
                m_pThis->m_masked = m_masked;
                m_body = closeBody;
                m_zip = m_body;
                m_fragmented = false;
                return next();
            }

            return next(head);
        }

        ON_STATE(asyncReadFrom, extReady)
        {
            const uint8_t* data = (const uint8_t*)m_header.data();
            int32_t len = (int32_t)m_header.length();
            int32_t pos = 0;

            if (m_size == 126) {
                if (len < 2)
                    return fail(1002, "WebSocketMessage: truncated frame header.");
                m_size = ((int32_t)data[0] << 8) | data[1];
                pos = 2;
            } else if (m_size == 127) {
                if (len < 8)
                    return fail(1002, "WebSocketMessage: truncated frame header.");

                uint64_t sz = 0;
                for (int32_t i = 0; i < 8; i++)
                    sz = (sz << 8) | data[i];

                if (sz > (uint64_t)0x7fffffffffffffffULL)
                    return fail(1002, "WebSocketMessage: invalid payload length.");

                m_size = (int64_t)sz;
                pos = 8;
            }

            if (m_masked) {
                if (len - pos < 4)
                    return fail(1002, "WebSocketMessage: truncated frame header.");
                memcpy(&m_mask, data + pos, 4);
                pos += 4;
            } else
                m_mask = 0;

            if (pos != len)
                return fail(1002, "WebSocketMessage: malformed frame header.");

            if (m_fin && !m_fragmented
                && (m_pThis->m_type == WebSocket_base::C_TEXT
                    || m_pThis->m_type == WebSocket_base::C_BINARY)
                && m_size >= 0 && m_size <= STREAM_BUFF_SIZE) {
                if (!withinMaxSize())
                    return fail(1009, "WebSocketMessage: Message Too Big.");
                if (m_pThis->m_compress) {
                    if (m_size == 0)
                        return next(copy_end);
                    return m_stm->readBuffer((int32_t)m_size, m_buffer, next(compressed_payload));
                }
                if (m_size == 0) {
                    if (m_pThis->m_type == WebSocket_base::C_TEXT)
                        m_utf8Checked = true;
                    return next(body_end);
                }
                return m_stm->readBuffer((int32_t)m_size, m_buffer, next(fast_payload));
            }

            return next(copy);
        }

        ON_STATE(asyncReadFrom, compressed_combined_payload)
        {
            if (n.is_return_null())
                return payloadFailed();
            if (n.failed())
                return n;

            Buffer* buf = Buffer::Cast(m_buffer);
            int32_t len = buf ? (int32_t)buf->length() : 0;
            int32_t need = 4 + (int32_t)m_size;
            if (len <= 0 || len > need)
                return fail(1002, "WebSocketMessage: malformed frame payload.");
            if (len < 4)
                return fail(1001, "WebSocketMessage: truncated frame header.");
            if (len < need)
                return payloadFailed();

            memcpy(&m_mask, buf->data(), 4);
            if (m_size == 0)
                return next(copy_end);

            obj_ptr<Buffer> payload = new Buffer(buf->backingStore(), 4, (size_t)m_size);
            if (m_mask != 0)
                xor_mask(payload->data(), (size_t)m_size, m_mask, 0);
            return m_zip->writeBuffer(payload.get(), next(copy_end));
        }

        ON_STATE(asyncReadFrom, compressed_payload)
        {
            if (n.is_return_null())
                return payloadFailed();
            if (n.failed())
                return n;

            Buffer* buf = Buffer::Cast(m_buffer);
            if (!buf || buf->length() != (size_t)m_size)
                return payloadFailed();
            if (m_mask != 0)
                xor_mask(buf->data(), buf->length(), m_mask, 0);
            return m_zip->writeBuffer(buf, next(copy_end));
        }

        ON_STATE(asyncReadFrom, fast_combined_payload)
        {
            if (n.is_return_null())
                return payloadFailed();
            if (n.failed())
                return n;

            Buffer* buf = Buffer::Cast(m_buffer);
            int32_t len = buf ? (int32_t)buf->length() : 0;
            int32_t need = 4 + (int32_t)m_size;
            if (len <= 0 || len > need)
                return fail(1002, "WebSocketMessage: malformed frame payload.");
            if (len < 4)
                return fail(1001, "WebSocketMessage: truncated frame header.");
            if (len < need)
                return payloadFailed();

            memcpy(&m_mask, buf->data(), 4);
            if (m_size == 0) {
                if (m_pThis->m_type == WebSocket_base::C_TEXT)
                    m_utf8Checked = true;
                return next(body_end);
            }

            obj_ptr<Buffer> payload = new Buffer(buf->backingStore(), 4, (size_t)m_size);
            if (m_mask != 0)
                xor_mask(payload->data(), (size_t)m_size, m_mask, 0);
            if (m_pThis->m_type == WebSocket_base::C_TEXT) {
                if (!wsproto::validate_utf8((const char*)payload->data(), (size_t)m_size))
                    return fail(1007, "WebSocketMessage: invalid UTF-8 payload.");
                m_utf8Checked = true;
            }
            return m_body->writeBuffer(payload.get(), next(fast_payload_done));
        }

        ON_STATE(asyncReadFrom, fast_payload)
        {
            if (n.is_return_null())
                return payloadFailed();
            if (n.failed())
                return n;

            Buffer* buf = Buffer::Cast(m_buffer);
            if (!buf || buf->length() != (size_t)m_size)
                return payloadFailed();
            if (m_mask != 0)
                xor_mask(buf->data(), buf->length(), m_mask, 0);
            if (m_pThis->m_type == WebSocket_base::C_TEXT) {
                if (!wsproto::validate_utf8((const char*)buf->data(), buf->length()))
                    return fail(1007, "WebSocketMessage: invalid UTF-8 payload.");
                m_utf8Checked = true;
            }
            return m_body->writeBuffer(buf, next(fast_payload_done));
        }

        ON_STATE(asyncReadFrom, fast_payload_done)
        {
            return next(body_end);
        }

        ON_STATE(asyncReadFrom, copy)
        {
            if (!withinMaxSize())
                return fail(1009, "WebSocketMessage: Message Too Big.");

            return WebSocketMessage::copy(m_stm, m_zip, m_size, m_mask, next(copy_end));
        }

        ON_STATE(asyncReadFrom, copy_end)
        {
            if (!m_fin) {
                m_fragmented = true;
                m_mask = 0;
                m_fullsize += m_size;
                return next(head);
            }

            if (m_take_over && m_flush_tail)
                return m_zip->writeBuffer(m_flush_tail, next(tail_end));

            return m_zip->flush(next(body_end));
        }

        ON_STATE(asyncReadFrom, tail_end)
        {
            return m_zip->flush(next(body_end));
        }

        ON_STATE(asyncReadFrom, body_end)
        {
            if (m_pThis->m_type == WebSocket_base::C_CLOSE) {
                MemoryStream* ms = as_memory_stream(m_body.get());
                if (ms) {
                    int64_t blen = 0;
                    m_body->size(blen);
                    m_body->rewind();

                    if (blen > 0) {
                        if (blen > 125)
                            return fail(1002, "WebSocketMessage: invalid close frame.");

                        char buf[125];
                        if (ms->readInto(buf, blen) != blen)
                            return fail(1002, "WebSocketMessage: invalid close frame.");

                        int32_t err = 1002;
                        if (!ws_validate_close_payload((const uint8_t*)buf, (size_t)blen, err))
                            return fail(err, err == 1007 ? "WebSocketMessage: invalid UTF-8 close reason." : "WebSocketMessage: invalid close frame.");
                    }
                }
            } else if (m_pThis->m_type == WebSocket_base::C_TEXT && !m_utf8Checked && !validateBodyUtf8())
                return fail(1007, "WebSocketMessage: invalid UTF-8 payload.");

            if (m_take_over && m_inflate)
                m_inflate->attach(NULL);

            m_body->rewind();
            return next();
        }

        virtual result_t error(result_t v)
        {
            if (m_take_over && m_inflate)
                m_inflate->attach(NULL);
            return v;
        }

    public:
        obj_ptr<WebSocketMessage> m_pThis;
        obj_ptr<Stream_base> m_stm;
        obj_ptr<WebSocket> m_wss;
        obj_ptr<Stream_base> m_zip;
        obj_ptr<ZlibStream> m_inflate;
        obj_ptr<Buffer_base> m_flush_tail;
        obj_ptr<SeekableStream_base> m_body;
        obj_ptr<Buffer_base> m_buffer;
        exlib::string m_header;
        result_t (*m_headerNext)(AsyncState*, result_t);
        bool m_fin;
        bool m_masked;
        bool m_fragmented;
        int64_t m_size;
        int64_t m_fullsize;
        uint32_t m_mask;
        bool m_take_over;
        int32_t m_need;
        int32_t m_ctrlOpcode;
        int32_t m_ctrlLen;
        bool m_utf8Checked;
    };

    if (ac.isSync())
        return result_t::nosync();

    m_stm = stm;

    return (new asyncReadFrom(this, stm, wss, std::move(ac)))->post(result_t());
}

result_t WebSocketMessage::readFrom(Stream_base* stm, Options_Message_readFrom_options* options, AsyncHandle ac)
{
    return readFrom(stm, (WebSocket*)nullptr, std::move(ac));
}

result_t WebSocketMessage::get_stream(obj_ptr<Stream_base>& retVal)
{
    if (!m_stm)
        return result_t::return_null();

    retVal = m_stm;
    return result_t();
}

result_t WebSocketMessage::get_type(int32_t& retVal)
{
    retVal = m_type;
    return result_t();
}

result_t WebSocketMessage::set_type(int32_t newVal)
{
    m_type = newVal;
    return result_t();
}

result_t WebSocketMessage::get_data(Union_get_data_ret& retVal)
{
    // TEXT type: return as string; BINARY type: return as Buffer
    int32_t type = m_type;

    obj_ptr<SeekableStream_base> body = m_message->body_snapshot();
    if (!body)
        return result_t::return_null();

    if (type == 1 /* ws.TEXT */) {
        if (MemoryStream* ms = as_memory_stream(body.get())) {
            int64_t sz = 0;
            body->size(sz);
            if (sz <= 0)
                return result_t::return_null();

            body->rewind();
            exlib::string txt;
            txt.resize((size_t)sz);
            int64_t got = ms->readInto(txt.data(), sz);
            if (got < 0)
                got = 0;
            if (got < sz)
                txt.resize((size_t)got);
            retVal = std::move(txt);
            return result_t();
        }
    }

    body->rewind();

    obj_ptr<Buffer_base> data;
    obj_ptr<Buffer_base> all;
    result_t hr = body->readAll(all, NULL);
    if (hr.is_return_null())
        return result_t::return_null();
    if (hr.failed())
        return hr;
    data = all;
    if (!data)
        return result_t::return_null();

    if (type == 1 /* ws.TEXT */) {
        exlib::string txt;
        data->toString(txt);
        retVal = std::move(txt);
        return result_t();
    }

    retVal = data;
    return result_t();
}

result_t WebSocketMessage::get_masked(bool& retVal)
{
    retVal = m_masked;
    return result_t();
}

result_t WebSocketMessage::set_masked(bool newVal)
{
    m_masked = newVal;
    return result_t();
}

result_t WebSocketMessage::get_compress(bool& retVal)
{
    retVal = m_compress;
    return result_t();
}

result_t WebSocketMessage::set_compress(bool newVal)
{
    m_compress = newVal;
    return result_t();
}

result_t WebSocketMessage::get_maxSize(int32_t& retVal)
{
    retVal = m_maxSize;
    return result_t();
}

result_t WebSocketMessage::set_maxSize(int32_t newVal)
{
    if (newVal < 0)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_format("maxSize must be non-negative, received %d.", newVal).with_result(result_t::out_of_range());

    m_maxSize = newVal;
    return result_t();
}

result_t WebSocketMessage::clone(obj_ptr<Message_base>& retVal)
{
    obj_ptr<WebSocketMessage> msg = new WebSocketMessage(m_type, m_masked, m_compress, m_maxSize);

    // Copy base Message properties
    m_message->copyTo(msg->m_message);

    retVal = msg;
    return result_t();
}

result_t WebSocketMessage::pipe(v8::Local<v8::Value> destination, PipeOptions* options, v8::Local<v8::Value>& retVal)
{
    return holder()->call_pipe(wrap(), destination, options == nullptr || options->end.value_or(true), retVal);
}

} /* namespace fibjs */
