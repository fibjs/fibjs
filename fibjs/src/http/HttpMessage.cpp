/*
 * HttpMessage.cpp
 *
 *  Created on: Aug 10, 2012
 *      Author: lion
 */

#include "object.h"
#include "HttpMessage.h"
#include "HttpHeaders.h"
#include "parse.h"
#include "Buffer.h"
#include "Blob.h"
#include "FormData.h"
#include "MemoryStream.h"
#include "ChunkedStream.h"
#include "ifs/URLSearchParams.h"
#include "ifs/FormData.h"
#include "Isolate.h"
#include <string.h>
#include <limits>

namespace fibjs {

static bool http_header_has_token(const exlib::string& value, const char* token)
{
    size_t start = 0;

    while (start <= value.length()) {
        size_t end = value.find(',', start);
        size_t e = end == exlib::string::npos ? value.length() : end;
        size_t s = start;

        while (s < e && (value[s] == ' ' || value[s] == '\t'))
            s++;
        while (e > s && (value[e - 1] == ' ' || value[e - 1] == '\t'))
            e--;

        if (e > s) {
            exlib::string item = value.substr(s, e - s);
            if (!qstricmp(item.c_str(), token))
                return true;
        }

        if (end == exlib::string::npos)
            break;

        start = end + 1;
    }

    return false;
}

// The object behind `new http.OutgoingMessage()`: the IDL HttpMessage surface
// over the internal HttpMessage helper. HttpRequest and HttpResponse implement
// the same surface with their request/response behavior; this one keeps the
// neutral message semantics of the Node base class (headers and body, no start
// line), so every forwarder below is a delegation like the ones in
// HttpRequest.cpp. Message (and therefore HttpMessage) emits no events, so the
// object needs no event bridge.
class HttpMessageObject : public HttpMessage_base {
public:
    HttpMessageObject()
    {
        m_message = new HttpMessage();
        extMemory(4096);
    }

public:
    // Message_base

    virtual result_t get_sent(bool& retVal)
    {
        return m_message->get_sent(retVal);
    }

    virtual result_t get_value(exlib::string& retVal)
    {
        return m_message->get_value(retVal);
    }

    virtual result_t set_value(exlib::string newVal)
    {
        return m_message->set_value(std::move(newVal));
    }

    virtual result_t get_params(obj_ptr<NArray>& retVal)
    {
        return m_message->get_params(retVal);
    }

    virtual result_t get_body(obj_ptr<Stream_base>& retVal)
    {
        return m_message->get_body(retVal);
    }

    virtual result_t set_body(Stream_base* newVal)
    {
        return m_message->set_body(newVal);
    }

    virtual result_t get_bodyUsed(bool& retVal)
    {
        return m_message->get_bodyUsed(retVal);
    }

