/*
 * FormData_encode.cpp
 *
 *  Created on: Jul 16, 2025
 *      Author: lion
 */

#include "object.h"
#include "FormData.h"
#include "Blob.h"
#include "Buffer.h"
#include "ifs/encoding.h"
#include "StringBuffer.h"
#include <openssl/rand.h>
#include <chrono>
#include <algorithm>

namespace fibjs {

static bool parseBoundary(const char* contentType, exlib::string& boundary)
{
    if (!contentType) {
        return false;
    }

    // Find "boundary" parameter (case-insensitive using qstristr)
    const char* boundaryPos = qstristr(contentType, "boundary");
    if (!boundaryPos) {
        return false;
    }

    // Move past "boundary"
    const char* originalPos = boundaryPos + 8; // Skip "boundary"

    // Skip whitespace after "boundary"
    while (*originalPos && (*originalPos == ' ' || *originalPos == '\t')) {
        originalPos++;
    }

    // Expect '=' character
    if (*originalPos != '=') {
        return false;
    }
    originalPos++; // Skip '='

    // Skip whitespace after '='
    while (*originalPos && (*originalPos == ' ' || *originalPos == '\t')) {
        originalPos++;
    }

    // Check if value is quoted
    bool isQuoted = (*originalPos == '"');
    if (isQuoted) {
        originalPos++; // Skip opening quote
    }

    // Extract boundary value
    const char* valueStart = originalPos;
    const char* valueEnd = valueStart;

    if (isQuoted) {
        // Find closing quote, handle escaped quotes
        while (*valueEnd && *valueEnd != '"') {
            if (*valueEnd == '\\' && *(valueEnd + 1)) {
                valueEnd += 2; // Skip escaped character
            } else {
                valueEnd++;
            }
        }
        if (*valueEnd != '"') {
            return false; // Unclosed quote
        }
    } else {
        // Unquoted value - stop at whitespace, semicolon, or end
        while (*valueEnd && *valueEnd != ';' && *valueEnd != ' ' && *valueEnd != '\t' && *valueEnd != '\r' && *valueEnd != '\n') {
            valueEnd++;
        }
    }

    // Extract the boundary value
    size_t boundaryLength = valueEnd - valueStart;
    if (boundaryLength == 0 || boundaryLength > 70) {
        // RFC 2046: boundary must be 1-70 characters
        return false;
    }

    boundary.assign(valueStart, boundaryLength);

    // RFC 2046: Validate boundary characters
    // Allowed: DIGIT / ALPHA / "'" / "(" / ")" / "+" / "_" / "," / "-" / "." / "/" / ":" / "=" / "?"
    for (size_t i = 0; i < boundary.length(); i++) {
        char c = boundary[i];
        if (!((c >= '0' && c <= '9') || // DIGIT
                (c >= 'A' && c <= 'Z') || // ALPHA (uppercase)
                (c >= 'a' && c <= 'z') || // ALPHA (lowercase)
                c == '\'' || c == '(' || c == ')' || // Special chars part 1
                c == '+' || c == '_' || c == ',' || // Special chars part 2
                c == '-' || c == '.' || c == '/' || // Special chars part 3
                c == ':' || c == '=' || c == '?')) { // Special chars part 4
            // Invalid character found
            return false;
        }
    }

    return true;
}

// Decode the escapes written by the multipart/form-data encoder
// (HTML spec: %0A, %0D and %22 in names and filenames only)
static void unescapeMultipartParam(exlib::string& str)
{
    exlib::string out;
    out.reserve(str.length());

    for (size_t i = 0; i < str.length(); i++) {
        char c = str[i];

        if (c == '%' && i + 2 < str.length()) {
            char c1 = str[i + 1];
            char c2 = str[i + 2];

            if (c1 == '0' && c2 == 'A') {
                out.append("\n");
                i += 2;
                continue;
            }

            if (c1 == '0' && c2 == 'D') {
                out.append("\r");
                i += 2;
                continue;
            }

            if (c1 == '2' && c2 == '2') {
                out.append("\"");
                i += 2;
                continue;
            }
        }

        out.append(&c, 1);
    }

    str = out;
}

result_t FormData::parseMultipart(Buffer_base* init, const char* boundary)
{
    Buffer* buffer = Buffer::Cast(init);
    const char* pstr = (const char*)buffer->data();
    size_t nSize = buffer->length();
    exlib::string strName;
    exlib::string strFileName;
    exlib::string strContentType;
    exlib::string strContentTransferEncoding;
    const char *p, *p1, *p2, *szQueryString;
    const char* pstrSplit;
    size_t uiSplitSize;
    char ch;

    // Parse boundary using RFC 2046 compliant parser
    exlib::string parsedBoundary;
    if (!parseBoundary(boundary, parsedBoundary)) {
        return result_t();
    }
    uiSplitSize = parsedBoundary.length();

    pstrSplit = szQueryString = pstr;

    if (nSize < uiSplitSize + 2 || szQueryString[0] != '-'
        || szQueryString[1] != '-'
        || qstrcmp(szQueryString + 2, parsedBoundary.c_str(), uiSplitSize))
        return result_t();

    uiSplitSize += 2;
    szQueryString += uiSplitSize;
    nSize -= uiSplitSize;

    while (nSize) {
        strFileName.clear();
        strContentType.clear();
        strContentTransferEncoding.clear();
        bool hasName = false;
        bool hasFilename = false;

        while (nSize > 0) {
            ch = *szQueryString++;
            nSize--;
            if (ch != '\r')
                return result_t();
            if (nSize > 0 && *szQueryString == '\n') {
                nSize--;
                szQueryString++;
            }

            p = szQueryString;
            while (nSize > 0 && *p != '\r') {
                nSize--;
                p++;
            }

            if (nSize == 0)
                break;

            p1 = szQueryString;
            szQueryString = p;

            if (p != p1) {
                if (p1 + 20 < p && !qstricmp(p1, "Content-Disposition:", 20)) {
                    p1 += 20;
                    while (p1 < p && *p1 == ' ')
                        p1++;
                    if (p1 + 10 >= p || qstricmp(p1, "form-data;", 10))
                        return result_t();

                    p1 += 10;
                    while (p1 < p && *p1 == ' ')
                        p1++;
                    if (p1 + 5 >= p || qstricmp(p1, "name=", 5))
                        return result_t();

                    p1 += 5;

                    while (p1 < p && *p1 == ' ')
                        p1++;

                    ch = ';';
                    if (*p1 == '\"') {
                        p1++;
                        ch = '\"';
                    }

                    p2 = p1;
                    while (p1 < p && *p1 != ch)
                        p1++;

                    strName.assign(p2, (size_t)(p1 - p2));
                    unescapeMultipartParam(strName);
                    hasName = true;

                    if (p1 < p && *p1 == '\"')
                        p1++;

                    if (p1 < p && *p1 == ';')
                        p1++;

                    while (p1 < p && *p1 == ' ')
                        p1++;

                    if (p1 + 9 < p && !qstricmp(p1, "filename=", 9)) {
                        p1 += 9;

                        while (p1 < p && *p1 == ' ')
                            p1++;

                        ch = ';';
                        if (*p1 == '\"') {
                            p1++;
                            ch = '\"';
                        }

                        p2 = p1;
                        while (p1 < p && *p1 != ch) {
                            if (*p1 == '/' || *p1 == '\\')
                                p2 = p1 + 1;
                            p1++;
                        }

                        strFileName.assign(p2, (size_t)(p1 - p2));
                        unescapeMultipartParam(strFileName);
                        hasFilename = true;
                    }
                } else if (p1 + 13 < p && !qstricmp(p1, "Content-Type:", 13)) {
                    p1 += 13;
                    while (p1 < p && *p1 == ' ')
                        p1++;
                    strContentType.assign(p1, (size_t)(p - p1));
                } else if (p1 + 26 < p && !qstricmp(p1, "Content-Transfer-Encoding:", 26)) {
                    p1 += 26;
                    while (p1 < p && *p1 == ' ')
                        p1++;
                    strContentTransferEncoding.assign(p1, (size_t)(p - p1));
                }
            } else {
                ch = *szQueryString++;
                nSize--;
                if (ch != '\r')
                    return result_t();
                if (nSize > 0 && *szQueryString == '\n') {
                    nSize--;
                    szQueryString++;
                }
                break;
            }
        }

        p = szQueryString;
        p1 = p + nSize;
        while (p1 > p && (p = (char*)memchr(p, '-', p1 - p))
            && p1 > p + uiSplitSize && memcmp(p, pstrSplit, uiSplitSize))
            p++;

        if (!p || p1 <= p + uiSplitSize)
            break;

        nSize = (size_t)(p1 - p - uiSplitSize);
        p1 = szQueryString;
        szQueryString = p + uiSplitSize;

        // Fix content boundary calculation to match HttpCollection.cpp exactly
        if (p > p1) {
            p--;
            ch = *p;
            if (ch != '\n')
                return result_t();

            if (p > p1 && *(p - 1) == '\r')
                p--;
        }

        if (hasName) {
            size_t uiSize = (size_t)(p - p1);

            if (!hasFilename) {
                // Store text field content, not empty string
                m_map.emplace_back(strName, exlib::string(p1, uiSize));
            } else {
                obj_ptr<Buffer> bufBody = new Buffer(p1, uiSize);
                obj_ptr<File> objFile = new File();

                objFile->m_impl.init(bufBody, strContentType);
                objFile->m_name = strFileName;

                date_t tm;
                tm.now();
                objFile->m_lastModified = tm.date();

                m_map.emplace_back(strName, objFile);
            }
        }
    }

    return result_t();
}

result_t FormData::encode(exlib::string type, obj_ptr<Blob_base>& retVal)
{
    if (qstristr(type.c_str(), "urlencoded") != NULL) {
        StringBuffer bufs;

        for (size_t i = 0; i < m_map.size(); i++) {
            if (i > 0)
                bufs.append("&");

            pair& _pair = m_map[i];
            if (_pair.second.type() != Variant::VT_String) {
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("FormData encode: field '" + _pair.first + "' contains non-string value (File/Blob), use multipart/form-data encoding instead");
            }

            exlib::string encodedKey, encodedValue;
            encoding_base::encodeURIComponent(_pair.first, false, encodedKey);
            encoding_base::encodeURIComponent(_pair.second.string(), false, encodedValue);

            bufs.append(encodedKey);
            bufs.append("=");
            bufs.append(encodedValue);
        }

        retVal = new Blob(bufs.buffer(), "application/x-www-form-urlencoded");
        return result_t();
    } else if (qstristr(type.c_str(), "multipart") != NULL) {
        // Determine boundary to use - parse with RFC 2046 compliance
        exlib::string boundary;
        if (parseBoundary(type.c_str(), boundary)) {
            // Use boundary from content type
        } else {
            // Generate random boundary using timestamp and random hex
            char boundaryBuf[64];
            uint8_t randomBytes[8];

            // Use OpenSSL random function like in uuid.cpp
            if (RAND_bytes(randomBytes, 8) == 1) {
                uint32_t r0, r1;
                memcpy(&r0, randomBytes, sizeof(r0));
                memcpy(&r1, randomBytes + 4, sizeof(r1));
                sprintf(boundaryBuf, "----formdata----%08x%08x", r0, r1);
            } else {
                // Fallback to timestamp-based boundary
                auto now = std::chrono::system_clock::now();
                auto timestamp = std::chrono::duration_cast<std::chrono::milliseconds>(now.time_since_epoch()).count();
                sprintf(boundaryBuf, "----formdata----%llx", (long long)timestamp);
            }
            boundary = boundaryBuf;
        }

        // Prepare every part once, so that the size pass and the write pass
        // always agree even when escaping changes the length of a field.
        struct Part {
            exlib::string name;
            exlib::string filename;
            exlib::string content_type;
            exlib::string text;
            obj_ptr<Buffer_base> data;
            bool is_file = false;
        };

        // https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#multipart/form-data-encoding-algorithm
        auto escapeParam = [](exlib::string s) {
            exlib::string out;
            out.reserve(s.length());
            for (size_t i = 0; i < s.length(); i++) {
                char c = s[i];
                if (c == '\n')
                    out.append("%0A");
                else if (c == '\r')
                    out.append("%0D");
                else if (c == '"')
                    out.append("%22");
                else
                    out.append(&c, 1);
            }
            return out;
        };

        auto normalizeLinefeeds = [](exlib::string s) {
            exlib::string out;
            out.reserve(s.length());
            for (size_t i = 0; i < s.length(); i++) {
                char c = s[i];
                if (c == '\r') {
                    if (i + 1 < s.length() && s[i + 1] == '\n')
                        i++;
                    out.append("\r\n");
                } else if (c == '\n') {
                    out.append("\r\n");
                } else {
                    out.append(&c, 1);
                }
            }
            return out;
        };

        std::vector<Part> parts;
        parts.reserve(m_map.size());

        for (size_t i = 0; i < m_map.size(); i++) {
            pair& _pair = m_map[i];
            Part part;

            part.name = escapeParam(normalizeLinefeeds(_pair.first));

            if (_pair.second.type() == Variant::VT_String) {
                part.text = normalizeLinefeeds(_pair.second.string());
            } else {
                obj_ptr<File_base> file = File_base::getInstance(_pair.second.object());
                if (!file) {
                    return result_t::make(CALL_E_INVALID_DATA).with_code("ERR_INVALID_STATE").with_type_name(errtype::kTypeError).with_message("FormData encode: field '" + _pair.first + "' is not a valid file object");
                }

                part.is_file = true;
                file->get_name(part.filename);
                part.filename = escapeParam(part.filename);
                file->get_type(part.content_type);
                if (part.content_type.empty())
                    part.content_type = "application/octet-stream";
                part.data = file.As<File>()->m_impl.getBuffer();
            }

            parts.push_back(part);
        }

        // First pass: calculate total size needed
        size_t totalSize = 0;

        for (size_t i = 0; i < parts.size(); i++) {
            Part& part = parts[i];

            // Boundary delimiter: "--" + boundary + "\r\n"
            totalSize += 2 + boundary.length() + 2;

            if (!part.is_file) {
                // Content-Disposition header
                totalSize += 38; // "Content-Disposition: form-data; name=\""
                totalSize += part.name.length();
                totalSize += 5; // "\"\r\n\r\n"
                // Content
                totalSize += part.text.length();
                totalSize += 2; // "\r\n"
            } else {
                // Content-Disposition header
                totalSize += 38; // "Content-Disposition: form-data; name=\""
                totalSize += part.name.length();
                totalSize += 13; // "\"; filename=\""
                totalSize += part.filename.length();
                totalSize += 3; // "\"\r\n"

                // Content-Type header
                totalSize += 14; // "Content-Type: "
                totalSize += part.content_type.length();
                totalSize += 4; // "\r\n\r\n"

                Buffer* fileBuf = part.data.As<Buffer>();
                size_t fileSize = fileBuf->length();
                if (fileSize > SIZE_MAX - totalSize)
                    return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("FormData: total size is too large.");
                totalSize += fileSize;
                totalSize += 2; // "\r\n"
            }
        }

        // Final boundary: "--" + boundary + "--\r\n"
        totalSize += 2 + boundary.length() + 4;

        // Second pass: write to buffer
        obj_ptr<Buffer> resultBuffer = new Buffer(NULL, totalSize);
        uint8_t* bufPtr = resultBuffer->data();
        size_t offset = 0;

        for (size_t i = 0; i < parts.size(); i++) {
            Part& part = parts[i];

            // Write boundary delimiter
            memcpy(bufPtr + offset, "--", 2);
            offset += 2;
            memcpy(bufPtr + offset, boundary.c_str(), boundary.length());
            offset += boundary.length();
            memcpy(bufPtr + offset, "\r\n", 2);
            offset += 2;

            if (!part.is_file) {
                // Text field
                const char* header = "Content-Disposition: form-data; name=\"";
                memcpy(bufPtr + offset, header, 38);
                offset += 38;
                memcpy(bufPtr + offset, part.name.c_str(), part.name.length());
                offset += part.name.length();
                memcpy(bufPtr + offset, "\"\r\n\r\n", 5);
                offset += 5;

                memcpy(bufPtr + offset, part.text.c_str(), part.text.length());
                offset += part.text.length();
                memcpy(bufPtr + offset, "\r\n", 2);
                offset += 2;
            } else {
                // File field
                const char* header1 = "Content-Disposition: form-data; name=\"";
                memcpy(bufPtr + offset, header1, 38);
                offset += 38;
                memcpy(bufPtr + offset, part.name.c_str(), part.name.length());
                offset += part.name.length();
                memcpy(bufPtr + offset, "\"; filename=\"", 13);
                offset += 13;
                memcpy(bufPtr + offset, part.filename.c_str(), part.filename.length());
                offset += part.filename.length();
                memcpy(bufPtr + offset, "\"\r\n", 3);
                offset += 3;

                // Write Content-Type header
                const char* header2 = "Content-Type: ";
                memcpy(bufPtr + offset, header2, 14);
                offset += 14;
                memcpy(bufPtr + offset, part.content_type.c_str(), part.content_type.length());
                offset += part.content_type.length();
                memcpy(bufPtr + offset, "\r\n\r\n", 4);
                offset += 4;

                // Write file content (getBuffer is zero-copy)
                Buffer* fileBuf = part.data.As<Buffer>();
                size_t fileSize = fileBuf->length();
                if (fileSize > 0) {
                    memcpy(bufPtr + offset, fileBuf->data(), fileSize);
                    offset += fileSize;
                }
                memcpy(bufPtr + offset, "\r\n", 2);
                offset += 2;
            }
        }

        // Write final boundary
        memcpy(bufPtr + offset, "--", 2);
        offset += 2;
        memcpy(bufPtr + offset, boundary.c_str(), boundary.length());
        offset += boundary.length();
        memcpy(bufPtr + offset, "--\r\n", 4);

        // Create Blob with proper content-type including boundary
        exlib::string contentType = "multipart/form-data; boundary=" + boundary;
        retVal = new Blob(resultBuffer, contentType);
        return result_t();
    } else {
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("FormData encode: unsupported content type: " + type);
    }
}

}