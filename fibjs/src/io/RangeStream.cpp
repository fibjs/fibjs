/**
 * @author gmxyb
 * @email gmxyb@163.com
 * @create date 2020-08-24 17:49:40
 * @modify date 2020-08-24 17:49:40
 * @desc File Range R/W strem
 */

#include "object.h"
#include "RangeStream.h"
#include "FileStream.h"
#include "Buffer.h"
#include "BufferedStream.h"
#include "TLSSocket.h"
#include "ifs/SeekableStream.h"
#include "ifs/Socket.h"
#include <limits>

namespace fibjs {

// follow HTTP 206 Range Request RFC, but should cut off `bytes=` token firstly
// @see https://tools.ietf.org/html/rfc7233
static bool parse_range_pos(const exlib::string& s, int64_t& v)
{
    const int64_t max = std::numeric_limits<int64_t>::max();

    if (s.empty())
        return false;

    v = 0;

    for (size_t i = 0; i < s.length(); i++) {
        char c = s[i];
        if (c < '0' || c > '9')
            return false;

        int32_t d = c - '0';
        if (v > (max - d) / 10)
            return false;

        v = v * 10 + d;
    }

    return true;
}

range_parse_result parse_range(const exlib::string& range, int64_t size,
    bool clamp_end, int64_t& begin, int64_t& end)
{
    size_t b = 0;
    size_t e = range.length();

    if (size < 0)
        size = 0;

    while (b < e && (range[b] == ' ' || range[b] == '\t'))
        b++;
    while (e > b && (range[e - 1] == ' ' || range[e - 1] == '\t'))
        e--;

    exlib::string spec = range.substr(b, e - b);

    if (spec.find(',') != exlib::string::npos)
        return range_parse_result::unsupported;

    size_t dash = spec.find('-');
    if (dash == exlib::string::npos)
        return range_parse_result::invalid;
    if (spec.find('-', dash + 1) != exlib::string::npos)
        return range_parse_result::invalid;

    exlib::string first = spec.substr(0, dash);
    exlib::string last = spec.substr(dash + 1);

    if (first.empty() && last.empty())
        return range_parse_result::invalid;

    if (first.empty()) {
        int64_t suffix;

        if (!parse_range_pos(last, suffix))
            return range_parse_result::invalid;
        if (suffix == 0 || size == 0)
            return range_parse_result::unsatisfiable;

        if (suffix >= size)
            begin = 0;
        else
            begin = size - suffix;
        end = size;

        return range_parse_result::ok;
    }

    int64_t first_pos;

    if (!parse_range_pos(first, first_pos))
        return range_parse_result::invalid;

    if (first_pos >= size)
        return range_parse_result::unsatisfiable;

    if (last.empty()) {
        begin = first_pos;
        end = size;
        return range_parse_result::ok;
    }

    int64_t last_pos;

    if (!parse_range_pos(last, last_pos))
        return range_parse_result::invalid;
    if (last_pos < first_pos)
        return range_parse_result::unsatisfiable;

    begin = first_pos;

    if (last_pos >= size) {
        if (!clamp_end)
            return range_parse_result::unsatisfiable;
        end = size;
    } else
        end = last_pos + 1;

    return range_parse_result::ok;
}

result_t _parseRange(exlib::string range, int64_t fsize, int64_t& bpos, int64_t& epos)
{
    int64_t begin, end;
    range_parse_result r = parse_range(range, fsize, false, begin, end);

    if (r == range_parse_result::ok) {
        bpos = begin;
        epos = end;
        return result_t();
    }

    if (r == range_parse_result::unsupported)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_RANGE").with_message("Parse Range-String Error, unexpected token ','!");

    if (r == range_parse_result::invalid) {
        if (range.find('-') == exlib::string::npos)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_RANGE").with_message("Parse Range-String Error, expect next token '-'!");

        if (range == "-")
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_RANGE").with_message("Parse Range-String Error, first-byte-pos required!");

        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_RANGE").with_message("Parse Range-String Error, invalid byte-range-spec '" + range + "'!");
    }

    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_RANGE").with_message("Parse Range-String Error, invalid range string '" + range + "' which is out of file size range!");
}

result_t RangeStream_base::_new(SeekableStream_base* stm, exlib::string range, obj_ptr<RangeStream_base>& retVal, v8::Local<v8::Object> This)
{
    int64_t sz, begin, end;
    stm->size(sz);

    result_t hr = _parseRange(range, sz, begin, end);
    if (hr.failed())
        return hr;

    retVal = new RangeStream(stm, begin, end);

    return result_t();
}

result_t RangeStream_base::_new(SeekableStream_base* stm, int64_t begin, int64_t end, obj_ptr<RangeStream_base>& retVal, v8::Local<v8::Object> This)
{
    if (begin < 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("'begin' must be non-negative integer!");

    int64_t sz;
    stm->size(sz);

    if (begin > sz)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("'begin' cannot be greater than stream’s size");

    retVal = new RangeStream(stm, begin, end);
    return result_t();
}
result_t RangeStream_base::_new(Stream_base* stm, int64_t end, obj_ptr<RangeStream_base>& retVal, v8::Local<v8::Object> This)
{
    if (end < 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("'end' must be non-negative integer!");

    // if the passed stream is a SeekableStream, use seekable mode with begin=0
    obj_ptr<SeekableStream_base> seekable = SeekableStream_base::getInstance(stm);
    if (seekable) {
        retVal = new RangeStream(seekable, 0, end);
    } else {
        retVal = new RangeStream(stm, end);
    }

    return result_t();
}
RangeStream::RangeStream(SeekableStream_base* stream, int64_t begin, int64_t end)
    : m_seekable(true)
{
    m_stream = stream;
    b_pos = begin;
    e_pos = end;

    real_pos = b_pos;
}

RangeStream::RangeStream(Stream_base* stream, int64_t end)
    : m_seekable(false)
{
    m_raw_stream = stream;
    b_pos = 0;
    e_pos = end;
    real_pos = 0;
}

FileStream* RangeStream::fileStream(obj_ptr<SeekableStream_base>& hold)
{
    if (!m_seekable)
        return nullptr;

    hold = m_stream.load();
    if (!hold)
        return nullptr;

    FileStream_base* fileBase = FileStream_base::getInstance(hold);
    return fileBase ? static_cast<FileStream*>(fileBase) : nullptr;
}

bool RangeStream::isOpenReady(int32_t& fd)
{
    obj_ptr<SeekableStream_base> hold;
    FileStream* file = fileStream(hold);
    return file ? file->isOpenReady(fd) : false;
}

void RangeStream::onOpenEventPosted()
{
    obj_ptr<SeekableStream_base> hold;
    if (FileStream* file = fileStream(hold))
        file->markOpenAvailable();
}

result_t RangeStream::checkOpen()
{
    if (isOpenPending())
        return file_not_open();

    obj_ptr<SeekableStream_base> hold;
    if (FileStream* file = fileStream(hold))
        return file->checkOpen();

    return result_t();
}

result_t RangeStream::get_fd(int32_t& retVal)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_seekable) {
        obj_ptr<SeekableStream_base> stream = m_stream.load();
        if (!stream)
            return result_t::closed();
        return stream->get_fd(retVal);
    } else {
        obj_ptr<Stream_base> stream = m_raw_stream.load();
        if (!stream)
            return result_t::closed();
        return stream->get_fd(retVal);
    }
}

result_t RangeStream::readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_seekable) {
        obj_ptr<SeekableStream_base> stream = m_stream.load();
        if (!stream)
            return result_t::closed();

        if ((e_pos >= 0 && e_pos < real_pos) || b_pos > real_pos)
            return result_t::return_null();

        class asyncRead : public AsyncState {
        public:
            asyncRead(RangeStream* pThis, obj_ptr<SeekableStream_base> stream, AsyncHandle ac, int32_t bytes, obj_ptr<Buffer_base>& retVal)
                : AsyncState(ac)
                , m_pThis(pThis)
                , m_stream(stream)
                , m_bytes(bytes)
                , m_retVal(retVal)
            {
                int64_t pos;
                if (m_stream->tell(pos).failed())
                    pos = m_pThis->real_pos;
                m_c_pos_snap = pos;

                if (m_c_pos_snap != m_pThis->real_pos)
                    m_stream->seek(m_pThis->real_pos, fs_base::C_SEEK_SET);

                init(read);
            }

        public:
            ON_STATE(asyncRead, read)
            {
                int64_t end_pos = m_pThis->e_pos;
                if (end_pos < 0)
                    end_pos = m_pThis->valid_end();

                int64_t rest_sz = end_pos - m_pThis->real_pos;

                if (m_bytes < 0 || (int64_t)m_bytes > rest_sz) {
                    if (rest_sz > (int64_t)INT32_MAX)
                        return m_stream->readBuffer(INT32_MAX, m_retVal, next(ready));
                    return m_stream->readBuffer((int32_t)rest_sz, m_retVal, next(ready));
                } else
                    return m_stream->readBuffer(m_bytes, m_retVal, next(ready));
            }

            ON_STATE(asyncRead, ready)
            {
                if (n.ok() && !n.is_return_null()) {
                    int32_t len = Buffer::Cast(m_retVal)->length();
                    m_pThis->real_pos += len;
                }

                result_t hr = m_stream->seek(m_c_pos_snap, fs_base::C_SEEK_SET);

                if (!n.is_return_null() || hr.failed())
                    return next(hr);
                else
                    return next(n);
            }

        private:
            obj_ptr<RangeStream> m_pThis;
            obj_ptr<SeekableStream_base> m_stream;
            int32_t m_bytes;
            obj_ptr<Buffer_base>& m_retVal;

            int64_t m_c_pos_snap;
        };

        if (ac.isSync())
            return result_t::nosync();

        return (new asyncRead(this, stream, std::move(ac), bytes, retVal))->post(result_t());
    } else {
        obj_ptr<Stream_base> stream = m_raw_stream.load();
        if (!stream)
            return result_t::closed();

        int64_t rest_sz = e_pos - real_pos;
        if (rest_sz <= 0)
            return result_t::return_null();

        class asyncReadRaw : public AsyncState {
        public:
            asyncReadRaw(RangeStream* pThis, obj_ptr<Stream_base> stream, AsyncHandle ac, int32_t bytes, obj_ptr<Buffer_base>& retVal)
                : AsyncState(ac)
                , m_pThis(pThis)
                , m_stream(stream)
                , m_bytes(bytes)
                , m_retVal(retVal)
            {
                init(read);
            }

        public:
            ON_STATE(asyncReadRaw, read)
            {
                int64_t rest_sz = m_pThis->e_pos - m_pThis->real_pos;
                if (rest_sz <= 0)
                    return next(result_t::return_null());

                int32_t to_read = (m_bytes < 0 || (int64_t)m_bytes > rest_sz) ? (rest_sz > (int64_t)INT32_MAX ? INT32_MAX : (int32_t)rest_sz) : m_bytes;
                return m_stream->readBuffer(to_read, m_retVal, next(ready));
            }

            ON_STATE(asyncReadRaw, ready)
            {
                if (n.ok() && !n.is_return_null()) {
                    int32_t len = Buffer::Cast(m_retVal)->length();
                    m_pThis->real_pos += len;
                }
                return next(n);
            }

        private:
            obj_ptr<RangeStream> m_pThis;
            obj_ptr<Stream_base> m_stream;
            int32_t m_bytes;
            obj_ptr<Buffer_base>& m_retVal;
        };

        if (ac.isSync())
            return result_t::nosync();

        return (new asyncReadRaw(this, stream, std::move(ac), bytes, retVal))->post(result_t());
    }
}

