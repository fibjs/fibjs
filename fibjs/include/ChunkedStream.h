/*
 * ChunkedStream.h
 *
 *  Created on: Jan 1, 2024
 *      Author: lion
 */

#pragma once

#include "ifs/Stream.h"
#include "ifs/BufferedStream.h"
#include "ifs/io.h"
#include "Buffer.h"
#include "parse.h"
#include "AsyncStream.h"
#include "Headers.h"

namespace fibjs {

inline result_t http_message_overflow(const char* message)
{
    return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message(message);
}

class ChunkedStream : public AsyncStream<Stream_base> {
public:
    ChunkedStream(BufferedStream_base* stm, int32_t maxChunkSize, int32_t maxBodySize, Headers* trailers = nullptr)
        : m_stm(stm)
        , m_maxChunkSize(maxChunkSize)
        , m_maxBodySize(maxBodySize)
        , m_trailers(trailers)
    {
    }

public:
    // Stream_base
    virtual result_t get_fd(int32_t& retVal)
    {
        return result_t::invalid_call();
    }

    virtual result_t readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
    {
        class asyncReadFrom : public AsyncState {
        public:
            asyncReadFrom(ChunkedStream* pThis, int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
                : AsyncState(ac)
                , m_pThis(pThis)
                , m_bytes(bytes)
                , m_retVal(retVal)
            {
                init(chunk_head);
            }

            ON_STATE(asyncReadFrom, chunk_head)
            {
                return m_pThis->m_stm->readLine(64, m_strLine, next(chunk_body));
            }

            ON_STATE(asyncReadFrom, chunk_body)
            {
                _parser p(m_strLine);
                char ch;
                uint64_t usz = 0;

                p.skipSpace();

                if (!qisxdigit(p.get()))
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP_INVALID_CHUNK").with_message("HttpMessage: bad chunk size.");

                while (qisxdigit(ch = p.get())) {
                    usz = (usz << 4) | (uint64_t)qhex(ch);
                    if (usz > (uint64_t)INT32_MAX)
                        return http_message_overflow("HttpMessage: chunk is too huge.");
                    p.skip();
                }

                int64_t sz = (int64_t)usz;

                if (sz > 0) {
                    if (sz > (int64_t)m_pThis->m_maxChunkSize * 1024 * 1024)
                        return http_message_overflow("HttpMessage: chunk is too huge.");

                    if (sz > INT64_MAX - m_pThis->m_contentLength)
                        return http_message_overflow("HttpMessage: body is too huge.");
                    m_pThis->m_contentLength += sz;
                    if (m_pThis->m_maxBodySize >= 0
                        && m_pThis->m_contentLength > (int64_t)m_pThis->m_maxBodySize * 1024 * 1024)
                        return http_message_overflow("HttpMessage: body is too huge.");

                    return m_pThis->m_stm->readBuffer((int32_t)sz, m_chunkBuf, next(chunk_body_end));
                }

                return m_pThis->m_stm->readLine(64, m_strLine, next(chunk_end));
            }

            ON_STATE(asyncReadFrom, chunk_body_end)
            {
                // the chunk body is the accumulator the next readBuffer serves
                m_pThis->m_data = m_chunkBuf;
                return m_pThis->m_stm->readLine(64, m_strLine, next(read));
            }

            ON_STATE(asyncReadFrom, read)
            {
                return m_pThis->readBuffer(m_bytes, m_retVal, next());
            }

            ON_STATE(asyncReadFrom, chunk_end)
            {
                if (m_pThis->m_trailers && m_strLine.length() > 0) {
                    // Parse trailer header line
                    _parser p(m_strLine);
                    int32_t p2;

                    p.skipWord(':');
                    p2 = p.pos;
                    if (p2 > 0 && p.want(':')) {
                        p.skipSpace();
                        m_pThis->m_trailers->append_string(
                            p.string, p2, p.now(), p.left());
                    }

                    // Read next trailer line: re-enter this state through a
                    // ticket. Passing `this` would dispatch straight into a
                    // machine that is already running (the phase lock rejects
                    // a non-initial post()).
                    return m_pThis->m_stm->readLine(64, m_strLine, next(chunk_end));
                }
                return next(result_t::return_null());
            }

        public:
            exlib::string m_strLine;
            obj_ptr<ChunkedStream> m_pThis;
            int32_t m_bytes;
            obj_ptr<Buffer_base>& m_retVal;
            obj_ptr<Buffer_base> m_chunkBuf;
        };

        if (m_data) {
            Buffer* buf = m_data.As<Buffer>();
            size_t bufLen = buf->length();
            size_t avail = m_pos <= bufLen ? bufLen - m_pos : 0;
            size_t take;

            if (bytes < 0)
                take = avail;
            else if ((size_t)bytes > avail)
                take = avail;
            else
                take = (size_t)bytes;

            retVal = take < bufLen ? new Buffer(buf->data() + m_pos, take) : buf;
            m_pos += take;

            if (m_pos == bufLen) {
                m_data.Release();
                m_pos = 0;
            }

            return result_t();
        }

        return (new asyncReadFrom(this, bytes, retVal, std::move(ac)))->post(result_t());
    }

    virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac)
    {
        return result_t::invalid_call();
    }

    virtual result_t flush(AsyncHandle ac)
    {
        return result_t::invalid_call();
    }

    virtual result_t close(AsyncHandle ac)
    {
        return result_t::invalid_call();
    }

public:
    obj_ptr<BufferedStream_base> m_stm;
    int32_t m_maxChunkSize;
    int32_t m_maxBodySize;
    obj_ptr<Headers> m_trailers;

    int64_t m_contentLength = 0;

    obj_ptr<Buffer_base> m_data;
    size_t m_pos = 0;
};

}
