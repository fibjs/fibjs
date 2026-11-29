/*
 * qstring.h
 *
 *  Created on: Jul 26, 2012
 *      Author: lion
 */

#pragma once

#include <string>
#include <string.h>
#include <exlib/include/qstring.h>

namespace fibjs {

#ifndef ssize_t
typedef intptr_t ssize_t;
#endif

template <typename T>
inline bool qisspace(T ch)
{
    return ch == ' ' || ch == '\r' || ch == '\n' || ch == '\t';
}

template <typename T>
inline bool qisascii(T ch)
{
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

template <typename T>
inline bool qisdigit(T ch)
{
    return ch >= '0' && ch <= '9';
}

template <typename T>
inline bool qisxdigit(T ch)
{
    return qisdigit(ch) || (ch >= 'a' && ch <= 'f') || (ch >= 'A' && ch <= 'Z');
}

template <typename T>
inline bool qisalpha(T ch)
{
    return qisascii(ch) || (ch >= '0' && ch <= '9') || (ch == '_');
}

template <typename T>
inline int32_t qhex(T ch)
{
    return (ch >= '0' && ch <= '9' ? ch - '0' : ch >= 'a' && ch <= 'f' ? ch - 'a' + 10
            : ch >= 'A' && ch <= 'F'                                   ? ch - 'A' + 10
                                                                       : 0);
}

template <typename T>
inline bool qisupper(T ch)
{
    return ch >= 'A' && ch <= 'Z';
}

template <typename T>
inline bool qislower(T ch)
{
    return ch >= 'a' && ch <= 'z';
}

template <typename T>
inline T qtolower(T c)
{
    if (qisupper(c))
        return c + ('a' - 'A');
    return c;
}

template <typename T>
inline T qtoupper(T c)
{
    if (qislower(c))
        return c + ('A' - 'a');
    return c;
}

template <typename T>
inline int32_t qchricmp(T ch1, T ch2)
{
    return qtolower(ch1) - qtolower(ch2);
}

template <typename T>
inline int32_t qstricmp(const T* s1, const T* s2, ssize_t sz = -1)
{
    if (s1 == s2 || sz == 0)
        return 0;

    int32_t n = 0;

    while (*s1 && !(n = qchricmp(*s1++, *s2++)))
        if ((sz > 0) && (!--sz))
            return 0;

    return n ? n : -*s2;
}

template <typename T>
inline int32_t qstrcmp(const T* s1, const T* s2, ssize_t sz = -1)
{
    if (s1 == s2 || sz == 0)
        return 0;

    int32_t n = 0;

    while (*s1 && !(n = *s1++ - *s2++))
        if ((sz > 0) && (!--sz))
            return 0;

    return n ? n : -*s2;
}

template <typename T>
inline const T* qstrichr(const T* s, T c)
{
    do {
        if (!qchricmp(*s, c))
            return s;
    } while (*s++);
    return (0);
}

template <typename T>
inline const T* qstrchr(const T* s, T c)
{
    do {
        if (*s == c)
            return s;
    } while (*s++);

    return (0);
}

inline const char* qstrchr(const char* s, char c)
{
    return strchr(s, c);
}

template <typename T>
inline const T* qstrrchr(const T* s, T c)
{
    const T* s1 = NULL;
    do {
        if (*s == c)
            s1 = s;
    } while (*s++);

    return s1;
}

inline const char* qstrrchr(const char* s, char c)
{
    return strrchr(s, c);
}

template <typename T>
inline size_t qstrlen(const T* pStr)
{
    const T* pEnd;

    for (pEnd = pStr; *pEnd != 0; pEnd++)
        continue;

    return pEnd - pStr;
}

inline size_t qstrlen(const char* pStr)
{
    return strlen(pStr);
}

template <typename T>
inline const T* qstristr(const T* in, const T* str)
{
    T c;

    c = *str;
    if (!c)
        return NULL;

    ssize_t len = qstrlen(str);

    while ((in = qstrichr(in, c)) && qstricmp(in, str, len))
        in++;
    return in;
}

// `in` is a C string and `str` is a short needle (headers, HTML tags).
// On a large buffer, folding both sides to lower case once and then using
// the linear search is several times faster than case-folding at every
// candidate.  The cold half lives in a non-inlined helper so the common
// short-string path stays small enough to inline into its callers.
#if defined(_MSC_VER)
#define FIBJS_QSTRING_NOINLINE __declspec(noinline)
#else
#define FIBJS_QSTRING_NOINLINE __attribute__((noinline))
#endif

FIBJS_QSTRING_NOINLINE inline const char* qstristr_lower(const char* in, const char* str, size_t len)
{
    size_t in_len = qstrlen(in);

    exlib::string low_in(in, in_len);
    exlib::string low_str(str, len);
    exlib::qstrlwr(low_in);
    exlib::qstrlwr(low_str);

    const char* p = exlib::qmemmem(low_in.c_str(), in_len, low_str.c_str(), len);
    return p ? in + (p - low_in.c_str()) : NULL;
}

#undef FIBJS_QSTRING_NOINLINE

inline const char* qstristr(const char* in, const char* str)
{
    char c = *str;
    if (!c)
        return NULL;

    ssize_t len = (ssize_t)qstrlen(str);
    if (len == 1)
        return qstrichr(in, c);

    // Below ~1 KiB the lower-case copy (one allocation) costs more than the
    // scalar scan.  memchr stops at the terminator, so short strings scan no
    // further than the old implementation did.
    if (memchr(in, 0, 1024))
        return qstristr<char>(in, str);

    return qstristr_lower(in, str, (size_t)len);
}

template <typename T>
inline const T* qstrstr(const T* in, const T* str)
{
    T c;

    c = *str;
    if (!c)
        return NULL;

    ssize_t len = qstrlen(str);

    while ((in = qstrchr(in, c)) && qstrcmp(in, str, len))
        in++;
    return in;
}

inline const char* qstrstr(const char* in, const char* str)
{
    char c = *str;
    if (!c)
        return NULL;

    size_t len = qstrlen(str);
    return exlib::qmemmem(in, qstrlen(in), str, len);
}
}
