/*
 * WebSocketMessage.cpp
 *
 *  Created on: Sep 10, 2015
 *      Author: lion
 */

#include "object.h"
#include <stdio.h>
#include "ifs/io.h"
#include "ifs/zlib.h"
#include "WebSocketMessage.h"
#include "Buffer.h"
#include "MemoryStream.h"
#include "Isolate.h"

namespace fibjs {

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
            if (m_mask != 0) {
                int32_t i, n;
                uint8_t* mask = (uint8_t*)&m_mask;

                n = (int32_t)buf->length();
                uint8_t* _strBuffer = buf->data();
                for (i = 0; i < n; i++)
                    _strBuffer[i] ^= mask[(m_copyed + i) & 3];
            }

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

            if (m_pThis->m_compress && m_body) {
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
                return next(head);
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
            if (m_pThis->m_compress)
                size -= 4;
            m_size = size;

            uint8_t buf[16];
            int32_t pos = 0;

            int32_t type;
            m_pThis->get_type(type);
            if (m_pThis->m_compress)
                buf[0] = 0xc0 | (type & 0x0f);
            else
                buf[0] = 0x80 | (type & 0x0f);

            if (size < 126) {
                buf[1] = (uint8_t)size;
                pos = 2;
            } else if (size < 65536) {
                buf[1] = 126;
                buf[2] = (uint8_t)(size >> 8);
                buf[3] = (uint8_t)(size & 0xff);
                pos = 4;
            } else {
                buf[1] = 127;
                buf[2] = (uint8_t)((size >> 56) & 0xff);
                buf[3] = (uint8_t)((size >> 48) & 0xff);
                buf[4] = (uint8_t)((size >> 40) & 0xff);
                buf[5] = (uint8_t)((size >> 32) & 0xff);
                buf[6] = (uint8_t)((size >> 24) & 0xff);
                buf[7] = (uint8_t)((size >> 16) & 0xff);
                buf[8] = (uint8_t)((size >> 8) & 0xff);
                buf[9] = (uint8_t)(size & 0xff);
                pos = 10;
            }

            if (m_pThis->m_masked) {
                buf[1] |= 0x80;

                uint32_t r = 0;
                while (r == 0)
                    r = rand();

                m_mask = r;

                memcpy(buf + pos, &r, sizeof(r));
                pos += 4;
            }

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
        {
            m_body = m_pThis->m_message->ensure_body();
            m_zip = m_body;
            m_flush_tail = m_wss ? m_wss->m_flushTail.load() : nullptr;
            init(head);
        }

        ON_STATE(asyncReadFrom, head)
        {
            return m_stm->readBuffer(2, m_buffer, next(extHead));
        }

        ON_STATE(asyncReadFrom, extHead)
        {
            if (n.is_return_null()) {
                m_pThis->m_error = 1001;
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PAYLOAD").with_message("WebSocketMessage: payload processing failed.");
            }

            uint8_t ch;
            int32_t sz = 0;

            Buffer* buf = Buffer::Cast(m_buffer);
            const uint8_t* data = buf->data();

            ch = data[0];
            if (ch & 0x40) {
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
            } else if (ch & 0x70) {
                m_pThis->m_error = 1007;
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PAYLOAD").with_message("WebSocketMessage: non-zero RSV values.");
            }

            m_fin = (ch & 0x80) != 0;

            if (m_fragmented) {
                if ((ch & 0x0f) != WebSocket_base::C_CONTINUE) {
                    m_pThis->m_error = 1007;
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PAYLOAD").with_message("WebSocketMessage: payload processing failed.");
                }
            } else
                m_pThis->set_type(ch & 0x0f);

            ch = data[1];

            if (m_fragmented) {
                if (m_masked != (m_pThis->m_masked = (ch & 0x80) != 0)) {
                    m_pThis->m_error = 1007;
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PAYLOAD").with_message("WebSocketMessage: payload processing failed.");
                }
            } else
                m_masked = m_pThis->m_masked = (ch & 0x80) != 0;

            if (m_masked)
                sz += 4;

            m_size = ch & 0x7f;
            if (m_size == 126)
                sz += 2;
            else if (m_size == 127)
                sz += 8;

            m_buffer = obj_ptr<Buffer_base>();
            if (sz)
                return m_stm->readBuffer(sz, m_buffer, next(extReady));

            return next(copy);
        }

        ON_STATE(asyncReadFrom, extReady)
        {
            if (n.is_return_null()) {
                m_pThis->m_error = 1007;
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PAYLOAD").with_message("WebSocketMessage: payload processing failed.");
            }

            Buffer* buf = Buffer::Cast(m_buffer);
            const uint8_t* data = buf->data();
            int32_t pos = 0;

            if (m_size == 126) {
                m_size = ((uint32_t)data[0] << 8) + data[1];
                pos += 2;
            } else if (m_size == 127) {
                m_size = ((int64_t)data[0] << 56) + ((int64_t)data[1] << 48) + ((int64_t)data[2] << 40) + ((int64_t)data[3] << 32) + ((int64_t)data[4] << 24) + ((int64_t)data[5] << 16) + ((int64_t)data[6] << 8) + (int64_t)data[7];
                pos += 8;
            }

            if (m_masked)
                memcpy(&m_mask, data + pos, 4);

            m_buffer = obj_ptr<Buffer_base>();
            return next(copy);
        }

        ON_STATE(asyncReadFrom, copy)
        {
            if (m_fullsize + m_size > m_pThis->m_maxSize) {
                m_pThis->m_error = 1009;
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PAYLOAD").with_message("WebSocketMessage: Message Too Big.");
            }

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
        bool m_fin;
        bool m_masked;
        bool m_fragmented;
        int64_t m_size;
        int64_t m_fullsize;
        uint32_t m_mask;
        bool m_take_over;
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

    body->rewind();

    obj_ptr<Buffer_base> data;
    obj_ptr<Buffer_base> all;
    result_t hr = body->readAll(all, NULL);
    if (!hr.is_return_null())
        data = all;
    if (hr.is_return_null() || !data)
        return result_t::return_null();
    if (hr.failed())
        return hr;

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
