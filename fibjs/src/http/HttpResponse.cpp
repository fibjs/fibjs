/*
 * HttpResponse.cpp
 *
 *  Created on: Aug 13, 2012
 *      Author: lion
 */

#include "object.h"
#include "ifs/http.h"
#include "ifs/json.h"
#include "HttpResponse.h"
#include "HttpCookie.h"
#include "HttpMessage.h"
#include "Headers.h"
#include "ifs/HttpResponseOptions.h"
#include "Buffer.h"
#include "union_helpers.h"
#include "MemoryStream.h"
#include "Isolate.h"

namespace fibjs {

// A plain-object `headers` is copied into a native Headers collection while
// the JS isolate is still available; the async json() phase then only sees
// owned C++ values.
static result_t normalize_response_headers(HttpResponseOptions* options)
{
    if (!options || !options->headers.has_value())
        return result_t();

    auto& headers = options->headers.value();
    if (auto map = std::get_if<HeaderMap>(&headers)) {
        obj_ptr<Headers> hdrs = new Headers();
        result_t hr = hdrs->append(*map);
        if (hr.failed())
            return hr;

        headers = obj_ptr<Headers_base>(hdrs);
    }

    return result_t();
}

result_t HttpResponse_base::_new(obj_ptr<HttpResponse_base>& retVal, v8::Local<v8::Object> This)
{
    retVal = new HttpResponse();
    return result_t();
}

result_t HttpResponse_base::_new(v8::Local<v8::Value> body, HttpResponseOptions* options,
    obj_ptr<HttpResponse_base>& retVal, v8::Local<v8::Object> This)
{
    Isolate* isolate = Isolate::current();
    obj_ptr<HttpResponse> resp = new HttpResponse();
    result_t hr;

    if (options) {
        if (options->status.has_value())
            resp->set_statusCode(options->status.value());

        if (options->statusText.has_value())
            resp->set_statusMessage(options->statusText.value());

        hr = normalize_response_headers(options);
        if (hr.failed())
            return hr;

        if (options->headers.has_value()) {
            obj_ptr<HttpMessage_base> hdrRet;
            hr = resp->setHeader(std::get<obj_ptr<Headers_base>>(options->headers.value()).get(), hdrRet);
            if (hr.failed())
                return hr;
        }
    }

    // Handle body using body_to_stream helper
    obj_ptr<SeekableStream_base> stm;
    obj_ptr<Headers_base> hdrs;
    resp->get_headers(hdrs);

    hr = body_to_stream(isolate, body, stm, hdrs);
    if (hr.failed())
        return hr;

    if (stm)
        resp->set_body(stm);

    retVal = resp;
    return result_t();
}

result_t HttpResponse::get_protocol(exlib::string& retVal)
{
    return m_message->get_protocol(retVal);
}

result_t HttpResponse::set_protocol(exlib::string newVal)
{
    return m_message->set_protocol(newVal);
}

result_t HttpResponse::get_headers(obj_ptr<Headers_base>& retVal)
{
    return m_message->get_headers(retVal);
}

result_t HttpResponse::get_body(obj_ptr<Stream_base>& retVal)
{
    return m_message->get_body(retVal);
}

result_t HttpResponse::set_body(Stream_base* newVal)
{
    return m_message->set_body(newVal);
}

result_t HttpResponse::get_bodyUsed(bool& retVal)
{
    return m_message->get_bodyUsed(retVal);
}

result_t HttpResponse::read(int32_t bytes, obj_ptr<Buffer_base>& retVal,
    AsyncHandle ac)
{
    return m_message->read(bytes, retVal, std::move(ac));
}

result_t HttpResponse::readAll(obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    return m_message->readAll(retVal, std::move(ac));
}

result_t HttpResponse::setEncoding(exlib::string encoding, obj_ptr<Message_base>& retVal)
{
    obj_ptr<Message_base> r;
    m_message->setEncoding(encoding, r);

    // the caller keeps the response it called this on, like node's readable
    retVal = this;
    return result_t();
}

result_t HttpResponse::write(Union_write_data data, bool& retVal, AsyncHandle ac)
{
    if (std::holds_alternative<obj_ptr<Buffer_base>>(data))
        return write(std::get<obj_ptr<Buffer_base>>(data).get(), retVal, std::move(ac));

    return write(std::get<exlib::string>(data), retVal, std::move(ac));
}

result_t HttpResponse::write(Buffer_base* data, bool& retVal, AsyncHandle ac)
{
    return m_message->write(data, retVal, std::move(ac));
}

result_t HttpResponse::write(exlib::string data, bool& retVal, AsyncHandle ac)
{
    // The body is written with the message's UTF-8 bytes; an in-memory body
    // completes in the sync phase (see Message::write), so no Buffer has to be
    // built here first.
    return m_message->write(std::move(data), retVal, std::move(ac));
}

result_t HttpResponse::text(exlib::string data, AsyncHandle ac)
{
    // `text` has a value overload and a read overload with the same arity; moving
    // the payload names the value one (the read form takes a non-const lvalue)
    return m_message->text(std::move(data), std::move(ac));
}

result_t HttpResponse::text(exlib::string& retVal, AsyncHandle ac)
{
    // the group makes the plain call ambiguous; the cast only names the overload
    // (the call itself stays virtual)
    auto fn = static_cast<result_t (Message::*)(exlib::string&, AsyncHandle)>(&Message::text);
    return (m_message.get()->*fn)(retVal, std::move(ac));
}

result_t HttpResponse::arrayBuffer(std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac)
{
    return m_message->arrayBuffer(retVal, std::move(ac));
}

result_t HttpResponse::formData(obj_ptr<FormData_base>& retVal, AsyncHandle ac)
{
    return m_message->formData(retVal, std::move(ac));
}

result_t HttpResponse::json(v8::Local<v8::Value> data, AsyncHandle ac)
{
    return m_message->json(data, std::move(ac));
}

result_t HttpResponse::json(v8::Local<v8::Value> data, HttpResponseOptions* options, Variant& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        // Sync phase (V8-safe): encode the body here (same as Message::json's
        // sync phase, which cannot be reused because it would take the shared
        // handle). The options record is native, so it is handled entirely in
        // the async phase below.
        exlib::string str;
        result_t hr = json_base::encode(data, str);
        if (hr.failed())
            return hr;

        ac.ctxv().resize(1);
        ac.ctxv()[0] = new Buffer(str.c_str(), str.length());

        return result_t::nosync();
    }

