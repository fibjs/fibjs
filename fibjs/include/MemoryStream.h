/*
 * MemoryStream.h
 *
 *  Created on: Jun 29, 2012
 *      Author: lion
 */

#pragma once

#include "ifs/os.h"
#include "ifs/fs.h"
#include "ifs/MemoryStream.h"
#include <sstream>
#include "AsyncStream.h"

namespace fibjs {

class MemoryStream : public AsyncStream<MemoryStream_base> {
public:
    // Sequential, single-consumer stream over immutable bytes. The string form
    // owns a private copy; the Buffer form shares a read-only buffer (used by
    // the zip VFS cache) and every read copies bytes into a new writable Buffer.
    // Position/read/clear operations require external serialization: one stream
    // instance must not be read or cleared concurrently from multiple threads.
    class CloneStream : public AsyncStream<MemoryStream_base> {
    public:
        CloneStream(exlib::string buffer, date_t tm)
            : m_buffer(std::move(buffer))
            , m_time(tm)
            , m_pos(0)
        {
            extMemory((int32_t)m_buffer.length());
        }

        // Share an existing buffer instead of copying it: the zip VFS keeps
        // each entry's bytes in the cache and hands out a stream over them.
        CloneStream(obj_ptr<Buffer_base> buffer, date_t tm)
            : m_data(buffer)
            , m_time(tm)
            , m_pos(0)
        {
        }

    public:
        // Stream_base
        virtual result_t get_fd(int32_t& retVal);
        virtual result_t readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
        virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac);
        virtual result_t flush(AsyncHandle ac);
        virtual result_t close(AsyncHandle ac);

    public:
        // SeekableStream_base
        virtual result_t seek(int64_t offset, int32_t whence);
        virtual result_t tell(int64_t& retVal);
        virtual result_t rewind();
        virtual result_t size(int64_t& retVal);
        virtual result_t readAll(obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
        virtual result_t truncate(int64_t bytes, AsyncHandle ac);
        virtual result_t eof(bool& retVal);
        virtual result_t stat(obj_ptr<Stat_base>& retVal, AsyncHandle ac);

    public:
        // MemoryStream_base
        virtual result_t setTime(date_t d);
        virtual result_t clone(obj_ptr<MemoryStream_base>& retVal);
        virtual result_t clear();

    private:
        int64_t buffer_size() const
        {
            return m_data ? (int64_t)Buffer::Cast(m_data)->length() : (int64_t)m_buffer.length();
        }

    private:
        exlib::string m_buffer;
        obj_ptr<Buffer_base> m_data;
        date_t m_time;
        int32_t m_pos;
    };

public:
    MemoryStream()
    {
        m_time.now();
    }

public:
    // Stream_base
    virtual result_t get_fd(int32_t& retVal);
    virtual result_t readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac);
    virtual result_t flush(AsyncHandle ac);
    virtual result_t close(AsyncHandle ac);
    // A memory stream never blocks, so end() fills the buffer and runs the
    // finish bookkeeping inline; the generic path hands both to a pooled fiber
    // (a thread round trip, ~7us for a write that costs 0.2us).
    virtual result_t end(obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t end(Buffer_base* data, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t end(Buffer_base* data, exlib::string encoding, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t end(exlib::string data, exlib::string encoding, obj_ptr<Stream_base>& retVal, AsyncHandle ac);

    // Internal helpers for the in-memory fast paths (HTTP response assembly):
    // write already-encoded text and read straight into a caller buffer, so
    // the Buffer round trip (an allocation plus two copies) is skipped.
    result_t writeString(const exlib::string& data);
    int64_t readInto(char* dst, int64_t bytes);
    // Bytes currently buffered. Callers that may recycle an empty stream (see
    // Message::clear) use it to bound how much memory a kept stream can pin.
    int64_t buffered_size() const
    {
        return m_size;
    }

public:
    // SeekableStream_base
    virtual result_t seek(int64_t offset, int32_t whence);
    virtual result_t tell(int64_t& retVal);
    virtual result_t rewind();
    virtual result_t size(int64_t& retVal);
    virtual result_t readAll(obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    virtual result_t truncate(int64_t bytes, AsyncHandle ac);
    virtual result_t eof(bool& retVal);
    virtual result_t stat(obj_ptr<Stat_base>& retVal, AsyncHandle ac);

public:
    // MemoryStream_base
    virtual result_t setTime(date_t d);
    virtual result_t clone(obj_ptr<MemoryStream_base>& retVal);
    virtual result_t clear();

private:
    // The finish/autoDestroy steps of AsyncEndEmitter::emitEvents, run on the
    // caller's stack (close() is a no-op for this class).
    result_t end_events_inline();
    // Append already-encoded bytes at the put position; both write entry
    // points differ only in where the bytes come from.
    void writeRaw(const char* data, size_t sz);

private:
    std::stringstream m_buffer;
    date_t m_time;
    // Cached length of m_buffer. size() must not seek: the read position of the
    // stream is shared with concurrent readers (a buffered body is read from an
    // AsyncStreamReader running on a worker thread), and a size() that seeks to
    // the end and back corrupts the position under that concurrency.
    int64_t m_size = 0;
};

// Exact-type test for the in-memory fast paths (write, clear, send). The
// clone streams derive from MemoryStream_base too but keep their own storage,
// so this must not be an is-a test; typeid compares the type info directly and
// is cheaper than a dynamic_cast on these per-request paths.
inline bool is_memory_stream(Stream_base* s)
{
    return s != NULL && typeid(*s) == typeid(MemoryStream);
}

// Same test, already narrowed: the in-memory fast paths all take this shape.
inline MemoryStream* as_memory_stream(Stream_base* s)
{
    return is_memory_stream(s) ? static_cast<MemoryStream*>(s) : NULL;
}

} /* namespace fibjs */
