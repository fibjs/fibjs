/*
 * Http2Util.h
 *
 * Shared HTTP/2 header and protocol helpers.
 */

#pragma once

#include <cctype>
#include <cstdlib>
#include "qstring.h"

namespace fibjs {

inline bool http2_is_forbidden_header(const exlib::string& name)
{
    return name == "connection" || name == "keep-alive"
        || name == "proxy-connection" || name == "transfer-encoding"
        || name == "upgrade" || name == "http2-settings";
}

inline bool http2_valid_header_name_chars(const exlib::string& name)
{
    if (name.empty())
        return false;

    static const char* tchar = "!#$%&'*+-.^_`|~";
    for (size_t i = 0; i < name.length(); i++) {
        unsigned char c = (unsigned char)name[i];
        if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9'))
            continue;
        bool ok = false;
        for (const char* p = tchar; *p; p++) {
            if (c == (unsigned char)*p) {
                ok = true;
                break;
            }
        }
        if (!ok)
            return false;
    }
    return true;
}

// RFC 9113: the only permitted TE value in HTTP/2 is "trailers".
// Node requires the exact lowercase value (no case folding).
inline bool http2_valid_te_value(const exlib::string& value)
{
    static const char allowed[] = "trailers";
    if (value.length() != 8)
        return false;
    for (size_t i = 0; i < 8; i++) {
        if (value[i] != allowed[i])
            return false;
    }
    return true;
}

inline bool http2_valid_header_value(const exlib::string& value)
{
    if (value.empty())
        return true;

    unsigned char first = (unsigned char)value[0];
    unsigned char last = (unsigned char)value[value.length() - 1];
    if (first == ' ' || first == '\t' || last == ' ' || last == '\t')
        return false;

    for (size_t i = 0; i < value.length(); i++) {
        unsigned char c = (unsigned char)value[i];
        // RFC 9113 field values: HTAB, SP/VCHAR/obs-text; no other CTLs, CR,
        // LF, NUL or DEL.
        if (c == '\t' || (c >= 0x20 && c != 0x7f))
            continue;
        return false;
    }
    return true;
}

// RFC 7540/9113 MAX_HEADER_LIST_SIZE accounting: each field contributes
// name + value + 32 bytes of overhead.
static const size_t HTTP2_HEADER_FIELD_OVERHEAD = 32;

inline exlib::string http2_lowercase_name(const exlib::string& name)
{
    exlib::string out = name;
    for (size_t i = 0; i < out.length(); i++)
        out[i] = (char)std::tolower((unsigned char)out[i]);
    return out;
}

inline bool http2_parse_status(const exlib::string& value, int32_t& status)
{
    if (value.length() != 3)
        return false;
    for (size_t i = 0; i < value.length(); i++) {
        if (value[i] < '0' || value[i] > '9')
            return false;
    }
    status = atoi(value.c_str());
    return status >= 100 && status <= 599;
}

} /* namespace fibjs */
