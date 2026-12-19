/*
 * WebSocket.cpp
 *
 *  Created on: Feb 16, 2016
 *      Author: lion
 */

#include "object.h"
#include "WebSocket.h"
#include "WebSocketMessage.h"
#include "EventInfo.h"
#include "EventClasses.h"
#include "HttpMessage.h"
#include "ifs/io.h"
#include "ifs/http.h"
#include "ifs/zlib.h"
#include "openssl/sha.h"
#include "encoding.h"
#include "MemoryStream.h"
#include "HttpClient.h"
#include "Headers.h"
#include <vector>
#include <stdlib.h>

namespace fibjs {

namespace {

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

exlib::string trim_protocol(const exlib::string& value)
{
    size_t start = 0;
    size_t end = value.length();

    while (start < end && is_protocol_space(value[start]))
        start++;

    while (end > start && is_protocol_space(value[end - 1]))
        end--;

    return value.substr(start, end - start);
}

bool is_valid_protocol(const exlib::string& protocol)
{
    if (protocol.empty())
        return false;

    for (size_t i = 0; i < protocol.length(); i++) {
        if (is_protocol_separator(protocol[i]))
            return false;
    }

    return true;
}

void split_protocol_header(const exlib::string& header, std::vector<exlib::string>& protocols)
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

bool contains_protocol(const std::vector<exlib::string>& protocols, const exlib::string& protocol)
{
    for (auto& item : protocols) {
        if (item == protocol)
            return true;
    }

    return false;
}

exlib::string join_protocols(const std::vector<exlib::string>& protocols)
{
    exlib::string header;

    for (size_t i = 0; i < protocols.size(); i++) {
        if (i)
            header.append(", ");
        header.append(protocols[i]);
    }

    return header;
}

result_t normalize_protocols(const std::vector<exlib::string>& input, std::vector<exlib::string>& protocols)
{
    protocols.clear();

    for (auto& rawProtocol : input) {
        exlib::string protocol = trim_protocol(rawProtocol);

        if (!is_valid_protocol(protocol))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: invalid protocol.");

        if (contains_protocol(protocols, protocol))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: duplicated protocol.");

        protocols.push_back(protocol);
    }

    return result_t();
}

result_t load_protocol_options(WebSocketOptions* opts, exlib::string& protocolHeader)
{
    std::vector<exlib::string> protocols;
    std::vector<exlib::string> normalizedProtocols;

    if (opts != nullptr && opts->protocols)
        protocols = *opts->protocols;
    else if (opts != nullptr && opts->protocol && !opts->protocol->empty())
        protocols.push_back(*opts->protocol);

    result_t hr = normalize_protocols(protocols, normalizedProtocols);
    if (hr.failed())
        return hr;

    protocolHeader = join_protocols(normalizedProtocols);
    return result_t();
}

} // namespace

#define WS_DEFALTE_BUF_SIZE (32 * 1024)

static result_t websocket_closed_error()
{
    return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("websocket: WebSocket is in CLOSED state.");
}

result_t http_request2(HttpClient_base* httpClient, exlib::string method, exlib::string url,
    SeekableStream_base* body, Headers_base* headers,
    obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);

class asyncSend : public AsyncState {
public:
    asyncSend(WebSocket* pThis, exlib::string data, int32_t type = WebSocket_base::C_TEXT)
        : AsyncState(NULL)
        , m_this(pThis)
        , m_type(type)
    {
        obj_ptr<Buffer_base> _data = new Buffer(data.c_str(), data.length());
        m_msg = new WebSocketMessage(type, m_this->m_masked, m_this->m_compress, 0);
        bool len;
        m_msg->cc_write(_data, len);

        init(start);
    }

    asyncSend(WebSocket* pThis, Buffer_base* data, int32_t type = WebSocket_base::C_BINARY)
        : AsyncState(NULL)
        , m_this(pThis)
        , m_type(type)
    {
        m_msg = new WebSocketMessage(type, m_this->m_masked, m_this->m_compress, 0);
        bool len;
        m_msg->cc_write(data, len);

        init(start);
    }