    // Async phase (C++-only, no V8 access): apply status / statusText /
    // headers, then let m_message write the encoded body (which also sets
    // Content-Type: application/json).
    if (options) {
        result_t hr = normalize_response_headers(options);
        if (hr.failed())
            return hr;

        if (options->status.has_value())
            set_statusCode(options->status.value());
        if (options->statusText.has_value())
            set_statusMessage(options->statusText.value());
        // appendHeader keeps any headers set before json(); the JSON body
        // write below sets/overrides Content-Type.
        if (options->headers.has_value())
            m_message->appendHeader(std::get<obj_ptr<Headers_base>>(options->headers.value()).get());
    }

    return m_message->json(data, std::move(ac));
}

result_t HttpResponse::json(Variant& retVal, AsyncHandle ac)
{
    return m_message->json(retVal, std::move(ac));
}

result_t HttpResponse::pack(v8::Local<v8::Value> data, AsyncHandle ac)
{
    return m_message->pack(data, std::move(ac));
}

result_t HttpResponse::pack(Variant& retVal, AsyncHandle ac)
{
    return m_message->pack(retVal, std::move(ac));
}

result_t HttpResponse::blob(exlib::string type, obj_ptr<Blob_base>& retVal, AsyncHandle ac)
{
    // If no explicit type given, use the response Content-Type header
    if (type.empty())
        m_message->firstHeader("Content-Type", type);
    return m_message->blob(type, retVal, std::move(ac));
}

result_t HttpResponse::bytes(obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    return m_message->bytes(retVal, std::move(ac));
}

result_t HttpResponse::get_length(int64_t& retVal)
{
    return m_message->get_length(retVal);
}

result_t HttpResponse::get_keepAlive(bool& retVal)
{
    return m_message->get_keepAlive(retVal);
}

result_t HttpResponse::set_keepAlive(bool newVal)
{
    return m_message->set_keepAlive(newVal);
}

result_t HttpResponse::get_upgrade(bool& retVal)
{
    return m_message->get_upgrade(retVal);
}

result_t HttpResponse::set_upgrade(bool newVal)
{
    return m_message->set_upgrade(newVal);
}