int64_t RangeStream::get_c_pos()
{
    if (!m_seekable)
        return real_pos;

    obj_ptr<SeekableStream_base> stream = m_stream.load();
    if (!stream)
        return real_pos;

    int64_t pos;
    if (stream->tell(pos).failed())
        return real_pos;
    return pos;
}

int64_t RangeStream::valid_end()
{
    if (!m_seekable)
        return e_pos;

    obj_ptr<SeekableStream_base> stream = m_stream.load();
    if (!stream)
        return e_pos;

    int64_t sz;
    if (stream->size(sz).failed())
        return e_pos;

    if (e_pos < 0)
        return sz;

    return sz > e_pos ? e_pos : sz;
}

int64_t RangeStream::valid_start()
{
    return b_pos > 0 ? b_pos : 0;
}

result_t RangeStream::writeBuffer(Buffer_base* data, AsyncHandle ac)
{
    return result_t::invalid_call();
}

result_t RangeStream::flush(AsyncHandle ac)
{
    return result_t();
}

result_t RangeStream::close(AsyncHandle ac)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;
    releaseKeepAlive();

    m_stream = nullptr;
    m_raw_stream = nullptr;

    return result_t();
}

static void cancel_pending_read(Stream_base* stm)
{
    if (!stm)
        return;

    Socket_base* sock = Socket_base::getInstance(stm);
    if (sock) {
        sock->abort();
        return;
    }

    RangeStream* range = dynamic_cast<RangeStream*>(stm);
    if (range) {
        range->cancelPendingRead();
        return;
    }

    BufferedStream* buffered = dynamic_cast<BufferedStream*>(stm);
    if (buffered) {
        cancel_pending_read(buffered->m_stm);
        return;
    }

    TLSSocket* tls = dynamic_cast<TLSSocket*>(stm);
    if (tls) {
        obj_ptr<Stream_base> inner = tls->stream_snapshot();
        if (inner)
            cancel_pending_read(inner.get());
    }
}