    asyncSend(WebSocket* pThis, int32_t code, exlib::string reason)
        : AsyncState(NULL)
        , m_this(pThis)
        , m_type(WebSocket_base::C_CLOSE)
    {
        exlib::string buf;

        buf.append(1, (code >> 8) & 255);
        buf.append(1, code & 255);
        buf.append(reason);

        obj_ptr<Buffer_base> data = new Buffer(buf.c_str(), buf.length());

        m_msg = new WebSocketMessage(WebSocket_base::C_CLOSE, m_this->m_masked, m_this->m_compress, 0);
        bool len;
        m_msg->cc_write(data, len);

        init(start);
    }

    asyncSend(WebSocket* pThis, SeekableStream_base* body, int32_t type)
        : AsyncState(NULL)
        , m_this(pThis)
        , m_type(type)
    {
        m_msg = new WebSocketMessage(type, m_this->m_masked, m_this->m_compress, 0);
        if (body)
            m_msg->set_body(body);

        init(start);
    }

    ~asyncSend()
    {
        m_this->m_lockSend.unlock(this);
        m_this->free_mem();
    }

    ON_STATE(asyncSend, start)
    {
        return lock(m_this->m_lockEncode, next(lock_buffer_for_encode));
    }

    ON_STATE(asyncSend, lock_buffer_for_encode)
    {
        return lock(m_this->m_lockBuffer, next(encode));
    }

    ON_STATE(asyncSend, encode)
    {
        obj_ptr<SeekableStream_base> buffer = m_this->m_buffer.load();
        if (!buffer) {
            buffer = new MemoryStream();
            m_this->m_buffer = buffer;
        }

        if (m_this->m_compress && !m_this->m_deflate.load()) {
            obj_ptr<ZlibStream> deflate = new defraw(NULL);
            m_this->m_deflate = deflate;
        }

        return m_msg->sendTo(buffer.get(), m_this, next(encode_ok));
    }

    ON_STATE(asyncSend, encode_ok)
    {
        m_this->m_lockBuffer.unlock(this);
        m_this->m_lockEncode.unlock(this);

        return lock(m_this->m_lockSend, next(lock_buffer_for_send));
    }

    ON_STATE(asyncSend, lock_buffer_for_send)
    {
        return lock(m_this->m_lockBuffer, next(send));
    }

