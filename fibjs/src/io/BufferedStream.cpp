/*
 * BufferedStream.cpp
 *
 *  Created on: Jun 11, 2012
 *      Author: lion
 */

#include "object.h"
#include "ifs/io.h"
#include "BufferedStream.h"
#include "Buffer.h"

namespace fibjs {

class asyncBuffer : public AsyncState {
public:
    asyncBuffer(BufferedStream* pThis, AsyncHandle ac)
        : AsyncState(ac)
        , m_streamEnd(false)
        , m_pThis(pThis)
    {
        init(read);
    }

    virtual result_t process(bool end)
    {
        return result_t::return_null();
    }

    ON_STATE(asyncBuffer, read)
    {
        result_t hr = process(m_streamEnd);
        if (m_pThis->m_pos == m_pThis->m_buf.length()) {
            m_pThis->m_buf.clear();
            m_pThis->m_pos = 0;
        }

        if (!hr.is_pending())
            return next(hr);

        return m_pThis->m_stm->readBuffer(-1, m_buf, next(ready));
    }

    ON_STATE(asyncBuffer, ready)
    {
        m_pThis->m_buf.clear();
        m_pThis->m_pos = 0;

        if (!n.is_return_null()) {
            m_buf->toString(m_pThis->m_buf);
            m_buf = obj_ptr<Buffer_base>();
        } else
            m_streamEnd = true;

        return next(read);
    }

public:
    bool m_streamEnd;
    obj_ptr<BufferedStream> m_pThis;
    obj_ptr<Buffer_base> m_buf;
};

result_t BufferedStream_base::_new(Stream_base* stm,
    obj_ptr<BufferedStream_base>& retVal,
    v8::Local<v8::Object> This)
{
    retVal = new BufferedStream(stm);
    return result_t();
}

result_t BufferedStream::get_fd(int32_t& retVal)
{
    return m_stm->get_fd(retVal);
}

result_t BufferedStream::readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal,
    AsyncHandle ac)
{
    class asyncRead : public asyncBuffer {
    public:
        asyncRead(BufferedStream* pThis, int32_t bytes,
            obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
            : asyncBuffer(pThis, std::move(ac))
            , m_bytes(bytes)
            , m_retVal(retVal)
        {
        }

        static result_t process(BufferedStream* pThis, int32_t bytes,
            obj_ptr<Buffer_base>& retVal, bool streamEnd)
        {
            size_t target = bytes > 0 ? (size_t)bytes : 0;
            size_t cur = pThis->m_strbuf.size();
            size_t n = cur < target ? target - cur : 0;
            size_t n1 = pThis->m_pos < pThis->m_buf.length() ? pThis->m_buf.length() - pThis->m_pos : 0;

            if (n > n1)
                n = n1;

            pThis->append(n);

            if (streamEnd || target == pThis->m_strbuf.size()) {
                exlib::string s = pThis->m_strbuf.str();

                if (s.length() == 0)
                    return result_t::return_null();

                retVal = new Buffer(s.c_str(), s.length());

                return result_t();
            }

            return result_t::pending();
        }

        virtual result_t process(bool streamEnd)
        {
            return process(m_pThis, m_bytes, m_retVal, streamEnd);
        }

    public:
        int32_t m_bytes;
        obj_ptr<Buffer_base>& m_retVal;
    };

    // 受控同步快路径（C 类例外，见审计报告 §3-C）：bytes < 0 且缓冲有数据时
    // 直接同步返回；否则先做一次预扫描（process），未凑齐再进 async 相位。
    if (bytes < 0) {
        size_t n = m_pos < m_buf.length() ? m_buf.length() - m_pos : 0;
        if (n > 0) {
            retVal = new Buffer(m_buf.c_str() + m_pos, n);
            m_pos += n;

            return result_t();
        } else
            return m_stm->readBuffer(bytes, retVal, std::move(ac));
    }

    result_t hr = asyncRead::process(this, bytes, retVal, false);
    if (!hr.is_pending())
        return hr;

    if (ac.isSync())
        return result_t::nosync();

    return (new asyncRead(this, bytes, retVal, std::move(ac)))->post(result_t());
}

result_t BufferedStream::writeBuffer(Buffer_base* data, AsyncHandle ac)
{
    return m_stm->writeBuffer(data, std::move(ac));
}

result_t BufferedStream::flush(AsyncHandle ac)
{
    return result_t();
}

result_t BufferedStream::close(AsyncHandle ac)
{
    releaseKeepAlive();
    return m_stm->close(std::move(ac));
}

result_t BufferedStream::readText(int32_t size, exlib::string& retVal,
    AsyncHandle ac)
{
    class asyncRead : public asyncBuffer {
    public:
        asyncRead(BufferedStream* pThis, int32_t size,
            exlib::string& retVal, AsyncHandle ac)
            : asyncBuffer(pThis, std::move(ac))
            , m_size(size)
            , m_retVal(retVal)
        {
        }

        static result_t process(BufferedStream* pThis, int32_t size,
            exlib::string& retVal, bool streamEnd)
        {
            if (size <= 0)
                return result_t::return_null();

            size_t target = (size_t)size;
            size_t cur = pThis->m_strbuf.size();
            size_t n = cur < target ? target - cur : 0;
            size_t n1 = pThis->m_pos < pThis->m_buf.length() ? pThis->m_buf.length() - pThis->m_pos : 0;

            if (n > n1)
                n = n1;

            pThis->append(n);

            if (streamEnd || target == pThis->m_strbuf.size()) {
                result_t hr = pThis->m_iconv.decode(pThis->m_strbuf.str(), retVal);
                if (hr.failed())
                    return hr;

                if (retVal.length() == 0)
                    return result_t::return_null();

                return result_t();
            }

            return result_t::pending();
        }

        virtual result_t process(bool streamEnd)
        {
            return process(m_pThis, m_size, m_retVal, streamEnd);
        }

    public:
        int32_t m_size;
        exlib::string& m_retVal;
    };

    result_t hr = asyncRead::process(this, size, retVal, false);
    if (!hr.is_pending())
        return hr;

    if (ac.isSync())
        return result_t::nosync();

    return (new asyncRead(this, size, retVal, std::move(ac)))->post(result_t());
}

result_t BufferedStream::readLine(int32_t maxlen, exlib::string& retVal,
    AsyncHandle ac)
{
    return readUntil(m_eol, maxlen, retVal, std::move(ac));
}

result_t BufferedStream::readLines(int32_t maxlines, std::vector<exlib::string>& retVal)
{
    result_t hr;
    exlib::string str;

    if (maxlines == 0)
        return result_t();

    while (true) {
        hr = ac_readLine(-1, str);

        if (hr.failed())
            return hr;
        if (hr.is_return_null())
            return result_t();

        retVal.push_back(str);
        if (maxlines > 0) {
            maxlines--;
            if (maxlines == 0)
                break;
        }
    }

    return result_t();
}

result_t BufferedStream::readUntil(exlib::string mk, int32_t maxlen,
    exlib::string& retVal, AsyncHandle ac)
{
    class asyncRead : public asyncBuffer {
    public:
        asyncRead(BufferedStream* pThis, exlib::string mk, int32_t maxlen,
            exlib::string& retVal, AsyncHandle ac)
            : asyncBuffer(pThis, std::move(ac))
            , m_mk(mk)
            , m_maxlen(maxlen)
            , m_retVal(
                  retVal)
        {
        }

        static result_t process(BufferedStream* pThis, exlib::string mk,
            int32_t maxlen, exlib::string& retVal, bool streamEnd)
        {
            size_t pos = pThis->m_pos;
            size_t mklen = mk.length();
            const char* mkstr = mk.c_str();
            const bool auto_cr = mklen == 0;

            if (mklen == 0) {
                mklen = 2;
                mkstr = "\r\n";
            }

            while ((pos < pThis->m_buf.length())
                && (pThis->m_temp < mklen)) {
                if (pThis->m_temp == 0) {
                    char ch = mkstr[0];

                    while (pos < pThis->m_buf.length()) {
                        char c = pThis->m_buf[pos++];
                        if (auto_cr && c == '\n') {
                            mklen = 1;
                            mkstr = "\n";
                            pThis->m_temp++;
                            break;
                        } else if (c == ch) {
                            pThis->m_temp++;
                            break;
                        }
                    }
                }

                if (pThis->m_temp > 0) {
                    while ((pos < pThis->m_buf.length())
                        && (pThis->m_temp < mklen)) {
                        if (pThis->m_buf[pos] != mkstr[pThis->m_temp]) {
                            pThis->m_temp = 0;
                            break;
                        }

                        pos++;
                        pThis->m_temp++;
                    }
                }
            }

            if (maxlen > 0
                && ((int64_t)pThis->m_strbuf.size() + (int64_t)(pos - pThis->m_pos)
                    > (int64_t)maxlen + (int64_t)mklen))
                return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("readUntil: input data too long");

            // A line that lies entirely in the current read buffer needs no
            // StringBuffer accumulation or charset conversion: copy the bytes
            // once, from the buffer to the result. This is the common case for
            // HTTP request lines and header fields.
            if (pThis->m_strbuf.size() == 0 && pThis->m_iconv.is_utf8()
                && (streamEnd || pThis->m_temp == mklen)) {
                bool matched = (pThis->m_temp == mklen);
                size_t len = pos - pThis->m_pos;

                if (matched)
                    len -= pThis->m_temp;
                if (len < 0)
                    len = 0;

                retVal.assign(pThis->m_buf.c_str() + pThis->m_pos, len);
                pThis->m_pos = pos;
                pThis->m_temp = 0;

                return (streamEnd && !matched && len == 0)
                    ? result_t::return_null()
                    : result_t();
            }

            pThis->append(pos - pThis->m_pos);

            if (streamEnd || (pThis->m_temp == mklen)) {
                result_t hr = pThis->m_iconv.decode(pThis->m_strbuf.str(), retVal);
                if (hr.failed())
                    return hr;

                if (pThis->m_temp == mklen) {
                    retVal.resize(retVal.length() - pThis->m_temp);
                    pThis->m_temp = 0;
                    return result_t();
                }

                pThis->m_temp = 0;
                return streamEnd && (retVal.length() == 0) ? result_t::return_null() : result_t();
            }

            return result_t::pending();
        }

        virtual result_t process(bool streamEnd)
        {
            return process(m_pThis, m_mk, m_maxlen, m_retVal, streamEnd);
        }

    public:
        exlib::string m_mk;
        int32_t m_maxlen;
        exlib::string& m_retVal;
    };

    result_t hr = asyncRead::process(this, mk, maxlen, retVal, false);
    if (!hr.is_pending())
        return hr;

    if (ac.isSync())
        return result_t::nosync();

    return (new asyncRead(this, mk, maxlen, retVal, std::move(ac)))->post(result_t());
}

result_t BufferedStream::writeText(exlib::string txt, int32_t& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    exlib::string strBuf;

    result_t hr = m_iconv.encode(txt, strBuf);
    if (hr.failed())
        return hr;

    if (strBuf.length() > (size_t)INT32_MAX)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("writeText: text is too large.");

    obj_ptr<Buffer_base> data = new Buffer(strBuf.c_str(), strBuf.length());
    retVal = (int32_t)strBuf.length();
    bool _retVal;
    return write(data, _retVal, std::move(ac));
}

result_t BufferedStream::writeLine(exlib::string txt, int32_t& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    exlib::string strBuf;

    result_t hr = m_iconv.encode(txt, strBuf);
    if (hr.failed())
        return hr;

    strBuf.append(m_eol.length() > 0 ? m_eol : exlib::string("\n", 1));
    if (strBuf.length() > (size_t)INT32_MAX)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("writeLine: text is too large.");

    obj_ptr<Buffer_base> data = new Buffer(strBuf.c_str(), strBuf.length());
    retVal = (int32_t)strBuf.length();
    bool _retVal;
    return write(data, _retVal, std::move(ac));
}

result_t BufferedStream::get_stream(obj_ptr<Stream_base>& retVal)
{
    retVal = m_stm;
    return result_t();
}

result_t BufferedStream::get_charset(exlib::string& retVal)
{
    retVal = m_iconv.charset();
    return result_t();
}

result_t BufferedStream::set_charset(exlib::string newVal)
{
    m_iconv.open(newVal.c_str());
    return result_t();
}

result_t BufferedStream::get_EOL(exlib::string& retVal)
{
    retVal = m_eol;
    return result_t();
}

result_t BufferedStream::set_EOL(exlib::string newVal)
{
    if (newVal.length() == 0) {
        m_eol.clear();
    } else if (newVal[0] == '\r' && newVal[1] == '\n')
        m_eol.assign(newVal.c_str(), 2);
    else if (newVal[1] == '\0' && (newVal[0] == '\r' || newVal[0] == '\n'))
        m_eol.assign(newVal.c_str(), 1);
    else
        return result_t::invalid_arg();

    return result_t();
}

} /* namespace fibjs */