void RangeStream::cancelPendingRead()
{
    if (m_seekable) {
        obj_ptr<SeekableStream_base> stream = m_stream.load();
        cancel_pending_read(stream);
    } else {
        obj_ptr<Stream_base> stream = m_raw_stream.load();
        cancel_pending_read(stream);
    }
}

result_t RangeStream::seek(int64_t offset, int32_t whence)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (!m_seekable)
        return result_t::invalid_call();

    int64_t end = e_pos >= 0 ? e_pos : valid_end();

    switch (whence) {
    case fs_base::C_SEEK_SET:
        offset += b_pos;
        break;
    case fs_base::C_SEEK_CUR:
        offset += real_pos;
        break;
    case fs_base::C_SEEK_END:
        offset += end;
        break;
    default:
        return result_t::invalid_arg();
    }

    if (offset < b_pos || offset > end)
        return result_t::out_of_range();

    real_pos = offset;

    return result_t();
}

result_t RangeStream::stat(obj_ptr<Stat_base>& retVal, AsyncHandle ac)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (!m_seekable)
        return result_t::invalid_call();

    obj_ptr<SeekableStream_base> stream = m_stream.load();
    if (!stream)
        return result_t::closed();

    if (ac.isSync())
        return result_t::nosync();

    class asyncStat : public AsyncState {
    public:
        asyncStat(RangeStream* pThis, obj_ptr<SeekableStream_base> stream, AsyncHandle ac, obj_ptr<Stat_base>& retVal)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_stream(stream)
            , m_retVal(retVal)
        {
            init(stat);
        }

    public:
        ON_STATE(asyncStat, stat)
        {
            return m_stream->stat(m_retVal, next(stat_ok));
        }

        ON_STATE(asyncStat, stat_ok)
        {
            obj_ptr<Stat> st = new Stat();
            st->init(m_retVal);
            m_pThis->size(st->size);

            m_retVal = st;

            return next();
        }

    private:
        obj_ptr<RangeStream> m_pThis;
        obj_ptr<SeekableStream_base> m_stream;
        obj_ptr<Stat_base>& m_retVal;
    };

    return (new asyncStat(this, stream, std::move(ac), retVal))->post(result_t());
}