    ON_STATE(asyncSend, send)
    {
        m_buffer = m_this->m_buffer.load();
        m_this->m_buffer = nullptr;
        m_this->m_lockBuffer.unlock(this);

        if (!m_buffer)
            return next(ok);

        m_buffer->rewind();
        obj_ptr<Stream_base> stream = m_this->m_stream.load();
        if (!stream)
            return next(result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_STREAM_CLOSED").with_message("WebSocket: stream is closed."));
        return m_buffer->copyTo(stream.get(), -1, m_size, next(ok));
    }

    ON_STATE(asyncSend, ok)
    {
        if (m_type == WebSocket_base::C_CLOSE) {
            obj_ptr<Stream_base> body;

            m_msg->get_body(body);
            m_this->endConnect(SeekableStream_base::getInstance(body));
        }
        return next();
    }

    virtual result_t error(result_t v)
    {
        m_this->endConnect(1001, "");
        return v;
    }

    result_t lock(exlib::Locker& l, AsyncEvent* pThis)
    {
        return l.lock(pThis) ? result_t() : result_t::pending();
    }

private:
    obj_ptr<WebSocketMessage> m_msg;
    obj_ptr<WebSocket> m_this;
    obj_ptr<SeekableStream_base> m_buffer;
    int32_t m_type;
    int64_t m_size;
};

result_t WebSocket_base::_new(exlib::string url, exlib::string protocol,
    exlib::string origin, obj_ptr<WebSocket_base>& retVal,
    v8::Local<v8::Object> This)
{
    obj_ptr<WebSocketOptions> opts = new WebSocketOptions();
    opts->protocol = protocol;
    opts->origin = origin;

    return WebSocket_base::_new(url, opts.get(), retVal, This);
}

result_t WebSocket_base::_new(exlib::string url, std::vector<exlib::string>& protocols,
    exlib::string origin, obj_ptr<WebSocket_base>& retVal,
    v8::Local<v8::Object> This)
{
    obj_ptr<WebSocketOptions> opts = new WebSocketOptions();
    opts->protocols = protocols;
    opts->origin = origin;

    return WebSocket_base::_new(url, opts.get(), retVal, This);
}

result_t WebSocket_base::_new(exlib::string url, WebSocketOptions* opts,
    obj_ptr<WebSocket_base>& retVal,
    v8::Local<v8::Object> This)
{
    class asyncConnect : public AsyncState {
    public:
        asyncConnect(WebSocket* pThis, obj_ptr<Headers_base> headers, HttpClient_base* hc, Isolate* isolate)
            : AsyncState(NULL)
            , m_this(pThis)
            , m_headers(headers)
            , m_hc(hc)
        {
            m_isolate = isolate;
            m_this->isolate_ref();
            init(handshake);
        }

        virtual Isolate* isolate()
        {
            ex_assert(m_isolate);
            return m_isolate;
        }

        ON_STATE(asyncConnect, handshake)
        {
            exlib::string url;

            if (!qstrcmp(m_this->m_url.c_str(), "wss://", 6))
                url = "https://" + m_this->m_url.substr(6);
            else if (!qstrcmp(m_this->m_url.c_str(), "ws://", 5))
                url = "http://" + m_this->m_url.substr(5);
            else {
                m_this->endConnect(1002, "unknown protocol");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: unknown protocol");
            }

            m_headers->append("Upgrade", "websocket");
            m_headers->append("Connection", "Upgrade");
            m_headers->append("Sec-WebSocket-Version", "13");

            if (m_this->m_enableCompress)
                m_headers->append("Sec-WebSocket-Extensions", "permessage-deflate");

            if (!m_this->m_origin.empty())
                m_headers->append("Origin", m_this->m_origin);

            if (!m_this->m_protocols.empty())
                m_headers->append("Sec-WebSocket-Protocol", m_this->m_protocols);

            char keys[16];
            int32_t i;

            for (i = 0; i < (int32_t)sizeof(keys); i++)
                keys[i] = (char)rand();

            exlib::string key;
            base64Encode((const char*)&keys, sizeof(keys), false, key);

            m_headers->append("Sec-WebSocket-Key", key);

            key.append("258EAFA5-E914-47DA-95CA-C5AB0DC85B11");

            unsigned char output[20];
            SHA1((const unsigned char*)key.c_str(), key.length(), output);

            base64Encode((const char*)output, 20, false, m_accept);

            return http_request2(m_hc, "GET", url, NULL, m_headers,
                m_httprep, next(response));
        }

        ON_STATE(asyncConnect, response)
        {
            exlib::string v;
            result_t hr;
            int32_t status;

            m_httprep->get_statusCode(status);
            if (status != 101) {
                m_this->endConnect(1002, "server error.");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: server error.");
            }

            hr = firstHeaderValue(m_httprep, "Upgrade", v);
            if (hr.failed())
                return hr;

            if (hr.is_return_null()) {
                m_this->endConnect(1002, "missing Upgrade header.");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: missing Upgrade header.");
            }

            if (qstricmp(v.c_str(), "websocket")) {
                m_this->endConnect(1002, "invalid Upgrade header.");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: invalid Upgrade header.");
            }

            bool bUpgrade;
            m_httprep->get_upgrade(bUpgrade);
            if (!bUpgrade) {
                m_this->endConnect(1002, "invalid connection header.");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: invalid connection header.");
            }

            hr = firstHeaderValue(m_httprep, "Sec-WebSocket-Accept", v);
            if (hr.failed())
                return hr;

            if (hr.is_return_null()) {
                m_this->endConnect(1002, "missing Sec-WebSocket-Accept header.");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: missing Sec-WebSocket-Accept header.");
            }

            if (v != m_accept) {
                m_this->endConnect(1002, "invalid Sec-WebSocket-Accept header.");
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: invalid Sec-WebSocket-Accept header.");
            }

            hr = firstHeaderValue(m_httprep, "Sec-WebSocket-Protocol", v);
            if (hr.failed())
                return hr;

            if (!m_this->m_protocols.empty()) {
                std::vector<exlib::string> requested;
                split_protocol_header(m_this->m_protocols, requested);

                if (hr.is_return_null()) {
                    m_this->endConnect(1002, "missing Sec-WebSocket-Protocol header.");
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: missing Sec-WebSocket-Protocol header.");
                }

                if (!contains_protocol(requested, v)) {
                    m_this->endConnect(1002, "invalid Sec-WebSocket-Protocol header.");
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: invalid Sec-WebSocket-Protocol header.");
                }

                m_this->m_protocol = v;
            } else if (!hr.is_return_null())
                m_this->m_protocol = v;

            hr = firstHeaderValue(m_httprep, "Sec-WebSocket-Extensions", v);
            if (hr.failed())
                return hr;

            if (!hr.is_return_null() && m_this->m_enableCompress && !qstricmp(v.c_str(), "permessage-deflate", 18))
                m_this->enableCompress();

            obj_ptr<Stream_base> stream;
            result_t stream_hr = m_httprep->get_stream(stream);
            if (stream_hr.failed())
                return stream_hr;
            m_this->m_stream = stream;

            m_this->m_readyState = WebSocket_base::C_OPEN;
            m_this->postEvent("open");

            m_this->startRecv(m_isolate);

            return next(0);
        }

        virtual result_t error(result_t v)
        {
            m_this->endConnect(1002, "");
            m_this->isolate_unref();
            return v;
        }

    private:
        Isolate* m_isolate;
        obj_ptr<WebSocket> m_this;
        obj_ptr<HttpResponse_base> m_httprep;
        obj_ptr<Headers_base> m_headers;
        obj_ptr<HttpClient_base> m_hc;
        exlib::string m_accept;
    };

    exlib::string origin = opts != nullptr ? opts->origin.value_or("") : "";
    exlib::string protocols = "";
    bool perMessageDeflate = opts != nullptr && opts->perMessageDeflate.value_or(false);
    int32_t maxPayload = opts != nullptr && opts->maxPayload ? *opts->maxPayload : WS_DEF_SIZE;
    obj_ptr<Headers_base> headers = new Headers();
    obj_ptr<HttpClient_base> hc = NULL;
    result_t hr;

    if (opts != nullptr && opts->headers) {
        if (std::holds_alternative<obj_ptr<Headers_base>>(*opts->headers))
            headers = std::get<obj_ptr<Headers_base>>(*opts->headers);
        else {
            obj_ptr<Headers> hdrs = new Headers();
            result_t hhr = hdrs->append(std::get<HeaderMap>(*opts->headers));
            if (hhr.failed())
                return hhr;
            headers = hdrs;
        }
    }

    hr = load_protocol_options(opts, protocols);
    if (hr.failed())
        return hr;

    if (opts != nullptr && opts->httpClient)
        hc = *opts->httpClient;

    obj_ptr<WebSocket> sock = new WebSocket(url, protocols, origin, perMessageDeflate, maxPayload);
    sock->wrap(This);
    if (!sock->ensureScope())
        return result_t::invalid_call();

    (new asyncConnect(sock, headers, hc, sock->holder()))->apost(result_t());

    retVal = sock;

    return result_t();
}

WebSocket::~WebSocket()
{
    cancelEventScope();

    if (m_closeState.xchg(WebSocket_base::C_CLOSED) != WebSocket_base::C_CLOSED) {
        obj_ptr<Stream_base> stream = m_stream.load();
        if (stream)
            stream->cc_close();

        if (m_ac)
            m_ac.post(result_t::return_null());
    }

    free_mem();
}

bool WebSocket::acquire_io()
{
    std::lock_guard<exlib::spinlock> lock(m_stateLock);
    if (m_ioReleased)
        return false;

    m_ioState++;
    return true;
}

bool WebSocket::ensureScope()
{
    if (m_scope.load())
        return true;
    if (!hasJSHandle())
        return false;

    obj_ptr<EventScope> created = EventScope::start(this);
    if (!created)
        return false;

    bool installed = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_stateLock);
        if (!m_scope.load()) {
            m_scope = created;
            installed = true;
        }
    }
    if (!installed)
        created->cancel();

