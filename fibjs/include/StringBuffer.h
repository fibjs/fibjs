/*
 * StringBuffer.h
 *
 *  Created on: Aug 2, 2012
 *      Author: lion
 */

#pragma once

#include "QuickArray.h"
#include <stdint.h>
#include <string>
#include <string.h>
#include "Buffer.h"

namespace fibjs {

class StringBuffer {
public:
    StringBuffer()
        : m_size(0)
    {
    }

public:
    exlib::string str()
    {
        exlib::string s;

        if (m_size > 0) {
            if (m_array.size() == 1)
                s = m_array[0];
            else {
                s.resize(m_size);
                char* _s = s.data();
                size_t p = 0;

                for (size_t i = 0; i < m_array.size(); i++) {
                    exlib::string& s1 = m_array[i];
                    size_t len = s1.length();

                    if (len > s.size() - p)
                        len = s.size() - p;
                    if (len > 0) {
                        memcpy(&_s[p], s1.c_str(), len);
                        p += len;
                    }
                }
            }

            m_size = 0;
            m_array.resize(0);
        }

        return s;
    }

    Buffer* buffer()
    {
        Buffer* buf;

        if (m_size > 0) {
            if (m_array.size() == 1)
                buf = new Buffer(m_array[0].c_str(), m_array[0].length());
            else {
                buf = new Buffer(nullptr, m_size);
                uint8_t* _s = buf->data();
                size_t p = 0;

                for (size_t i = 0; i < m_array.size(); i++) {
                    exlib::string& s1 = m_array[i];
                    size_t len = s1.length();

                    if (len > m_size - p)
                        len = m_size - p;
                    if (len > 0) {
                        memcpy(&_s[p], s1.c_str(), len);
                        p += len;
                    }
                }
            }

            m_size = 0;
            m_array.resize(0);
        } else {
            buf = new Buffer();
        }

        return buf;
    }

    size_t size()
    {
        return m_size;
    }

    void append(exlib::string s)
    {
        size_t len = s.length();

        if (len > 0 && len <= SIZE_MAX - m_size) {
            m_size += len;
            m_array.append(s);
        }
    }

    void append(const char* s)
    {
        append(s, qstrlen(s));
    }

    void append(const char* s, size_t sz)
    {
        if (sz > 0 && sz <= SIZE_MAX - m_size) {
            m_size += sz;
            m_array.append(exlib::string(s, sz));
        }
    }

    void append(char ch)
    {
        if (m_size == SIZE_MAX)
            return;

        if (m_size == 0)
            m_array.resize(1);

        m_array[m_array.size() - 1] += ch;
        m_size++;
    }

private:
    QuickArray<exlib::string> m_array;
    size_t m_size;
};
}
