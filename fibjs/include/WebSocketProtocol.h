/*
 * WebSocketProtocol.h
 *
 * Shared WebSocket handshake / frame helpers used by both endpoints.
 */

#pragma once

#include "utils.h"
#include <vector>

namespace fibjs {
namespace wsproto {

inline bool is_protocol_space(char ch)
{
    return ch == ' ' || ch == '\t';
}

inline bool is_protocol_separator(char ch)
{
    switch (ch) {
    case '(': case ')': case '<': case '>': case '@':
    case ',': case ';': case ':': case '\\': case '"':
    case '/': case '[': case ']': case '?': case '=':
    case '{': case '}':
        return true;
    default:
        return ch <= 0x20 || ch >= 0x7f;
    }
}

inline exlib::string trim_protocol(const exlib::string& value)
{
    size_t start = 0;
    size_t end = value.length();

    while (start < end && is_protocol_space(value[start]))
        start++;

    while (end > start && is_protocol_space(value[end - 1]))
        end--;

    return value.substr(start, end - start);
}

inline bool is_valid_protocol(const exlib::string& protocol)
{
    if (protocol.empty())
        return false;

    for (size_t i = 0; i < protocol.length(); i++) {
        if (is_protocol_separator(protocol[i]))
            return false;
    }

    return true;
}

inline void split_protocol_header(const exlib::string& header, std::vector<exlib::string>& protocols)
{
    size_t start = 0;

    while (start <= header.length()) {
        size_t end = header.find(',', start);
        exlib::string token = trim_protocol(header.substr(start, end == exlib::string::npos ? header.length() - start : end - start));

        if (!token.empty())
            protocols.push_back(token);

        if (end == exlib::string::npos)
            break;

        start = end + 1;
    }
}

inline bool contains_protocol(const std::vector<exlib::string>& protocols, const exlib::string& protocol)
{
    for (auto& item : protocols) {
        if (item == protocol)
            return true;
    }

    return false;
}

inline exlib::string join_protocols(const std::vector<exlib::string>& protocols)
{
    exlib::string header;

    for (size_t i = 0; i < protocols.size(); i++) {
        if (i)
            header.append(", ");
        header.append(protocols[i]);
    }

    return header;
}

inline result_t normalize_protocols(const std::vector<exlib::string>& input, std::vector<exlib::string>& protocols)
{
    protocols.clear();

    for (auto& rawProtocol : input) {
        exlib::string protocol = trim_protocol(rawProtocol);

        if (protocol.empty())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: protocol must not be empty.");

        if (!is_valid_protocol(protocol))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: invalid protocol.");

        if (contains_protocol(protocols, protocol))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: duplicated protocol.");

        protocols.push_back(protocol);
    }

    return result_t();
}

inline bool select_protocol(const std::vector<exlib::string>& supported, const exlib::string& requestHeader,
    exlib::string& protocol)
{
    if (supported.empty() || requestHeader.empty())
        return false;

    std::vector<exlib::string> requested;
    split_protocol_header(requestHeader, requested);

    for (auto& requestedProtocol : requested) {
        for (auto& supportedProtocol : supported) {
            if (requestedProtocol == supportedProtocol) {
                protocol = supportedProtocol;
                return true;
            }
        }
    }

    return false;
}

// HTTP header token-list helpers: Connection/Upgrade carry comma-separated
// tokens rather than a single literal value.
inline bool header_has_token(const exlib::string& value, const char* token)
{
    size_t start = 0;

    while (start <= value.length()) {
        size_t end = value.find(',', start);
        exlib::string item = trim_protocol(value.substr(start, end == exlib::string::npos ? value.length() - start : end - start));

        if (!item.empty() && !qstricmp(item.c_str(), token))
            return true;

        if (end == exlib::string::npos)
            break;

        start = end + 1;
    }

    return false;
}

inline bool is_token_char(char ch)
{
    if (ch <= 0x20 || ch >= 0x7f)
        return false;

    switch (ch) {
    case '(': case ')': case '<': case '>': case '@':
    case ',': case ';': case ':': case '\\': case '"':
    case '/': case '[': case ']': case '?': case '=':
    case '{': case '}':
        return false;
    default:
        return true;
    }
}

struct ExtensionParam {
    exlib::string name;
    exlib::string value;
    bool hasValue = false;
};

struct Extension {
    exlib::string name;
    std::vector<ExtensionParam> params;
};

// Parse a Sec-WebSocket-Extensions header into extension tokens and params.
// Malformed headers return false so callers can reject or ignore them instead
// of accepting a prefix match such as "permessage-deflateX".
inline bool parse_extensions(const exlib::string& header, std::vector<Extension>& out)
{
    out.clear();

    size_t i = 0;
    size_t n = header.length();

    auto skipOWS = [&]() {
        while (i < n && is_protocol_space(header[i]))
            i++;
    };

    auto parseToken = [&](exlib::string& token) -> bool {
        size_t start = i;
        while (i < n && is_token_char(header[i]))
            i++;
        if (i == start)
            return false;
        token.assign(header.c_str() + start, i - start);
        return true;
    };

    skipOWS();
    if (i >= n)
        return true;

    for (;;) {
        Extension ext;
        skipOWS();
        if (!parseToken(ext.name))
            return false;
        skipOWS();

        while (i < n && header[i] == ';') {
            i++;
            skipOWS();

            ExtensionParam param;
            if (!parseToken(param.name))
                return false;
            skipOWS();

            if (i < n && header[i] == '=') {
                i++;
                skipOWS();
                param.hasValue = true;

                if (i < n && header[i] == '"') {
                    i++;
                    bool closed = false;
                    while (i < n) {
                        char c = header[i++];
                        if (c == '\\') {
                            if (i >= n)
                                return false;
                            param.value.push_back(header[i++]);
                        } else if (c == '"') {
                            closed = true;
                            break;
                        } else
                            param.value.push_back(c);
                    }
                    if (!closed)
                        return false;
                } else if (!parseToken(param.value))
                    return false;

                skipOWS();
            }

            ext.params.push_back(std::move(param));
        }

        out.push_back(std::move(ext));
        skipOWS();

        if (i >= n)
            break;
        if (header[i] != ',')
            return false;
        i++;
        if (i >= n)
            return false;
    }

    return true;
}

inline bool ieq(const exlib::string& a, const char* b)
{
    return !qstricmp(a.c_str(), b);
}

// The client offers bare "permessage-deflate"; the server may accept it while
// allowing only the client_max_window_bits hint that browsers include.
inline bool match_deflate_offer(const exlib::string& header)
{
    std::vector<Extension> exts;
    if (!parse_extensions(header, exts))
        return false;

    for (auto& ext : exts) {
        if (!ieq(ext.name, "permessage-deflate"))
            continue;

        bool ok = true;
        for (auto& param : ext.params) {
            if (ieq(param.name, "client_max_window_bits")) {
                if (param.hasValue && param.value != "15")
                    ok = false;
            } else
                ok = false;
        }
        if (ok)
            return true;
    }

    return false;
}

inline bool parse_window_bits(const exlib::string& value, int& out)
{
    if (value.empty() || value.length() > 2)
        return false;

    int v = 0;
    for (size_t i = 0; i < value.length(); i++) {
        char c = value[i];
        if (c < '0' || c > '9')
            return false;
        v = v * 10 + (c - '0');
    }

    if (v < 8 || v > 15)
        return false;

    out = v;
    return true;
}

// Response validation for our bare offer: accept the extension and parameters
// that do not require changing the compressor's window bits or disabling
// context takeover on our side.
inline bool match_deflate_response(const exlib::string& header)
{
    std::vector<Extension> exts;
    if (!parse_extensions(header, exts))
        return false;

    if (exts.size() != 1 || !ieq(exts[0].name, "permessage-deflate"))
        return false;

    for (auto& ext : exts) {
        bool ok = true;
        for (auto& param : ext.params) {
            if (ieq(param.name, "server_no_context_takeover")) {
                if (param.hasValue)
                    ok = false;
            } else if (ieq(param.name, "server_max_window_bits")) {
                int v;
                if (!param.hasValue || !parse_window_bits(param.value, v))
                    ok = false;
            } else if (ieq(param.name, "client_max_window_bits")) {
                int v;
                if (!param.hasValue || !parse_window_bits(param.value, v) || v != 15)
                    ok = false;
            } else
                ok = false;
        }
        if (ok)
            return true;
    }

    return false;
}

// Strict check for the 16-byte nonce carried as Base64 in Sec-WebSocket-Key.
inline bool is_valid_key(const exlib::string& key)
{
    if (key.length() != 24 || key[22] != '=' || key[23] != '=')
        return false;

    for (size_t i = 0; i < 22; i++) {
        char c = key[i];
        bool ok = (c >= 'A' && c <= 'Z')
            || (c >= 'a' && c <= 'z')
            || (c >= '0' && c <= '9')
            || c == '+' || c == '/';
        if (!ok)
            return false;
    }

    return true;
}

// Incremental UTF-8 validation (RFC 3629): rejects overlongs, surrogates,
// out-of-range sequences and truncated trailing bytes.
class Utf8Validator {
public:
    bool feed(const uint8_t* p, size_t n)
    {
        for (size_t i = 0; i < n; i++) {
            uint8_t b = p[i];

            if (m_state == 0) {
                if (b < 0x80)
                    continue;

                if (b >= 0xC2 && b <= 0xDF)
                    m_state = 1;
                else if (b == 0xE0) {
                    m_state = 2;
                    m_lower = 0xA0;
                    m_upper = 0xBF;
                } else if (b >= 0xE1 && b <= 0xEC) {
                    m_state = 2;
                    m_lower = 0x80;
                    m_upper = 0xBF;
                } else if (b == 0xED) {
                    m_state = 2;
                    m_lower = 0x80;
                    m_upper = 0x9F;
                } else if (b >= 0xEE && b <= 0xEF) {
                    m_state = 2;
                    m_lower = 0x80;
                    m_upper = 0xBF;
                } else if (b == 0xF0) {
                    m_state = 3;
                    m_lower = 0x90;
                    m_upper = 0xBF;
                } else if (b >= 0xF1 && b <= 0xF3) {
                    m_state = 3;
                    m_lower = 0x80;
                    m_upper = 0xBF;
                } else if (b == 0xF4) {
                    m_state = 3;
                    m_lower = 0x80;
                    m_upper = 0x8F;
                } else
                    return false;
            } else {
                if (b < m_lower || b > m_upper)
                    return false;
                m_lower = 0x80;
                m_upper = 0xBF;
                m_state--;
            }
        }

        return true;
    }