result_t RangeStream::tell(int64_t& retVal)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_seekable) {
        if (!m_stream.load())
            return result_t::closed();
    } else {
        if (!m_raw_stream.load())
            return result_t::closed();
    }

    retVal = real_pos - b_pos;

    return result_t();
}

result_t RangeStream::rewind()
{
    if (!m_seekable)
        return result_t::invalid_call();

    return seek(0, fs_base::C_SEEK_SET);
}

result_t RangeStream::size(int64_t& retVal)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_seekable) {
        if (!m_stream.load())
            return result_t::closed();
        retVal = valid_end() - valid_start();
    } else {
        if (!m_raw_stream.load())
            return result_t::closed();
        retVal = e_pos;
    }

    return result_t();
}

result_t RangeStream::readAll(obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    return readBuffer(-1, retVal, std::move(ac));
}

result_t RangeStream::truncate(int64_t bytes, AsyncHandle ac)
{
    return result_t::invalid_call();
}

result_t RangeStream::eof(bool& retVal)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    if (m_seekable) {
        if (!m_stream.load())
            return result_t::closed();
        retVal = get_c_pos() >= valid_end();
    } else {
        if (!m_raw_stream.load())
            return result_t::closed();
        retVal = real_pos >= e_pos;
    }

    return result_t();
}

result_t RangeStream::get_rangeBegin(int64_t& retVal)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    retVal = b_pos;
    return result_t();
}

result_t RangeStream::get_rangeEnd(int64_t& retVal)
{
    result_t open_hr = checkOpen();
    if (open_hr.failed())
        return open_hr;

    retVal = e_pos >= 0 ? e_pos : valid_end();
    return result_t();
}
}