    virtual result_t read(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
    {
        return m_message->read(bytes, retVal, std::move(ac));
    }

    virtual result_t readAll(obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
    {
        return m_message->readAll(retVal, std::move(ac));
    }

    virtual result_t setEncoding(exlib::string encoding, obj_ptr<Message_base>& retVal)
    {
        obj_ptr<Message_base> value;
        result_t hr = m_message->setEncoding(std::move(encoding), value);
        if (hr.failed())
            return hr;

        retVal = this;
        return result_t();
    }

    virtual result_t write(Union_write_data data, bool& retVal, AsyncHandle ac)
    {
        return m_message->write(std::move(data), retVal, std::move(ac));
    }

    virtual result_t text(exlib::string data, AsyncHandle ac)
    {
        // `text` has a value overload and a read overload with the same arity;
        // moving the payload names the value one (the read form takes a
        // non-const lvalue)
        return m_message->text(std::move(data), std::move(ac));
    }

    virtual result_t text(exlib::string& retVal, AsyncHandle ac)
    {
        // the group makes the plain call ambiguous; the cast only names the
        // overload (the call itself stays virtual)
        auto fn = static_cast<result_t (Message::*)(exlib::string&, AsyncHandle)>(&Message::text);
        return (m_message.get()->*fn)(retVal, std::move(ac));
    }

    virtual result_t arrayBuffer(std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac)
    {
        return m_message->arrayBuffer(retVal, std::move(ac));
    }

    virtual result_t blob(exlib::string type, obj_ptr<Blob_base>& retVal, AsyncHandle ac)
    {
        return m_message->blob(std::move(type), retVal, std::move(ac));
    }

    virtual result_t bytes(obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
    {
        return m_message->bytes(retVal, std::move(ac));
    }

    virtual result_t json(v8::Local<v8::Value> data, AsyncHandle ac)
    {
        return m_message->json(data, std::move(ac));
    }

    virtual result_t json(Variant& retVal, AsyncHandle ac)
    {
        return m_message->json(retVal, std::move(ac));
    }

    virtual result_t pack(v8::Local<v8::Value> data, AsyncHandle ac)
    {
        return m_message->pack(data, std::move(ac));
    }

    virtual result_t pack(Variant& retVal, AsyncHandle ac)
    {
        return m_message->pack(retVal, std::move(ac));
    }

    virtual result_t get_length(int64_t& retVal)
    {
        return m_message->get_length(retVal);
    }

    virtual result_t end(obj_ptr<Message_base>& retVal, AsyncHandle ac)
    {
        obj_ptr<Message_base> value;
        result_t hr = m_message->end(value, std::move(ac));
        if (hr.failed())
            return hr;

        retVal = this;
        return result_t();
    }

    virtual result_t end(Buffer_base* data, obj_ptr<Message_base>& retVal, AsyncHandle ac)
    {
        obj_ptr<Message_base> value;
        result_t hr = m_message->end(data, value, std::move(ac));
        if (hr.failed())
            return hr;

        retVal = this;
        return result_t();
    }

    virtual result_t end(Buffer_base* data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac)
    {
        obj_ptr<Message_base> value;
        result_t hr = m_message->end(data, std::move(encoding), value, std::move(ac));
        if (hr.failed())
            return hr;

        retVal = this;
        return result_t();
    }

    virtual result_t end(exlib::string data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac)
    {
        obj_ptr<Message_base> value;
        result_t hr = m_message->end(std::move(data), std::move(encoding), value, std::move(ac));
        if (hr.failed())
            return hr;

        retVal = this;
        return result_t();
    }

    virtual result_t isEnded(bool& retVal)
    {
        return m_message->isEnded(retVal);
    }

    virtual result_t clear()
    {
        return m_message->clear();
    }

    virtual result_t sendTo(Stream_base* stm, Options_Message_sendTo_options* options, AsyncHandle ac)
    {
        return m_message->sendTo(stm, options, std::move(ac));
    }

    virtual result_t readFrom(Stream_base* stm, Options_Message_readFrom_options* options, AsyncHandle ac)
    {
        // HttpMessage declares a two-argument readFrom for the parser, which
        // hides the Message_base member of the same name; name Message
        // explicitly to reach the IDL one
        return m_message->Message::readFrom(stm, options, std::move(ac));
    }

    virtual result_t get_stream(obj_ptr<Stream_base>& retVal)
    {
        return m_message->get_stream(retVal);
    }

    virtual result_t get_lastError(exlib::string& retVal)
    {
        return m_message->get_lastError(retVal);
    }

    virtual result_t set_lastError(exlib::string newVal)
    {
        return m_message->set_lastError(std::move(newVal));
    }

    virtual result_t clone(obj_ptr<Message_base>& retVal)
    {
        // the helper answers invalid-call, like a bare message
        return m_message->clone(retVal);
    }

    virtual result_t resume(obj_ptr<Message_base>& retVal)
    {
        obj_ptr<Message_base> value;
        result_t hr = m_message->resume(value);
        if (hr.failed())
            return hr;

        retVal = this;
        return result_t();
    }

    virtual result_t pause(obj_ptr<Message_base>& retVal)
    {
        obj_ptr<Message_base> value;
        result_t hr = m_message->pause(value);
        if (hr.failed())
            return hr;

        retVal = this;
        return result_t();
    }

    virtual result_t pipe(v8::Local<v8::Value> destination, PipeOptions* options, v8::Local<v8::Value>& retVal)
    {
        return m_message->pipe(destination, options, retVal);
    }

    virtual result_t unpipe(Stream_base* destination)
    {
        return m_message->unpipe(destination);
    }

public:
    // HttpMessage_base

    virtual result_t get_protocol(exlib::string& retVal)
    {
        return m_message->get_protocol(retVal);
    }

    virtual result_t set_protocol(exlib::string newVal)
    {
        return m_message->set_protocol(std::move(newVal));
    }

    virtual result_t get_headers(obj_ptr<Headers_base>& retVal)
    {
        return m_message->get_headers(retVal);
    }

    virtual result_t get_keepAlive(bool& retVal)
    {
        return m_message->get_keepAlive(retVal);
    }

    virtual result_t set_keepAlive(bool newVal)
    {
        return m_message->set_keepAlive(newVal);
    }

    virtual result_t get_upgrade(bool& retVal)
    {
        return m_message->get_upgrade(retVal);
    }

    virtual result_t set_upgrade(bool newVal)
    {
        return m_message->set_upgrade(newVal);
    }

    virtual result_t get_maxHeadersCount(int32_t& retVal)
    {
        return m_message->get_maxHeadersCount(retVal);
    }

    virtual result_t set_maxHeadersCount(int32_t newVal)
    {
        return m_message->set_maxHeadersCount(newVal);
    }

    virtual result_t get_maxHeaderSize(int32_t& retVal)
    {
        return m_message->get_maxHeaderSize(retVal);
    }

    virtual result_t set_maxHeaderSize(int32_t newVal)
    {
        return m_message->set_maxHeaderSize(newVal);
    }

    virtual result_t get_maxChunkSize(int32_t& retVal)
    {
        return m_message->get_maxChunkSize(retVal);
    }

    virtual result_t set_maxChunkSize(int32_t newVal)
    {
        return m_message->set_maxChunkSize(newVal);
    }

    virtual result_t get_maxBodySize(int32_t& retVal)
    {
        return m_message->get_maxBodySize(retVal);
    }

    virtual result_t set_maxBodySize(int32_t newVal)
    {
        return m_message->set_maxBodySize(newVal);
    }

    virtual result_t get_socket(obj_ptr<Stream_base>& retVal)
    {
        return m_message->get_socket(retVal);
    }

    virtual result_t hasHeader(exlib::string name, bool& retVal)
    {
        return m_message->hasHeader(std::move(name), retVal);
    }

    virtual result_t firstHeader(exlib::string name, exlib::string& retVal)
    {
        return m_message->firstHeader(std::move(name), retVal);
    }

    virtual result_t allHeader(exlib::string name, Union_allHeader_ret& retVal)
    {
        return m_message->allHeader(std::move(name), retVal);
    }

    virtual result_t appendHeader(HeaderMap& map, obj_ptr<HttpMessage_base>& retVal)
    {
        retVal = this;
        return m_message->appendHeader(map);
    }

    virtual result_t appendHeader(Headers_base* headers, obj_ptr<HttpMessage_base>& retVal)
    {
        retVal = this;
        return m_message->appendHeader(headers);
    }

    virtual result_t appendHeader(exlib::string name, std::vector<Union_appendHeader_values>& values, obj_ptr<HttpMessage_base>& retVal)
    {
        retVal = this;
        return m_message->appendHeader(std::move(name), values);
    }

    virtual result_t appendHeader(exlib::string name, Union_appendHeader_value value, obj_ptr<HttpMessage_base>& retVal)
    {
        retVal = this;
        return m_message->appendHeader(std::move(name), std::move(value));
    }

    virtual result_t setHeader(HeaderMap& map, obj_ptr<HttpMessage_base>& retVal)
    {
        retVal = this;
        return m_message->setHeader(map);
    }

    virtual result_t setHeader(Headers_base* headers, obj_ptr<HttpMessage_base>& retVal)
    {
        retVal = this;
        return m_message->setHeader(headers);
    }

    virtual result_t setHeader(exlib::string name, std::vector<Union_setHeader_values>& values, obj_ptr<HttpMessage_base>& retVal)
    {
        retVal = this;
        return m_message->setHeader(std::move(name), values);
    }

    virtual result_t setHeader(exlib::string name, Union_setHeader_value value, obj_ptr<HttpMessage_base>& retVal)
    {
        retVal = this;
        return m_message->setHeader(std::move(name), std::move(value));
    }

    virtual result_t removeHeader(exlib::string name)
    {
        return m_message->removeHeader(std::move(name));
    }

    virtual result_t getHeader(exlib::string name, exlib::string& retVal)
    {
        // the helper returns the JS value; the IDL member answers its string
        // form, so an absent header stays "return undefined" for the caller
        v8::Local<v8::Value> value;
        result_t hr = m_message->getHeader(std::move(name), value);
        if (hr.failed() || hr.is_return_undefined())
            return hr;

        exlib::string str;
        result_t conv_hr = GetArgumentValue(holder(), value, str);
        if (conv_hr.failed())
            return conv_hr;

        retVal = str;
        return result_t();
    }

    virtual result_t getHeaders(HeaderMap& retVal)
    {
        return m_message->getHeaders(retVal);
    }

    virtual result_t get_headersSent(bool& retVal)
    {
        return m_message->get_headersSent(retVal);
    }

    virtual result_t get_trailers(obj_ptr<Headers_base>& retVal)
    {
        return m_message->get_trailers(retVal);
    }

    virtual result_t addTrailers(HeaderMap& headers)
    {
        return m_message->addTrailers(headers);
    }

    virtual result_t formData(obj_ptr<FormData_base>& retVal, AsyncHandle ac)
    {
        return m_message->formData(retVal, std::move(ac));
    }

private:
    obj_ptr<HttpMessage> m_message;
};

result_t HttpMessage_base::_new(obj_ptr<HttpMessage_base>& retVal, v8::Local<v8::Object> This)
{
    retVal = new HttpMessageObject();
    return result_t();
}

static result_t check_header_pair(const exlib::string& name, const exlib::string& value)
{
    if (name.empty())
        return result_t::invalid_arg();

    for (size_t i = 0; i < name.length(); i++)
        if (!is_http_token_char((uint8_t)name[i]))
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_HEADER_NAME")
                .with_message("HttpMessage: invalid header name.");

    for (size_t i = 0; i < value.length(); i++)
        if (value[i] == '\r' || value[i] == '\n' || value[i] == '\0')
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_HEADER_VALUE")
                .with_message("HttpMessage: invalid header value.");

    return result_t();
}

// The single-value form of the header setters stores the string form of the
// value union (a Date keeps its GMT form).
template <typename T>
static void header_value_string(T& value, exlib::string& str)
{
    std::visit([&str](auto&& v) { Variant(std::move(v)).toString(str); }, value);
}

// The group form renders one string per element and validates the whole list
// before the caller writes anything, so a rejected element leaves the header
// set untouched.
template <typename T>
static result_t header_value_strings(const exlib::string& name, std::vector<T>& values,
    std::vector<exlib::string>& strs)
{
    strs.reserve(values.size());

    for (auto& value : values) {
        exlib::string str;
        header_value_string(value, str);

        result_t hr = check_header_pair(name, str);
        if (hr.failed())
            return hr;

        strs.push_back(std::move(str));
    }

    return result_t();
}

static result_t check_header_list(Headers* hdrs)
{
    for (size_t i = 0; i < hdrs->m_map.size(); i++) {
        auto& it = hdrs->m_map[i];
        result_t hr = check_header_pair(it.first, it.second.stringRef());
        if (hr.failed())
            return hr;
    }

    return result_t();
}

static bool parse_content_length(const char* p, int64_t& len)
{
    const int64_t max = std::numeric_limits<int64_t>::max();
    bool digits = false;

    len = 0;

    while (*p == ' ' || *p == '\t')
        p++;

    while (*p >= '0' && *p <= '9') {
        int32_t d = *p - '0';
        if (len > (max - d) / 10)
            return false;

        len = len * 10 + d;
        digits = true;
        p++;
    }

    while (*p == ' ' || *p == '\t')
        p++;

    return digits && *p == '\0';
}

static bool is_multipart_type(const exlib::string& type)
{
    return qstristr(type.c_str(), "multipart/form-data") != NULL;
}

static bool is_form_type(const exlib::string& type)
{
    return is_multipart_type(type) || qstristr(type.c_str(), "urlencoded") != NULL;
}

static bool has_boundary_param(const exlib::string& type)
{
    return qstristr(type.c_str(), "boundary") != NULL;
}

result_t body_to_stream(Isolate* isolate, v8::Local<v8::Value> body,
    obj_ptr<SeekableStream_base>& retVal, Headers_base* headers, bool defaultFormUrlEncoded)
{
    result_t hr;

    // null or undefined - no body
    if (body.IsEmpty() || body->IsNullOrUndefined())
        return result_t::return_null();

    // Already a SeekableStream - use directly. A JS fs stream wrapper carries
    // its native backing stream under a hidden symbol; unwrap it before the
    // generic object/FormData conversion below.
    obj_ptr<SeekableStream_base> stm = SeekableStream_base::getInstance(body);
    if (!stm) {
        v8::Local<v8::Value> native;
        hr = getNativeStreamValue(isolate, body, native);
        if (hr.failed())
            return hr;
        if (!native.IsEmpty())
            stm = SeekableStream_base::getInstance(native);
    }
    if (stm) {
        retVal = stm;
        return result_t();
    }

    // Convert various types to Buffer and write to MemoryStream
    stm = new MemoryStream();
    obj_ptr<Buffer_base> buf;
    obj_ptr<Blob_base> blob;
    obj_ptr<FormData_base> formData;
    obj_ptr<URLSearchParams_base> params;

    // Default content types based on context:
    // - HttpClient request: application/x-www-form-urlencoded (historical behavior)
    // - Response constructor: text/plain;charset=UTF-8 (Web API standard)
    const char* stringDefaultType = defaultFormUrlEncoded ? "application/x-www-form-urlencoded" : "text/plain;charset=UTF-8";
    const char* binaryDefaultType = defaultFormUrlEncoded ? "application/x-www-form-urlencoded" : "application/octet-stream";

    if (body->IsString() || body->IsStringObject()) {
        // the string body is its utf8 bytes; the value is rendered here
        // because the argument conversion takes real strings only
        exlib::string str = isolate->toString(body);

        hr = Buffer_base::from(str, "utf8", buf);
        if (hr.failed())
            return hr;

        if (headers) {
            Variant ct;
            if (headers->first("Content-Type", ct).is_return_null())
                headers->set("Content-Type", stringDefaultType);
        }
    } else if ((params = URLSearchParams_base::getInstance(body)) != NULL) {
        exlib::string s;
        hr = params->toString(s);
        if (hr.failed())
            return hr;

        buf = new Buffer(s.c_str(), s.length());
        if (headers) {
            Variant ct;
            if (headers->first("Content-Type", ct).is_return_null())
                headers->set("Content-Type", "application/x-www-form-urlencoded");
        }
    } else if (IsJSBuffer(body, false) && GetArgumentValue(isolate, body, buf).ok()) {
        // Handle Buffer type directly
        if (headers) {
            Variant ct;
            if (headers->first("Content-Type", ct).is_return_null())
                headers->set("Content-Type", "application/octet-stream");
        }
    } else {
        bool has_ContentType = false;
        exlib::string userType;

        if (headers) {
            Variant ct;
            if (!headers->first("Content-Type", ct).is_return_null()) {
                has_ContentType = true;
                userType = ct.string();
            }
        }

        formData = FormData_base::getInstance(body);

        if (formData) {
            // WHATWG Fetch: a FormData body always serializes as multipart/form-data,
            // the boundary generated by the encoder is written back to the header.
            exlib::string type = has_ContentType ? userType : "multipart/form-data";

            hr = formData->encode(type, blob);
            if (hr.failed())
                return hr;

            buf = blob.As<Blob>()->m_impl.getBuffer();

            if (headers) {
                exlib::string finalType;
                blob->get_type(finalType);
                if (!has_ContentType || (is_multipart_type(finalType) && !has_boundary_param(userType)))
                    headers->set("Content-Type", finalType);
            }
        } else if ((blob = Blob_base::getInstance(body)) != NULL) {
            buf = blob.As<Blob>()->m_impl.getBuffer();

            if (headers) {
                Variant ct;
                if (headers->first("Content-Type", ct).is_return_null()) {
                    exlib::string mimeType;
                    blob->get_type(mimeType);
                    if (mimeType.empty())
                        headers->set("Content-Type", binaryDefaultType);
                    else
                        headers->set("Content-Type", mimeType);
                }
            }
        } else if (body->IsNumber() || body->IsBoolean()) {
            // a scalar body is its text, like the string body it stands for
            exlib::string s = isolate->toString(body);

            hr = Buffer_base::from(s, "utf8", buf);
            if (hr.failed())
                return hr;

            if (headers) {
                Variant ct;
                if (headers->first("Content-Type", ct).is_return_null())
                    headers->set("Content-Type", stringDefaultType);
            }
        } else if (body->IsObject()) {
            // Object body is a form: it is serialized as multipart/form-data by
            // default (same as a FormData body).
            // The caller provided Content-Type is always preserved (except for a
            // multipart one without boundary, which is completed below).
            obj_ptr<FormData_base> converted;
            hr = GetArgumentValue(isolate, body, converted);
            if (hr.failed())
                return hr;

            exlib::string mimeType;

            if (has_ContentType && !is_form_type(userType))
                mimeType = "application/x-www-form-urlencoded";
            else if (has_ContentType)
                mimeType = userType;
            else
                mimeType = "multipart/form-data";

            hr = converted->encode(mimeType, blob);
            if (hr.failed())
                return hr;

            buf = blob.As<Blob>()->m_impl.getBuffer();

            if (headers) {
                exlib::string finalType;
                blob->get_type(finalType);
                if (!has_ContentType || (is_multipart_type(finalType) && !has_boundary_param(userType)))
                    headers->set("Content-Type", finalType);
            }
        } else {
            hr = GetArgumentValue(isolate, body, buf);
            if (hr.failed())
                return hr;

            if (headers) {
                Variant ct;
                if (headers->first("Content-Type", ct).is_return_null())
                    headers->set("Content-Type", binaryDefaultType);
            }
        }
    }

    stm->writeBuffer(buf, nullptr);
    stm->rewind();
    retVal = stm;
    return result_t();
}

#define TINY_SIZE 32768

class asyncSendTo : public AsyncState {
public:
    asyncSendTo(HttpMessage* pThis, Stream_base* stm,
        exlib::string& strCommand, AsyncHandle ac,
        bool headerOnly = false, bool content_length = true)
        : AsyncState(ac)
        , m_pThis(pThis)
        , m_stm(stm)
        , m_keepAlive(pThis->m_keepAlive)
        , m_upgrade(pThis->m_upgrade)
        , m_bResponse(pThis->m_bResponse)
        , m_strCommand(strCommand)
        , m_headerOnly(headerOnly)
        , m_content_length(content_length)
    {
        obj_ptr<Headers> headers = pThis->headers_snapshot();
        if (headers)
            m_headers = headers->clone_snapshot();
        else
            m_headers = new Headers();

        obj_ptr<Stream_base> bodyStream = pThis->body_stream_snapshot();
        m_body = pThis->body_snapshot();
        m_contentLength = 0;
        if (m_body)
            m_body->size(m_contentLength);

        // A small MemoryStream body is read synchronously into the response
        // buffer (see header), so it needs neither the tinybody pre-read nor
        // the streaming copy in body. Larger bodies keep streaming so a big
        // in-memory response does not get duplicated in the send buffer.
        if (!m_headerOnly && m_contentLength > 0 && m_contentLength < TINY_SIZE) {
            obj_ptr<Stream_base> body = bodyStream;
            if (!body && m_body) {
                int64_t sz = 0;
                if (m_body->size(sz).ok() && sz != 0)
                    body = m_body;
            }
            if (body)
                m_direct_body = as_memory_stream(body.get());

            if (m_direct_body) {
                init(header);
                return;
            }
        }

        if (!m_headerOnly && m_contentLength > 0 && m_contentLength < TINY_SIZE)
            init(tinybody);
        else
            init(header);
    }

    ON_STATE(asyncSendTo, tinybody)
    {
        obj_ptr<SeekableStream_base> body = m_body;
        if (!body)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP_BODY_NOT_COMPLETE").with_message("HttpMessage: body is not complete.");
        body->rewind();
        return body->readBuffer((int32_t)m_contentLength, m_bodyReadBuf, next(header));
    }

    ON_STATE(asyncSendTo, header)
    {
        size_t sz = m_strCommand.length();
        size_t sz1;
        obj_ptr<Buffer> send_buf;

        if (m_bodyReadBuf != NULL) {
            m_body_buf = Buffer::Cast(m_bodyReadBuf);
            m_body_length = m_body_buf->length();
            m_bodyReadBuf = obj_ptr<Buffer_base>();

            if (m_contentLength != (int32_t)m_body_length)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP_BODY_NOT_COMPLETE").with_message("HttpMessage: body is not complete.");
        }

        sz1 = m_pThis->getDataWithLength(m_headers.get(), m_keepAlive, m_upgrade,
            m_bResponse, nullptr, 0, m_content_length ? &m_contentLength : NULL);

        // Build the whole header block (and the tiny body) in the buffer that
        // is handed to the socket: one allocation and one copy of the status
        // line, instead of assembling a string and copying it again.
        size_t body_len = m_direct_body ? (size_t)m_contentLength : m_body_length;
        send_buf = new Buffer(nullptr, sz + 2 + sz1 + body_len);

        char* pBuf = (char*)send_buf->data();

        memcpy(pBuf, m_strCommand.c_str(), sz);
        pBuf[sz] = '\r';
        pBuf[sz + 1] = '\n';
        pBuf += sz + 2;

        size_t written = m_pThis->getDataWithLength(m_headers.get(), m_keepAlive, m_upgrade,
            m_bResponse, pBuf, sz1, m_content_length ? &m_contentLength : NULL);
        pBuf += written;

        if (written != sz1)
            send_buf->resize(sz + 2 + written + body_len);

        if (m_direct_body) {
            m_direct_body->rewind();
            int64_t got = m_direct_body->readInto((char*)pBuf, m_contentLength);
            if (got != m_contentLength)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP_BODY_NOT_COMPLETE").with_message("HttpMessage: body is not complete.");

            m_copySize = m_contentLength;
            m_buffer = send_buf;
            return m_stm->writeBuffer(m_buffer, next(body_ok));
        }

        if (m_body_length > 0)
            memcpy(pBuf, m_body_buf->data(), m_body_length);

        m_buffer = send_buf;
        return m_stm->writeBuffer(m_buffer, next(body));
    }

    ON_STATE(asyncSendTo, body)
    {
        if (m_headerOnly || m_contentLength == 0 || m_body_length > 0)
            return next();

        obj_ptr<SeekableStream_base> body = m_body;
        if (!body)
            return next();

        obj_ptr<SeekableStream_base> seekable = SeekableStream_base::getInstance(body);
        if (!seekable)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpMessage: request body must be seekable.");
        seekable->rewind();
        return body->copyTo(m_stm, m_contentLength, m_copySize, next(body_ok));
    }

    ON_STATE(asyncSendTo, body_ok)
    {
        if (m_contentLength != m_copySize)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP_BODY_NOT_COMPLETE").with_message("HttpMessage: body is not complete.");
        return next();
    }

public:
    HttpMessage* m_pThis;
    obj_ptr<Stream_base> m_stm;
    obj_ptr<Buffer_base> m_buffer;
    obj_ptr<Buffer_base> m_bodyReadBuf;
    obj_ptr<MemoryStream> m_direct_body;
    obj_ptr<Headers> m_headers;
    bool m_keepAlive;
    bool m_upgrade;
    bool m_bResponse;
    obj_ptr<SeekableStream_base> m_body;
    int64_t m_contentLength;
    int64_t m_copySize;
    size_t m_body_length = 0;
    obj_ptr<Buffer> m_body_buf;
    exlib::string m_strCommand;
    const char* m_strStatus;
    int32_t m_nStatus;
    bool m_headerOnly;
    bool m_content_length;
};

result_t HttpMessage::get_sent(bool& retVal)
{
    retVal = m_sent;
    return result_t();
}

result_t HttpMessage::text(exlib::string data, AsyncHandle ac)
{
    // `text` has a value overload and a read overload with the same arity; moving
    // the payload names the value one (the read form takes a non-const lvalue).
    // The read form is not overridden here: it is a plain passthrough, so the
    // inherited Message::text(exlib::string&, AsyncHandle) is the final overrider.
    return Message::text(std::move(data), std::move(ac));
}

result_t HttpMessage::arrayBuffer(std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac)
{
    return Message::arrayBuffer(retVal, std::move(ac));
}

result_t HttpMessage::json(v8::Local<v8::Value> data, AsyncHandle ac)
{
    setHeader("Content-Type", "application/json");
    return Message::json(data, std::move(ac));
}

result_t HttpMessage::json(Variant& retVal, AsyncHandle ac)
{
    exlib::string strType;

    if (firstHeader("Content-Type", strType).is_return_null())
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_HTTP_CONTENT_TYPE_MISSING").with_message("HttpRequest: Content-Type is missing.");

    if (strType.find("json") == exlib::string::npos)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("HttpMessage: Invalid content type.");

    return Message::json(retVal, std::move(ac));
}

result_t HttpMessage::pack(v8::Local<v8::Value> data, AsyncHandle ac)
{
    setHeader("Content-Type", "application/msgpack");
    return Message::pack(data, std::move(ac));
}

result_t HttpMessage::pack(Variant& retVal, AsyncHandle ac)
{
    exlib::string strType;

    if (firstHeader("Content-Type", strType).is_return_null())
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_HTTP_CONTENT_TYPE_MISSING").with_message("HttpRequest: Content-Type is missing.");

    size_t pos = strType.find(';');
    if (pos != exlib::string::npos)
        strType = strType.substr(0, pos);

    if (strType != "application/msgpack")
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("HttpMessage: Invalid content type.");

    return Message::pack(retVal, std::move(ac));
}

result_t HttpMessage::formData(obj_ptr<FormData_base>& retVal, AsyncHandle ac)
{
    // https://fetch.spec.whatwg.org/#dom-body-formdata
    // Only multipart/form-data (with a boundary) and application/x-www-form-urlencoded
    // can be parsed into a FormData, anything else is a TypeError.
    exlib::string strType;

    if (firstHeader("Content-Type", strType).is_return_null())
        return result_t::make(CALL_E_INVALID_DATA).with_code("ERR_INVALID_ARG_VALUE").with_type_name(errtype::kTypeError).with_message("Failed to execute 'formData' on 'Body': Content-Type is missing.");

    bool is_multipart = qstristr(strType.c_str(), "multipart/form-data") != NULL;
    bool is_urlencoded = qstristr(strType.c_str(), "urlencoded") != NULL;

    if (!is_multipart && !is_urlencoded)
        return result_t::make(CALL_E_INVALID_DATA).with_code("ERR_INVALID_ARG_VALUE").with_type_name(errtype::kTypeError).with_message("Failed to execute 'formData' on 'Body': the Content-Type is not a form type.");

    if (is_multipart && qstristr(strType.c_str(), "boundary") == NULL)
        return result_t::make(CALL_E_INVALID_DATA).with_code("ERR_INVALID_ARG_VALUE").with_type_name(errtype::kTypeError).with_message("Failed to execute 'formData' on 'Body': the multipart Content-Type is missing a boundary.");

    return consumeBody([this, &retVal, strType, is_multipart](result_t n, obj_ptr<Buffer_base> data) -> result_t {
        mark_body_used();

        if (n.is_return_null() || !data)
            return result_t::make(CALL_E_INVALID_DATA).with_code("ERR_INVALID_ARG_VALUE").with_type_name(errtype::kTypeError).with_message("Failed to execute 'formData' on 'Body': the body is empty.");

        obj_ptr<FormData> form = new FormData();
        result_t hr;

        if (is_multipart)
            hr = form->parseMultipart(data, strType.c_str());
        else {
            exlib::string strForm;
            data->toString(strForm);
            hr = form->parse(strForm);
        }

        if (hr.failed())
            return hr;

        retVal = form;
        return result_t();
    }, std::move(ac));
}

result_t HttpMessage::send(Stream_base* stm, exlib::string& strCommand,
    AsyncHandle ac, bool content_length)
{
    if (ac.isSync())
        return result_t::nosync();

    m_sent = true;
    return (new asyncSendTo(this, stm, strCommand, std::move(ac), false, content_length))->post(result_t());
}

result_t HttpMessage::sendHeader(Stream_base* stm, exlib::string& strCommand, bool content_length,
    AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    m_sent = true;
    return (new asyncSendTo(this, stm, strCommand, std::move(ac), true, content_length))->post(result_t());
}

result_t HttpMessage::readHeader(Stream_base* stm, AsyncHandle ac)
{
    return readHeader(stm, std::move(ac), false);
}

result_t HttpMessage::readHeader(Stream_base* stm, AsyncHandle ac, bool read_body)
{
    class asyncReadHeader : public AsyncState {
    public:
        asyncReadHeader(HttpMessage* pThis, BufferedStream_base* stm,
            AsyncHandle ac, bool read_body)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_stm(stm)
            , m_headCount(0)
            , m_headerSize(0)
            , m_hasContentLength(false)
            , m_readBody(read_body)
            , m_bResponse(pThis->m_bResponse)
            , m_bNoBody(pThis->m_bNoBody)
            , m_expectContinue(pThis->m_expectContinue)
            , m_keepAlive(pThis->m_keepAlive)
            , m_upgrade(pThis->m_upgrade)
            , m_maxHeadersCount(pThis->m_maxHeadersCount)
            , m_maxHeaderSize(pThis->m_maxHeaderSize)
            , m_maxBodySize(pThis->m_maxBodySize)
            , m_contentLength(pThis->m_contentLength)
            , m_bChunked(pThis->m_bChunked)
        {
            // Parse into a private collection and publish it only after the
            // header block is complete, so JS never shares a Headers map with
            // the parser worker. Keep any pre-existing header entries (a
            // header-only read can append to an existing message).
            obj_ptr<Headers> base = pThis->headers_snapshot();
            if (base)
                m_headers = base->clone_snapshot();
            else
                m_headers = new Headers();
            m_headers->m_lowercase_keys = true;
            init(begin);
        }

        void applyConnectionValue(const exlib::string& value)
        {
            if (http_header_has_token(value, "upgrade")) {
                m_upgrade = true;
                m_keepAlive = true;
            } else
                m_keepAlive = http_header_has_token(value, "keep-alive");
        }

        void appendHeaderValue(const char* name, int32_t szName, const char* value,
            int32_t szValue)
        {
            if (szName == 10 && !qstricmp(name, "connection", szName))
                applyConnectionValue(exlib::string(value, szValue));
            else
                m_headers->append_string(name, szName, value, szValue);
        }

        result_t appendHeaderLine(exlib::string& strLine)
        {
            int32_t p2;
            _parser p(strLine);

            p.skipWord(':');
            p2 = p.pos;
            if (0 == p2 || !p.want(':'))
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("HttpMessage: bad header: " + strLine);

            p.skipSpace();
            appendHeaderValue(p.string, p2, p.now(), p.left());
            return result_t();
        }

        void publish()
        {
            obj_ptr<Headers> oldHeaders;
            {
                std::lock_guard<exlib::spinlock> lock(m_pThis->m_stateLock);
                oldHeaders = m_pThis->m_headers.load();
                m_pThis->m_headers = m_headers;
                m_pThis->m_contentLength = m_contentLength;
                m_pThis->m_bChunked = m_bChunked;
                m_pThis->m_keepAlive = m_keepAlive;
                m_pThis->m_upgrade = m_upgrade;
            }
        }

        ON_STATE(asyncReadHeader, begin)
        {
            return m_stm->readLine(m_maxHeaderSize, m_strLine, next(header));
        }

        ON_STATE(asyncReadHeader, header)
        {
            if (m_strLine.length() > 0) {
                m_headerSize += (int64_t)m_strLine.length() + 2;
                if (m_headerSize > (int64_t)m_maxHeaderSize)
                    return result_t::make(CALL_E_OVERFLOW)
                        .with_type_name(errtype::kError)
                        .with_code("ERR_OUT_OF_RANGE")
                        .with_message("HttpMessage: header block is too large.");

                if (!qstricmp(m_strLine.c_str(), "content-length:", 15)) {
                    int64_t contentLength;

                    if (m_hasContentLength || !parse_content_length(m_strLine.c_str() + 15, contentLength))
                        return result_t::make(CALL_E_INVALID_DATA)
                            .with_type_name(errtype::kError)
                            .with_code("ERR_INVALID_STATE")
                            .with_message(m_hasContentLength
                                    ? "HttpMessage: duplicate content-length."
                                    : "HttpMessage: invalid content-length.");

                    m_hasContentLength = true;
                    m_contentLength = contentLength;

                    if (!m_bNoBody
                        && (m_maxBodySize >= 0
                            && contentLength > (int64_t)m_maxBodySize * 1024 * 1024))
                        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("HttpMessage: body is too huge.");

                    {
                        result_t hr = appendHeaderLine(m_strLine);
                        if (hr.failed())
                            return hr;

                        m_headCount++;
                    }
                } else if (!qstricmp(m_strLine.c_str(),
                               "transfer-encoding:", 18)) {
                    _parser p(m_strLine.c_str() + 18,
                        (int32_t)m_strLine.length() - 18);

                    p.skipSpace();
                    if (qstricmp(p.now(), "chunked"))
                        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpMessage: unknown transfer-encoding.");

                    m_bChunked = true;

                    result_t hr = appendHeaderLine(m_strLine);
                    if (hr.failed())
                        return hr;

                    m_headCount++;
                } else {
                    result_t hr = appendHeaderLine(m_strLine);
                    if (hr.failed())
                        return hr;

                    m_headCount++;
                }

                if (m_headCount > m_maxHeadersCount)
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpMessage: too many headers.");

                // Next field line: re-enter this state through a ticket. Passing
                // `this` would dispatch straight into a machine that is already
                // running (the phase lock rejects a non-initial post()).
                return m_stm->readLine(m_maxHeaderSize, m_strLine, next(header));
            }

            publish();

            // End of the header block. A full message continues with the body
            // in this machine; a header-only read stops here.
            if (!m_readBody)
                return next();

            if (m_expectContinue
                && (m_bChunked || m_contentLength > 0)) {
                exlib::string expect;

                if (!m_headers->first_string("Expect", expect).is_return_null()
                    && qstristr(expect.c_str(), "100-continue")) {
                    obj_ptr<Buffer_base> buf = new Buffer("HTTP/1.1 100 Continue\r\n\r\n", 25);
                    bool retVal;

                    return m_stm->write(buf, retVal, next(continue_sent));
                }
            }

            return m_pThis->readBody(next());
        }

        ON_STATE(asyncReadHeader, continue_sent)
        {
            return m_pThis->readBody(next());
        }

    public:
        HttpMessage* m_pThis;
        obj_ptr<BufferedStream_base> m_stm;
        obj_ptr<Headers> m_headers;
        obj_ptr<SeekableStream_base> m_body;
        exlib::string m_strLine;
        int32_t m_headCount;
        int64_t m_headerSize;
        bool m_hasContentLength;
        bool m_readBody;
        bool m_bResponse;
        bool m_bNoBody;
        bool m_expectContinue;
        bool m_keepAlive;
        bool m_upgrade;
        int32_t m_maxHeadersCount;
        int32_t m_maxHeaderSize;
        int32_t m_maxBodySize;
        int64_t m_contentLength;
        bool m_bChunked;
    };

    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<BufferedStream_base> _stm = BufferedStream_base::getInstance(stm);
    if (!_stm)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpMessage: only accept BufferedStream object.");

    obj_ptr<Stream_base> socket;
    _stm->get_stream(socket);
    m_socket = socket;

    obj_ptr<Stream_base> stream = _stm;
    m_stm = stream;

    return (new asyncReadHeader(this, _stm, std::move(ac), read_body))->post(result_t());
}

result_t HttpMessage::readBody(AsyncHandle ac)
{
    class asyncReadBody : public AsyncState {
    public:
        asyncReadBody(HttpMessage* pThis, BufferedStream_base* stm,
            AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_stm(stm)
            , m_bResponse(pThis->m_bResponse)
            , m_bNoBody(pThis->m_bNoBody)
            , m_bChunked(pThis->m_bChunked)
            , m_keepAlive(pThis->m_keepAlive)
            , m_maxChunkSize(pThis->m_maxChunkSize)
            , m_maxBodySize(pThis->m_maxBodySize)
            , m_contentLength(pThis->m_contentLength)
            , m_copySize(0)
        {
            init(begin);
        }

        void publishContentLength(int64_t value)
        {
            m_contentLength = value;
            std::lock_guard<exlib::spinlock> lock(m_pThis->m_stateLock);
            m_pThis->m_contentLength = value;
        }

        void publishTrailers()
        {
            if (m_trailers)
                m_pThis->publish_trailers(m_trailers.get());
        }

        ON_STATE(asyncReadBody, begin)
        {
            if (!m_bNoBody) {
                if (m_bChunked) {
                    if (m_maxBodySize == 0)
                        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("HttpMessage: body is too huge.");

                    if (m_contentLength > 0)
                        return result_t::invalid_data();
                    publishContentLength(0);

                    m_trailers = new Headers();
                    m_trailers->m_lowercase_keys = true;

                    m_body = m_pThis->ensure_body();
                    m_chunked = new ChunkedStream(m_stm, m_maxChunkSize, m_maxBodySize, m_trailers.get());
                    return m_chunked->copyTo(m_body, -1, m_copySize, next(body));
                }

                if (m_contentLength > 0 || (m_bResponse && !m_keepAlive && m_contentLength == -1)) {
                    m_body = m_pThis->ensure_body();
                    return m_stm->copyTo(m_body, m_contentLength, m_copySize, next(body));
                }
            }

            return next();
        }

        ON_STATE(asyncReadBody, body)
        {
            if (m_contentLength > 0 && m_contentLength != m_copySize)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_HTTP_BODY_NOT_COMPLETE").with_message("HttpMessage: body is not complete.");

            publishTrailers();

            if (m_body)
                m_body->rewind();
            return next();
        }

    public:
        HttpMessage* m_pThis;
        obj_ptr<BufferedStream_base> m_stm;
        obj_ptr<SeekableStream_base> m_body;
        obj_ptr<Stream_base> m_chunked;
        obj_ptr<Headers> m_trailers;
        bool m_bResponse;
        bool m_bNoBody;
        bool m_bChunked;
        bool m_keepAlive;
        int32_t m_maxChunkSize;
        int32_t m_maxBodySize;
        int64_t m_contentLength;
        int64_t m_copySize;
    };

    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<Stream_base> stmSnapshot = m_stm.load();
    if (!stmSnapshot)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpMessage: stream is not set.");

    obj_ptr<BufferedStream_base> stm = BufferedStream_base::getInstance(stmSnapshot.get());
    if (!stm)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpMessage: stream is not a BufferedStream.");

    return (new asyncReadBody(this, stm.get(), std::move(ac)))->post(result_t());
}

result_t HttpMessage::readFrom(Stream_base* stm, AsyncHandle ac)
{
    // The header reader continues into the body itself (the same machine), so
    // a full message does not need a wrapper state machine.
    return readHeader(stm, std::move(ac), true);
}

void HttpMessage::scanResponseHeaders(ResponseHeaders& out) const
{
    obj_ptr<Headers> headers = m_headers.load();
    for (size_t i = 0; i < headers->m_map.size(); i++) {
        const std::pair<exlib::string, Variant>& p = headers->m_map[i];
        const exlib::string& n = p.first;

        if (!out.server && !qstricmp(n.c_str(), "server"))
            out.server = true;
        else if (!out.cacheControl && !qstricmp(n.c_str(), "cache-control")) {
            out.cacheControl = true;
            p.second.toString(out.cacheControlValue);
        } else if (!out.lastModified && !qstricmp(n.c_str(), "last-modified"))
            out.lastModified = true;
        else if (!out.expires && !qstricmp(n.c_str(), "expires"))
            out.expires = true;
        else if (!out.date && !qstricmp(n.c_str(), "date"))
            out.date = true;
    }
}

void HttpMessage::appendHeader(const char* name, int32_t szName, const char* value,
    int32_t szValue)
{
    if (szName == 10 && !qstricmp(name, "connection", szName))
        apply_connection_value(exlib::string(value, szValue));
    else {
        obj_ptr<Headers> headers = m_headers.load();
        headers->append_string(name, szName, value, szValue);
    }
}

// Connection is managed by the message rather than emitted as an ordinary
// header, so a direct setHeader/appendHeader must update the keep-alive and
// upgrade flags the same way an inbound Connection header does. Otherwise
// setHeader('Connection', 'close') would be silently ignored.
void HttpMessage::apply_connection_value(const exlib::string& value)
{
    if (http_header_has_token(value, "upgrade")) {
        m_upgrade = true;
        m_keepAlive = true;
    } else
        m_keepAlive = http_header_has_token(value, "keep-alive");
}

result_t HttpMessage::appendHeader(exlib::string& strLine)
{
    int32_t p2;
    _parser p(strLine);

    p.skipWord(':');
    p2 = p.pos;
    if (0 == p2 || !p.want(':'))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("HttpMessage: bad header: " + strLine);

    p.skipSpace();
    appendHeader(p.string, p2, p.now(), p.left());

    return result_t();
}

inline void cp(char* buf, size_t sz, size_t& pos, const char* str, size_t szStr)
{
    buf += pos;

    pos += szStr;
    if (pos > sz) {
        szStr -= pos - sz;
        pos = sz;
    }

    memcpy(buf, str, szStr);
}

size_t HttpMessage::getDataWithLength(char* buf, size_t sz, const int64_t* contentLength)
{
    return getDataWithLength(m_headers.load(), m_keepAlive, m_upgrade,
        m_bResponse, buf, sz, contentLength);
}

size_t HttpMessage::getDataWithLength(Headers* headers, bool keepAlive, bool upgrade,
    bool response, char* buf, size_t sz, const int64_t* contentLength)
{
    if (!buf) {
        size_t sz = 2 + headers->size();

        // connection 10
        sz += 10 + 4 + (upgrade ? 7 : (keepAlive ? 10 : 5));

        if (contentLength) {
            int64_t l = *contentLength;

            // content-length 14
            if (l > 0) {
                sz += 14 + 4;
                while (l > 0) {
                    l /= 10;
                    sz++;
                }
            } else if (response)
                sz += 19;
        }

        return sz;
    }

    size_t pos = headers->getData(buf, sz);

    // connection 10
    cp(buf, sz, pos, "Connection: ", 12);
    if (upgrade)
        cp(buf, sz, pos, "upgrade\r\n", 9);
    else if (keepAlive)
        cp(buf, sz, pos, "keep-alive\r\n", 12);
    else
        cp(buf, sz, pos, "close\r\n", 7);

    if (contentLength) {
        int64_t l = *contentLength;

        // content-length 14
        if (l > 0) {
            char s[32];
            char* p;
            int32_t n;

            cp(buf, sz, pos, "Content-Length: ", 16);
            p = s + 32;
            *--p = 0;
            *--p = '\n';
            *--p = '\r';
            n = 2;

            while (l > 0) {
                *--p = l % 10 + '0';
                n++;
                l /= 10;
            }

            cp(buf, sz, pos, p, n);
        } else if (response)
            cp(buf, sz, pos, "Content-Length: 0\r\n", 19);
    }

    cp(buf, sz, pos, "\r\n", 2);

    return pos;
}

result_t HttpMessage::get_protocol(exlib::string& retVal)
{
    retVal = m_protocol;
    return result_t();
}

result_t HttpMessage::set_protocol(exlib::string newVal)
{
    const char* c_str = newVal.c_str();

    if (qstrcmp(c_str, "HTTP/", 5) || !qisdigit(c_str[5]) || c_str[6] != '.'
        || !qisdigit(c_str[7]) || c_str[8])
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpMessage: bad protocol version.");

    m_keepAlive = ((c_str[5] - '0') * 10 + c_str[7] - '0') > 10;

    m_protocol = newVal;
    return result_t();
}

result_t HttpMessage::get_headers(obj_ptr<Headers_base>& retVal)
{
    retVal = m_headers.load();
    return result_t();
}

result_t HttpMessage::get_keepAlive(bool& retVal)
{
    retVal = m_keepAlive;
    return result_t();
}

result_t HttpMessage::set_keepAlive(bool newVal)
{
    m_keepAlive = newVal;
    return result_t();
}

result_t HttpMessage::get_upgrade(bool& retVal)
{
    retVal = m_upgrade;
    return result_t();
}

result_t HttpMessage::set_upgrade(bool newVal)
{
    m_upgrade = newVal;
    return result_t();
}

result_t HttpMessage::get_maxHeadersCount(int32_t& retVal)
{
    retVal = m_maxHeadersCount;
    return result_t();
}

result_t HttpMessage::set_maxHeadersCount(int32_t newVal)
{
    if (newVal < 0)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_format("maxHeadersCount must be non-negative, received %d.", newVal).with_result(result_t::out_of_range());

    m_maxHeadersCount = newVal;
    return result_t();
}

result_t HttpMessage::get_maxHeaderSize(int32_t& retVal)
{
    retVal = m_maxHeaderSize;
    return result_t();
}

result_t HttpMessage::set_maxHeaderSize(int32_t newVal)
{
    if (newVal < 0)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_format("maxHeaderSize must be non-negative, received %d.", newVal).with_result(result_t::out_of_range());

    m_maxHeaderSize = newVal;
    return result_t();
}

result_t HttpMessage::get_maxChunkSize(int32_t& retVal)
{
    retVal = m_maxChunkSize;
    return result_t();
}

result_t HttpMessage::set_maxChunkSize(int32_t newVal)
{
    m_maxChunkSize = newVal;
    return result_t();
}

result_t HttpMessage::get_maxBodySize(int32_t& retVal)
{
    retVal = m_maxBodySize;
    return result_t();
}

result_t HttpMessage::set_maxBodySize(int32_t newVal)
{
    m_maxBodySize = newVal;
    return result_t();
}

result_t HttpMessage::get_socket(obj_ptr<Stream_base>& retVal)
{
    obj_ptr<Stream_base> socket = m_socket.load();
    if (!socket)
        return result_t::return_null();

    retVal = socket;
    return result_t();
}

result_t HttpMessage::hasHeader(exlib::string name, bool& retVal)
{
    return m_headers.load()->has(name, retVal);
}

result_t HttpMessage::firstHeader(exlib::string name, exlib::string& retVal)
{
    return m_headers.load()->first_string(name, retVal);
}

result_t firstHeaderValue(HttpMessage_base* msg, exlib::string name, exlib::string& retVal)
{
    exlib::string value;
    result_t hr = msg->firstHeader(name, value);
    if (hr.failed() || hr.is_return_null())
        return hr;

    retVal = value;
    return result_t();
}

result_t HttpMessage::allHeader(exlib::string name, HttpMessage_base::Union_allHeader_ret& retVal)
{
    if (name.empty()) {
        HeaderMap map;
        result_t hr = getHeaders(map);
        if (hr.failed())
            return hr;

        retVal = std::move(map);
        return result_t();
    }

    std::vector<exlib::string> values;
    result_t hr = m_headers.load()->all(name, values);
    if (hr.failed())
        return hr;

    retVal = std::move(values);
    return result_t();
}

result_t HttpMessage::appendHeader(HeaderMap& map)
{
    result_t hr;

    for_each_header_value(map, [&](const exlib::string& name, const exlib::string& value) {
        if (hr.ok())
            hr = check_header_pair(name, value);
    });

    if (hr.failed())
        return hr;

    return m_headers.load()->append(map);
}

result_t HttpMessage::appendHeader(Headers_base* headers)
{
    Headers* hdrs = static_cast<Headers*>(headers);
    result_t hr = check_header_list(hdrs);
    if (hr.failed())
        return hr;

    for (int32_t i = 0; i < (int32_t)hdrs->m_map.size(); i++) {
        auto& it = hdrs->m_map[i];
        const exlib::string& value = it.second.stringRef();
        appendHeader(it.first.c_str(), (int32_t)it.first.length(),
            value.c_str(), (int32_t)value.length());
    }
    return result_t();
}

result_t HttpMessage::appendHeaderString(exlib::string name, exlib::string value)
{
    result_t hr = check_header_pair(name, value);
    if (hr.failed())
        return hr;

    if (name.length() == 10 && !qstricmp(name.c_str(), "connection")) {
        apply_connection_value(value);
        return result_t();
    }

    return m_headers.load()->append_pair(std::move(name), std::move(value));
}

result_t HttpMessage::setHeaderString(exlib::string name, exlib::string value)
{
    result_t hr = check_header_pair(name, value);
    if (hr.failed())
        return hr;

    if (name.length() == 10 && !qstricmp(name.c_str(), "connection")) {
        apply_connection_value(value);
        return result_t();
    }

    return m_headers.load()->set_pair(std::move(name), std::move(value));
}

result_t HttpMessage::appendHeader(exlib::string name, HttpMessage_base::Union_appendHeader_value value)
{
    exlib::string str;
    header_value_string(value, str);

    return appendHeaderString(std::move(name), std::move(str));
}

result_t HttpMessage::appendHeader(exlib::string name, std::vector<HttpMessage_base::Union_appendHeader_values>& values)
{
    std::vector<exlib::string> strs;
    result_t hr = header_value_strings(name, values, strs);
    if (hr.failed())
        return hr;

    if (!qstricmp(name.c_str(), "connection")) {
        for (auto& str : strs)
            apply_connection_value(str);
        return result_t();
    }

    obj_ptr<Headers> current = m_headers.load();
    for (auto& str : strs) {
        hr = current->append_pair(name, str);
        if (hr.failed())
            return hr;
    }

    return result_t();
}

result_t HttpMessage::setHeader(HeaderMap& map)
{
    result_t hr;

    for_each_header_value(map, [&](const exlib::string& name, const exlib::string& value) {
        if (hr.ok())
            hr = check_header_pair(name, value);
    });

    if (hr.failed())
        return hr;

    return m_headers.load()->set(map);
}

result_t HttpMessage::setHeader(Headers_base* headers)
{
    result_t hr = check_header_list(static_cast<Headers*>(headers));
    if (hr.failed())
        return hr;

    obj_ptr<Headers> current = m_headers.load();
    current->clear();
    return current->init(headers);
}

result_t HttpMessage::setHeader(exlib::string name, HttpMessage_base::Union_setHeader_value value)
{
    exlib::string str;
    header_value_string(value, str);

    return setHeaderString(std::move(name), std::move(str));
}

result_t HttpMessage::setHeader(exlib::string name, std::vector<HttpMessage_base::Union_setHeader_values>& values)
{
    std::vector<exlib::string> strs;
    result_t hr = header_value_strings(name, values, strs);
    if (hr.failed())
        return hr;

    if (!qstricmp(name.c_str(), "connection")) {
        for (auto& str : strs)
            apply_connection_value(str);
        return result_t();
    }

    obj_ptr<Headers> current = m_headers.load();
    hr = current->remove(name);
    if (hr.failed())
        return hr;

    for (auto& str : strs) {
        hr = current->append_pair(name, str);
        if (hr.failed())
            return hr;
    }

    return result_t();
}

result_t HttpMessage::removeHeader(exlib::string name)
{
    return m_headers.load()->remove(name);
}

result_t HttpMessage::getHeader(exlib::string name, v8::Local<v8::Value>& retVal)
{
    obj_ptr<Headers> headers = m_headers.load();
    bool has;
    result_t hr = headers->has(name, has);
    if (hr.failed())
        return hr;

    if (!has)
        return result_t::return_undefined();

    Variant value;
    hr = headers->first(name, value);
    if (hr.failed())
        return hr;

    retVal = value;
    return result_t();
}

result_t HttpMessage::getHeaders(HeaderMap& retVal)
{
    HeaderMap map;

    // headers is a string-only collection, so every entry is one string; a
    // repeated name becomes a String[] value, the same shape the former
    // multi-value NObject produced.
    obj_ptr<Headers> headers = m_headers.load();
    for (auto& item : headers->m_map) {
        exlib::string value = item.second.string();
        HeaderMapValue* existing = map.find(item.first);

        if (!existing)
            map.set(item.first, HeaderMapValue(value));
        else if (auto values_ptr = std::get_if<std::vector<exlib::string>>(existing))
            values_ptr->push_back(value);
        else {
            std::vector<exlib::string> values;
            values.push_back(std::get<exlib::string>(*existing));
            values.push_back(value);
            *existing = std::move(values);
        }
    }

    retVal = std::move(map);
    return result_t();
}

result_t HttpMessage::get_headersSent(bool& retVal)
{
    retVal = m_sent;
    return result_t();
}

result_t HttpMessage::get_trailers(obj_ptr<Headers_base>& retVal)
{
    retVal = ensure_trailers();
    return result_t();
}

result_t HttpMessage::addTrailers(HeaderMap& headers)
{
    obj_ptr<Headers> trailers = ensure_trailers();
    return trailers->append(headers);
}

result_t HttpMessage::get_stream(obj_ptr<Stream_base>& retVal)
{
    obj_ptr<Stream_base> stm = m_stm.load();
    if (!stm)
        return result_t::return_null();

    retVal = stm;
    return result_t();
}

result_t HttpMessage::clear()
{
    Message::clear();

    m_protocol.assign("HTTP/1.1", 8);
    m_keepAlive = true;
    m_upgrade = false;

    m_origin.clear();
    m_encoding.clear();

    obj_ptr<Headers> headers = m_headers.load();
    headers->clear();
    headers->m_lowercase_keys = false;

    obj_ptr<Headers> trailers = m_trailers.load();
    if (trailers)
        trailers->clear();

    m_stm = nullptr;
    m_socket = nullptr;

    m_contentLength = -1;
    m_bChunked = false;
    m_sent = false;

    return result_t();
}

result_t HttpMessage::clone(obj_ptr<Message_base>& retVal)
{
    // HttpMessage is an abstract base class, cannot be cloned directly
    return result_t::invalid_call();
}

void HttpMessage::copyTo(HttpMessage* target)
{
    // Copy base Message properties
    Message::copyTo(target);

    // Copy HttpMessage specific properties
    target->m_protocol = m_protocol;
    target->m_keepAlive = m_keepAlive;
    target->m_upgrade = m_upgrade;
    target->m_maxHeadersCount = m_maxHeadersCount;
    target->m_maxHeaderSize = m_maxHeaderSize;
    target->m_maxChunkSize = m_maxChunkSize;
    target->m_maxBodySize = m_maxBodySize;
    target->m_origin = m_origin;
    target->m_encoding = m_encoding;
    target->m_contentLength = m_contentLength;
    target->m_bChunked = m_bChunked;

    // Clone headers by iterating over the map directly
    obj_ptr<Headers> headers = m_headers.load();
    if (headers) {
        obj_ptr<Headers> copied = new Headers();
        for (size_t i = 0; i < headers->m_map.size(); i++) {
            auto& p = headers->m_map[i];
            copied->append(p.first, p.second.string());
        }
        target->m_headers = copied;
    }

    // Clone trailers
    obj_ptr<Headers> trailers = m_trailers.load();
    if (trailers) {
        obj_ptr<Headers> copied = new Headers();
        for (size_t i = 0; i < trailers->m_map.size(); i++) {
            auto& p = trailers->m_map[i];
            copied->append(p.first, p.second.string());
        }
        target->m_trailers = copied;
    }
}

} /* namespace fibjs */