result_t HttpResponse::get_maxHeadersCount(int32_t& retVal)
{
    return m_message->get_maxHeadersCount(retVal);
}

result_t HttpResponse::set_maxHeadersCount(int32_t newVal)
{
    return m_message->set_maxHeadersCount(newVal);
}

result_t HttpResponse::get_maxHeaderSize(int32_t& retVal)
{
    return m_message->get_maxHeaderSize(retVal);
}

result_t HttpResponse::set_maxHeaderSize(int32_t newVal)
{
    return m_message->set_maxHeaderSize(newVal);
}

result_t HttpResponse::get_maxChunkSize(int32_t& retVal)
{
    return m_message->get_maxChunkSize(retVal);
}

result_t HttpResponse::set_maxChunkSize(int32_t newVal)
{
    return m_message->set_maxChunkSize(newVal);
}

result_t HttpResponse::get_maxBodySize(int32_t& retVal)
{
    return m_message->get_maxBodySize(retVal);
}

result_t HttpResponse::set_maxBodySize(int32_t newVal)
{
    return m_message->set_maxBodySize(newVal);
}

result_t HttpResponse::get_socket(obj_ptr<Stream_base>& retVal)
{
    return m_message->get_socket(retVal);
}

result_t HttpResponse::hasHeader(exlib::string name, bool& retVal)
{
    return m_message->hasHeader(name, retVal);
}

result_t HttpResponse::firstHeader(exlib::string name, exlib::string& retVal)
{
    return m_message->firstHeader(name, retVal);
}

result_t HttpResponse::allHeader(exlib::string name, Union_allHeader_ret& retVal)
{
    return m_message->allHeader(name, retVal);
}

result_t HttpResponse::appendHeader(HeaderMap& map, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->appendHeader(map);
}

result_t HttpResponse::appendHeader(Headers_base* headers, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->appendHeader(headers);
}

result_t HttpResponse::appendHeader(exlib::string name, Union_appendHeader_value value, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->appendHeader(std::move(name), std::move(value));
}

result_t HttpResponse::appendHeader(exlib::string name, std::vector<Union_appendHeader_values>& values, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->appendHeader(name, values);
}

result_t HttpResponse::setHeader(HeaderMap& map, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->setHeader(map);
}

result_t HttpResponse::setHeader(Headers_base* headers, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->setHeader(headers);
}

result_t HttpResponse::setHeader(exlib::string name, Union_setHeader_value value, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->setHeader(std::move(name), std::move(value));
}

result_t HttpResponse::setHeader(exlib::string name, std::vector<Union_setHeader_values>& values, obj_ptr<HttpMessage_base>& retVal)
{
    retVal = this;
    return m_message->setHeader(name, values);
}

result_t HttpResponse::removeHeader(exlib::string name)
{
    return m_message->removeHeader(name);
}

result_t HttpResponse::getHeader(exlib::string name, exlib::string& retVal)
{
    v8::Local<v8::Value> value;
    result_t hr = m_message->getHeader(name, value);
    if (hr.failed() || hr.is_return_undefined())
        return hr;

    exlib::string str;
    result_t conv_hr = GetArgumentValue(holder(), value, str);
    if (conv_hr.failed())
        return conv_hr;
    retVal = str;
    return result_t();
}

result_t HttpResponse::getHeaders(HeaderMap& retVal)
{
    return m_message->getHeaders(retVal);
}

result_t HttpResponse::get_headersSent(bool& retVal)
{
    m_message->get_headersSent(retVal);
    if (m_headersFlushed)
        retVal = true;
    return result_t();
}

result_t HttpResponse::get_trailers(obj_ptr<Headers_base>& retVal)
{
    return m_message->get_trailers(retVal);
}

result_t HttpResponse::addTrailers(HeaderMap& headers)
{
    return m_message->addTrailers(headers);
}

result_t HttpResponse::get_sent(bool& retVal)
{
    return m_message->get_sent(retVal);
}

result_t HttpResponse::get_value(exlib::string& retVal)
{
    return m_message->get_value(retVal);
}

result_t HttpResponse::set_value(exlib::string newVal)
{
    return m_message->set_value(newVal);
}

result_t HttpResponse::get_params(obj_ptr<NArray>& retVal)
{
    return m_message->get_params(retVal);
}

result_t HttpResponse::get_lastError(exlib::string& retVal)
{
    return m_message->get_lastError(retVal);
}

