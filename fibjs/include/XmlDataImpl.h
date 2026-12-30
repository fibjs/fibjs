/*
 * XmlDataImpl.h
 *
 *  Created on: Sep 11, 2014
 *      Author: lion
 */

#pragma once

#include "utils.h"
#include <string.h>
#include "utf8.h"

namespace fibjs {

class XmlDataImpl {
public:
    XmlDataImpl(const char* data)
        : m_data(data)
    {
    }

    XmlDataImpl(const exlib::string& data)
        : m_data(data)
    {
    }

    XmlDataImpl(const XmlDataImpl& data)
        : m_data(data.m_data)
    {
    }

public:
    result_t get_data(exlib::string& retVal)
    {
        retVal = m_data;
        return result_t();
    }

    result_t set_data(exlib::string newVal)
    {
        m_data = newVal;
        return result_t();
    }

    result_t get_length(int32_t& retVal)
    {
        size_t sz = utf8to16String(m_data).length();

        if (sz > (size_t)INT32_MAX)
            return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("XmlData: text is too long.");

        retVal = (int32_t)sz;
        return result_t();
    }

    result_t substringData(int32_t offset, int32_t count, exlib::string& retVal)
    {
        exlib::wstring _data(utf8to16String(m_data));
        size_t pos, cnt;

        if (!clamp_range(_data.length(), offset, count, pos, cnt))
            return result_t::bad_index();

        retVal = utf16to8String(_data.substr(pos, cnt));
        return result_t();
    }

    result_t appendData(exlib::string arg)
    {
        m_data.append(arg);
        return result_t();
    }

    result_t insertData(int32_t offset, exlib::string arg)
    {
        exlib::wstring _data(utf8to16String(m_data));

        if (offset < 0 || (size_t)offset > _data.length())
            return result_t::bad_index();

        _data = _data.substr(0, (size_t)offset) + utf8to16String(arg) + _data.substr((size_t)offset);
        m_data = utf16to8String(_data);
        return result_t();
    }

    result_t deleteData(int32_t offset, int32_t count)
    {
        exlib::wstring _data(utf8to16String(m_data));
        size_t pos, cnt;

        if (!clamp_range(_data.length(), offset, count, pos, cnt))
            return result_t::bad_index();

        _data = _data.substr(0, pos) + _data.substr(pos + cnt);
        m_data = utf16to8String(_data);
        return result_t();
    }

    result_t replaceData(int32_t offset, int32_t count, exlib::string arg)
    {
        exlib::wstring _data(utf8to16String(m_data));
        size_t pos, cnt;

        if (!clamp_range(_data.length(), offset, count, pos, cnt))
            return result_t::bad_index();

        _data = _data.substr(0, pos) + utf8to16String(arg) + _data.substr(pos + cnt);
        m_data = utf16to8String(_data);
        return result_t();
    }

    result_t splitText(int32_t offset, exlib::string& retVal)
    {
        exlib::wstring _data(utf8to16String(m_data));
        size_t len = _data.length();

        if (offset < 0 || (size_t)offset > len)
            return result_t::bad_index();

        retVal = utf16to8String(_data.substr((size_t)offset));
        _data = _data.substr(0, (size_t)offset);
        m_data = utf16to8String(_data);
        return result_t();
    }

    exlib::string encodedText()
    {
        exlib::string str;
        size_t sz = m_data.length();

        if (!sz)
            return exlib::string();

        const char* data = m_data.c_str();
        size_t sz1 = 0;
        size_t i;

        for (i = 0; i < sz; i++) {
            switch (data[i]) {
            case '<':
                sz1 += 4;
                break;
            case '>':
                sz1 += 4;
                break;
            case '&':
                sz1 += 5;
                break;
            default:
                sz1++;
            }
        }

        if (sz == sz1)
            return m_data;

        str.resize(sz1);
        char* data1 = str.data();

        for (i = 0; i < sz; i++) {
            char ch;
            switch (ch = data[i]) {
            case '<':
                memcpy(data1, "&lt;", 4);
                data1 += 4;
                break;
            case '>':
                memcpy(data1, "&gt;", 4);
                data1 += 4;
                break;
            case '&':
                memcpy(data1, "&amp;", 5);
                data1 += 5;
                break;
            default:
                *data1++ = ch;
            }
        }

        return str;
    }

    exlib::string data()
    {
        return m_data;
    }

private:
    static bool clamp_range(size_t len, int32_t offset, int32_t count, size_t& pos, size_t& cnt)
    {
        if (offset < 0 || (size_t)offset > len || count < 0)
            return false;

        pos = (size_t)offset;
        cnt = (size_t)count;
        if (cnt > len - pos)
            cnt = len - pos;
        return true;
    }

    exlib::string m_data;
};

} /* namespace fibjs */
