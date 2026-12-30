/*
 * ZlibStream.h
 *
 *  Created on: Oct 26, 2017
 *      Author: lion
 */

#pragma once

#include "ifs/zlib.h"
#include "Buffer.h"
#include "CodecUtils.h"
#include "MemoryStream.h"
#include <zlib/include/zlib.h>
#include "AsyncStream.h"

namespace fibjs {

#define ZLIB_CHUNK 1024

// Window bits constants for different compression formats
#define GZIP_WINDOW_BITS (MAX_WBITS + 16) // 15 + 16 = 31 for GZIP format
#define RAW_WINDOW_BITS (-MAX_WBITS) // -15 for raw deflate format
#define ZLIB_WINDOW_BITS MAX_WBITS // 15 for standard zlib format
#define UNZIP_WINDOW_BITS (MAX_WBITS + 32) // 15 + 32 = 47 for auto-detect format

// Default compression parameters
#define DEFAULT_MEM_LEVEL 8 // Default memory level for deflate

// GZIP header magic numbers
#define GZIP_HEADER_ID1 0x1f
#define GZIP_HEADER_ID2 0x8b

class ZlibStream : public AsyncStream<Stream_base> {
private:
    class asyncWrite : public AsyncState {
    public:
        asyncWrite(ZlibStream* pThis, Stream_base* stm, Buffer_base* data, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_stm(stm)
            , m_flush(Z_NO_FLUSH)
        {
            m_data = Buffer::Cast(data);
            m_dataLen = m_data->length();
            m_pos = 0;
            next_chunk();

            init(process);
        }

        asyncWrite(ZlibStream* pThis, Stream_base* stm, int32_t flush, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_stm(stm)
            , m_flush(flush)
        {
            m_dataLen = 0;
            m_pos = 0;
            pThis->strm.avail_in = 0;
            pThis->strm.next_in = (unsigned char*)m_strBuf.c_str();

            init(process);
        }

        void next_chunk()
        {
            size_t remain = m_dataLen - m_pos;
            size_t chunk = remain > (size_t)(1 << 30) ? (size_t)(1 << 30) : remain;
            const uint8_t* base = m_data ? m_data->data() : nullptr;
            m_pThis->strm.avail_in = (uInt)chunk;
            m_pThis->strm.next_in = (unsigned char*)(base ? base + m_pos : nullptr);
            m_pos += chunk;
        }

        ON_STATE(asyncWrite, process)
        {
            int32_t err;

            if (m_flush == Z_NO_FLUSH && m_pThis->strm.avail_in == 0 && m_pos < m_dataLen)
                next_chunk();

            err = m_pThis->do_process(m_flush);
            if (err != Z_OK && err != Z_BUF_ERROR) {
                // Node.js exposes the zlib error constant as the code. The
                // message stays zError(err): strm.msg is not always a valid
                // null-terminated string here.
                const char* code = err == Z_DATA_ERROR ? "Z_DATA_ERROR"
                    : (err == Z_STREAM_ERROR ? "Z_STREAM_ERROR"
                    : (err == Z_MEM_ERROR ? "Z_MEM_ERROR" : nullptr));

                if (code)
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code(code).with_message(zError(err));

                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_ZLIB_ERROR").with_message(zError(err));
            }

            // A decompressor that is being finished without ever reaching the
            // end of the stream was fed truncated input. Node.js rejects that
            // with Z_BUF_ERROR instead of handing back the partial output, so a
            // caller cannot mistake a cut-off message for a complete one.
            if (m_flush == Z_FINISH && !m_pThis->is_ended()) {
                const char* name = zError(Z_BUF_ERROR);

                return result_t::make(CALL_E_INVALID_DATA)
                    .with_type_name(errtype::kError)
                    .with_code("Z_BUF_ERROR")
                    .with_message(name);
            }

            if (m_pThis->strm.avail_out == ZLIB_CHUNK) {
                if (m_flush == Z_NO_FLUSH && m_pos < m_dataLen) {
                    next_chunk();
                    return next(process);
                }
                return next();
            }

            if (m_pThis->strm.avail_in == 0 && m_flush == Z_NO_FLUSH) {
                if (m_pos < m_dataLen) {
                    next_chunk();
                    return next(process);
                }
                return next();
            }

            int32_t size = ZLIB_CHUNK - m_pThis->strm.avail_out;
            if (m_pThis->m_maxSize >= 0) {
                if (size > m_pThis->m_maxSize - m_pThis->m_dataSize)
                    return max_output_exceeded(m_pThis->m_maxSize);
                m_pThis->m_dataSize += size;
            }

            m_buffer = new Buffer((const char*)m_pThis->m_outBuffer, size);
            m_pThis->resetBuffer();
            // Re-enter this state after the write through a ticket: passing
            // `this` would dispatch into a machine that is already running.
            return m_stm->writeBuffer(m_buffer, next(process));
        }

    private:
        obj_ptr<ZlibStream> m_pThis;
        obj_ptr<Stream_base> m_stm;
        obj_ptr<Buffer_base> m_buffer;
        obj_ptr<Buffer> m_data;
        exlib::string m_strBuf;
        int32_t m_flush;
        size_t m_dataLen = 0;
        size_t m_pos = 0;
    };

public:
    ZlibStream(Stream_base* stm, int32_t maxSize = -1)
        : m_stm(stm)
        , m_maxSize(maxSize)
        , m_dataSize(0)
    {
        strm.zalloc = Z_NULL;
        strm.zfree = Z_NULL;
        strm.opaque = Z_NULL;

        resetBuffer();
    }

public:
    void resetBuffer()
    {
        strm.avail_out = ZLIB_CHUNK;
        strm.next_out = m_outBuffer;
    }

    void attach(Stream_base* stm)
    {
        m_stm = stm;
        m_dataSize = 0;
    }

public:
    // Stream_base
    result_t get_fd(int32_t& retVal)
    {
        return result_t::invalid_call();
    }

    result_t readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
    {
        return result_t::invalid_call();
    }

    result_t writeBuffer(Buffer_base* data, AsyncHandle ac)
    {
        return (new asyncWrite(this, m_stm, data, std::move(ac)))->post(result_t());
    }

    result_t flush(AsyncHandle ac)
    {
        return (new asyncWrite(this, m_stm, Z_SYNC_FLUSH, std::move(ac)))->post(result_t());
    }

    result_t close(AsyncHandle ac)
    {
        return (new asyncWrite(this, m_stm, Z_FINISH, std::move(ac)))->post(result_t());
    }

public:
    result_t process(Buffer_base* data, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
    {
        class asyncProcess : public AsyncState {
        public:
            asyncProcess(ZlibStream* pThis, Buffer_base* data, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
                : AsyncState(ac)
                , m_pThis(pThis)
                , m_data(data)
                , m_retVal(retVal)
            {
                m_stm = new MemoryStream();
                m_pThis->m_stm = m_stm;

                init(write);
            }

            ON_STATE(asyncProcess, write)
            {
                return m_pThis->writeBuffer(m_data, next(write_ok));
            }

            ON_STATE(asyncProcess, write_ok)
            {
                return m_pThis->close(next(read));
            }

            ON_STATE(asyncProcess, read)
            {
                m_stm->rewind();
                return m_stm->readAll(m_all, next(read_ok));
            }

            ON_STATE(asyncProcess, read_ok)
            {
                // MemoryStream::readAll reports "no bytes" as null, which suits
                // a plain stream but not a zlib round trip: Node.js returns an
                // empty Buffer for empty input (inflateSync(deflateSync(''))),
                // and a caller writing `result.length` would throw on null.
                if (!m_all)
                    m_all = new Buffer(NULL, 0);

                m_retVal = m_all;

                return next();
            }

        private:
            obj_ptr<ZlibStream> m_pThis;
            obj_ptr<Buffer_base> m_data;
            obj_ptr<Buffer_base>& m_retVal;
            obj_ptr<Buffer_base> m_all;
            obj_ptr<MemoryStream> m_stm;
        };

        return (new asyncProcess(this, data, retVal, std::move(ac)))->post(result_t());
    }

    result_t process(Buffer_base* data, AsyncHandle ac)
    {
        class asyncProcess : public AsyncState {
        public:
            asyncProcess(ZlibStream* pThis, Buffer_base* data, AsyncHandle ac)
                : AsyncState(ac)
                , m_pThis(pThis)
                , m_data(data)
            {
                init(write);
            }

            ON_STATE(asyncProcess, write)
            {
                return m_pThis->writeBuffer(m_data, next(write_ok));
            }

            ON_STATE(asyncProcess, write_ok)
            {
                return m_pThis->close(next());
            }

        private:
            obj_ptr<ZlibStream> m_pThis;
            obj_ptr<Buffer_base> m_data;
        };

        return (new asyncProcess(this, data, std::move(ac)))->post(result_t());
    }

    result_t process(Stream_base* src, AsyncHandle ac)
    {
        class asyncProcess : public AsyncState {
        public:
            asyncProcess(ZlibStream* pThis, Stream_base* src, AsyncHandle ac)
                : AsyncState(ac)
                , m_pThis(pThis)
                , m_src(src)
            {
                init(copy);
            }

            ON_STATE(asyncProcess, copy)
            {
                return m_src->copyTo(m_pThis, -1, m_size, next(copy_ok));
            }

            ON_STATE(asyncProcess, copy_ok)
            {
                return m_pThis->close(next());
            }

        private:
            obj_ptr<ZlibStream> m_pThis;
            obj_ptr<Stream_base> m_src;
            int64_t m_size;
        };

        return (new asyncProcess(this, src, std::move(ac)))->post(result_t());
    }

public:
    virtual int32_t do_process(int32_t flush)
    {
        return Z_OK;
    }
public:
    // Whether a decompressor has reached the end of its stream. A compressor
    // has no such state, so it reports true and the truncation check in the
    // write loop never fires for it.
    virtual bool is_ended() { return true; }
protected:
    z_stream strm;
    obj_ptr<Stream_base> m_stm;
    int32_t m_maxSize;
    int32_t m_dataSize;
    unsigned char m_outBuffer[ZLIB_CHUNK];
};

class def_base : public ZlibStream {
public:
    def_base(Stream_base* stm)
        : ZlibStream(stm)
    {
    }

    ~def_base()
    {
        deflateEnd(&strm);
    }

public:
    virtual int32_t do_process(int32_t flush)
    {
        ::deflate(&strm, flush);
        return Z_OK;
    }
};

class inf_base : public ZlibStream {
public:
    inf_base(Stream_base* stm, int32_t maxSize)
        : ZlibStream(stm, maxSize)
        , m_mode(INFLATE_MODE_UNKNOWN)
        , m_bytes_read(0)
    {
    }

    ~inf_base()
    {
        inflateEnd(&strm);
    }

public:
    virtual int32_t do_process(int32_t flush)
    {
        int32_t ret = ::inflate(&strm, flush);

        // Handle stream end normally
        if (ret == Z_STREAM_END) {
            m_ended = true;
            inflateReset(&strm);
            return Z_OK;
        }

        // For any error, return it immediately without trying to recover
        // This ensures strict format validation and compatibility with Node.js
        if (ret != Z_OK && ret != Z_BUF_ERROR && ret != Z_NEED_DICT) {
            return ret;
        }

        return ret;
    }

public:
    virtual bool is_ended() { return m_ended; }

protected:
    enum inflate_mode {
        INFLATE_MODE_UNKNOWN,
        INFLATE_MODE_GZIP,
        INFLATE_MODE_ZLIB,
        INFLATE_MODE_RAW
    };

    inflate_mode m_mode;
    int32_t m_bytes_read;
    bool m_ended = false;
};

class inf : public inf_base {
public:
    inf(Stream_base* stm, int32_t maxSize)
        : inf_base(stm, maxSize)
    {
        inflateInit(&strm);
    }
};

class def : public def_base {
public:
    def(Stream_base* stm, int32_t level = -1)
        : def_base(stm)
    {
        if (level < zlib_base::C_DEFAULT_COMPRESSION)
            level = zlib_base::C_DEFAULT_COMPRESSION;
        else if (level > zlib_base::C_BEST_COMPRESSION)
            level = zlib_base::C_BEST_COMPRESSION;

        deflateInit(&strm, level);
    }
};

class gunz : public inf_base {
public:
    gunz(Stream_base* stm, int32_t maxSize)
        : inf_base(stm, maxSize)
    {
        inflateInit2(&strm, GZIP_WINDOW_BITS);
    }
};

class gz : public def_base {
public:
    gz(Stream_base* stm, int32_t level = -1, int32_t strategy = Z_DEFAULT_STRATEGY,
        int32_t memLevel = DEFAULT_MEM_LEVEL)
        : def_base(stm)
    {
        if (level < zlib_base::C_DEFAULT_COMPRESSION)
            level = zlib_base::C_DEFAULT_COMPRESSION;
        else if (level > zlib_base::C_BEST_COMPRESSION)
            level = zlib_base::C_BEST_COMPRESSION;

        deflateInit2(&strm, level, Z_DEFLATED, GZIP_WINDOW_BITS, memLevel, strategy);
    }
};

class infraw : public inf_base {
public:
    infraw(Stream_base* stm, int32_t maxSize)
        : inf_base(stm, maxSize)
    {
        inflateInit2(&strm, RAW_WINDOW_BITS);
    }
};

class defraw : public def_base {
public:
    defraw(Stream_base* stm, int32_t level = -1)
        : def_base(stm)
    {
        if (level < zlib_base::C_DEFAULT_COMPRESSION)
            level = zlib_base::C_DEFAULT_COMPRESSION;
        else if (level > zlib_base::C_BEST_COMPRESSION)
            level = zlib_base::C_BEST_COMPRESSION;

        deflateInit2(&strm, level, Z_DEFLATED, RAW_WINDOW_BITS, DEFAULT_MEM_LEVEL, Z_DEFAULT_STRATEGY);
    }
};

class zip : public def_base {
public:
    zip(Stream_base* stm, int32_t level = -1)
        : def_base(stm)
    {
        if (level < zlib_base::C_DEFAULT_COMPRESSION)
            level = zlib_base::C_DEFAULT_COMPRESSION;
        else if (level > zlib_base::C_BEST_COMPRESSION)
            level = zlib_base::C_BEST_COMPRESSION;

        // Use standard deflate format (with zlib headers) for Node.js compatibility
        // This allows fibjs zip data to be decompressed by Node.js unzipSync
        deflateInit2(&strm, level, Z_DEFLATED, ZLIB_WINDOW_BITS, DEFAULT_MEM_LEVEL, Z_DEFAULT_STRATEGY);
    }
};

class unzip : public inf_base {
public:
    unzip(Stream_base* stm, int32_t maxSize)
        : inf_base(stm, maxSize)
        , m_auto_detect_init(false)
    {
        // Don't initialize zlib here - we'll do it after format detection
    }

public:
    virtual int32_t do_process(int32_t flush) override
    {
        // Auto-detect format on first call
        if (!m_auto_detect_init && strm.avail_in > 0) {
            if (!detect_and_init_format()) {
                return Z_DATA_ERROR;
            }
            m_auto_detect_init = true;
        }

        // If we still don't have format, return error
        if (!m_auto_detect_init) {
            return Z_DATA_ERROR;
        }

        return inf_base::do_process(flush);
    }

private:
    bool detect_and_init_format()
    {
        if (strm.avail_in < 1) {
            // Need at least 1 byte for format detection
            return false;
        }

        unsigned char* data = strm.next_in;

        // Check for GZIP format (0x1f, 0x8b)
        if (data[0] == GZIP_HEADER_ID1 && strm.avail_in >= 2 && data[1] == GZIP_HEADER_ID2) {
            // For GZIP format, we need at least the minimum header size (10 bytes)
            // to ensure it's a complete gzip header, not just the magic number
            if (strm.avail_in < 10) {
                // Incomplete gzip header - need more data
                // But since this is sync operation, we don't have more data coming
                // So we should reject incomplete headers to match Node.js behavior
                return false;
            }
            m_mode = INFLATE_MODE_GZIP;
            return inflateInit2(&strm, GZIP_WINDOW_BITS) == Z_OK;
        }

        // Check for zlib/deflate format (0x78, 0x9c or other valid combinations)
        if (data[0] == 0x78) {
            // For zlib format, we need at least 2 bytes for the header
            if (strm.avail_in < 2) {
                return false;
            }
            m_mode = INFLATE_MODE_ZLIB;
            return inflateInit2(&strm, ZLIB_WINDOW_BITS) == Z_OK;
        }

        // For Node.js compatibility, unzip should NOT handle deflateRaw format
        // Only support gzip and deflate (zlib) formats like Node.js unzipSync
        return false;
    }

private:
    bool m_auto_detect_init;
};

} /* namespace fibjs */