    return true;
}

void WebSocket::finishEventScope()
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->finish();
}

void WebSocket::cancelEventScope()
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->cancel();
}

void WebSocket::postEvent(exlib::string ev, Variant* args, int32_t argCount)
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->post(std::move(ev), args, argCount);
}

void WebSocket::free_mem()
{
    obj_ptr<ZlibStream> deflate;
    obj_ptr<ZlibStream> inflate;
    obj_ptr<Buffer_base> flushTail;
    obj_ptr<SeekableStream_base> buffer;
    bool uncharge = false;
    bool released = false;

    {
        std::lock_guard<exlib::spinlock> lock(m_stateLock);
        if (m_ioReleased)
            return;

        if (--m_ioState != 0)
            return;

        m_ioReleased = true;
        released = true;
        deflate = m_deflate.load();
        inflate = m_inflate.load();
        flushTail = m_flushTail.load();
        buffer = m_buffer.load();

        m_deflate = nullptr;
        m_inflate = nullptr;
        m_flushTail = nullptr;
        m_buffer = nullptr;
        uncharge = m_compress;
    }

    // Old references were moved to local snapshots; release them outside the
    // leaf lock.
    if (uncharge)
        extMemory(-WS_DEFALTE_BUF_SIZE);

    if (released)
        finishEventScope();
}