result_t HttpResponse::set_lastError(exlib::string newVal)
{
    return m_message->set_lastError(newVal);
}

result_t HttpResponse::end(obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    m_writableEnded = true;
    result_t hr = m_message->end(retVal, std::move(ac));
    // the inner message wrote itself into the slot; the caller keeps the object
    // it called this on (node: `res.end()` -> res)
    retVal = this;
    return hr;
}

result_t HttpResponse::end(Buffer_base* data, obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    m_writableEnded = true;
    result_t hr = m_message->end(data, retVal, std::move(ac));
    retVal = this;
    return hr;
}

result_t HttpResponse::end(Buffer_base* data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    m_writableEnded = true;
    result_t hr = m_message->end(data, encoding, retVal, std::move(ac));
    retVal = this;
    return hr;
}

result_t HttpResponse::end(exlib::string data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    m_writableEnded = true;
    result_t hr = m_message->end(data, encoding, retVal, std::move(ac));
    retVal = this;
    return hr;
}

result_t HttpResponse::isEnded(bool& retVal)
{
    return m_message->isEnded(retVal);
}

result_t HttpResponse::clear()
{
    m_message->clear();

    std::vector<obj_ptr<HttpCookie_base>> old_cookies;
    {
        std::lock_guard<exlib::spinlock> lock(m_cookiesLock);
        old_cookies.swap(m_cookies);
        m_cookies_filled = false;
    }
    set_statusCode(200);
    m_destroyed = false;
    m_writableEnded = false;
    m_writableFinished = false;
    m_headersFlushed = false;

    return result_t();
}

static const char* const status_lines[] = {
#define LEVEL_100 0
    " 100 Continue", " 101 Switching Protocols", " 102 Processing",
#define LEVEL_200 3
    " 200 OK", " 201 Created", " 202 Accepted",
    " 203 Non-Authoritative Information", " 204 No Content",
    " 205 Reset Content", " 206 Partial Content", " 207 Multi-Status",
#define LEVEL_300 11
    " 300 Multiple Choices", " 301 Moved Permanently", " 302 Object moved",
    " 303 See Other", " 304 Not Modified", " 305 Use Proxy", " 306 unused",
    " 307 Temporary Redirect",
#define LEVEL_400 19
    " 400 Bad Request", " 401 Authorization Required",
    " 402 Payment Required", " 403 Forbidden", " 404 File Not Found",
    " 405 Method Not Allowed", " 406 Not Acceptable",
    " 407 Proxy Authentication Required", " 408 Request Time-out",
    " 409 Conflict", " 410 Gone", " 411 Length Required",
    " 412 Precondition Failed", " 413 Request Entity Too Large",
    " 414 Request-URI Too Large", " 415 Unsupported Media Type",
    " 416 Requested Range Not Satisfiable", " 417 Expectation Failed",
    " 418 Host Not Found", " 419 unused", " 420 unused", " 421 unused",
    " 422 Unprocessable Entity", " 423 Locked", " 424 Failed Dependency",
#define LEVEL_500 44
    " 500 Internal Server Error", " 501 Method Not Implemented",
    " 502 Bad Gateway", " 503 Service Temporarily Unavailable",
    " 504 Gateway Time-out", " 505 HTTP Version Not Supported",
    " 506 Variant Also Negotiates", " 507 Insufficient Storage",
    " 508 unused", " 509 unused", " 510 Not Extended"
#define RESPONSE_CODES 55
};
static int32_t shortcut[6] = { LEVEL_100, LEVEL_200, LEVEL_300, LEVEL_400, LEVEL_500, RESPONSE_CODES };
static unsigned char status_lines_size[RESPONSE_CODES];

static class _init_status_line {
public:
    _init_status_line()
    {
        int32_t i;

        for (i = 0; i < RESPONSE_CODES; i++)
            status_lines_size[i] = (unsigned char)qstrlen(status_lines[i]);
    }
} s_init_status_line;

result_t http_base::get_STATUS_CODES(StringMap& retVal)
{
    StringMap map;

    for (int32_t i = 0; i < RESPONSE_CODES; i++)
        map.set(exlib::string(status_lines[i] + 1, 3), exlib::string(status_lines[i] + 5));

    retVal = std::move(map);

    return result_t();
}