    bool complete() const
    {
        return m_state == 0;
    }

private:
    uint8_t m_state = 0;
    uint8_t m_lower = 0x80;
    uint8_t m_upper = 0xBF;
};

inline bool validate_utf8(const char* data, size_t len)
{
    Utf8Validator v;
    return v.feed((const uint8_t*)data, len) && v.complete();
}

inline bool is_valid_close_code(uint32_t code)
{
    if (code >= 3000 && code <= 4999)
        return true;
    if (code < 1000 || code > 1014)
        return false;
    return code != 1004 && code != 1005 && code != 1006;
}

inline void xor_mask(uint8_t* p, size_t n, uint32_t mask, int64_t offset)
{
    if (mask == 0 || n == 0)
        return;

    uint8_t maskBytes[4];
    memcpy(maskBytes, &mask, sizeof(maskBytes));

    size_t i = 0;
    while (i < n && ((offset + (int64_t)i) & 3) != 0) {
        p[i] ^= maskBytes[(offset + (int64_t)i) & 3];
        i++;
    }

    if (i + 8 <= n) {
        uint8_t key8[8];
        for (int32_t j = 0; j < 8; j++)
            key8[j] = maskBytes[j & 3];

        uint64_t word;
        memcpy(&word, key8, sizeof(word));

        while (i + 8 <= n) {
            uint64_t v;
            memcpy(&v, p + i, sizeof(v));
            v ^= word;
            memcpy(p + i, &v, sizeof(v));
            i += 8;
        }
    }

    while (i < n) {
        p[i] ^= maskBytes[(offset + (int64_t)i) & 3];
        i++;
    }
}

inline int32_t write_frame_header(uint8_t* buf, int32_t type, bool masked,
    bool compressed, uint64_t size, const uint8_t* maskBytes)
{
    int32_t pos = 0;
    buf[pos++] = (uint8_t)((compressed ? 0x40 : 0) | 0x80 | (type & 0x0f));

    uint8_t lenByte = masked ? 0x80 : 0;
    if (size < 126)
        buf[pos++] = (uint8_t)(lenByte | size);
    else if (size < 65536) {
        buf[pos++] = (uint8_t)(lenByte | 126);
        buf[pos++] = (uint8_t)((size >> 8) & 0xff);
        buf[pos++] = (uint8_t)(size & 0xff);
    } else {
        buf[pos++] = (uint8_t)(lenByte | 127);
        for (int32_t i = 7; i >= 0; i--)
            buf[pos++] = (uint8_t)((size >> (i * 8)) & 0xff);
    }

    if (masked) {
        memcpy(buf + pos, maskBytes, 4);
        pos += 4;
    }

    return pos;
}

} // namespace wsproto
} // namespace fibjs