void WebSocket::startRecv(Isolate* isolate)
{
    class asyncRead : public AsyncState {
    public:
        asyncRead(WebSocket* pThis, Isolate* isolate)
            : AsyncState(NULL)
            , m_this(pThis)
        {
            m_this->ensureScope();
            m_isolate = isolate;
            init(recv);
        }

        ~asyncRead()
        {
            m_this->free_mem();
            m_this->isolate_unref();
        }

        ON_STATE(asyncRead, recv)
        {
            if (m_this->m_compress && !m_this->m_inflate.load()) {
                obj_ptr<ZlibStream> inflate = new infraw(NULL, m_this->m_maxSize);
                m_this->m_inflate = inflate;
            }

            m_msg = new WebSocketMessage(WebSocket_base::C_TEXT, false, false, m_this->m_maxSize);
            obj_ptr<Stream_base> stream = m_this->m_stream.load();
            if (!stream)
                return next(result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_STREAM_CLOSED").with_message("WebSocket: stream is closed."));
            return m_msg->readFrom(stream.get(), m_this, next(event));
        }

        ON_STATE(asyncRead, event)
        {
            if (m_isolate->is_terminating()) {
                m_this->endConnect(1001, "");
                return next(0);
            }

            bool masked;
            m_msg->get_masked(masked);
            if (masked == m_this->m_masked) {
                m_msg->m_error = 1007;
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("WebSocketHandler: Payload data is not masked.");
            }

            int32_t type;
            m_msg->get_type(type);

            switch (type) {
            case WebSocket_base::C_PING: {
                obj_ptr<Stream_base> body;
                m_msg->get_body(body);
                if (m_this->acquire_io())
                    (new asyncSend(m_this, SeekableStream_base::getInstance(body), WebSocket_base::C_PONG))->post(result_t());
                break;
            }
            case WebSocket_base::C_CLOSE: {
                obj_ptr<Stream_base> body;
                m_msg->get_body(body);

                if (m_this->m_closeState.CompareAndSwap(WebSocket_base::C_OPEN, WebSocket_base::C_CLOSING) == WebSocket_base::C_OPEN) {
                    if (m_this->acquire_io())
                        (new asyncSend(m_this, SeekableStream_base::getInstance(body), WebSocket_base::C_CLOSE))->post(result_t());
                    else
                        m_this->endConnect(SeekableStream_base::getInstance(body));
                } else
                    m_this->endConnect(SeekableStream_base::getInstance(body));

                return next(0);
            }
            case WebSocket_base::C_TEXT:
            case WebSocket_base::C_BINARY:
                {
                    Variant msgArg = Variant(m_msg);
                    m_this->postEvent("message", &msgArg, 1);
                }
            }

            return next(recv);
        }

        virtual result_t error(result_t v)
        {
            if (m_isolate->is_terminating()) {
                m_this->endConnect(1001, "");
                return v;
            }

            if (m_msg->m_error)
                m_this->endConnect(m_msg->m_error, "");
            else
                m_this->endConnect(1001, "Going Away");

            return v;
        }

    private:
        Isolate* m_isolate;
        obj_ptr<WebSocket> m_this;
        obj_ptr<WebSocketMessage> m_msg;
    };

    obj_ptr<Stream_base> stream = m_stream.load();
    if (stream && m_readState.xchg(WebSocket_base::C_OPEN) != WebSocket_base::C_OPEN)
        (new asyncRead(this, isolate))->apost(result_t());
}

void WebSocket::endConnect(int32_t code, exlib::string reason)
{
    if (m_closeState.xchg(WebSocket_base::C_CLOSED) != WebSocket_base::C_CLOSED) {
        Isolate* isolate = holder();
        if (isolate) {
            if (code > 1000 && code < 3000) {
                m_code = 1006;
                m_reason = "Abnormal Closure";

                obj_ptr<ErrorEvent> err = new ErrorEvent("error", false, false, false,
                    reason, "", 0, 0);
                err->enable_auto_error(code);
                err->set_target(this);
                err->add_extra("code", (int32_t)code);
                err->add_extra("reason", reason);
                err->add_extra("errno", 0);
                err->add_extra("syscall", "");
                err->add_extra("hostname", "");
                Variant errArg = Variant(err);
                postEvent("error", &errArg, 1);
            } else {
                m_code = code;
                m_reason = reason;
            }

            obj_ptr<CloseEvent> ev = new CloseEvent("close", false, false, false,
                m_code, m_reason, m_code != 1006);
            ev->set_target(this);
            Variant closeArg = Variant(ev);
            postEvent("close", &closeArg, 1);
            finishEventScope();
        }

        obj_ptr<Stream_base> stream = m_stream.load();
        if (stream)
            stream->cc_close();

        if (m_ac)
            m_ac.post(result_t::return_null());
    }
}

void WebSocket::endConnect(SeekableStream_base* body)
{
    obj_ptr<Buffer_base> buf;
    int32_t code = 0;
    exlib::string reason;

    if (body) {
        body->rewind();
        obj_ptr<Buffer_base> all;
        body->cc_readAll(all);
        buf = all;
    }
    if (buf) {
        exlib::string str;

        buf->toString(str);
        if (str.length() >= 2) {
            const unsigned char* data = (const unsigned char*)str.c_str();
            code = ((int32_t)data[0] << 8) + data[1];
            reason = str.substr(2);

            if (code != 1000 && (code < 3000 || code > 4999)) {
                code = 1002;
                reason = "Protocol error";
            }
        }
    }

    endConnect(code, reason);
}

void WebSocket::enableCompress()
{
    m_compress = true;
    m_flushTail = new Buffer("\x0\x0\xff\xff", 4);
    extMemory(WS_DEFALTE_BUF_SIZE);
}

result_t WebSocket::get_url(exlib::string& retVal)
{
    retVal = m_url;
    return result_t();
}

result_t WebSocket::get_protocol(exlib::string& retVal)
{
    retVal = m_protocol;
    return result_t();
}

result_t WebSocket::get_origin(exlib::string& retVal)
{
    retVal = m_origin;
    return result_t();
}

result_t WebSocket::get_readyState(int32_t& retVal)
{
    retVal = (int32_t)m_readyState;
    return result_t();
}

result_t WebSocket::stop()
{
    m_readyState.xchg(WebSocket_base::C_CLOSED);

    if (m_closeState.xchg(WebSocket_base::C_CLOSED) == WebSocket_base::C_CLOSED)
        return result_t();

    obj_ptr<Stream_base> stream = m_stream.load();
    if (stream)
        stream->cc_close();

    if (m_ac)
        m_ac.post(result_t::return_null());

    return result_t();
}

result_t WebSocket::close(int32_t code, exlib::string reason)
{
    if (code != 1000 && (code < 3000 || code > 4999))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_FIBJS_WS_PROTOCOL").with_message("websocket: The code must be either 1000, or between 3000 and 4999.");

    if (m_readyState.CompareAndSwap(WebSocket_base::C_OPEN, WebSocket_base::C_CLOSING) != WebSocket_base::C_OPEN)
        return result_t();

    if (!acquire_io()) {
        m_readyState.xchg(WebSocket_base::C_CLOSED);
        return result_t();
    }

    (new asyncSend(this, code, reason))->post(result_t());
    return result_t();
}

result_t WebSocket::send_text(exlib::string data)
{
    switch (m_readyState) {
    case WebSocket_base::C_CONNECTING:
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("websocket: WebSocket is in CONNECTING state.");
    case WebSocket_base::C_CLOSING:
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("websocket: WebSocket is in CLOSING state.");
    case WebSocket_base::C_CLOSED:
        return websocket_closed_error();
    }

    if (!acquire_io())
        return websocket_closed_error();

    (new asyncSend(this, data))->post(result_t());
    return result_t();
}

result_t WebSocket::send_binary(Buffer_base* data)
{
    switch (m_readyState) {
    case WebSocket_base::C_CONNECTING:
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("websocket: WebSocket is in CONNECTING state.");
    case WebSocket_base::C_CLOSING:
        return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("websocket: WebSocket is in CLOSING state.");
    case WebSocket_base::C_CLOSED:
        return websocket_closed_error();
    }

    if (!acquire_io())
        return websocket_closed_error();

    (new asyncSend(this, data))->post(result_t());
    return result_t();
}

// binary data is sent as it is; every other value is rendered with its string
// form, the way the DOM WebSocket and the ws module of node render it:
// send(123) sends the text "123", send(null) sends "null". An array is not
// binary data here, so send([1, 2]) sends the text "1,2".
result_t WebSocket::send(v8::Local<v8::Value> data)
{
    Isolate* isolate = holder();
    obj_ptr<Buffer_base> buf;

    if (!data->IsArray() && GetArgumentValue(isolate, data, buf).ok())
        return send_binary(buf.get());

    // a value that is not binary data is sent as its string form
    exlib::string str;
    result_t hr = GetDOMStringValue(data, str);
    if (hr.failed())
        return hr;

    return send_text(str);
}

result_t WebSocket::ref(obj_ptr<WebSocket_base>& retVal)
{
    isolate_keepalive_ref();
    retVal = this;
    return result_t();
}

result_t WebSocket::unref(obj_ptr<WebSocket_base>& retVal)
{
    isolate_keepalive_unref();
    retVal = this;
    return result_t();
}
}