exlib::string HttpResponse::prepareHeaders()
{
    std::vector<obj_ptr<HttpCookie_base>> cookies;
    {
        std::lock_guard<exlib::spinlock> lock(m_cookiesLock);
        if (m_cookies_filled) {
            cookies.swap(m_cookies);
            m_cookies_filled = false;
        }
    }

    for (auto& cookie : cookies) {
        exlib::string str;

        if (cookie) {
            cookie->toString(str);
            m_message->appendHeader("Set-Cookie", str);
        }
    }

    exlib::string strCommand;
    exlib::string statusMessage;
    int32_t statusCode;
    exlib::string rawStatusMessage;
    {
        std::lock_guard<exlib::spinlock> lock(m_statusLock);
        statusCode = m_statusCode;
        rawStatusMessage = m_statusMessage;
    }

    if (rawStatusMessage.empty()) {
        if (statusCode >= 100 && statusCode < 600) {
            int32_t n = statusCode / 100;
            if (shortcut[n - 1] + statusCode % 100 < shortcut[n]) {
                int32_t pos = shortcut[statusCode / 100 - 1] + statusCode % 100;
                statusMessage.assign(status_lines[pos], status_lines_size[pos]);
            }
        }

        if (statusMessage.empty()) {
            char buf[32];
            snprintf(buf, sizeof(buf), " %d Unknown", statusCode);
            statusMessage = buf;
        }
    } else {
        char buf[32];

        snprintf(buf, sizeof(buf), " %d ", statusCode);
        statusMessage = buf;
        statusMessage.append(rawStatusMessage);
    }

    get_protocol(strCommand);
    strCommand.append(statusMessage);

    return strCommand;
}

result_t HttpResponse::readFrom(Stream_base* stm, AsyncHandle ac, bool headerOnly)
{
    class asyncReadFrom : public AsyncState {
    public:
        asyncReadFrom(HttpResponse* pThis, BufferedStream_base* stm,
            AsyncHandle ac, bool headerOnly)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_stm(stm)
            , m_headerOnly(headerOnly)
        {
            init(begin);
        }

        ON_STATE(asyncReadFrom, begin)
        {
            return m_stm->readLine(m_pThis->m_message->m_maxHeaderSize, m_strLine, next(command));
        }

        ON_STATE(asyncReadFrom, command)
        {
            if (n.is_return_null())
                return result_t::closed();

            result_t hr;
            const char* c_str = m_strLine.c_str();
            int32_t len = (int32_t)m_strLine.length();

            if (len < 12 || c_str[8] != ' '
                || !qisdigit(c_str[9]) || !qisdigit(c_str[10]) || !qisdigit(c_str[11])
                || qisdigit(c_str[12]))
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpResponse: bad protocol: " + m_strLine);

            int32_t status = (c_str[9] - '0') * 100 + (c_str[10] - '0') * 10 + (c_str[11] - '0');

            m_pThis->set_statusCode(status);
            m_pThis->set_statusMessage(c_str[12] == ' ' ? c_str + 13 : c_str + 12);

            m_strLine.resize(8);
            hr = m_pThis->set_protocol(m_strLine);
            if (hr.failed())
                return hr;

            // RFC 9110 15.2 / RFC 9112 6.1: a 1xx (other than 101, which ends
            // HTTP framing) is an interim response. Its header block is read and
            // discarded, then the real response is read from the same stream.
            if (status >= 100 && status < 200 && status != 101)
                return m_pThis->m_message->readHeader(m_stm, next(interim_done));

            if (m_headerOnly)
                return m_pThis->m_message->readHeader(m_stm, next());

            return m_pThis->m_message->readFrom(m_stm, next());
        }

        ON_STATE(asyncReadFrom, interim_done)
        {
            // Drop everything from the interim response before reading the
            // final one, so its headers and status do not leak through.
            m_pThis->clear();
            return next(begin);
        }

    public:
        obj_ptr<HttpResponse> m_pThis;
        obj_ptr<BufferedStream_base> m_stm;
        bool m_headerOnly;
        exlib::string m_strLine;
    };

    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<BufferedStream_base> _stm = BufferedStream_base::getInstance(stm);
    if (!_stm)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("HttpResponse: only accept BufferedStream object.");

    return (new asyncReadFrom(this, _stm, std::move(ac), headerOnly))->post(result_t());
}

result_t HttpResponse::readHeader(Stream_base* stm, AsyncHandle ac)
{
    return readFrom(stm, std::move(ac), true);
}

