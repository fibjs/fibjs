/*
 * MemoryStream.cpp
 *
 *  Created on: Jun 29, 2012
 *      Author: lion
 */

#include "object.h"
#include "ifs/io.h"
#include "MemoryStream.h"
#include "Stat.h"
#include "Buffer.h"

namespace fibjs {

result_t MemoryStream_base::_new(obj_ptr<MemoryStream_base>& retVal, v8::Local<v8::Object> This)
{
    retVal = new MemoryStream();
    return result_t();
}

result_t MemoryStream::get_fd(int32_t& retVal)
{
    return result_t::invalid_call();
}

result_t MemoryStream::readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal,
    AsyncHandle ac)
{
    // m_size is the buffered length, so the remaining bytes need no seek to the
    // end (two streambuf calls per read).
    int64_t p = m_buffer.tellg();
    int64_t sz = m_size - p;

    if (sz < 0)
        sz = 0;

    if (bytes >= 0 && (int64_t)bytes < sz)
        sz = (int64_t)bytes;

    if (sz <= 0)
        return result_t::return_null();

    // Read straight into the returned Buffer: going through a temporary
    // string cost an allocation and a full copy of the body on every read.
    obj_ptr<Buffer> buf = new Buffer(nullptr, (size_t)sz);

    m_buffer.read((char*)buf->data(), (std::streamsize)sz);

    int64_t got = (int64_t)m_buffer.gcount();
    if (got != sz) {
        if (got <= 0)
            return result_t::return_null();
        buf->resize((size_t)got);
    }

    m_buffer.seekp(m_buffer.tellg(), std::ios::beg);

    retVal = buf;
    return result_t();
}

result_t MemoryStream::readAll(obj_ptr<Buffer_base>& retVal,
    AsyncHandle ac)
{
    return readBuffer(-1, retVal, std::move(ac));
}

result_t MemoryStream::truncate(int64_t bytes, AsyncHandle ac)
{
    if (bytes < 0)
        return result_t::invalid_arg();

    std::string str = m_buffer.str();
    str.resize((size_t)bytes);
    m_buffer.str(str);

    if (bytes > 0)
        m_size = bytes;
    else
        m_size = 0;

    m_time.now();

    return result_t();
}

result_t MemoryStream::eof(bool& retVal)
{
    retVal = m_buffer.eof();
    return result_t();
}

result_t MemoryStream::flush(AsyncHandle ac)
{
    return result_t();
}

result_t MemoryStream::writeBuffer(Buffer_base* data, AsyncHandle ac)
{
    Buffer* buf = Buffer::Cast(data);

    writeRaw((const char*)buf->data(), buf->length());
    return result_t();
}

result_t MemoryStream::writeString(const exlib::string& data)
{
    writeRaw(data.c_str(), data.length());
    return result_t();
}

void MemoryStream::writeRaw(const char* data, size_t sz)
{
    int64_t sz1 = m_size;

    m_buffer.write(data, sz);
    m_buffer.seekg(m_buffer.tellp(), std::ios::beg);

    // A write at a rewound put position overwrites bytes instead of appending,
    // so the content length is the larger of the old length and the put
    // position reached by this write.
    int64_t pos = m_buffer.tellp();
    if (pos > m_size)
        m_size = pos;

    if (m_size > sz1)
        extMemory((int32_t)(m_size - sz1));

    m_time.now();
}

int64_t MemoryStream::readInto(char* dst, int64_t bytes)
{
    int64_t p = m_buffer.tellg();
    int64_t sz = m_size - p;

    if (sz < 0)
        sz = 0;

    if (bytes < 0 || bytes > sz)
        bytes = sz;

    if (bytes > 0) {
        m_buffer.read(dst, bytes);
        m_buffer.seekp(m_buffer.tellg(), std::ios::beg);
    }

    return bytes;
}

result_t MemoryStream::close(AsyncHandle ac)
{
    releaseKeepAlive();
    return result_t();
}

result_t MemoryStream::end_events_inline()
{
    m_finished = true;
    m_writeFinished = true;

    // post() is async through the event queue, so this only queues "finish" on
    // the event fiber: the listener runs after the caller yields, never inside
    // end(). This used to be hidden behind the async-pool round trip that end()
    // took; completing inline only removes the wait, not the delivery order.
    //
    // A memory stream is a buffer: end(data) appends and finishes on every
    // call (mq.Message relies on `end('b').end('c')` appending 'bc' and firing
    // finish per call), so it deliberately does not use the one-shot emitFinish.
    post("finish");

    // autoDestroy: end the read side (or a stream with no reader) together
    // with the write side; close() is a no-op here.
    if (m_autoDestroy && (m_readEnded || !reader) && claimDestroyed())
        emitClose(this);

    return result_t();
}

result_t MemoryStream::end(obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    retVal = this;
    return end_events_inline();
}

result_t MemoryStream::end(Buffer_base* data, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    retVal = this;

    if (data)
        writeBuffer(data, nullptr);

    return end_events_inline();
}

result_t MemoryStream::end(Buffer_base* data, exlib::string encoding, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    // the encoding is ignored for buffers
    return end(data, retVal, std::move(ac));
}

result_t MemoryStream::end(exlib::string data, exlib::string encoding, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    retVal = this;

    if (encoding.empty() || !qstricmp(encoding.c_str(), "utf8")
        || !qstricmp(encoding.c_str(), "utf-8"))
        writeString(data);
    else {
        obj_ptr<Buffer_base> buf;
        result_t hr = Buffer_base::from(data, encoding, buf);
        if (hr.failed())
            return hr;
        if (buf)
            writeBuffer(buf, nullptr);
    }

    return end_events_inline();
}

result_t MemoryStream::stat(obj_ptr<Stat_base>& retVal, AsyncHandle ac)
{
    obj_ptr<Stat> st = new Stat();

    st->init();
    st->m_isMemory = true;
    st->mtime = st->ctime = m_time;
    size(st->size);

    retVal = st;

    return result_t();
}

result_t MemoryStream::seek(int64_t offset, int32_t whence)
{
    if (whence < fs_base::C_SEEK_SET || whence > fs_base::C_SEEK_END)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("seek: invalid whence value %d.", whence).with_result(result_t::invalid_arg());

    int64_t p = m_buffer.tellg();
    m_buffer.seekg(0, std::ios::end);
    int64_t sz = m_buffer.tellg();

    if (whence == fs_base::C_SEEK_CUR)
        offset += p;
    else if (whence == fs_base::C_SEEK_END)
        offset += sz;

    if (offset < 0)
        offset = 0;
    else if (offset > sz)
        offset = sz;

    m_buffer.seekg((int64_t)offset, std::ios::beg);
    m_buffer.seekp((int64_t)offset, std::ios::beg);

    return result_t();
}

result_t MemoryStream::tell(int64_t& retVal)
{
    retVal = m_buffer.tellg();
    return result_t();
}

result_t MemoryStream::rewind()
{
    m_buffer.seekg(0, std::ios::beg);
    m_buffer.seekp(0, std::ios::beg);
    return result_t();
}

result_t MemoryStream::size(int64_t& retVal)
{
    retVal = m_size;
    return result_t();
}

result_t MemoryStream::setTime(date_t d)
{
    m_time = d;
    return result_t();
}

result_t MemoryStream::clone(obj_ptr<MemoryStream_base>& retVal)
{
    retVal = new CloneStream(m_buffer.str(), m_time);
    return result_t();
}

result_t MemoryStream::clear()
{
    rewind();
    m_buffer.str("");
    m_size = 0;

    m_time.now();

    return result_t();
}

} /* namespace fibjs */