result_t HttpResponse::sendTo(Stream_base* stm, Options_Message_sendTo_options* options, AsyncHandle ac)
{
    bool header_only = options && options->header_only.value();

    if (ac.isSync()) {
        if (!header_only && options && options->content_length.has_value())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("HttpResponse: content_length option is only valid for header_only response");

        return result_t::nosync();
    }

    exlib::string strCommand = prepareHeaders();

    // RFC 9110 8.6: 1xx and 204 never carry Content-Length, and a 304 carries
    // the header only if it would have been sent for the equivalent 200. This
    // server never knows that length, so it omits it as well. The explicit
    // header_only option can still ask to drop it for ordinary responses.
    bool content_length = allows_content_length();

    if (header_only)
        return m_message->sendHeader(stm, strCommand,
            content_length && (options ? options->content_length.value_or(true) : true),
            std::move(ac));

    return m_message->send(stm, strCommand, std::move(ac), content_length);
}

bool HttpResponse::allows_content_length()
{
    int32_t statusCode;
    get_statusCode(statusCode);

    return !(statusCode >= 100 && statusCode < 200)
        && statusCode != 204 && statusCode != 304;
}

result_t HttpResponse::readFrom(Stream_base* stm, Options_Message_readFrom_options* options, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    if (options && options->header_only.value())
        return readFrom(stm, std::move(ac), true);

    return readFrom(stm, std::move(ac), false);
}

result_t HttpResponse::readBody(AsyncHandle ac)
{
    return m_message->readBody(std::move(ac));
}

result_t HttpResponse::get_stream(obj_ptr<Stream_base>& retVal)
{
    return m_message->get_stream(retVal);
}

result_t HttpResponse::get_statusCode(int32_t& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_statusLock);
    retVal = m_statusCode;
    return result_t();
}

result_t HttpResponse::set_statusCode(int32_t newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_statusLock);
    m_statusCode = newVal;
    return result_t();
}

result_t HttpResponse::get_statusMessage(exlib::string& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_statusLock);
    retVal = m_statusMessage;
    return result_t();
}

result_t HttpResponse::set_statusMessage(exlib::string newVal)
{
    for (size_t i = 0; i < newVal.length(); i++)
        if (newVal[i] == '\r' || newVal[i] == '\n' || newVal[i] == '\0')
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_HEADER_VALUE")
                .with_message("HttpResponse: invalid status message.");

    std::lock_guard<exlib::spinlock> lock(m_statusLock);
    m_statusMessage = newVal;
    return result_t();
}

// statusText is a Web API alias for statusMessage
result_t HttpResponse::get_statusText(exlib::string& retVal)
{
    return get_statusMessage(retVal);
}

result_t HttpResponse::set_statusText(exlib::string newVal)
{
    return set_statusMessage(newVal);
}

result_t HttpResponse::get_status(int32_t& retVal)
{
    return get_statusCode(retVal);
}

result_t HttpResponse::set_status(int32_t newVal)
{
    return set_statusCode(newVal);
}

result_t HttpResponse::get_ok(bool& retVal)
{
    int32_t statusCode;
    get_statusCode(statusCode);
    retVal = statusCode >= 200 && statusCode < 300;
    return result_t();
}

result_t HttpResponse::flushHeaders(obj_ptr<HttpResponse_base>& retVal)
{
    m_headersFlushed = true;
    retVal = this;
    return result_t();
}

result_t HttpResponse::destroy(v8::Local<v8::Value> err, obj_ptr<HttpResponse_base>& retVal)
{
    m_destroyed = true;

    obj_ptr<Stream_base> body;
    if (m_message->get_body(body).ok() && body)
        body->cc_close();

    retVal = this;
    return result_t();
}

result_t HttpResponse::get_destroyed(bool& retVal)
{
    retVal = m_destroyed;
    return result_t();
}

result_t HttpResponse::get_writable(bool& retVal)
{
    retVal = !m_destroyed && !m_writableEnded;
    return result_t();
}

result_t HttpResponse::get_writableEnded(bool& retVal)
{
    bool ended = false;
    m_message->isEnded(ended);
    retVal = m_writableEnded || ended;
    return result_t();
}

result_t HttpResponse::get_writableFinished(bool& retVal)
{
    if (m_destroyed && !m_writableEnded && !m_writableFinished) {
        retVal = false;
        return result_t();
    }

    bool sent = false;
    bool ended = false;
    m_message->get_sent(sent);
    m_message->isEnded(ended);
    retVal = m_writableFinished || sent || m_writableEnded || ended;
    return result_t();
}

result_t HttpResponse::writeHead(int32_t statusCode, exlib::string statusMessage, HeaderMap& headers, obj_ptr<HttpResponse_base>& retVal)
{
    set_statusCode(statusCode);
    set_statusMessage(statusMessage);
    m_message->appendHeader(headers);
    retVal = this;
    return result_t();
}

result_t HttpResponse::writeHead(int32_t statusCode, HeaderMap& headers, obj_ptr<HttpResponse_base>& retVal)
{
    set_statusCode(statusCode);
    m_message->appendHeader(headers);
    retVal = this;
    return result_t();
}

static void fill_response_cookies(HttpResponse* response,
    std::vector<obj_ptr<HttpCookie_base>>& cookies)
{
    obj_ptr<NArray> headers;
    response->allHeader("Set-Cookie", headers);
    if (!headers)
        return;

    int32_t len = headers->length();
    for (int32_t i = 0; i < len; i++) {
        Variant v;
        exlib::string str;
        obj_ptr<HttpCookie> cookie;

        headers->_indexed_getter(i, v);
        str = v.string();

        cookie = new HttpCookie();
        // No URL decoding: per RFC 6265 cookie values are opaque strings,
        // and %XX in Set-Cookie (e.g. better-auth's base64 session token)
        // must be stored and sent back verbatim.
        if (cookie->parseRaw(str).ok())
            cookies.push_back(cookie);
    }
}

result_t HttpResponse::get_cookies(std::vector<obj_ptr<HttpCookie_base>>& retVal)
{
    std::vector<obj_ptr<HttpCookie_base>> result;
    {
        std::lock_guard<exlib::spinlock> lock(m_cookiesLock);

        if (!m_cookies_filled) {
            fill_response_cookies(this, m_cookies);
            m_cookies_filled = true;
        }

        result = m_cookies;
    }

    retVal = std::move(result);
    return result_t();
}

result_t HttpResponse::addCookie(Union_addCookie_cookie cookie)
{
    obj_ptr<HttpCookie_base> cookie_;
    result_t hr;
    if (std::holds_alternative<obj_ptr<HttpCookieOptions>>(cookie))
        hr = HttpCookie_base::_new(std::get<obj_ptr<HttpCookieOptions>>(cookie).get(), cookie_);
    else {
        cookie_ = std::get<obj_ptr<HttpCookie_base>>(cookie);
        hr = result_t();
    }
    if (hr.failed())
        return hr;

    {
        // Filling and appending must happen in one critical section: a
        // concurrent prepareHeaders() may swap and clear m_cookies between
        // the two steps, which would lose the new cookie.
        std::lock_guard<exlib::spinlock> lock(m_cookiesLock);
        if (!m_cookies_filled) {
            fill_response_cookies(this, m_cookies);
            m_cookies_filled = true;
        }
        m_cookies.push_back(cookie_);
    }

    return result_t();
}

result_t HttpResponse::redirect(exlib::string url)
{
    return redirect(302, url);
}

result_t HttpResponse::redirect(int32_t statusCode, exlib::string url)
{
    // The MDN/Node set.  303 turns a POST into a GET and 308 keeps the method, so
    // both are needed for a normal redirect flow; only a code outside the redirect
    // class is rejected.
    if (statusCode != 301 && statusCode != 302 && statusCode != 303
        && statusCode != 307 && statusCode != 308)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_format("HttpResponse: Invalid statusCode %d, expected 301, 302, 303, 307, or 308.", statusCode);

    set_statusCode(statusCode);
    m_message->setHeader("Location", url);
    return result_t();
}

result_t HttpResponse::get_url(exlib::string& retVal)
{
    retVal = m_fetchUrl;
    return result_t();
}

result_t HttpResponse::get_redirected(bool& retVal)
{
    retVal = m_redirected;
    return result_t();
}

result_t HttpResponse::get_type(exlib::string& retVal)
{
    retVal = m_fetchType;
    return result_t();
}

result_t HttpResponse_base::json(v8::Local<v8::Value> data, HttpResponseOptions* options,
    obj_ptr<HttpResponse_base>& retVal)
{
    obj_ptr<HttpResponse> resp = new HttpResponse();
    result_t hr;
    obj_ptr<HttpMessage_base> hdrRet;

    if (options) {
        if (options->status.has_value())
            resp->set_statusCode(options->status.value());
        if (options->statusText.has_value())
            resp->set_statusMessage(options->statusText.value());

        hr = normalize_response_headers(options);
        if (hr.failed())
            return hr;

        if (options->headers.has_value()) {
            hr = resp->setHeader(std::get<obj_ptr<Headers_base>>(options->headers.value()).get(), hdrRet);
            if (hr.failed())
                return hr;
        }
    }

    // Serialize to JSON and set Content-Type
    exlib::string jsonStr;
    hr = json_base::encode(data, jsonStr);
    if (hr.failed())
        return hr;

    resp->setHeader("Content-Type", "application/json", hdrRet);

    // Set body as MemoryStream
    obj_ptr<Buffer> buf = new Buffer((const uint8_t*)jsonStr.c_str(), jsonStr.length());
    obj_ptr<MemoryStream> ms = new MemoryStream();
    ms->writeBuffer(buf, nullptr);
    ms->rewind();
    resp->set_body(ms);

    retVal = resp;
    return result_t();
}

result_t HttpResponse_base::redirect(exlib::string url, int32_t status,
    obj_ptr<HttpResponse_base>& retVal)
{
    obj_ptr<HttpResponse> resp = new HttpResponse();
    obj_ptr<HttpMessage_base> hdrRet;
    resp->set_statusCode(status);
    resp->setHeader("Location", url, hdrRet);
    retVal = resp;
    return result_t();
}

result_t HttpResponse_base::error(obj_ptr<HttpResponse_base>& retVal)
{
    obj_ptr<HttpResponse> resp = new HttpResponse();
    resp->set_statusCode(0);
    resp->m_fetchType = "error";
    retVal = resp;
    return result_t();
}

result_t HttpResponse::sendHeader(Stream_base* stm, bool content_length, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    exlib::string strCommand = prepareHeaders();
    return m_message->sendHeader(stm, strCommand, content_length && allows_content_length(), std::move(ac));
}

result_t HttpResponse::clone(obj_ptr<Message_base>& retVal)
{
    // Streaming responses cannot be cloned (body is a live socket stream)
    if (m_message->body_stream_snapshot())
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("Response body is a streaming body and cannot be cloned.");

    obj_ptr<HttpResponse> resp = new HttpResponse();

    // Copy HttpMessage properties
    m_message->copyTo(resp->m_message);

    // Copy HttpResponse specific properties
    {
        std::lock_guard<exlib::spinlock> lock(m_statusLock);
        resp->m_statusCode = m_statusCode;
        resp->m_statusMessage = m_statusMessage;
    }
    // Copy fetch metadata
    resp->m_fetchUrl = m_fetchUrl;
    resp->m_redirected = m_redirected;
    resp->m_fetchType = m_fetchType;

    // Clone cookies array
    {
        std::lock_guard<exlib::spinlock> lock(m_cookiesLock);
        if (m_cookies_filled) {
            // Cookies are HttpCookie objects; share them (shallow copy)
            resp->m_cookies = m_cookies;
            resp->m_cookies_filled = true;
        }
    }

    retVal = resp;
    return result_t();
}

result_t HttpResponse::resume(obj_ptr<Message_base>& retVal)
{
    obj_ptr<Stream_base> body;
    if (m_message->get_body(body).has_value()) {
        obj_ptr<Stream_base> r;
        body->resume(r);
    }
    retVal = this;
    return result_t();
}

result_t HttpResponse::pause(obj_ptr<Message_base>& retVal)
{
    obj_ptr<Stream_base> body;
    if (m_message->get_body(body).has_value()) {
        obj_ptr<Stream_base> r;
        body->pause(r);
    }
    retVal = this;
    return result_t();
}

result_t HttpResponse::unpipe(Stream_base* destination)
{
    return m_message->unpipe(destination);
}

result_t HttpResponse::pipe(v8::Local<v8::Value> destination, PipeOptions* options, v8::Local<v8::Value>& retVal)
{
    return holder()->call_pipe(wrap(), destination, options == nullptr || options->end.value_or(true), retVal);
}

result_t HttpResponse::onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func)
{
    return m_message->onEventChange(type, ev, func);
}

} /* namespace fibjs */
