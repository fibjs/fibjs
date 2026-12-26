/*
 * HttpClient.cpp
 *
 *  Created on: Aug 12, 2016
 */

#include "object.h"
#include "HttpClient.h"

#include "HttpMessage.h"
#include "Buffer.h"
#include "Blob.h"
#include "FileStream.h"
#include "MemoryStream.h"
#include "HttpRequest.h"
#include "TLSSocket.h"
#include "SecureContext.h"
#include "BufferedStream.h"
#include "ChunkedStream.h"
#include "RangeStream.h"
#undef _close // Stat.h (pulled via RangeStream.h) defines _close=close which
              // breaks ON_STATE(asyncRequest, close) macro expansion
#include "inetAddr.h"
#include "ifs/net.h"
#include "net_resolve.h"
#include "ifs/tls.h"
#include "ifs/zlib.h"
#include "ifs/json.h"
#include "ifs/msgpack.h"
#include "ifs/fs.h"
#include "ifs/mime.h"
#include "ifs/url.h"
#include "ifs/URLSearchParams.h"
#include "ifs/FormData.h"
#include "ifs/querystring.h"
#include <string.h>
#include <memory>
#include <stdio.h>
#include "Http2Session.h"
#include "Http2Stream.h"
#include "X509Certificate.h"
#include "SecureContext.h"
#include "Fiber.h"
#include "Event.h"
#include "AsyncStream.h"
#include <openssl/ssl.h>



namespace fibjs {

// WHATWG Fetch: an aborted fetch rejects with a DOMException named AbortError,
// or TimeoutError when the signal came from AbortSignal.timeout().
// The request context (method/url) is built into the value here, where it is
// created (there is no upper-layer merge).
// Note: no v8 handles are touched here, this may run outside a handle scope.
static result_t setAbortError(AbortSignal_base* signal, const char* method = nullptr,
    const exlib::string& url = exlib::string())
{
    AbortSignal* s = signal ? static_cast<AbortSignal*>(signal) : NULL;

    result_t::builder b = (s && s->is_timeout_abort())
        ? result_t::make(CALL_E_TIMEOUT).with_type_name(errtype::kTimeoutError).with_code("TIMEOUT_ERR").with_message("The operation timed out.")
        : result_t::make(CALL_E_ABORT).with_type_name(errtype::kAbortError).with_code("ABORT_ERR").with_message("The operation was aborted.");

    if (method && *method)
        b = std::move(b).arg("method", method);
    if (!url.empty())
        b = std::move(b).arg("url", url);

    return result_t(std::move(b));
}

// Diagnostics-only view of a request URL: protocol/host/path/query with the
// credentials removed, so an error payload can never leak userinfo.
static exlib::string sanitize_url_for_error(Url* url)
{
    if (!url)
        return exlib::string();

    exlib::string str = url->protocol();

    if (!url->host().empty())
        str.append("//").append(url->host());

    str.append(url->pathname());
    str.append(url->search());

    return str;
}

static result_t build_file_fetch_response(HttpRequest::Options* o, obj_ptr<HttpResponse_base>& retVal)
{
    exlib::string path;
    result_t hr = url_base::fileURLToPath(o->u->href(), nullptr, path);
    if (hr.failed())
        return hr;

    exlib::string method = o->method;
    for (size_t i = 0; i < method.length(); i++)
        method[i] = (char)toupper((unsigned char)method[i]);

    if (method != "GET" && method != "HEAD")
        return result_t::make(CALL_E_INVALID_DATA).with_code("ERR_INVALID_ARG_VALUE").with_type_name(errtype::kTypeError).with_message("fetch(file:): only GET and HEAD are supported");

    FileStream file;
    hr = file.open(path, "r");
    if (hr.failed())
        return hr;

    obj_ptr<HttpResponse> resp = new HttpResponse();
    resp->m_fetchUrl = o->u->href();
    resp->m_redirected = o->redirected;
    resp->m_fetchType = "basic";
    resp->set_statusCode(200);

    exlib::string mimeType;
    // the IDL header setters return the message for chaining; internal callers
    // that ignore it pass a throwaway slot
    obj_ptr<HttpMessage_base> hdrRet;

    if (mime_base::getType(path, mimeType).ok() && !mimeType.empty())
        resp->setHeader("Content-Type", mimeType, hdrRet);

    int64_t size = 0;
    if (file.size(size).ok())
        resp->setHeader("Content-Length", std::to_string(size).c_str(), hdrRet);

    if (method == "HEAD") {
        file.close();
        retVal = resp;
        return result_t();
    }

    obj_ptr<Buffer_base> vr;
    hr = file.cc_readAll(vr);
    file.cc_close();
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> buf;
    if (hr.is_return_null() || !vr)
        buf = new Buffer();
    else
        buf = vr;

    obj_ptr<MemoryStream> body = new MemoryStream();
    hr = body->writeBuffer(buf, nullptr);
    if (hr.failed())
        return hr;

    body->rewind();
    resp->set_body(body);

    retVal = resp;
    return result_t();
}

// Best-effort stale-socket probe for pooled connections.
// Non-blocking: if uncertain, keep the connection and let normal retry handle it.
static inline bool http_conn_looks_alive(Stream_base* conn)
{
    if (!conn)
        return false;

    Socket_base* sock = Socket_base::getInstance(conn);
    if (!sock) {
        TLSSocket* tls = (TLSSocket*)TLSSocket_base::getInstance(conn);
        if (tls) {
            obj_ptr<Stream_base> inner = tls->stream_snapshot();
            if (inner)
                sock = Socket_base::getInstance(inner.get());
        }
    }

    if (!sock)
        return false;

    bool alive;
    result_t hr = sock->isAlive(alive);
    if (hr.failed())
        return false;

    return alive;
}

static bool is_gzip_encoding(const exlib::string& encoding)
{
    return !qstricmp(encoding.c_str(), "gzip") || !qstricmp(encoding.c_str(), "x-gzip");
}

static bool is_deflate_encoding(const exlib::string& encoding)
{
    return !qstricmp(encoding.c_str(), "deflate") || !qstricmp(encoding.c_str(), "x-deflate");
}

static void register_h2_stream_abort(AbortSignal_base* signal, Http2Stream_base* h2s)
{
    obj_ptr<Http2Stream_base> h2ref(h2s);
    static_cast<AbortSignal*>(signal)->addAbortCallback([h2ref]() {
        Http2Stream* stream = (Http2Stream*)h2ref.get();
        if (!stream->isClosed() && !stream->isDestroyed())
            stream->abortStream(NGHTTP2_CANCEL);
    });
}

class H2PrefetchedBodyStream : public AsyncStream<Stream_base> {
    FIBER_FREE();

public:
    H2PrefetchedBodyStream(Buffer_base* first, Stream_base* rest)
        : m_first(first)
        , m_rest(rest)
    {
    }

    Stream_base* getInnerStream()
    {
        return m_rest;
    }

    virtual result_t get_fd(int32_t& retVal)
    {
        return m_rest->get_fd(retVal);
    }

    virtual result_t readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
    {
        if (ac.isSync())
            return result_t::nosync();

        if (bytes == 0)
            return result_t::return_null();

        if (m_first) {
            Buffer* buf = Buffer::Cast(m_first);
            size_t left = buf->length() - m_first_offset;

            if (bytes < 0 || (size_t)bytes >= left) {
                if (m_first_offset == 0)
                    retVal = m_first;
                else
                    retVal = new Buffer(buf->data() + m_first_offset, left);
                m_first.Release();
                m_first_offset = 0;
                return result_t();
            }

            retVal = new Buffer(buf->data() + m_first_offset, bytes);
            m_first_offset += bytes;
            return result_t();
        }

        return m_rest->readBuffer(bytes, retVal, std::move(ac));
    }

    virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac)
    {
        return m_rest->writeBuffer(data, std::move(ac));
    }

    virtual result_t flush(AsyncHandle ac)
    {
        return m_rest->flush(std::move(ac));
    }

    virtual result_t close(AsyncHandle ac)
    {
        return m_rest->close(std::move(ac));
    }

private:
    obj_ptr<Buffer_base> m_first;
    obj_ptr<Stream_base> m_rest;
    size_t m_first_offset = 0;
};

static Http2Stream_base* find_h2_body_stream(Stream_base* body);

// Whether a response stream can no longer deliver the body that the request
// expects. A stream destroyed after END_STREAM is still a complete response
// when the teardown was a clean transport EOF; when teardown carried an error
// (for example TLS unexpected EOF right after the server aborted the socket)
// the queued body was discarded and the safe request can be retried.
static bool h2_stream_lost(Http2Stream* stream, Http2Session* session)
{
    if (!stream)
        return true;
    if (stream->isDestroyed()) {
        if (!stream->isRemoteEnded())
            return true;
        result_t err;
        return stream->getCloseError(err);
    }
    if (stream->isRemoteEnded())
        return false;
    if (stream->isClosed())
        return true;
    return session && (session->isClosed() || session->isDestroyed());
}

// Body stream for an HTTP/2 response whose headers arrived while the first
// body chunk was still in flight. The request has already completed, so a
// reused session teardown before any body byte would otherwise surface as a
// silent EOF (empty body). Reissue the safe request once when the stream or
// its session is lost before delivering data.
class H2RetryBodyStream : public AsyncStream<Stream_base> {
    FIBER_FREE();

public:
    H2RetryBodyStream(HttpClient* hc, HttpRequest::Options* o,
        Stream_base* inner, Http2Stream* stream, Http2Session* session,
        const exlib::string& poolKey)
        : m_hc(hc)
        , m_o(o)
        , m_inner(inner)
        , m_stream(stream)
        , m_session(session)
        , m_poolKey(poolKey)
    {
    }

    Stream_base* getInnerStream()
    {
        return m_inner;
    }

    virtual result_t get_fd(int32_t& retVal)
    {
        return m_inner->get_fd(retVal);
    }

    virtual result_t readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
    {
        if (ac.isSync())
            return result_t::nosync();

        if (bytes == 0)
            return result_t::return_null();

        if (m_passthrough.load(std::memory_order_acquire)
            || m_no_retry.load(std::memory_order_acquire))
            return m_inner->readBuffer(bytes, retVal, std::move(ac));

        (new asyncRead(this, bytes, retVal, std::move(ac)))->apost(result_t());
        return result_t::pending();
    }

    virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac)
    {
        return m_inner->writeBuffer(data, std::move(ac));
    }

    virtual result_t flush(AsyncHandle ac)
    {
        return m_inner->flush(std::move(ac));
    }

    virtual result_t close(AsyncHandle ac)
    {
        m_no_retry.store(true, std::memory_order_release);
        return m_inner->close(std::move(ac));
    }

private:
    bool can_retry_now(result_t v)
    {
        if (m_retried.load(std::memory_order_acquire)
            || m_passthrough.load(std::memory_order_acquire)
            || m_no_retry.load(std::memory_order_acquire))
            return false;

        if (v.failed() && (v.is(CALL_E_TIMEOUT) || v.is(CALL_E_ABORT)))
            return false;

        if (m_o->signal) {
            bool aborted = false;
            if (m_o->signal->get_aborted(aborted).ok() && aborted)
                return false;
        }
        return true;
    }

    bool stream_lost()
    {
        return h2_stream_lost(m_stream, m_session);
    }

    void cleanup_failed_session()
    {
        obj_ptr<Http2Session> session = m_session;
        if (!session || !m_hc)
            return;
        if (!session->isClosed() && !session->isDestroyed())
            return;
        if (!m_poolKey.empty())
            m_hc->remove_h2session(m_poolKey, session);
        m_hc->untrack_h2session(session);
        session->destroy();
    }

    obj_ptr<HttpRequest::Options> build_retry_options()
    {
        if (!m_o || !m_o->u)
            return nullptr;

        obj_ptr<HttpRequest::Options> ro = new HttpRequest::Options();
        ro->method = m_o->method;
        obj_ptr<Url> u = new Url();
        if (u->parse(m_o->u->href()).failed())
            return nullptr;
        ro->u = u;
        ro->headers = m_o->headers;
        ro->body = m_o->body;
        ro->keepAlive = m_o->keepAlive;
        ro->has_keepAlive = m_o->has_keepAlive;
        ro->timeout = m_o->timeout;
        ro->has_timeout = m_o->has_timeout;
        ro->redirect = m_o->redirect;
        ro->redirected = m_o->redirected;
        ro->streaming = m_o->streaming;
        ro->signal = m_o->signal;
        ro->agent = m_o->agent;
        ro->req = new HttpRequest();
        ro->h2_retries = m_o->h2_retries + 1;
        return ro;
    }

    static void attach_abort(AbortSignal_base* signal, Stream_base* body)
    {
        if (!signal)
            return;
        Http2Stream_base* h2s = find_h2_body_stream(body);
        if (h2s)
            register_h2_stream_abort(signal, h2s);
    }

    void set_retried_inner(Stream_base* body)
    {
        m_inner = body;
        m_stream = nullptr;
        m_session = nullptr;

        // Keep abort-during-body-read working on the retried stream.
        if (m_o && m_o->signal)
            attach_abort(m_o->signal.get(), body);
    }

    class asyncRead : public AsyncState {
    public:
        asyncRead(H2RetryBodyStream* self, int32_t bytes,
            obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_self(self)
            , m_bytes(bytes)
            , m_retVal(retVal)
        {
            init(read);
        }

        ON_STATE(asyncRead, read)
        {
            obj_ptr<Stream_base> inner = m_self->m_inner;
            m_chunk.Release();
            return inner->readBuffer(m_bytes, m_chunk, next(read_done));
        }

        ON_STATE(asyncRead, read_done)
        {
            if (n.is_return_null()) {
                if (m_self->can_retry_now(n) && m_self->stream_lost()) {
                    m_self->m_retried.store(true, std::memory_order_release);
                    m_self->cleanup_failed_session();
                    return next(retry_start);
                }
                return next(result_t::return_null());
            }

            if (m_chunk) {
                m_self->m_passthrough.store(true, std::memory_order_release);
                m_retVal = m_chunk;
                return next();
            }

            return next(result_t::return_null());
        }

        virtual result_t error(result_t v) override
        {
            if (at(read) && m_self->can_retry_now(v) && m_self->stream_lost()) {
                m_self->m_retried.store(true, std::memory_order_release);
                m_self->cleanup_failed_session();
                return next(retry_start);
            }
            return v;
        }

        ON_STATE(asyncRead, retry_start)
        {
            obj_ptr<HttpRequest::Options> ro = m_self->build_retry_options();
            if (!ro)
                return next(result_t::return_null());
            m_newResp.Release();
            return m_self->m_hc->requestSync(ro.get(), m_newResp, next(retry_done));
        }

        ON_STATE(asyncRead, retry_done)
        {
            obj_ptr<Stream_base> body;
            result_t hr = m_newResp->get_body(body);
            m_newResp.Release();
            if (hr.failed())
                return hr;
            if (hr.is_return_null() || !body)
                return next(result_t::return_null());

            m_self->set_retried_inner(body.get());
            return next(read);
        }

    private:
        obj_ptr<H2RetryBodyStream> m_self;
        int32_t m_bytes;
        obj_ptr<Buffer_base>& m_retVal;
        obj_ptr<Buffer_base> m_chunk;
        obj_ptr<HttpResponse_base> m_newResp;
    };

private:
    obj_ptr<HttpClient> m_hc;
    obj_ptr<HttpRequest::Options> m_o;
    obj_ptr<Stream_base> m_inner;
    obj_ptr<Http2Stream> m_stream;
    obj_ptr<Http2Session> m_session;
    exlib::string m_poolKey;
    std::atomic<bool> m_passthrough { false };
    std::atomic<bool> m_retried { false };
    std::atomic<bool> m_no_retry { false };
};

static Http2Stream_base* find_h2_body_stream(Stream_base* body)
{
    if (!body)
        return nullptr;

    Http2Stream_base* h2s = Http2Stream_base::getInstance(body);
    if (h2s)
        return h2s;

    H2PrefetchedBodyStream* prefetched = dynamic_cast<H2PrefetchedBodyStream*>(body);
    if (prefetched && prefetched->getInnerStream())
        return Http2Stream_base::getInstance(prefetched->getInnerStream());

    H2RetryBodyStream* retry = dynamic_cast<H2RetryBodyStream*>(body);
    if (retry && retry->getInnerStream())
        return Http2Stream_base::getInstance(retry->getInnerStream());

    return nullptr;
}

LruCache<obj_ptr<Http2Session>> HttpClient::s_h2sessions;
std::unordered_map<Http2Session*, int32_t> HttpClient::s_h2_refs;
exlib::spinlock HttpClient::s_h2_refs_lock;

void HttpClient::track_h2session(Http2Session* session)
{
    if (!session)
        return;

    bool added = false;
    m_h2_track_lock.lock();
    if (m_h2_tracked.find(session) == m_h2_tracked.end()) {
        m_h2_tracked[session] = session;
        added = true;
    }
    m_h2_track_lock.unlock();

    if (added) {
        s_h2_refs_lock.lock();
        s_h2_refs[session]++;
        s_h2_refs_lock.unlock();
    }
}

void HttpClient::untrack_h2session(Http2Session* session)
{
    if (!session)
        return;

    m_h2_track_lock.lock();
    auto it = m_h2_tracked.find(session);
    if (it != m_h2_tracked.end()) {
        m_h2_tracked.erase(it);
        s_h2_refs_lock.lock();
        auto rit = s_h2_refs.find(session);
        if (rit != s_h2_refs.end() && --rit->second <= 0)
            s_h2_refs.erase(rit);
        s_h2_refs_lock.unlock();
    }
    m_h2_track_lock.unlock();
}
std::unordered_map<exlib::string, HttpClient::H2PendingEntry*> HttpClient::s_h2_pending;
exlib::spinlock HttpClient::s_h2_pending_lock;

static inline exlib::string build_h2_pool_key(const exlib::string& connUrl,
    const exlib::string& proxyUrl,
    const exlib::string& sslHost,
    SecureContext_base* context,
    bool enableH2)
{
    exlib::string origin = "https://";
    if (connUrl.length() > 6)
        origin.append(connUrl.substr(6));

    exlib::string key = origin;
    key.append("|proxy=");
    key.append(proxyUrl.empty() ? "direct" : proxyUrl);
    key.append("|sni=");
    key.append(sslHost);

    SecureContext* ctx = static_cast<SecureContext*>(context);
    key.append("|alpn=");
    if (ctx && ctx->hasAlpn()) {
        // Serialize the actual ALPN wire list, not just a custom/auto flag:
        // ['h2'] and ['http/1.1'] must never share a pooled session.
        key.append("custom:");
        static const char hex[] = "0123456789abcdef";
        for (unsigned char c : ctx->alpnProtos()) {
            key.append(1, hex[c >> 4]);
            key.append(1, hex[c & 0x0f]);
        }
    } else {
        key.append(enableH2 ? "auto:h2,http/1.1" : "auto:http/1.1");
    }
    key.append(enableH2 ? "|h2=1" : "|h2=0");

    // TLS policy flags and protocol bounds are part of the transport identity:
    // an insecure client must never reuse a verified client's H2 session.
    if (ctx) {
        bool requestCert = false, rejectUnverified = false, rejectUnauthorized = false;
        ctx->get_requestCert(requestCert);
        ctx->get_rejectUnverified(rejectUnverified);
        ctx->get_rejectUnauthorized(rejectUnauthorized);

        exlib::string minVersion, maxVersion, secureProtocol;
        ctx->get_minVersion(minVersion);
        ctx->get_maxVersion(maxVersion);
        ctx->get_secureProtocol(secureProtocol);

        key.append("|tls=");
        key.append(requestCert ? "rc1" : "rc0");
        key.append(rejectUnverified ? ":ru1" : ":ru0");
        key.append(rejectUnauthorized ? ":ra1" : ":ra0");
        key.append(":min=");
        key.append(minVersion);
        key.append(":max=");
        key.append(maxVersion);
        key.append(":proto=");
        key.append(secureProtocol);
    } else {
        key.append("|tls=default");
    }

    // Use content-based fingerprint of full client cert and CA chains instead
    // of the raw pointer value so that different Agent instances with identical
    // TLS configuration share the same H2 session pool entry.
    auto append_chain = [&](X509Certificate_base* base) {
        if (!base) {
            key.append("none");
            return;
        }
        X509Certificate* cert = (X509Certificate*)base;
        obj_ptr<X509Certificate> cur = cert;
        while (cur) {
            obj_ptr<X509Certificate_base> item = cur;
            exlib::string fp;
            item->get_fingerprint256(fp);
            key.append(fp);
            obj_ptr<X509Certificate> next = cur->next();
            cur = next;
            if (cur)
                key.append(",");
        }
    };

    key.append("|cert=");
    if (ctx) {
        obj_ptr<X509Certificate_base> certRes;
        if (ctx->get_cert(certRes).has_value())
            append_chain(certRes);
        else
            key.append("none");
    } else {
        key.append("none");
    }
    key.append("|ca=");
    if (ctx) {
        obj_ptr<X509Certificate_base> caRes;
        if (ctx->get_ca(caRes).has_value())
            append_chain(caRes);
        else
            key.append("default");
    } else {
        key.append("default");
    }

    return key;
}

result_t HttpClient_base::_new(obj_ptr<HttpClient_base>& retVal, v8::Local<v8::Object> This)
{
    Isolate* isolate = Isolate::current(This);
    return _new(isolate->m_ctx, retVal, This);
}

result_t HttpClient_base::_new(Union_HttpClient_options options, obj_ptr<HttpClient_base>& retVal, v8::Local<v8::Object> This)
{
    if (std::holds_alternative<obj_ptr<SecureContext_base>>(options)) {
        retVal = new HttpClient(std::get<obj_ptr<SecureContext_base>>(options).get());
        return result_t();
    }

    obj_ptr<HttpClient> hc = new HttpClient(nullptr);
    hc->wrap(This);

    result_t hr = hc->init(std::get<obj_ptr<HttpClientOptions>>(options).get());
    if (hr.failed())
        return hr;

    retVal = hc;

    return result_t();
}

result_t HttpClient::init(HttpClientOptions* options)
{
    result_t hr = tls_context_from_client_options(options, m_context);
    if (hr.failed())
        return hr;

    if (options->servername.has_value()) {
        m_hasServername = true;
        m_servername = options->servername.value();
    }

    if (options->keepAlive.has_value())
        m_keepAlive = options->keepAlive.value();

    if (options->timeout.has_value())
        m_timeout = options->timeout.value();

    if (options->enableCookie.has_value())
        m_enableCookie = options->enableCookie.value();

    if (options->autoRedirect.has_value())
        m_autoRedirect = options->autoRedirect.value();

    if (options->enableEncoding.has_value())
        m_enableEncoding = options->enableEncoding.value();

    if (options->enableH2.has_value())
        m_enableH2 = options->enableH2.value();

    if (options->maxHeadersCount.has_value())
        m_maxHeadersCount = options->maxHeadersCount.value();

    if (options->maxHeaderSize.has_value())
        m_maxHeaderSize = options->maxHeaderSize.value();

    if (options->maxBodySize.has_value())
        m_maxBodySize = options->maxBodySize.value();

    if (options->userAgent.has_value())
        m_userAgent = options->userAgent.value();

    if (options->poolTimeout.has_value())
        m_poolTimeout = options->poolTimeout.value();

    if (options->maxFreeSockets.has_value())
        m_maxFreeSockets = options->maxFreeSockets.value();

    if (options->proxyEnv.has_value()) {
        hr = set_proxyEnv(options->proxyEnv.value());
        if (hr.failed())
            return hr;
    }

    return result_t();
}

bool HttpClient::should_bypass_proxy(exlib::string hostname, int32_t port)
{
    // Always bypass localhost
    if (hostname == "localhost" || hostname == "127.0.0.1" || hostname == "::1")
        return true;

    // If no_proxy is empty, don't bypass
    if (m_no_proxy.empty())
        return false;

    // Check if hostname matches any pattern in no_proxy
    // no_proxy format: comma-separated list of hosts/domains/IPs
    // Examples: "localhost,.example.com,192.168.1.0/24"
    size_t pos = 0;
    exlib::string no_proxy = m_no_proxy;

    while (pos < no_proxy.length()) {
        size_t end = no_proxy.find(',', pos);
        if (end == exlib::string::npos)
            end = no_proxy.length();

        exlib::string pattern = no_proxy.substr(pos, end - pos);

        // Trim whitespace
        while (!pattern.empty() && (pattern[0] == ' ' || pattern[0] == '\t'))
            pattern = pattern.substr(1);
        while (!pattern.empty() && (pattern[pattern.length() - 1] == ' ' || pattern[pattern.length() - 1] == '\t'))
            pattern = pattern.substr(0, pattern.length() - 1);

        if (!pattern.empty()) {
            // Check for wildcard *
            if (pattern == "*")
                return true;

            // Check for port-specific pattern (e.g., "example.com:8080")
            size_t colonPos = pattern.find(':');
            if (colonPos != exlib::string::npos) {
                exlib::string patternHost = pattern.substr(0, colonPos);
                int32_t patternPort = atoi(pattern.substr(colonPos + 1).c_str());
                if (patternPort != port) {
                    pos = end + 1;
                    continue;
                }
                pattern = patternHost;
            }

            // Check for exact match
            if (hostname == pattern)
                return true;

            // Check for domain suffix match (e.g., ".example.com" matches "sub.example.com")
            if (pattern[0] == '.') {
                if (hostname.length() > pattern.length() && hostname.substr(hostname.length() - pattern.length()) == pattern)
                    return true;
            }

            // Check for wildcard domain match (e.g., "*.example.com")
            if (pattern.length() > 2 && pattern[0] == '*' && pattern[1] == '.') {
                exlib::string suffix = pattern.substr(1); // ".example.com"
                if (hostname.length() > suffix.length() && hostname.substr(hostname.length() - suffix.length()) == suffix)
                    return true;
                // Also match exact domain (e.g., "*.example.com" matches "example.com")
                if (hostname == pattern.substr(2))
                    return true;
            }

            // Check for suffix match without leading dot
            if (hostname.length() > pattern.length() && hostname[hostname.length() - pattern.length() - 1] == '.' && hostname.substr(hostname.length() - pattern.length()) == pattern)
                return true;
        }

        pos = end + 1;
    }

    return false;
}

result_t HttpClient::get_enableCookie(bool& retVal)
{
    retVal = m_enableCookie;
    return result_t();
}

result_t HttpClient::set_enableCookie(bool newVal)
{
    m_enableCookie = newVal;
    return result_t();
}

result_t HttpClient::get_keepAlive(bool& retVal)
{
    retVal = m_keepAlive;
    return result_t();
}

result_t HttpClient::set_keepAlive(bool newVal)
{
    m_keepAlive = newVal;
    return result_t();
}

result_t HttpClient::get_timeout(int32_t& retVal)
{
    retVal = m_timeout;
    return result_t();
}

result_t HttpClient::set_timeout(int32_t newVal)
{
    m_timeout = newVal;
    return result_t();
}

result_t HttpClient::get_cookies(std::vector<obj_ptr<HttpCookie_base>>& retVal)
{
    m_lock.lock();
    retVal = m_cookies;
    m_lock.unlock();
    return result_t();
}

result_t HttpClient::get_autoRedirect(bool& retVal)
{
    retVal = m_autoRedirect;
    return result_t();
}

result_t HttpClient::set_autoRedirect(bool newVal)
{
    m_autoRedirect = newVal;
    return result_t();
}

result_t HttpClient::get_enableEncoding(bool& retVal)
{
    retVal = m_enableEncoding;
    return result_t();
}

result_t HttpClient::set_enableEncoding(bool newVal)
{
    m_enableEncoding = newVal;
    return result_t();
}

result_t HttpClient::get_enableH2(bool& retVal)
{
    retVal = m_enableH2;
    return result_t();
}

result_t HttpClient::set_enableH2(bool newVal)
{
    m_enableH2 = newVal;
    return result_t();
}

result_t HttpClient::get_maxHeadersCount(int32_t& retVal)
{
    retVal = m_maxHeadersCount;
    return result_t();
}

result_t HttpClient::set_maxHeadersCount(int32_t newVal)
{
    if (newVal < 0)
        return result_t::out_of_range();

    m_maxHeadersCount = newVal;
    return result_t();
}

result_t HttpClient::get_maxHeaderSize(int32_t& retVal)
{
    retVal = m_maxHeaderSize;
    return result_t();
}

result_t HttpClient::set_maxHeaderSize(int32_t newVal)
{
    if (newVal < 0)
        return result_t::out_of_range();

    m_maxHeaderSize = newVal;
    return result_t();
}

result_t HttpClient::get_maxChunkSize(int32_t& retVal)
{
    retVal = m_maxChunkSize;
    return result_t();
}

result_t HttpClient::set_maxChunkSize(int32_t newVal)
{
    if (newVal < 0)
        return result_t::out_of_range();

    m_maxChunkSize = newVal;
    return result_t();
}

result_t HttpClient::get_maxBodySize(int32_t& retVal)
{
    retVal = m_maxBodySize;
    return result_t();
}

result_t HttpClient::set_maxBodySize(int32_t newVal)
{
    m_maxBodySize = newVal;
    return result_t();
}

result_t HttpClient::get_userAgent(exlib::string& retVal)
{
    retVal = m_userAgent;
    return result_t();
}

result_t HttpClient::set_userAgent(exlib::string newVal)
{
    m_userAgent = newVal;
    return result_t();
}

result_t HttpClient::get_poolTimeout(int32_t& retVal)
{
    retVal = m_poolTimeout;
    return result_t();
}

result_t HttpClient::set_poolTimeout(int32_t newVal)
{
    m_poolTimeout = newVal;
    return result_t();
}

result_t HttpClient::get_http_proxy(exlib::string& retVal)
{
    retVal = m_http_proxy;
    return result_t();
}

result_t HttpClient::set_http_proxy(exlib::string newVal)
{
    if (newVal.empty()) {
        m_http_proxy.clear();
    } else {
        obj_ptr<Url> u = new Url();
        result_t hr;

        hr = u->parse(newVal);
        if (hr.failed())
            return hr;

        exlib::string protocol = u->protocol();
        if (protocol != "https:" && protocol != "http:" && protocol != "socks5:")
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_PROTOCOL").with_format("HttpClient: unknown protocol: '%s'.", protocol.c_str());

        if (u->host().empty())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("HttpClient: unknown host");

        m_http_proxy = newVal;
    }

    date_t d;

    d.now();
    d.add(m_poolTimeout, date_t::_MICROSECOND);
    clean_coon(d);

    return result_t();
}

result_t HttpClient::get_https_proxy(exlib::string& retVal)
{
    retVal = m_https_proxy;
    return result_t();
}

result_t HttpClient::set_https_proxy(exlib::string newVal)
{
    if (newVal.empty()) {
        m_https_proxy.clear();
    } else {
        obj_ptr<Url> u = new Url();
        result_t hr;

        hr = u->parse(newVal);
        if (hr.failed())
            return hr;

        exlib::string protocol = u->protocol();
        if (protocol != "https:" && protocol != "http:" && protocol != "socks5:")
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_PROTOCOL").with_format("HttpClient: unknown protocol: '%s'.", protocol.c_str());

        if (u->host().empty())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("HttpClient: unknown host");

        m_https_proxy = newVal;
    }

    date_t d;

    d.now();
    d.add(m_poolTimeout, date_t::_MICROSECOND);
    clean_coon(d);

    return result_t();
}

result_t HttpClient::get_proxyEnv(StringMap& retVal)
{
    StringMap r;

    if (!m_http_proxy.empty())
        r.set("http_proxy", m_http_proxy);

    if (!m_https_proxy.empty())
        r.set("https_proxy", m_https_proxy);

    if (!m_no_proxy.empty())
        r.set("no_proxy", m_no_proxy);

    retVal = std::move(r);

    return result_t();
}

result_t HttpClient::set_proxyEnv(StringMap& newVal)
{
    // Check lowercase variants first (higher priority)
    auto find = [&](const char* lower, const char* upper) -> const exlib::string* {
        const exlib::string* value = newVal.find(lower);
        return value ? value : newVal.find(upper);
    };

    if (auto value = find("http_proxy", "HTTP_PROXY")) {
        result_t hr = set_http_proxy(*value);
        if (hr.failed())
            return hr;
    }

    if (auto value = find("https_proxy", "HTTPS_PROXY")) {
        result_t hr = set_https_proxy(*value);
        if (hr.failed())
            return hr;
    }

    if (auto value = find("no_proxy", "NO_PROXY"))
        m_no_proxy = *value;

    return result_t();
}

void HttpClient::setEnvProxy()
{
    exlib::string http_proxy, https_proxy;

    if (!get_env("http_proxy", http_proxy))
        get_env("HTTP_PROXY", http_proxy);

    if (!get_env("https_proxy", https_proxy))
        get_env("HTTPS_PROXY", https_proxy);

    if (!get_env("no_proxy", m_no_proxy))
        get_env("NO_PROXY", m_no_proxy);

    set_http_proxy(http_proxy);
    set_https_proxy(https_proxy);
}

result_t HttpClient::get_maxSockets(int32_t& retVal)
{
    retVal = m_maxSockets;
    return result_t();
}

result_t HttpClient::set_maxSockets(int32_t newVal)
{
    m_maxSockets = newVal;
    return result_t();
}

result_t HttpClient::get_maxTotalSockets(int32_t& retVal)
{
    retVal = m_maxTotalSockets;
    return result_t();
}

result_t HttpClient::set_maxTotalSockets(int32_t newVal)
{
    m_maxTotalSockets = newVal;
    return result_t();
}

result_t HttpClient::get_maxFreeSockets(int32_t& retVal)
{
    retVal = m_maxFreeSockets;
    return result_t();
}

result_t HttpClient::set_maxFreeSockets(int32_t newVal)
{
    m_maxFreeSockets = newVal;
    return result_t();
}

result_t HttpClient::get_defaultPort(int32_t& retVal)
{
    retVal = m_defaultPort;
    return result_t();
}

result_t HttpClient::set_defaultPort(int32_t newVal)
{
    m_defaultPort = newVal;
    return result_t();
}

result_t HttpClient::get_protocol(exlib::string& retVal)
{
    retVal = m_protocol;
    return result_t();
}

result_t HttpClient::set_protocol(exlib::string newVal)
{
    m_protocol = newVal;
    return result_t();
}

result_t HttpClient::get_freeSockets(SocketPool& retVal)
{
    retVal = SocketPool();
    return result_t();
}

result_t HttpClient::get_sockets(SocketPool& retVal)
{
    retVal = SocketPool();
    return result_t();
}

result_t HttpClient::get_totalSocketCount(int32_t& retVal)
{
    retVal = 0;
    return result_t();
}

// NOTE: no caller and no declaration in the header -- this is dead code kept
// from an earlier connection-pool design. Its three discarded reads are
// therefore not on any path; if it is ever wired up, `port` must be read with
// strict=true so a bad value cannot silently reuse m_defaultPort.
result_t HttpClient::getName(ClientNameOptions* options, exlib::string& retVal)
{
    exlib::string host = options->host.value_or("");
    exlib::string localAddress = options->localAddress.value_or("");
    int32_t port = options->port.value_or(m_defaultPort);

    retVal = m_protocol;
    retVal.append("//");
    retVal.append(host);
    retVal.append(":");
    retVal.append(std::to_string(port));
    if (!localAddress.empty()) {
        retVal.append(":");
        retVal.append(localAddress);
    }

    return result_t();
}

result_t HttpClient::destroy()
{
    m_lock.lock();
    m_conns.clear();
    m_lock.unlock();

    std::vector<obj_ptr<Http2Session>> to_destroy;
    m_h2_track_lock.lock();
    for (auto& kv : m_h2_tracked) {
        Http2Session* session = kv.first;
        bool release = false;
        s_h2_refs_lock.lock();
        auto it = s_h2_refs.find(session);
        if (it != s_h2_refs.end() && --it->second <= 0) {
            s_h2_refs.erase(it);
            release = true;
        }
        s_h2_refs_lock.unlock();
        if (release)
            to_destroy.push_back(kv.second);
    }
    m_h2_tracked.clear();
    m_h2_track_lock.unlock();

    // Remove sessions this client exclusively owned from the shared cache,
    // then destroy them outside any cache lock. Sessions still used by another
    // HttpClient stay alive for that client.
    for (auto& session : to_destroy) {
        std::vector<exlib::string> keys;
        s_h2sessions.forEach([&](const exlib::string& key, obj_ptr<Http2Session>& cached) {
            if (cached == session)
                keys.push_back(key);
        });
        for (auto& k : keys)
            s_h2sessions.erase(k);
    }
    for (auto& session : to_destroy)
        session->destroy();

    return result_t();
}

result_t HttpClient::update(HttpCookie_base* cookie)
{
    exlib::string str, str1;
    bool b = false, b1 = false;
    date_t t, t1;

    if (m_cookies.empty())
        return result_t();

    for (auto& hc : m_cookies) {
        hc->get_name(str);
        cookie->get_name(str1);
        if (str != str1)
            continue;

        hc->get_path(str);
        cookie->get_path(str1);
        if (str != str1)
            continue;

        hc->get_domain(str);
        cookie->get_domain(str1);
        if (str != str1)
            continue;

        hc->get_httpOnly(b);
        cookie->get_httpOnly(b1);
        if (b != b1)
            continue;

        hc->get_secure(b);
        cookie->get_secure(b1);
        if (b != b1)
            continue;

        hc->get_value(str);
        cookie->get_value(str1);
        if (str != str1)
            hc->set_value(str1);

        hc->get_expires(t);
        cookie->get_expires(t1);
        if (!t.empty() && !t1.empty() && t.diff(t1) != 0)
            hc->set_expires(t1);

        return result_t(-1);
    }
    return result_t();
}

result_t HttpClient::update_cookies(exlib::string url, std::vector<obj_ptr<HttpCookie_base>>& cookies)
{
    result_t hr;
    bool match = false;
    exlib::string domain;

    obj_ptr<Url> u = new Url();
    hr = u->parse(url);
    if (hr.failed())
        return hr;

    m_lock.lock();

    if (cookies.empty()) {
        m_lock.unlock();
        return result_t();
    }

    for (auto& hc : cookies) {
        hc->match(url, match);
        if (!match)
            continue;

        hc->get_domain(domain);
        if (domain.empty())
            hc->set_domain(u->hostname());

        if (update(hc).ok())
            m_cookies.push_back(hc);
    }

    m_lock.unlock();
    return result_t();
}

result_t HttpClient::get_cookie(exlib::string url, exlib::string& retVal)
{
    result_t hr;
    bool match = false, secure = false;
    exlib::string s;
    exlib::string s1;
    exlib::string s2;
    date_t now;

    obj_ptr<Url> u = new Url();
    hr = u->parse(url);
    if (hr.failed())
        return hr;

    m_lock.lock();
    if (m_cookies.empty()) {
        m_lock.unlock();
        return result_t();
    }

    now.now();

    for (auto& hc : m_cookies) {
        date_t date;

        hc->get_expires(date);
        if (!date.empty() && date.diff(now) < 0)
            continue;

        hc->get_secure(secure);
        if (secure && u->protocol() != "https:")
            continue;

        hc->match(url, match);
        if (match) {
            hc->get_name(s2);
            s1 = s2;
            s1 += '=';
            hc->get_value(s2);
            s1 += s2;
            s1 += "; ";
            s += s1;
        }
    }
    if (s.length() > 0)
        retVal = s.substr(0, s.length() - 2);

    m_lock.unlock();
    return result_t();
}

// Tracks whether an HTTP/1 response body may still abort the transport socket.
// EOF/close deactivate the state before the connection can be returned to the
// pool; an abort that already won the lock makes the EOF path abandon pooling.
class BodyAbortState {
public:
    bool tryAbort()
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (!m_active || m_aborted)
            return false;
        m_aborted = true;
        return true;
    }

    // Returns false when an abort already fired: the caller must not return
    // the socket to the connection pool in that case.
    bool deactivate()
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        m_active = false;
        return !m_aborted;
    }

private:
    exlib::spinlock m_lock;
    bool m_active = true;
    bool m_aborted = false;
};

// BodyStream wraps the transport stream chain (ChunkedStream / RangeStream +
// BufferedStream + Socket) and keeps the underlying socket alive until the
// caller explicitly closes the body.  Stage 1: close-only (always tears down
// the TCP connection on close regardless of whether EOF was reached).
class BodyStream : public AsyncStream<Stream_base> {
public:
    using CleanupFn = std::function<void(bool eof_complete)>;

    BodyStream(Stream_base* inner, obj_ptr<Stream_base> socket)
        : m_inner(inner)
        , m_socket(socket)
    {
    }

    void setCleanup(CleanupFn fn)
    {
        std::lock_guard<exlib::spinlock> lock(m_cleanupLock);
        m_cleanup = std::move(fn);
    }

    void setAbortSignal(AbortSignal* signal)
    {
        if (!signal)
            return;

        auto state = std::make_shared<BodyAbortState>();
        obj_ptr<Stream_base> socket;
        {
            std::lock_guard<exlib::spinlock> lock(m_cleanupLock);
            if (!m_socket)
                return;
            m_abort_signal = signal;
            m_abort_state = state;
            socket = m_socket;
        }
        signal->addAbortCallback([state, socket]() {
            if (state->tryAbort())
                HttpRequest::abort_socket(socket);
        });
    }

public:
    // Stream_base
    virtual result_t get_fd(int32_t& retVal)
    {
        return result_t::invalid_call();
    }

    virtual result_t readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
    {
        // 受控同步快路径（C 类例外，见审计报告 §3-C）：两个廉价前置判断后直通
        // 内层 readBuffer（其自身负责相位），不额外引入等待。
        obj_ptr<Stream_base> inner;
        bool has_cleanup = false;
        {
            std::lock_guard<exlib::spinlock> lock(m_cleanupLock);
            if (!m_inner)
                return result_t::return_null(); // already closed
            if (m_cleanup)
                has_cleanup = true;
            else
                inner = m_inner;
        }
        if (!has_cleanup)
            return inner->readBuffer(bytes, retVal, std::move(ac));

        // When cleanup is set, intercept EOF to trigger connection lifecycle.
        class asyncRead : public AsyncState {
        public:
            asyncRead(BodyStream* ps, int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
                : AsyncState(ac)
                , m_bs(ps)
                , m_bytes(bytes)
                , m_retVal(retVal)
            {
                init(start);
            }

            ON_STATE(asyncRead, start)
            {
                {
                    std::lock_guard<exlib::spinlock> lock(m_bs->m_cleanupLock);
                    m_inner = m_bs->m_inner;
                }
                if (!m_inner)
                    return next(result_t::return_null());
                return m_inner->readBuffer(m_bytes, m_retVal, next(done));
            }

            ON_STATE(asyncRead, done)
            {
                if (n.is_return_null()) {
                    BodyStream::CleanupFn fn;
                    obj_ptr<Stream_base> socket;
                    bool claimed = false;
                    bool can_pool = true;

                    {
                        std::lock_guard<exlib::spinlock> lock(m_bs->m_cleanupLock);
                        if (m_bs->m_cleanup) {
                            claimed = true;
                            if (m_bs->m_abort_state)
                                can_pool = m_bs->m_abort_state->deactivate();
                            // Release socket before save_conn to prevent double-close.
                            socket = m_bs->m_socket;
                            m_bs->m_socket.Release();
                            fn.swap(m_bs->m_cleanup);
                        }
                    }

                    if (claimed) {
                        socket.Release();
                        if (can_pool)
                            fn(true); // eof_complete: return connection to pool
                    }
                }
                return next(n);
            }

        private:
            obj_ptr<BodyStream> m_bs;
            obj_ptr<Stream_base> m_inner;
            int32_t m_bytes;
            obj_ptr<Buffer_base>& m_retVal;
        };

        if (ac.isSync())
            return result_t::nosync();
        return (new asyncRead(this, bytes, retVal, std::move(ac)))->post(result_t());
    }

    virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac)
    {
        return result_t::invalid_call();
    }

    virtual result_t flush(AsyncHandle ac)
    {
        return result_t::invalid_call();
    }

    virtual result_t close(AsyncHandle ac)
    {
        CleanupFn abandoned;
        obj_ptr<Stream_base> socket;
        obj_ptr<Stream_base> inner;
        obj_ptr<AbortSignal> signal;

        {
            std::lock_guard<exlib::spinlock> lock(m_cleanupLock);
            abandoned.swap(m_cleanup);
            if (m_abort_state)
                m_abort_state->deactivate();
            signal = m_abort_signal;
            m_abort_signal.Release();
            socket = m_socket;
            m_socket.Release();
            inner = m_inner;
            m_inner.Release();
        }

        abandoned = nullptr; // abandon: don't return to pool
        if (signal)
            signal->clearAbort();
        inner.Release();
        if (socket)
            return socket->close(std::move(ac));
        return result_t();
    }

private:
    exlib::spinlock m_cleanupLock;
    obj_ptr<Stream_base> m_inner;
    obj_ptr<Stream_base> m_socket; // kept alive until body is consumed or closed
    CleanupFn m_cleanup;
    std::shared_ptr<BodyAbortState> m_abort_state;
    obj_ptr<AbortSignal> m_abort_signal;
};

result_t HttpClient::request(Stream_base* conn, HttpRequest_base* req,
    obj_ptr<HttpMessage_base>* retVal, AsyncHandle ac, bool, obj_ptr<EventScope> req_scope)
{
    class asyncRequest : public AsyncState {
    public:
        ~asyncRequest()
        {
            if (m_req_scope && !m_req_scope->closed())
                m_req_scope->finish();
        }

        asyncRequest(HttpClient* hc, Stream_base* conn, HttpRequest_base* req,
            obj_ptr<HttpMessage_base>* retVal, AsyncHandle ac, obj_ptr<EventScope> req_scope)
            : AsyncState(ac)
            , m_hc(hc)
            , m_conn(conn)
            , m_req(req)
            , m_retVal(retVal)
            , m_req_scope(req_scope)
        {
            init(send);

            exlib::string method;
            obj_ptr<HttpRequest_base> request = m_req.load();
            request->get_method(method);
            // HEAD: response MUST NOT contain a body (RFC 9110 §9.3.2)
            // CONNECT: decision depends on response status code, deferred to body state
            m_bNoBody = !qstricmp(method.c_str(), "head", 4);
            m_bConnect = !qstricmp(method.c_str(), "connect", 7);
        }

        ON_STATE(asyncRequest, send)
        {
            obj_ptr<HttpRequest_base> request = m_req.load();
            obj_ptr<Stream_base> conn = m_conn.load();
            return request->sendTo(conn, nullptr, next(recv));
        }

        result_t error(result_t v)
        {
            // A server may answer and close before the request body is fully
            // uploaded (a 4xx body limit, an auth rejection): the pending body
            // write then fails with EPIPE/ECONNRESET while the reply is already
            // on the wire. The reply is authoritative - fall through to reading
            // it, and report the upload error only when no response can be read,
            // so a real transport failure still surfaces with the send leg's code.
            if (v.failed() && at(send)) {
                if (v.is(CALL_E_ABORT))
                    return v;
                m_send_hr = v;
                next(recv);
                return result_t();
            }

            if (v.failed() && m_send_hr.failed())
                return m_send_hr;

            return v;
        }

        ON_STATE(asyncRequest, recv)
        {
            obj_ptr<HttpResponse> response = new HttpResponse();
            m_response = response;
            if (m_retVal)
                *m_retVal = response;

            response->m_message->m_bNoBody = m_bNoBody;

            response->set_maxHeadersCount(m_hc->m_maxHeadersCount);
            response->set_maxHeaderSize(m_hc->m_maxHeaderSize);
            response->set_maxChunkSize(m_hc->m_maxChunkSize);
            response->set_maxBodySize(m_hc->m_maxBodySize);
            obj_ptr<Stream_base> conn = m_conn.load();
            obj_ptr<BufferedStream> bs = new BufferedStream(conn);
            m_bs = bs;
            bs->set_EOL("\r\n");

            return response->readHeader(bs, next(body));
        }

        ON_STATE(asyncRequest, body)
        {
            obj_ptr<HttpResponse> response = m_response.load();
            obj_ptr<HttpRequest_base> request = m_req.load();
            obj_ptr<BufferedStream> bs = m_bs.load();
            // Determine no-body from response status code (RFC 9110 §6.3.1, §9.3.6):
            //   1xx informational, 204 No Content, 304 Not Modified: MUST NOT have body
            //   CONNECT 2xx: tunnel established, HTTP framing ends
            if (!m_bNoBody) {
                int32_t status = 0;
                response->get_statusCode(status);
                m_bNoBody = (status >= 100 && status < 200)
                    || status == 204
                    || status == 304
                    || (m_bConnect && status >= 200 && status < 300);
            }

            if (!m_bNoBody) {
                HttpMessage* msg = response->m_message.get();
                int64_t cl = msg->m_contentLength;
                bool chunked = msg->m_bChunked;

                if (chunked || cl != 0) {
                    obj_ptr<Stream_base> stm = (Stream_base*)bs.get();

                    if (chunked) {
                        obj_ptr<Headers> trailers = new Headers();
                        trailers->m_lowercase_keys = true;
                        msg->publish_trailers(trailers);
                        stm = new ChunkedStream(bs, m_hc->m_maxChunkSize, m_hc->m_maxBodySize, trailers.get());
                    } else if (cl > 0) {
                        stm = new RangeStream(stm, cl);
                    }
                    // connection-close (cl == -1): read until EOF, no wrapper

                    obj_ptr<Stream_base> conn = m_conn.load();
                    obj_ptr<BodyStream> bodyStream = new BodyStream(stm, conn);

                    // Wire cleanup so EOF returns the connection to the pool.
                    // connUrl is extracted from the Host header; falls back to no pooling.
                    exlib::string host;
                    if (firstHeaderValue(request, "Host", host).has_value() && !host.empty()) {
                        auto hc = m_hc;
                        bool keepAlive;
                        response->get_keepAlive(keepAlive);
                        if (keepAlive) {
                            bodyStream->setCleanup([hc, host, conn](bool eof) {
                                if (eof)
                                    hc->save_conn(host, conn);
                            });
                        }
                    }

                    msg->set_body_stream(bodyStream);
                }
            }

            if (!m_retVal) {
                static_cast<HttpRequest*>(request.get())->_set_response(response);
                Variant resp_var = response;
                if (m_req_scope && !m_req_scope->closed())
                    m_req_scope->post("response", &resp_var, 1);
                else
                    static_cast<HttpRequest*>(request.get())->post("response", &resp_var, 1);
            }
            return next();
        }

    private:
        obj_ptr<HttpClient> m_hc;
        shared_ptr<Stream_base> m_conn;
        shared_ptr<HttpRequest_base> m_req;
        shared_ptr<BufferedStream> m_bs;
        shared_ptr<Stream_base> m_body;
        obj_ptr<HttpMessage_base>* m_retVal;
        shared_ptr<HttpResponse> m_response;
        obj_ptr<EventScope> m_req_scope;
        bool m_bNoBody;
        bool m_bConnect;
        result_t m_send_hr;
    };

    if (ac.isSync())
        return result_t::nosync();

    return (new asyncRequest(this, conn, req, retVal, std::move(ac), std::move(req_scope)))->post(result_t());
}

// Public virtual implementation — delegates to the streaming overload.
result_t HttpClient::request(Stream_base* conn, HttpRequest_base* req,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return request(conn, req, retVal);
    return result_t();
}

// Request-phase abort state shared by asyncRequest and its AbortSignal callback.
// The callback never captures asyncRequest*: it snapshots this state under a
// leaf spinlock and performs cancellation actions without holding any lock.
class RequestCancelState {
public:
    struct Snapshot {
        std::shared_ptr<HttpClient::H2PendingWaiter> waiter;
        shared_ptr<Http2Stream> stream;
        shared_ptr<Http2Session> session;
        shared_ptr<HttpRequest> req;
        shared_ptr<Stream_base> bodyStream;
        shared_ptr<Stream_base> conn;
    };

    void setWaiter(const std::shared_ptr<HttpClient::H2PendingWaiter>& waiter)
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        m_waiter = waiter;
    }

    void publishConn(const shared_ptr<Stream_base>& conn) { publish(m_conn, conn); }
    void clearConn() { clear(m_conn); }
    void publishReq(const shared_ptr<HttpRequest>& req) { publish(m_req, req); }
    void clearReq() { clear(m_req); }
    void publishStream(const shared_ptr<Http2Stream>& stream) { publish(m_stream, stream); }
    void clearStream() { clear(m_stream); }
    void publishSession(const shared_ptr<Http2Session>& session) { publish(m_session, session); }
    void clearSession() { clear(m_session); }
    void publishBodyStream(const shared_ptr<Stream_base>& bodyStream) { publish(m_bodyStream, bodyStream); }
    void clearBodyStream() { clear(m_bodyStream); }

    bool isCancelled()
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        return m_cancelled;
    }

    bool markCancelled(Snapshot& s)
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (!m_active || m_cancelled)
            return false;
        m_cancelled = true;
        s.waiter = m_waiter;
        s.stream = m_stream;
        s.session = m_session;
        s.req = m_req;
        s.bodyStream = m_bodyStream;
        s.conn = m_conn;
        return true;
    }

    // Called when the request completes successfully: returns false when an
    // abort already won, and drops the published snapshots outside the lock.
    bool deactivate()
    {
        Snapshot old;
        bool cancelled;
        {
            std::lock_guard<exlib::spinlock> lock(m_lock);
            m_active = false;
            cancelled = m_cancelled;
            takeAllLocked(old);
        }
        return !cancelled;
    }

    void finish()
    {
        Snapshot old;
        std::lock_guard<exlib::spinlock> lock(m_lock);
        m_active = false;
        takeAllLocked(old);
    }

private:
    template <typename T>
    void publish(T& slot, const T& value)
    {
        T old;
        {
            std::lock_guard<exlib::spinlock> lock(m_lock);
            if (!m_active)
                return;
            old = std::move(slot);
            slot = value;
        }
    }

    template <typename T>
    void clear(T& slot)
    {
        T old;
        {
            std::lock_guard<exlib::spinlock> lock(m_lock);
            old = std::move(slot);
        }
    }

    void takeAllLocked(Snapshot& s)
    {
        s.waiter = std::move(m_waiter);
        s.stream = std::move(m_stream);
        s.session = std::move(m_session);
        s.req = std::move(m_req);
        s.bodyStream = std::move(m_bodyStream);
        s.conn = std::move(m_conn);
    }

private:
    exlib::spinlock m_lock;
    bool m_active = true;
    bool m_cancelled = false;
    std::shared_ptr<HttpClient::H2PendingWaiter> m_waiter;
    shared_ptr<Http2Stream> m_stream;
    shared_ptr<Http2Session> m_session;
    shared_ptr<HttpRequest> m_req;
    shared_ptr<Stream_base> m_bodyStream;
    shared_ptr<Stream_base> m_conn;
};

class asyncRequest : public AsyncState {
public:
    ~asyncRequest()
    {
        finishSettingsWait();
        finishRequestScope();
        m_cancel->finish();
        if (m_h2_waiter)
            HttpClient::cancel_h2_waiter(m_h2_waiter, result_t(), false);
        // Only clear abort callbacks on error paths; on success,
        // complete() already cleared them before do_wrap could
        // register new callbacks on the body stream.
        if (!m_completed && m_o && m_o->signal)
            m_o->abort_signal()->clearAbort();
    }

    int finishSettingsWait()
    {
        if (!m_settings_counted)
            return -1;
        m_settings_counted = false;
        obj_ptr<Http2Session> session = m_h2session.load();
        return session ? session->removeSettingsWaiter() : 0;
    }

    asyncRequest(HttpRequest::Options* o,
        obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac)
        : AsyncState(ac)
        , m_o(o)
        , m_retVal(m_tempRetVal)
        , m_respRetVal(&retVal)
        , m_hc((HttpClient*)(HttpClient_base*)o->agent)
    {
        init();
    }

    asyncRequest(HttpRequest::Options* o, AsyncHandle ac)
        : AsyncState(ac)
        , m_o(o)
        , m_retVal(m_tempRetVal)
        , m_hc((HttpClient*)(HttpClient_base*)o->agent)
    {
        init();
    }

    void finishRequestScope()
    {
        if (m_o && m_o->req_scope && !m_o->req_scope->closed())
            m_o->req_scope->finish();
    }

    void init()
    {
        m_js_isolate = Isolate::safe_current();
        if (!m_js_isolate && m_hc)
            m_js_isolate = m_hc->get_holder();

        m_cancel->setWaiter(m_h2_waiter);
        m_o->u->toString(m_url);
        m_h2_retry_count = m_o->h2_retries;

        if (m_o->signal) {
            // Abort callback cancels the request via the shared state; it
            // must not capture this asyncRequest pointer (the machine can
            // complete and delete itself while the callback is still running).
            bool aborted;
            m_o->signal->get_aborted(aborted);
            if (!aborted) {
                std::shared_ptr<RequestCancelState> cancel = m_cancel;
                m_o->abort_signal()->addAbortCallback([cancel]() {
                    RequestCancelState::Snapshot s;
                    if (!cancel->markCancelled(s))
                        return;
                    if (s.waiter
                        && HttpClient::cancel_h2_waiter(s.waiter,
                            result_t::make(CALL_E_ABORT), true))
                        return;

                    obj_ptr<Http2Stream> stream = s.stream.load();
                    if (stream) {
                        stream->abortStream(NGHTTP2_CANCEL);
                        return;
                    }

                    obj_ptr<Http2Session> session = s.session.load();
                    if (!session) {
                        obj_ptr<HttpRequest> req = s.req.load();
                        obj_ptr<Stream_base> conn = s.conn.load();
                        obj_ptr<Stream_base> req_socket;
                        if (req)
                            req_socket = req->_get_socket();
                        if (req && req_socket)
                            req->abort();
                        else if (conn)
                            HttpRequest::abort_socket(conn.get());
                        else if (req)
                            req->abort();
                    } else {
                        session->wakeSettingsWaiters();
                        obj_ptr<Stream_base> bodyStream = s.bodyStream.load();
                        if (bodyStream) {
                            RangeStream* range = dynamic_cast<RangeStream*>(bodyStream.get());
                            if (range)
                                range->cancelPendingRead();
                        }
                    }
                });
            }
        }

        // D-005: get/head convenience methods (auto_send) send the request
        // automatically without a manual end(); consistent with Node.js
        // http.get; http.request etc. keep the manual end() semantics.
        if (m_o->is_async && m_o->req && !m_o->auto_send)
            AsyncState::init(wait_end);
        else
            AsyncState::init(prepare);
    }

    ON_STATE(asyncRequest, wait_end)
    {
        // 等 JS 调用 req.end()：把票交给请求对象，由 AsyncEnd 持票回投
        m_o->req->m_asyncState = next(prepare);
        return result_t::pending();
    }

    ON_STATE(asyncRequest, prepare)
    {
        // a caller that destroyed the request before end() settles the pending
        // wait with an abort: the request is not sent, and the error below is
        // swallowed by the 'destroyed' rule in `error`
        if (n.failed())
            return n;

        obj_ptr<HttpRequest> request = m_req.load();
        if (!request) {
            if (m_o->req)
                m_req = m_o->req;
            else
                m_req = new HttpRequest();
            request = m_req.load();
        } else
            request->clear();

        m_cancel->publishReq(shared_ptr<HttpRequest>(request));
        if (m_cancel->isCancelled())
            return result_t::make(CALL_E_ABORT);

        // Reject immediately if signal is already aborted
        if (m_o->signal) {
            bool aborted;
            m_o->signal->get_aborted(aborted);
            if (aborted)
                return setAbortError(m_o->signal.get());
        }

        bool _domain = false;

        m_urls[m_url] = true;

        exlib::string path;
        exlib::string cookie;

        m_ssl = false;
        exlib::string protocol = m_o->u->protocol();
        exlib::string host = m_o->u->host();
        if (protocol == "https:") {
            m_ssl = true;
            m_connUrl = "ssl://";
        } else if (protocol == "http:") {
            if (host[0] == '/') {
                _domain = true;
                m_connUrl = "unix:";
            } else {
                m_connUrl = "tcp://";
            }
        } else
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_PROTOCOL").with_format("HttpClient: unknown protocol: '%s'.", protocol.c_str());

        if (host.empty())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("HttpClient: unknown host");

        m_connUrl.append(host);

        if (!_domain && m_o->u->port().empty())
            m_connUrl.append(m_ssl ? ":443" : ":80");

        request->set_method(m_o->method);

        exlib::string hostname = m_o->u->hostname();
        exlib::string portStr = m_o->u->port();
        int32_t port = portStr.empty() ? (m_ssl ? 443 : 80) : atoi(portStr.c_str());
        if (!m_hc->should_bypass_proxy(hostname, port)) {
            m_http_proxy = m_hc->m_http_proxy;
            if (m_ssl && !m_hc->m_https_proxy.empty())
                m_http_proxy = m_hc->m_https_proxy;
        }

        if (m_http_proxy.empty() || m_ssl) {
            m_o->u->get_path(path);
            request->set_address(path);
        } else
            request->set_address(m_url);

        obj_ptr<HttpMessage_base> hdrRet;

        bool enableCookie = false;
        m_hc->get_enableCookie(enableCookie);
        if (enableCookie) {
            // When the user explicitly provides a Cookie header, do not also
            // attach cookies from the jar, to avoid the server receiving two
            // Cookie headers (consistent with browser/Node behavior).
            bool bHasCookie = false;
            if (m_o->headers)
                m_o->headers->has("Cookie", bHasCookie);
            if (!bHasCookie) {
                m_hc->get_cookie(m_url, cookie);
                if (cookie.length() > 0)
                    request->appendHeader("Cookie", cookie, hdrRet);
            }
        }

        request->set_keepAlive(m_o->keepAlive);

        if (m_o->headers)
            request->appendHeader(m_o->headers, hdrRet);

        exlib::string a = m_hc->agent();
        if (!a.empty()) {
            bool bCheck = false;
            request->hasHeader("User-Agent", bCheck);
            if (!bCheck)
                request->appendHeader("User-Agent", a, hdrRet);
        }

        bool bHost = false;
        request->hasHeader("Host", bHost);
        if (!bHost)
            request->appendHeader("Host", host, hdrRet);

        if (m_hc->m_enableEncoding) {
            bool hasAE = false;
            request->hasHeader("Accept-Encoding", hasAE);
            if (!hasAE)
                request->appendHeader("Accept-Encoding", "gzip, deflate", hdrRet);
        }

        if (m_o->body)
            request->set_body(m_o->body);

        if (m_ssl)
            m_sslhost = m_o->u->hostname();
        else
            m_sslhost.clear();
        m_serverName = m_ssl && m_hc->m_hasServername ? m_hc->m_servername : m_sslhost;

        m_reuse = false;
        m_h2PoolKey.clear();
        m_h2_reused_session = false;

        // Check for existing H2 session before creating a new TCP connection
        if (m_ssl && m_hc->m_enableH2) {
            m_h2PoolKey = build_h2_pool_key(m_connUrl, m_http_proxy, m_serverName, m_hc->m_context.get(), m_hc->m_enableH2);
            obj_ptr<Http2Session> reusedSession = m_hc->get_h2session(m_h2PoolKey);
            set_h2session(reusedSession.get());
            if (reusedSession && !reusedSession->isDestroyed() && !reusedSession->isClosed()) {
                m_h2_reused_session = true;
                set_conn(reusedSession->m_conn.get());
                m_hc->track_h2session(reusedSession);
                return next(h2_wait_settings);
            }
            clear_h2session();

            // Try to become the H2 handshake leader for this URL.
            // If another fiber is already doing the handshake, queue up and wait.
            if (!m_hc->h2_acquire(m_h2PoolKey, m_h2_waiter, this, h2_wait_settings)) {
                // Marked BEFORE suspending: when the leader wakes us, error()
                // runs while the state machine is still parked in prepare()
                // (AsyncState only switches m_state on the next loop pass), so
                // at(h2_wait_settings) can never be true there. Use the flag
                // instead to recognize the queued-waiter wake-up.
                m_h2_waiting = true;
                return result_t::pending();
            }
            m_is_h2_leader = true;
        }

        {
            obj_ptr<Stream_base> conn;
            while (m_hc->get_conn(m_connUrl, conn)) {
                if (http_conn_looks_alive(conn)) {
                    set_conn(conn.get());
                    m_reuse = true;
                    return next(connected);
                }

                clear_conn();
                conn.Release();
            }
        }

        if (m_http_proxy.empty()) {
            if (m_ssl) {
                // Split into TCP connect + TLS handshake so m_conn holds
                // the TCP socket during connect, enabling abort callbacks
                // to find and cancel the pending connection.
                exlib::string tcpUrl = "tcp://";
                tcpUrl.append(m_connUrl.substr(6));
                m_connectUrl = tcpUrl;
                m_afterConnect = ssl_handshake;
            } else {
                m_connectUrl = m_connUrl;
                m_afterConnect = connected;
            }

            return next(resolve);
        } else {
            bool socks = m_http_proxy[0] == 's';

            if (m_ssl && !socks) {
                exlib::string host = m_connUrl.substr(6);
                m_reqConn = new HttpRequest();
                obj_ptr<HttpRequest> reqConn = m_reqConn.load();

                obj_ptr<HttpMessage_base> hdrRet;

                reqConn->set_method("CONNECT");
                reqConn->set_address(host);
                reqConn->appendHeader("Host", host, hdrRet);

                exlib::string a = m_hc->agent();
                if (!a.empty())
                    reqConn->appendHeader("User-Agent", a, hdrRet);
            }

            {
                obj_ptr<Stream_base> conn;
                while (m_hc->get_conn(m_http_proxy, conn)) {
                    if (http_conn_looks_alive(conn)) {
                        set_conn(conn.get());
                        m_reuse = true;
                        return next(m_ssl ? ssl_connect : connected);
                    }

                    clear_conn();
                    conn.Release();
                }
            }

            obj_ptr<Url> u = new Url();
            exlib::string connUrl;
            const char* def_port;

            u->parse(m_http_proxy);

            exlib::string protocol = u->protocol();
            if (protocol == "https:") {
                connUrl = "ssl://";
                def_port = "443";
            } else if (protocol == "http:") {
                connUrl = "tcp://";
                def_port = "80";
            } else if (protocol == "socks5:") {
                connUrl = "tcp://";
                def_port = "1080";
            }

            connUrl.append(u->host());

            if (u->port().empty())
                connUrl.append(def_port);

            m_connectUrl = connUrl;
            m_afterConnect = socks
                ? socks_hello
                : m_ssl
                ? ssl_connect
                : connected;

            return next(resolve);
        }
    }

    ON_STATE(asyncRequest, resolve)
    {
        if (requestCancelled())
            return result_t::make(CALL_E_ABORT);
        // Resolution is an own step so the failing operation is visible to
        // error(): a resolver failure crosses into the request layer as
        // "getaddrinfo", the connect that follows as "connect".
        if (qstrcmp(m_connectUrl.c_str(), "tcp:", 4))
            return next(connect);

        obj_ptr<Url> u = new Url();
        result_t hr = u->parse(m_connectUrl);
        if (hr.failed())
            return hr;

        // An address literal needs no lookup (net_base::connect would use it
        // as is), and a missing port is net_base::connect's own diagnosis.
        if (Url::isIPv4(u->hostname()) || u->isIPv6() || u->port().empty())
            return next(connect);

        ResolvedHost resolved;
        hr = resolve_host(u->hostname(), 0, connect_lookup_hints(0, 0),
            "ipv4first", resolved, Isolate::current());
        if (hr.failed())
            return hr;
        if (requestCancelled())
            return result_t::make(CALL_E_ABORT);

        // Hand the address down: the connect that follows must not resolve
        // again (the SNI / verification host stays with m_sslhost).
        exlib::string url = "tcp://";
        if (resolved.family == 6)
            url.append(1, '[').append(resolved.address).append(1, ']');
        else
            url.append(resolved.address);
        url.append(1, ':').append(u->port());
        m_connectUrl = url;

        return next(connect);
    }

    ON_STATE(asyncRequest, connect)
    {
        if (requestCancelled())
            return result_t::make(CALL_E_ABORT);

        m_connSlot = nullptr;

        // The connect completion can run on another thread before connect()
        // returns to this state (AsyncSockProc delivers via the async pool), so
        // do not touch this machine after starting the connect.  Publish the
        // socket from the connect hook instead, which runs before the async
        // operation starts and lets an abort during a pending connect cancel
        // the connect itself rather than wait for the handshake to finish and
        // discard the socket.
        std::shared_ptr<RequestCancelState> cancel = m_cancel;

        struct PublishConn {
            RequestCancelState* cancel;
            shared_ptr<Stream_base> conn;
        } publish;
        publish.cancel = cancel.get();

        result_t hr = connect_url_with_hook(m_connectUrl, timeout(), m_connSlot,
            next(connect_complete),
            [](Stream_base* socket, void* arg) {
                PublishConn* self = static_cast<PublishConn*>(arg);
                shared_ptr<Stream_base> conn(socket);
                self->conn = conn;
                self->cancel->publishConn(conn);
            },
            &publish);

        // Only locals are safe to access here: the completion may already have
        // advanced and destroyed this asyncRequest.  If an abort won the race
        // before the socket was published, cancel it now and stay parked until
        // the connect completion drives the machine through error().
        if (hr.is_pending() && cancel->isCancelled()) {
            obj_ptr<Stream_base> conn = publish.conn.load();
            if (conn)
                HttpRequest::abort_socket(conn.get());
            return result_t::pending();
        }

        return hr;
    }

    ON_STATE(asyncRequest, connect_complete)
    {
        obj_ptr<Stream_base> conn = m_connSlot;
        m_connSlot = nullptr;
        if (requestCancelled()) {
            if (conn)
                HttpRequest::abort_socket(conn.get());
            return result_t::make(CALL_E_ABORT);
        }
        set_conn(conn.get());
        return next(m_afterConnect);
    }

    ON_STATE(asyncRequest, socks_hello)
    {
        obj_ptr<Stream_base> conn = m_conn.load();
        obj_ptr<Buffer_base> buf = new Buffer("\5\1\0", 3);

        conn.As<Socket_base>()->set_timeout(timeout());
        return conn->writeBuffer(buf, next(socks_hello_response));
    }

    ON_STATE(asyncRequest, socks_hello_response)
    {
        obj_ptr<Stream_base> conn = m_conn.load();
        return conn->readBuffer(2, m_buffer, next(socks_connect));
    }

    ON_STATE(asyncRequest, socks_connect)
    {
        if (n.is_return_null())
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ECONNRESET").with_message("HttpClient: connection reset by socks 5 server.");

        exlib::string strBuffer;

        m_buffer->toString(strBuffer);
        if (strBuffer.length() != 2 || strBuffer[0] != 5 || strBuffer[1] != 0)
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ECONNRESET").with_message("HttpClient: socks 5 handshake failed.");

        obj_ptr<Url> u = new Url();
        u->parse(m_connUrl);

        sockaddr_in dst;
        sockaddr_in6 dst6;

        exlib::string hostname = u->hostname();
        if (!uv_ip4_addr(hostname.c_str(), 0, &dst)) {
            strBuffer.assign("\5\1\0\1", 4);
            strBuffer.append((char*)&dst.sin_addr, 4);
        } else if (!uv_ip6_addr(hostname.c_str(), 0, &dst6)) {
            strBuffer.assign("\5\1\0\4", 4);
            strBuffer.append((char*)&dst6.sin6_addr, 16);
        } else {
            strBuffer.assign("\5\1\0\3", 4);
            strBuffer.append(1, (char)hostname.length());
            strBuffer.append(hostname);
        }

        int16_t port = htons(atoi(u->port().c_str()));
        strBuffer.append((char*)&port, 2);

        obj_ptr<Stream_base> conn = m_conn.load();
        obj_ptr<Buffer_base> buf = new Buffer(strBuffer.c_str(), strBuffer.length());
        return conn->writeBuffer(buf, next(socks_connect_req_5_bytes));
    }

    ON_STATE(asyncRequest, socks_connect_req_5_bytes)
    {
        obj_ptr<Stream_base> conn = m_conn.load();
        return conn->readBuffer(5, m_buffer, next(socks_connect_res_5_bytes));
    }

    ON_STATE(asyncRequest, socks_connect_res_5_bytes)
    {
        if (n.is_return_null())
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ECONNRESET").with_message("HttpClient: connection reset by socks 5 server.");

        Buffer* buf = Buffer::Cast(m_buffer);
        const uint8_t* p = buf->data();
        if (buf->length() != 5 || p[0] != 5 || p[1] != 0)
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ECONNRESET").with_message("HttpClient: socks 5 connect failed.");

        uint8_t len = 0;

        if (p[3] == 1) {
            len = 4 - 1 + 2; // ipv4
        } else if (p[3] == 4) {
            len = 16 - 1 + 2; // ipv6
        } else {
            len = (uint8_t)p[4] + 2; // domain
        }

        obj_ptr<Stream_base> conn = m_conn.load();
        return conn->readBuffer(len, m_buffer, next(socks_connected));
    }

    ON_STATE(asyncRequest, socks_connected)
    {
        if (n.is_return_null())
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ECONNRESET").with_message("HttpClient: connection reset by socks 5 server.");

        // discard socks server response

        return next(m_ssl ? ssl_handshake : connected);
    }

    ON_STATE(asyncRequest, ssl_connect)
    {
        obj_ptr<Stream_base> conn = m_conn.load();
        obj_ptr<HttpRequest> reqConn = m_reqConn.load();
        conn.As<Socket_base>()->set_timeout(timeout());
        return m_hc->request(conn, reqConn, &m_retVal, next(ssl_handshake), true);
    }

    ON_STATE(asyncRequest, ssl_connected)
    {
        int32_t status;
        result_t hr;

        HttpResponse_base* resp = static_cast<HttpResponse_base*>(m_retVal.get());
        hr = resp->get_statusCode(status);
        if (hr.failed())
            return hr;

        if (status != 200) {
            exlib::string msg;

            resp->get_statusMessage(msg);
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_message("HttpClient: " + msg);
        }

        m_reqConn = nullptr;
        m_retVal.Release();

        return next(ssl_handshake);
    }

    ON_STATE(asyncRequest, ssl_handshake)
    {
        if (requestCancelled())
            return result_t::make(CALL_E_ABORT);
        // m_conn is the raw TCP socket from net_base::connect.
        // Sync it to req so abort() can close it during TLS handshake.
        obj_ptr<Stream_base> conn = m_conn.load();
        obj_ptr<HttpRequest> request = m_req.load();
        request->_set_socket(conn);

        obj_ptr<TLSSocket> ss = new TLSSocket();
        result_t init_hr = ss->init(m_hc->m_context);
        if (init_hr.failed())
            return init_hr;

        // Auto-negotiate ALPN: if user hasn't set ALPN on the context,
        // set ["h2", "http/1.1"] or ["http/1.1"] based on enableH2
        SecureContext* ctx = static_cast<SecureContext*>(m_hc->m_context.get());
        if (!m_hc->m_enableH2) {
            // enableH2:false promises HTTP/1.1 only; override any custom
            // SecureContext ALPN list so h2 can never be negotiated.
            static const unsigned char alpn[] = {
                8, 'h', 't', 't', 'p', '/', '1', '.', '1'
            };
            SSL_set_alpn_protos(ss->m_tls, alpn, sizeof(alpn));
        } else if (!ctx->hasAlpn()) {
            static const unsigned char alpn[] = {
                2, 'h', '2',
                8, 'h', 't', 't', 'p', '/', '1', '.', '1'
            };
            SSL_set_alpn_protos(ss->m_tls, alpn, sizeof(alpn));
        }

        m_conn = (Stream_base*)ss;
        request->_set_socket(ss);
        m_cancel->publishConn(shared_ptr<Stream_base>((Stream_base*)ss));

        if (!m_hc->m_enableH2)
            ss->set_session_extra("alpn:http/1.1");
        else if (ctx->hasAlpn())
            ss->set_session_extra("alpn:context");
        else
            ss->set_session_extra("alpn:h2,http/1.1");

        int32_t t = timeout();
        if (t > 0) {
            Socket_base* raw = Socket_base::getInstance(conn);
            if (raw)
                raw->set_timeout(t);
            ss->set_timeout(t);
        }

        return ss->connect(conn, m_serverName, next(connected));
    }

    ON_STATE(asyncRequest, connected)
    {
        if (requestCancelled())
            return result_t::make(CALL_E_ABORT);
        obj_ptr<Stream_base> conn = m_conn.load();
        obj_ptr<HttpRequest> request = m_req.load();
        request->_set_socket(conn);
        if (!m_ssl)
            conn.As<Socket_base>()->set_timeout(timeout());

        // Check ALPN negotiation result for HTTP/2 auto-upgrade
        if (m_ssl && !m_reuse && m_hc->m_enableH2) {
            TLSSocket* tls = static_cast<TLSSocket*>(TLSSocket_base::getInstance(conn));
            if (tls) {
                exlib::string alpn;
                if (tls->get_alpnProtocol(alpn).has_value()
                    && alpn == "h2") {
                    // H2 is multiplexed and shared across requests; request
                    // timeouts are enforced per stream, never on the socket.
                    tls->set_timeout(0);
                    return next(h2_init_session);
                }
            }
        }

        // If this fiber is the H2 leader but taking the HTTP/1.1 path
        // (either ALPN was not h2, or reusing an existing connection),
        // clean up the pending entry so future requests don't hang as waiters.
        if (m_is_h2_leader) {
            m_hc->h2_fail(m_h2PoolKey, result_t::invalid_call());
            m_is_h2_leader = false;
        }

        return m_hc->request(conn, request, &m_retVal, next(requested), true);
    }

    ON_STATE(asyncRequest, h2_init_session)
    {
        // Only the leader fiber reaches here (guarded by h2_acquire in prepare).
        obj_ptr<Stream_base> conn = m_conn.load();

        // Create new H2 session (internal policy: no read-loop isolate pin;
        // the event queue pumps through the JS isolate attached below).
        obj_ptr<Http2Session> session = new Http2Session(false, true);
        if (m_js_isolate)
            session->holder(m_js_isolate);
        session->m_scheme = "https";
        session->m_authority = m_sslhost;
        set_h2session(session.get());

        result_t hr = session->init(conn);
        if (hr.failed()) {
            m_hc->h2_fail(m_h2PoolKey, hr);
            m_is_h2_leader = false;
            return hr;
        }

        m_hc->save_h2session(m_h2PoolKey, session);
        m_hc->track_h2session(session);
        session->startLoops();

        // Wake all queued waiters with the new session
        m_hc->h2_complete(m_h2PoolKey, session, conn);
        m_is_h2_leader = false;

        return next(h2_wait_settings);
    }

    ON_STATE(asyncRequest, h2_wait_settings)
    {
        if (m_h2_waiting) {
            // Woken normally by the leader (h2_complete): take the handles it
            // published to our waiter and stop waiting.
            m_h2_waiting = false;
            obj_ptr<Http2Session> session;
            obj_ptr<Stream_base> conn;
            {
                std::lock_guard<exlib::spinlock> guard(m_h2_waiter->lock);
                session = m_h2_waiter->session.load();
                conn = m_h2_waiter->conn.load();
                m_h2_waiter->session = nullptr;
                m_h2_waiter->conn = nullptr;
            }
            set_h2session(session.get());
            set_conn(conn.get());
        }

        if (requestCancelled())
            return result_t::make(CALL_E_ABORT);

        obj_ptr<Http2Session> session = m_h2session.load();
        int32_t wait_ms = timeout();
        if (wait_ms <= 0)
            wait_ms = 10000;
        m_settings_deadline = std::chrono::steady_clock::now()
            + std::chrono::milliseconds(wait_ms);
        m_settings_counted = true;
        session->addSettingsWaiter();
        return next(h2_wait_settings_check);
    }

    ON_STATE(asyncRequest, h2_wait_settings_check)
    {
        obj_ptr<Http2Session> session = m_h2session.load();
        if (requestCancelled()) {
            int32_t remaining_waiters = finishSettingsWait();
            // If this was the last waiting request and the session has no
            // active streams, drop the not-yet-ready pooled session so an
            // aborted connect does not leave a stalled connection behind.
            if (session && remaining_waiters == 0 && !session->hasActiveStreams())
                cleanup_failed_h2_session();
            return result_t::make(CALL_E_ABORT);
        }

        if (!session) {
            finishSettingsWait();
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session closed during SETTINGS exchange");
        }

        if (session->isRemoteSettingsReady()) {
            finishSettingsWait();
            if (session->isClosed() || session->isDestroyed()) {
                cleanup_failed_h2_session();
                return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session closed during SETTINGS exchange");
            }
            m_hc->track_h2session(session);
            return next(h2_request);
        }

        if (session->isClosed() || session->isDestroyed()) {
            finishSettingsWait();
            cleanup_failed_h2_session();
            return result_t::make(CALL_E_CLOSED).with_type_name(errtype::kError).with_code("ERR_HTTP2_INVALID_SESSION").with_message("Http2Session: session closed during SETTINGS exchange");
        }

        auto now = std::chrono::steady_clock::now();
        if (now >= m_settings_deadline) {
            finishSettingsWait();
            cleanup_failed_h2_session();
            return result_t::make(CALL_E_TIMEOUT).with_type_name(errtype::kError).with_code("ERR_HTTP2_SETTINGS_TIMEOUT").with_message("Http2Session: timed out waiting for peer SETTINGS");
        }

        int32_t remaining_ms = (int32_t)std::chrono::duration_cast<std::chrono::milliseconds>(
            m_settings_deadline - now).count();
        if (remaining_ms < 1)
            remaining_ms = 1;
        return session->waitForRemoteSettings(remaining_ms, next(h2_wait_settings_check));
    }

    ON_STATE(asyncRequest, h2_request)
    {
        if (requestCancelled())
            return result_t::make(CALL_E_ABORT);

        // Build headers for H2 request from HttpRequest
        obj_ptr<HttpRequest> request = m_req.load();
        exlib::string method, path, host;
        request->get_method(method);
        request->get_address(path);
        firstHeaderValue(request, "Host", host);

        m_h2_hdrs.clear();
        m_h2_hdrs.push_back({ ":method", method });
        m_h2_hdrs.push_back({ ":path", path });
        m_h2_hdrs.push_back({ ":scheme", "https" });
        m_h2_hdrs.push_back({ ":authority", host.empty() ? m_sslhost : host });

        // Copy regular headers from request (skip Host, it's in :authority)
        obj_ptr<Headers_base> req_headers;
        request->get_headers(req_headers);
        Headers* hc = static_cast<Headers*>(req_headers.get());
        std::vector<Headers::pair> req_snapshot = hc->map_snapshot();
        for (auto& p : req_snapshot) {
            exlib::string name = p.first;
            // Skip pseudo-headers and Host (already in :authority)
            if (name.length() > 0 && name[0] != ':'
                && qstricmp(name.c_str(), "Host")) {
                // HTTP/2 requires lowercase header names
                for (size_t j = 0; j < name.length(); j++)
                    name[j] = tolower(name[j]);
                m_h2_hdrs.push_back({ name, p.second.string() });
            }
        }

        m_h2_endStream = (method == "GET" || method == "HEAD");
        if (!m_h2_endStream) {
            obj_ptr<Stream_base> bodyStream;
            request->get_body(bodyStream);
            if (!bodyStream)
                m_h2_endStream = true;
        }

        // Read body BEFORE submitting request to avoid out-of-order frames:
        // pull the whole body in chunked reads, then submit HEADERS + DATA
        // atomically under the session io lock. Chunked reads also let an
        // AbortSignal stop a large/slow upload between chunks.
        if (!m_h2_endStream) {
            obj_ptr<Stream_base> bodyStream;
            request->get_body(bodyStream);
            if (bodyStream) {
                obj_ptr<SeekableStream_base> seekable = SeekableStream_base::getInstance(bodyStream);
                if (seekable)
                    seekable->rewind();
                set_h2_bodyStream(bodyStream.get());
                m_h2_bodyData.clear();
                m_h2_bodyChunk.Release();
                return next(h2_body_read);
            }
        }

        return next(h2_submit_no_body);
    }

    ON_STATE(asyncRequest, h2_body_read)
    {
        if (requestCancelled()) {
            clear_h2_bodyStream();
            m_h2_bodyData.clear();
            m_h2_bodyChunk.Release();
            return result_t::make(CALL_E_ABORT);
        }

        obj_ptr<Stream_base> bodyStream = m_h2_bodyStream.load();
        return bodyStream->readBuffer(-1, m_h2_bodyChunk, next(h2_body_chunk));
    }

    ON_STATE(asyncRequest, h2_body_chunk)
    {
        if (requestCancelled()) {
            clear_h2_bodyStream();
            m_h2_bodyData.clear();
            m_h2_bodyChunk.Release();
            return result_t::make(CALL_E_ABORT);
        }

        if (n.failed()) {
            clear_h2_bodyStream();
            m_h2_bodyData.clear();
            m_h2_bodyChunk.Release();
            return n;
        }

        if (n.is_return_null()) {
            clear_h2_bodyStream();
            m_h2_bodyChunk.Release();
            return next(h2_submit_with_body);
        }

        if (m_h2_bodyChunk) {
            Buffer* b = Buffer::Cast(m_h2_bodyChunk);
            m_h2_bodyData.append((const char*)b->data(), b->length());
            m_h2_bodyChunk.Release();
        }
        return next(h2_body_read);
    }

    ON_STATE(asyncRequest, h2_submit_no_body)
    {
        if (requestCancelled())
            return result_t::make(CALL_E_ABORT);

        obj_ptr<Http2Session> session = m_h2session.load();
        obj_ptr<Http2Stream> stream;
        result_t hr = session->request(m_h2_hdrs, m_h2_endStream, stream);
        if (hr.failed())
            return hr;
        set_h2stream(stream.get());
        if (timeout() > 0)
            stream->set_request_timeout(timeout());
        if (requestCancelled()) {
            stream->abortStream(NGHTTP2_CANCEL);
            return result_t::make(CALL_E_ABORT);
        }

        return next(h2_request_sent);
    }

    ON_STATE(asyncRequest, h2_submit_with_body)
    {
        if (requestCancelled())
            return result_t::make(CALL_E_ABORT);

        // Body data is now in m_h2_bodyData. Submit HEADERS + body atomically
        // through the session API so HPACK/frame order is preserved.
        exlib::string body_data = std::move(m_h2_bodyData);
        m_h2_bodyData.clear();
        m_h2_bodyChunk.Release();
        clear_h2_bodyStream();

        obj_ptr<Http2Session> session = m_h2session.load();
        obj_ptr<Http2Stream> stream;
        result_t hr = session->requestWithBody(m_h2_hdrs, std::move(body_data), stream);
        if (hr.failed())
            return hr;
        set_h2stream(stream.get());
        if (timeout() > 0)
            stream->set_request_timeout(timeout());
        if (requestCancelled()) {
            stream->abortStream(NGHTTP2_CANCEL);
            return result_t::make(CALL_E_ABORT);
        }

        return next(h2_request_sent);
    }

    ON_STATE(asyncRequest, h2_request_sent)
    {
        m_h2buf = obj_ptr<Buffer_base>();

        return next(h2_wait_headers);
    }

    ON_STATE(asyncRequest, h2_wait_headers)
    {
        if (requestCancelled())
            return result_t::make(CALL_E_ABORT);
        // Wait for response headers
        obj_ptr<Http2Stream> stream = m_h2stream.load();
        return stream->waitHeaders(next(h2_response));
    }

    ON_STATE(asyncRequest, h2_response)
    {
        obj_ptr<Http2Stream> stream = m_h2stream.load();
        // Build HttpResponse from H2 stream headers and body
        obj_ptr<HttpResponse> resp = new HttpResponse();

        // Get a locked snapshot of response headers from the H2 stream
        obj_ptr<NObject> h2_headers = stream->getHeadersSnapshot();
        int32_t resp_status = 0;
        if (h2_headers) {
            // Extract :status
            Variant status_var;
            if (h2_headers->get(":status", status_var).has_value()) {
                exlib::string status_str = status_var.string();
                resp_status = atoi(status_str.c_str());
                resp->set_statusCode(resp_status);
            }

            // Copy regular headers to HttpResponse, preserving multi-value
            // headers (e.g. set-cookie or repeated x-* fields).
            obj_ptr<HttpMessage_base> hdrRet;
            for (auto& kv : h2_headers->m_keys) {
                const exlib::string& key = kv.first;
                if (key.length() > 0 && key[0] != ':') {
                    int32_t idx = kv.second;
                    Variant& val = h2_headers->m_values[idx].m_val;
                    obj_ptr<NArray> list = val.object() ? NArray::getInstance(val.object()) : nullptr;
                    if (list) {
                        int32_t n = list->length();
                        for (int32_t i = 0; i < n; i++) {
                            Variant item;
                            list->_indexed_getter(i, item);
                            resp->appendHeader(key, item.string(), hdrRet);
                        }
                    } else {
                        resp->appendHeader(key, val.string(), hdrRet);
                    }
                }
            }
        }

        // Set body stream to H2 stream for subsequent reads
        resp->set_keepAlive(true);
        m_retVal = resp;

        if (should_probe_h2_body(resp_status)) {
            if (stream->hasReadableOrClosed()) {
                resp->m_message->set_body_stream(stream);
                return next(h2_probe_body);
            }
            // Headers arrived before the first body chunk: return them now
            // (streaming contract) but keep the ability to retry the safe
            // request if the reused session dies before any body byte. A
            // compressed body is decoded inside this state machine instead
            // (its failure hits error() at decode and retries there).
            bool will_decode = false;
            if (m_hc->m_enableEncoding) {
                exlib::string encoding;
                result_t hr = firstHeaderValue(resp, "Content-Encoding", encoding);
                if (hr.ok() && !hr.is_return_null())
                    will_decode = is_gzip_encoding(encoding) || is_deflate_encoding(encoding);
            }
            if (will_decode)
                resp->m_message->set_body_stream(stream);
            else
                resp->m_message->set_body_stream(new H2RetryBodyStream(
                    m_hc.get(), m_o.get(), stream, stream, m_h2session.load(), m_h2PoolKey));
            return next(requested);
        }

        resp->m_message->set_body_stream(stream);
        return next(requested);
    }

    ON_STATE(asyncRequest, h2_probe_body)
    {
        obj_ptr<Http2Stream> stream = m_h2stream.load();
        return stream->readBuffer(-1, m_h2buf, next(h2_probe_done));
    }

    ON_STATE(asyncRequest, h2_probe_done)
    {
        obj_ptr<Http2Stream> stream = m_h2stream.load();
        obj_ptr<Http2Session> session = m_h2session.load();
        if (n.failed() || n.is_return_null()) {
            bool stream_lost_after_headers = h2_stream_lost(stream, session);

            if (stream_lost_after_headers && m_h2_retry_count == 0
                && (n.is_return_null() || can_retry_transport_error(n))) {
                m_h2_retry_count++;
                bool session_dead = session
                    && (session->isClosed() || session->isDestroyed());
                m_h2buf = obj_ptr<Buffer_base>();
                clear_h2stream();
                if (session_dead)
                    cleanup_failed_h2_session();
                clear_h2session();
                clear_conn();
                m_retVal.Release();
                next(prepare);
                return result_t();
            }

            if (n.failed())
                return n;
            // Empty prefetched body: the probe read already consumed the inner
            // stream's EOF. Expose a wrapper stream so JS listeners still get
            // the normal end/finish/close lifecycle when the body is accessed.
            HttpResponse* resp = static_cast<HttpResponse*>(static_cast<HttpResponse_base*>(m_retVal.get()));
            resp->m_message->set_body_stream(new H2PrefetchedBodyStream(nullptr, stream));
            return next(requested);
        }

        if (m_h2buf) {
            HttpResponse* resp = static_cast<HttpResponse*>(static_cast<HttpResponse_base*>(m_retVal.get()));
            resp->m_message->set_body_stream(new H2PrefetchedBodyStream(m_h2buf, stream));
            m_h2buf = obj_ptr<Buffer_base>();
        }

        return next(requested);
    }

    ON_STATE(asyncRequest, requested)
    {
        HttpResponse_base* resp = static_cast<HttpResponse_base*>(m_retVal.get());

        bool enableCookie;
        m_hc->get_enableCookie(enableCookie);
        if (enableCookie) {
            std::vector<obj_ptr<HttpCookie_base>> cookies;
            resp->get_cookies(cookies);
            m_hc->update_cookies(m_url, cookies);
        }

        bool upgrade;
        m_retVal->get_upgrade(upgrade);
        if (upgrade)
            return next(end);

        // Inner asyncRequest always returns a BodyStream (streaming path).
        // Wire up EOF-triggered connection pool return on the BodyStream.
        // For H2, session pooling is managed separately - skip BodyStream cleanup.
        bool keepAlive;
        m_retVal->get_keepAlive(keepAlive);
        if (keepAlive && !m_h2session.load()) {
            obj_ptr<Stream_base> bodyStream;
            if (m_retVal->get_body(bodyStream).has_value()) {
                BodyStream* bs = static_cast<BodyStream*>(bodyStream.get());
                auto hc = m_hc;
                // Proxy connections are pooled under proxy URL; direct under connUrl.
                exlib::string connUrl = (!m_http_proxy.empty() && m_http_proxy[0] != 's' && m_sslhost.empty())
                    ? m_http_proxy
                    : m_connUrl;
                obj_ptr<Stream_base> conn = m_conn.load();
                bs->setCleanup([hc, connUrl, conn](bool eof) {
                    if (eof)
                        hc->save_conn(connUrl, conn);
                });
            } else {
                // Empty body (e.g. Content-Length: 0): return connection immediately.
                exlib::string connUrl = (!m_http_proxy.empty() && m_http_proxy[0] != 's' && m_sslhost.empty())
                    ? m_http_proxy
                    : m_connUrl;
                obj_ptr<Stream_base> conn = m_conn.load();
                m_hc->save_conn(connUrl, conn);
            }
        }
        return next(decode);
    }

    ON_STATE(asyncRequest, decode)
    {
        if (!m_hc->m_enableEncoding)
            return next(end);

        HttpResponse_base* resp = static_cast<HttpResponse_base*>(m_retVal.get());
        exlib::string encoding;
        if (firstHeaderValue(resp, "Content-Encoding", encoding).is_return_null())
            return next(end);

        obj_ptr<Stream_base> bodyStream;
        if (resp->get_body(bodyStream).failed() || !bodyStream)
            return next(end);

        obj_ptr<MemoryStream> decodeStream = new MemoryStream();
        m_decodeStream = decodeStream;

        if (is_gzip_encoding(encoding))
            return zlib_base::gunzipTo(bodyStream, decodeStream, -1, next(decode_done));
        if (is_deflate_encoding(encoding))
            return zlib_base::inflateTo(bodyStream, decodeStream, -1, next(decode_done));

        m_decodeStream = nullptr;
        return next(end);
    }

    ON_STATE(asyncRequest, decode_done)
    {
        obj_ptr<MemoryStream> decodeStream = m_decodeStream.load();
        decodeStream->rewind();

        HttpResponse* resp = static_cast<HttpResponse*>(static_cast<HttpResponse_base*>(m_retVal.get()));
        resp->m_message->set_body_stream(decodeStream);
        resp->removeHeader("Content-Encoding");
        resp->removeHeader("Content-Length");

        m_decodeStream = nullptr;
        return next(end);
    }

    ON_STATE(asyncRequest, end)
    {
        result_t hr;
        int32_t status;
        exlib::string location;
        obj_ptr<UrlObject_base> u1;

        HttpResponse_base* resp = static_cast<HttpResponse_base*>(m_retVal.get());
        hr = resp->get_statusCode(status);
        if (hr.failed())
            return hr;

        bool isRedirect = (status == 301 || status == 302 || status == 303
            || status == 307 || status == 308);
        if (!isRedirect)
            return complete();

        // Fetch API redirect mode takes precedence over HttpClient autoRedirect
        if (m_o->redirect == "error")
            return result_t::make(CALL_E_INVALID_DATA).with_code("ERR_INVALID_ARG_VALUE").with_type_name(errtype::kTypeError).with_message("fetch: redirect not allowed");
        if (m_o->redirect == "manual")
            return complete(); // return redirect response as-is
        if (!m_hc->m_autoRedirect)
            return complete();

        hr = firstHeaderValue(m_retVal, "location", location);
        if (hr.failed())
            return hr;

        m_o->u->resolve(location, u1);
        m_o->u = u1.As<Url>();
        m_url.resize(0);
        m_o->u->toString(m_url);

        if (m_urls.find(m_url) != m_urls.end())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_message("HttpClient: redirect cycle");

        // 303: per spec force GET and clear request body
        if (status == 303) {
            m_o->method = "GET";
            m_o->body.Release();
        }

        m_o->redirected = true;

        // The redirect response body will never be consumed by the caller.
        // Cancel the previous HTTP/2 stream so it does not stay open and
        // block the server's send side for large bodies.
        obj_ptr<Http2Stream> stream = m_h2stream.load();
        if (stream) {
            if (!stream->isClosed() && !stream->isDestroyed())
                stream->abortStream(NGHTTP2_CANCEL);
            clear_h2stream();
        }
        m_h2buf = obj_ptr<Buffer_base>();
        m_retVal.Release();

        return next(prepare);
    }

    virtual result_t error(result_t v)
    {
        if (can_retry_transport_error(v) && m_reuse && (at(ssl_connect) || at(connected))) {
            m_reuse = false;
            next(prepare);
            return result_t();
        }

        if (can_retry_transport_error(v) && can_retry_http1_request()) {
            m_http1_retry_count++;
            m_reuse = false;
            m_buffer = obj_ptr<Buffer_base>();
            m_h2_bodyData.clear();
            m_h2_bodyChunk.Release();
            clear_h2_bodyStream();
            m_decodeStream = nullptr;
            m_reqConn = nullptr;
            m_retVal.Release();
            clear_conn();
            m_connSlot = nullptr;
            next(prepare);
            return result_t();
        }

        // H2 waiter woken by the leader before its handshake finished:
        //   - CALL_E_INVALID_CALL: ALPN negotiated http/1.1, so there is no H2
        //     session to use. Fall back to an independent HTTPS connection.
        //   - other transport errors: the leader's connect/TLS/session failed;
        //     the waiter has not attempted its own connection yet, so give it
        //     one independent retry from prepare.
        // NOTE: at(h2_wait_settings) cannot be used here — AsyncState switches
        // m_state only when the parked handler is re-entered, so while queued
        // the machine still reports prepare(). The flag is set before parking.
        if (m_h2_waiting) {
            m_h2_waiting = false;
            if (can_retry_transport_error(v)) {
                clear_h2session();
                clear_conn();
                next(prepare);
                return result_t();
            }
            // Non-retryable (AbortError/timeout): continue through the normal
            // error conversion below so abort signals map to AbortError.
        }

        if (can_retry_transport_error(v) && can_retry_h2_request()) {
            m_h2_retry_count++;
            obj_ptr<Http2Session> session = m_h2session.load();
            bool session_dead = session
                && (session->isClosed() || session->isDestroyed());
            clear_h2stream();
            m_h2buf = obj_ptr<Buffer_base>();
            m_decodeStream = nullptr;
            if (session_dead)
                cleanup_failed_h2_session();
            clear_h2session();
            clear_conn();
            m_retVal.Release();
            next(prepare);
            return result_t();
        }

        // If this fiber is the H2 leader and hits an error during
        // TCP connect / TLS / session init, propagate to all waiters.
        if (m_is_h2_leader) {
            m_hc->h2_fail(m_h2PoolKey, v);
            m_is_h2_leader = false;
        }

        // Normalize a bare transport timeout (TLS handshake, TCP read) into
        // the same TimeoutError vocabulary used by request timers and
        // AbortSignal.timeout(), instead of the generic script-timeout text
        // bound to CALL_E_TIMEOUT.
        if (v.is(CALL_E_TIMEOUT) && !v.has_payload()) {
            v = result_t::make(CALL_E_TIMEOUT)
                    .with_type_name(errtype::kTimeoutError)
                    .with_code("TIMEOUT_ERR")
                    .with_message("The operation timed out.");
        }

        // If abort was requested, convert the connection error to
        // AbortError; the request context is built into it where it is created
        // (setAbortError).
        if (m_o->signal) {
            bool aborted;
            m_o->signal->get_aborted(aborted);
            if (aborted)
                v = setAbortError(m_o->signal.get(), m_o->method.c_str(), sanitize_url_for_error(m_o->u));
        }

        // A transport failure crosses this junction as its code: this layer
        // rebuilds it once with its own vocabulary -- the resolve step names
        // "getaddrinfo", the connect step "connect", and the request context
        // rides as method/url (the socket's hostname/args duplicate the url).
        if (v.is_system_error()) {
            result_t::builder b = result_t::from_system(std::move(v));

            if (at(resolve))
                b = std::move(b).with_syscall("getaddrinfo")
                        .with_hostname(m_o->u->hostname());
            else if (at(connect))
                b = std::move(b).with_syscall("connect");

            if (!m_o->method.empty())
                b = std::move(b).arg("method", m_o->method);

            exlib::string url_str = sanitize_url_for_error(m_o->u);
            if (!url_str.empty())
                b = std::move(b).arg("url", url_str);

            v = result_t(std::move(b));
        }

        // Emit 'error' event on the request when in async (callback/deferred) mode.
        // A request the caller destroyed reports nothing: destroy() either carried
        // the error already or dropped the request on purpose (Node's 'close' path)
        obj_ptr<HttpRequest> request = m_req.load();
        if (m_o->is_async && request && !request->_is_destroyed()) {
            bool timed_out = v.is(CALL_E_TIMEOUT);
            auto before = [timed_out](object_base* target) {
                if (timed_out)
                    static_cast<HttpRequest*>(target)->_fire_timeout();
            };
            if (m_o->req_scope && !m_o->req_scope->closed())
                m_o->req_scope->post_error(v, before);
            else
                request->post_error(v, before);
        }

        return v;
    }

    bool can_retry_transport_error(result_t v)
    {
        if (v.is(CALL_E_TIMEOUT) || v.is(CALL_E_ABORT))
            return false;

        if (m_o->signal) {
            bool aborted;
            if (m_o->signal->get_aborted(aborted).ok() && aborted)
                return false;
        }

        return true;
    }

    bool can_retry_http1_request()
    {
        if (m_h2session.load() || m_http1_retry_count > 0 || m_completed)
            return false;

        if (!(at(connected) || at(requested) || at(decode)))
            return false;

        obj_ptr<HttpRequest> request = m_req.load();
        exlib::string method;
        if (!request || request->get_method(method).failed())
            return false;

        return !qstricmp(method.c_str(), "GET") || !qstricmp(method.c_str(), "HEAD");
    }

    bool can_retry_h2_request()
    {
        if (!m_h2session.load())
            return false;

        if (m_h2_retry_count > 0)
            return false;

        if (!(at(h2_wait_settings) || at(h2_submit_no_body) || at(h2_submit_with_body)
                || at(h2_request_sent) || at(h2_wait_headers) || at(decode)))
            return false;

        obj_ptr<HttpRequest> request = m_req.load();
        exlib::string method;
        if (!request || request->get_method(method).failed())
            return false;

        return !qstricmp(method.c_str(), "GET") || !qstricmp(method.c_str(), "HEAD");
    }

    bool should_probe_h2_body(int32_t status)
    {
        if (!m_h2session.load() || !m_h2stream.load() || !m_h2_reused_session || m_h2_retry_count > 0)
            return false;

        if (status == 204 || status == 304)
            return false;

        obj_ptr<HttpRequest> request = m_req.load();
        exlib::string method;
        if (!request || request->get_method(method).failed())
            return false;

        return !qstricmp(method.c_str(), "GET");
    }

    result_t complete()
    {
        if (!m_cancel->deactivate())
            return result_t::make(CALL_E_ABORT);

        // Clear request-phase abort callbacks but keep the timer alive,
        // so AbortSignal.timeout() can still fire during body consumption.
        if (m_o && m_o->signal)
            m_o->abort_signal()->clearCallbacks();
        m_completed = true;

        obj_ptr<HttpRequest> request = m_req.load();
        if (m_o->is_async) {
            request->_set_response(static_cast<HttpResponse_base*>(m_retVal.get()));
            if (m_o->req_scope && !m_o->req_scope->closed())
                m_o->req_scope->post("response", Variant(m_retVal));
            else
                request->post("response", Variant(m_retVal));
            m_retVal = request;
        } else if (m_respRetVal) {
            *m_respRetVal = static_cast<HttpResponse_base*>(m_retVal.get());
        }
        return next();
    }

private:
    obj_ptr<HttpRequest::Options> m_o;
    exlib::string m_url;
    exlib::string m_sslhost;
    exlib::string m_serverName;
    bool m_ssl;
    exlib::string m_http_proxy;
    obj_ptr<HttpMessage_base> m_tempRetVal;
    obj_ptr<HttpMessage_base>& m_retVal;
    obj_ptr<HttpResponse_base>* m_respRetVal = nullptr;
    std::unordered_map<exlib::string, bool> m_urls;
    shared_ptr<Stream_base> m_conn;
    obj_ptr<Stream_base> m_connSlot;
    shared_ptr<HttpRequest> m_req;
    shared_ptr<HttpRequest> m_reqConn;
    exlib::string m_connUrl;
    exlib::string m_h2PoolKey;
    obj_ptr<HttpClient> m_hc;
    // readBuffer's slot for the SOCKS handshake reads
    obj_ptr<Buffer_base> m_buffer;
    bool m_reuse;
    bool m_completed = false;

    int32_t timeout() const
    {
        // request.setTimeout() outranks the client's `timeout` option: it was asked
        // for on this request, and Node reads it from the socket the request owns
        obj_ptr<HttpRequest> request = m_req.load();
        if (request) {
            int32_t t = request->_node_timeout();
            if (t >= 0)
                return t;
        }

        return m_o->has_timeout ? m_o->timeout : m_hc->m_timeout;
    }

    bool isSignalAborted()
    {
        if (!m_o->signal)
            return false;
        bool aborted = false;
        return m_o->signal->get_aborted(aborted).ok() && aborted;
    }

    bool requestCancelled()
    {
        return m_cancel->isCancelled() || isSignalAborted();
    }

    void set_conn(Stream_base* conn)
    {
        shared_ptr<Stream_base> snap(conn);
        m_cancel->publishConn(snap);
        m_conn = snap;
    }

    void clear_conn()
    {
        m_cancel->clearConn();
        m_conn = nullptr;
    }

    void set_h2session(Http2Session* session)
    {
        shared_ptr<Http2Session> snap(session);
        m_cancel->publishSession(snap);
        m_h2session = snap;
    }

    void clear_h2session()
    {
        m_cancel->clearSession();
        m_h2session = nullptr;
    }

    void set_h2stream(Http2Stream* stream)
    {
        shared_ptr<Http2Stream> snap(stream);
        m_cancel->publishStream(snap);
        m_h2stream = snap;
    }

    void clear_h2stream()
    {
        m_cancel->clearStream();
        m_h2stream = nullptr;
    }

    void set_h2_bodyStream(Stream_base* bodyStream)
    {
        shared_ptr<Stream_base> snap(bodyStream);
        m_cancel->publishBodyStream(snap);
        m_h2_bodyStream = snap;
    }

    void clear_h2_bodyStream()
    {
        m_cancel->clearBodyStream();
        m_h2_bodyStream = nullptr;
    }

    void cleanup_failed_h2_session()
    {
        obj_ptr<Http2Session> session = m_h2session.load();
        if (!session)
            return;
        if (!m_h2PoolKey.empty())
            m_hc->remove_h2session(m_h2PoolKey, session);
        m_hc->untrack_h2session(session);
        session->destroy();
    }

    // Content-Encoding decompression state
    shared_ptr<MemoryStream> m_decodeStream;

    // HTTP/2 auto-upgrade state
    shared_ptr<Http2Session> m_h2session;
    shared_ptr<Http2Stream> m_h2stream;
    obj_ptr<Buffer_base> m_h2buf;
    exlib::string m_h2_bodyData;
    obj_ptr<Buffer_base> m_h2_bodyChunk;
    shared_ptr<Stream_base> m_h2_bodyStream;
    std::vector<std::pair<exlib::string, exlib::string>> m_h2_hdrs;
    bool m_h2_endStream = true;
    bool m_h2_reused_session = false;
    bool m_is_h2_leader = false;
    bool m_h2_waiting = false;
    bool m_settings_counted = false;
    std::chrono::steady_clock::time_point m_settings_deadline;
    std::shared_ptr<HttpClient::H2PendingWaiter> m_h2_waiter = std::make_shared<HttpClient::H2PendingWaiter>();
    std::shared_ptr<RequestCancelState> m_cancel = std::make_shared<RequestCancelState>();
    int32_t m_http1_retry_count = 0;
    int32_t m_h2_retry_count = 0;

    // Connection setup: the target net_base::connect is called with and the
    // state entered when it completes (resolve -> connect are own states so
    // the failing operation is visible to error()).
    exlib::string m_connectUrl;
    result_t (*m_afterConnect)(AsyncState*, result_t) = nullptr;

    // Owning JS isolate captured when the request starts on the JS thread.
    // Internal H2 sessions are created/resumed on pool fibers; attaching this
    // isolate lets their event queue pump stream lifecycle events on the
    // owning JS thread without any off-thread V8 access.
    Isolate* m_js_isolate = nullptr;
};

// AsyncEvent is the internal binding execution context. It is still used
// for sync-style JS APIs and callback-style APIs, and does not mean the
// external requestSync/getSync/... signatures are async-mode.
result_t HttpClient::requestSync(HttpRequest::Options* o, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    // Reject immediately if signal is already aborted
    if (o->signal) {
        bool aborted;
        o->signal->get_aborted(aborted);
        if (aborted)
            return setAbortError(o->signal.get());
    }

    if (o->u->protocol() == "file:")
        return build_file_fetch_response(o, retVal);

    return (new asyncRequest(o, retVal, std::move(ac)))->post(result_t());
}

// Lightweight event that silently absorbs async completion,
// used by callback-mode HTTP methods to fire-and-forget.
class FireAndForgetEvent : public AsyncEvent {
public:
    FireAndForgetEvent(Isolate* isolate)
        : AsyncEvent(isolate)
    {
        setAsync();
        isolate->Ref();
    }

    virtual result_t post(result_t v) override
    {
        m_isolate->Unref();
        delete this;
        return result_t();
    }
};

result_t HttpClient::request(HttpRequest::Options* o, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    return (new asyncRequest(o, std::move(ac)))->post(result_t());
}

result_t HttpClient::request(exlib::string method, exlib::string url, SeekableStream_base* body,
    Headers_base* headers, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<HttpRequest::Options> o = new HttpRequest::Options();
    o->agent = this;
    o->method = method;
    o->keepAlive = m_keepAlive;
    o->headers = headers;
    o->body = body;

    obj_ptr<Url> u = new Url();
    result_t hr = u->parse(url);
    if (hr.failed())
        return hr;
    o->u = u;

    return requestSync(o.get(), retVal, std::move(ac));
}

result_t HttpClient::get_request_opts(exlib::string method, exlib::string url, HttpRequestOptions* opts, AsyncHandle& ac,
    v8::Local<v8::Function> callback, bool skip_body, bool urlEncodedDefault)
{
    obj_ptr<HttpRequest::Options> o = new HttpRequest::Options();
    o->agent = this;

    result_t hr = o->from_opts(method, url, opts, urlEncodedDefault, false, skip_body);
    if (hr.failed())
        return hr;

    return prepare_request(o.get(), opts, ac, callback);
}

result_t HttpClient::prepare_request(HttpRequest::Options* o, HttpRequestOptions* opts, AsyncHandle& ac,
    v8::Local<v8::Function> callback)
{
    ac.ctxv().resize(1);

    // Object-only overload: build URL entirely from opts fields
    if (!o->u) {
        if (!opts)
            return result_t(CALL_E_INVALIDARG);
        o->u = new Url();
        url_format_from_options(o->u, opts);
    }

    o->req = new HttpRequest();

    // Node's ClientRequest carries its target from the moment it is created:
    // `request.path` is read before `end()`, while the address here was only
    // assigned when the send started. The absolute form a proxy needs is still
    // written at send time, where the proxy decision is known
    exlib::string path;
    o->u->get_path(path);
    if (!path.empty())
        o->req->set_address(path);

    if (!callback.IsEmpty()) {
        o->is_async = true;
        o->req->wrap();
        v8::Local<v8::Object> _r;
        result_t hr = o->req->once(o->req->holder()->NewString("response"), callback, _r);
        if (hr.failed())
            return hr;
        obj_ptr<EventScope> scope = EventScope::start(o->req.get());
        if (scope)
            o->req_scope = scope;
    }

    obj_ptr<HttpRequest::Options> holder = o;
    ac.ctxv()[0] = holder;

    return result_t::nosync();
}

result_t HttpClient::requestSync(exlib::string method, exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac, bool headerOnly)
{
    if (ac.isSync())
        return get_request_opts(method, url, opts, ac);

    result_t ctx_hr = ac.ctx(0);
    if (ctx_hr.failed())
        return ctx_hr;

    obj_ptr<HttpRequest::Options> o = (HttpRequest::Options*)ac.ctxv()[0].object();
    return requestSync(o.get(), retVal, std::move(ac));
}

result_t HttpClient::requestSync(exlib::string method, exlib::string url,
    HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return get_request_opts(method, url, opts, ac);

    result_t ctx_hr = ac.ctx(0);
    if (ctx_hr.failed())
        return ctx_hr;

    obj_ptr<HttpRequest::Options> o = (HttpRequest::Options*)ac.ctxv()[0].object();
    return requestSync(o.get(), retVal, std::move(ac));
}

result_t HttpClient::requestSync(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac)
{
    return requestSync("GET", url, opts, retVal, std::move(ac));
}

result_t HttpClient::requestSync(HttpRequestOptions* opts,
    obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac)
{
    return requestSync("GET", "", opts, retVal, std::move(ac));
}

result_t HttpClient::getSync(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac)
{
    return requestSync("GET", url, opts, retVal, std::move(ac));
}

result_t HttpClient::fire_request(exlib::string method, exlib::string url,
    HttpRequestOptions* opts, obj_ptr<HttpMessage_base>& retVal, AsyncHandle& ac,
    bool auto_send)
{
    result_t hr = get_request_opts(method, url, opts, ac,
        v8::Local<v8::Function>(), true);
    if (!hr.is_nosync())
        return hr;

    obj_ptr<HttpRequest::Options> o = (HttpRequest::Options*)ac.ctxv()[0].object();
    o->is_async = true;
    o->auto_send = auto_send;
    o->req->wrap();
    if (!o->req_scope) {
        obj_ptr<EventScope> scope = EventScope::start(o->req.get());
        if (scope)
            o->req_scope = scope;
    }
    retVal = o->req;

    (new asyncRequest(o.get(), new FireAndForgetEvent(ac.isolate())))->post(result_t());
    return result_t();
}

result_t HttpClient::request(exlib::string method, exlib::string url,
    HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        obj_ptr<HttpMessage_base> msg;
        result_t hr = fire_request(method, url, opts, msg, ac);
        if (hr.failed())
            return hr;

        retVal = (HttpRequest_base*)msg.get();
        return result_t();
    }
    return result_t();
}

result_t HttpClient::request(HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    return request("GET", "", opts, retVal, std::move(ac));
}

result_t HttpClient::request(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    return request("GET", url, opts, retVal, std::move(ac));
}

result_t HttpClient::fire_callback_request(exlib::string method, exlib::string url,
    HttpRequestOptions* opts, v8::Local<v8::Function> callback,
    obj_ptr<HttpMessage_base>& retVal, AsyncHandle& ac, bool auto_send)
{
    result_t hr = get_request_opts(method, url, opts, ac, callback, true);
    if (!hr.is_nosync())
        return hr;

    obj_ptr<HttpRequest::Options> o = (HttpRequest::Options*)ac.ctxv()[0].object();
    o->auto_send = auto_send;
    retVal = o->req;

    (new asyncRequest(o.get(), new FireAndForgetEvent(ac.isolate())))->post(result_t());
    return result_t();
}

result_t HttpClient::request(exlib::string method, exlib::string url,
    HttpRequestOptions* opts, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        obj_ptr<HttpMessage_base> msg;
        result_t hr = fire_callback_request(method, url, opts, callback, msg, ac);
        if (hr.failed())
            return hr;

        retVal = (HttpRequest_base*)msg.get();
        return result_t();
    }
    return result_t();
}

result_t HttpClient::request(exlib::string url, HttpRequestOptions* opts,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    return request("GET", url, opts, callback, retVal, std::move(ac));
}

result_t HttpClient::request(exlib::string url, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        obj_ptr<HttpMessage_base> msg;
        obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
        result_t hr = fire_callback_request("GET", url, opts.get(), callback, msg, ac);
        if (hr.failed())
            return hr;

        retVal = (HttpRequest_base*)msg.get();
        return result_t();
    }
    return result_t();
}

result_t HttpClient::request(exlib::string method, exlib::string url,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
    return request(method, url, opts.get(), callback, retVal, std::move(ac));
}

result_t HttpClient::request(HttpRequestOptions* opts, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    return request("GET", "", opts, callback, retVal, std::move(ac));
}

result_t HttpClient::get(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    // D-005: http.get sends automatically (consistent with Node.js http.get),
    // no manual end() needed
    if (ac.isSync()) {
        obj_ptr<HttpMessage_base> msg;
        result_t hr = fire_request("GET", url, opts, msg, ac, true);
        if (hr.failed())
            return hr;

        retVal = (HttpRequest_base*)msg.get();
        return result_t();
    }
    return result_t();
}

result_t HttpClient::get(exlib::string url, HttpRequestOptions* opts,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    // D-005: http.get sends automatically (consistent with Node.js http.get),
    // no manual end() needed
    if (ac.isSync()) {
        obj_ptr<HttpMessage_base> msg;
        result_t hr = fire_callback_request("GET", url, opts, callback, msg, ac, true);
        if (hr.failed())
            return hr;

        retVal = (HttpRequest_base*)msg.get();
        return result_t();
    }
    return result_t();
}

result_t HttpClient::get(exlib::string url, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    // D-005: http.get sends automatically (consistent with Node.js http.get),
    // no manual end() needed
    if (ac.isSync()) {
        obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
        obj_ptr<HttpMessage_base> msg;
        result_t hr = fire_callback_request("GET", url, opts.get(), callback, msg, ac, true);
        if (hr.failed())
            return hr;

        retVal = (HttpRequest_base*)msg.get();
        return result_t();
    }
    return result_t();
}

result_t HttpClient::postSync(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac)
{
    return requestSync("POST", url, opts, retVal, std::move(ac));
}

result_t HttpClient::post(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    return request("POST", url, opts, retVal, std::move(ac));
}

result_t HttpClient::post(exlib::string url, HttpRequestOptions* opts,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    return request("POST", url, opts, callback, retVal, std::move(ac));
}

result_t HttpClient::post(exlib::string url, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    obj_ptr<HttpMessage_base> msg;
    if (ac.isSync()) {
        obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
        result_t hr = fire_callback_request("POST", url, opts.get(), callback, msg, ac);
        if (hr.failed())
            return hr;

        retVal = (HttpRequest_base*)msg.get();
        return result_t();
    }
    return result_t();
}

result_t HttpClient::delSync(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac)
{
    return requestSync("DELETE", url, opts, retVal, std::move(ac));
}

result_t HttpClient::del(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    return request("DELETE", url, opts, retVal, std::move(ac));
}

result_t HttpClient::del(exlib::string url, HttpRequestOptions* opts,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    return request("DELETE", url, opts, callback, retVal, std::move(ac));
}

result_t HttpClient::del(exlib::string url, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    obj_ptr<HttpMessage_base> msg;
    if (ac.isSync()) {
        obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
        result_t hr = fire_callback_request("DELETE", url, opts.get(), callback, msg, ac);
        if (hr.failed())
            return hr;

        retVal = (HttpRequest_base*)msg.get();
        return result_t();
    }
    return result_t();
}

result_t HttpClient::putSync(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac)
{
    return requestSync("PUT", url, opts, retVal, std::move(ac));
}

result_t HttpClient::put(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    return request("PUT", url, opts, retVal, std::move(ac));
}

result_t HttpClient::put(exlib::string url, HttpRequestOptions* opts,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    return request("PUT", url, opts, callback, retVal, std::move(ac));
}

result_t HttpClient::put(exlib::string url, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    obj_ptr<HttpMessage_base> msg;
    if (ac.isSync()) {
        obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
        result_t hr = fire_callback_request("PUT", url, opts.get(), callback, msg, ac);
        if (hr.failed())
            return hr;

        retVal = (HttpRequest_base*)msg.get();
        return result_t();
    }
    return result_t();
}

result_t HttpClient::patchSync(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac)
{
    return requestSync("PATCH", url, opts, retVal, std::move(ac));
}

result_t HttpClient::patch(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    return request("PATCH", url, opts, retVal, std::move(ac));
}

result_t HttpClient::patch(exlib::string url, HttpRequestOptions* opts,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    return request("PATCH", url, opts, callback, retVal, std::move(ac));
}

result_t HttpClient::patch(exlib::string url, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    obj_ptr<HttpMessage_base> msg;
    if (ac.isSync()) {
        obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
        result_t hr = fire_callback_request("PATCH", url, opts.get(), callback, msg, ac);
        if (hr.failed())
            return hr;

        retVal = (HttpRequest_base*)msg.get();
        return result_t();
    }
    return result_t();
}

result_t HttpClient::headSync(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac)
{
    return requestSync("HEAD", url, opts, retVal, std::move(ac));
}

result_t HttpClient::head(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    // D-005: http.head sends automatically, no manual end() needed
    if (ac.isSync()) {
        obj_ptr<HttpMessage_base> msg;
        result_t hr = fire_request("HEAD", url, opts, msg, ac, true);
        if (hr.failed())
            return hr;

        retVal = (HttpRequest_base*)msg.get();
        return result_t();
    }
    return result_t();
}

result_t HttpClient::head(exlib::string url, HttpRequestOptions* opts,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    // D-005: http.head sends automatically, no manual end() needed
    if (ac.isSync()) {
        obj_ptr<HttpMessage_base> msg;
        result_t hr = fire_callback_request("HEAD", url, opts, callback, msg, ac, true);
        if (hr.failed())
            return hr;

        retVal = (HttpRequest_base*)msg.get();
        return result_t();
    }
    return result_t();
}

result_t HttpClient::head(exlib::string url, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac)
{
    // D-005: http.head sends automatically, no manual end() needed
    if (ac.isSync()) {
        obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
        obj_ptr<HttpMessage_base> msg;
        result_t hr = fire_callback_request("HEAD", url, opts.get(), callback, msg, ac, true);
        if (hr.failed())
            return hr;

        retVal = (HttpRequest_base*)msg.get();
        return result_t();
    }
    return result_t();
}

result_t HttpClient::request(Stream_base* conn, HttpRequest_base* req,
    obj_ptr<HttpRequest_base>& retVal)
{
    obj_ptr<EventScope> req_scope;
    if (req && req->hasJSHandle()) {
        obj_ptr<EventScope> scope = EventScope::start(req);
        if (scope)
            req_scope = scope;
    }
    request(conn, req, nullptr, new FireAndForgetEvent(Isolate::current()), true, req_scope);
    retVal = req;
    return result_t();
}

result_t HttpClient::request(exlib::string method, exlib::string url,
    HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal)
{
    AsyncEvent ac(Isolate::current());
    AsyncHandle h_ac(&ac);
    obj_ptr<HttpMessage_base> msg;
    result_t hr = fire_request(method, url, opts, msg, h_ac);
    if (hr.failed())
        return hr;

    retVal = (HttpRequest_base*)msg.get();
    return result_t();
}

result_t HttpClient::request(HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal)
{
    return request("GET", "", opts, retVal);
}

result_t HttpClient::request(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal)
{
    return request("GET", url, opts, retVal);
}

result_t HttpClient::request(exlib::string method, exlib::string url,
    HttpRequestOptions* opts, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal)
{
    AsyncEvent ac(Isolate::current());
    AsyncHandle h_ac(&ac);
    obj_ptr<HttpMessage_base> msg;
    result_t hr = fire_callback_request(method, url, opts, callback, msg, h_ac);
    if (hr.failed())
        return hr;

    retVal = (HttpRequest_base*)msg.get();
    return result_t();
}

result_t HttpClient::request(HttpRequestOptions* opts, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal)
{
    return request("GET", "", opts, callback, retVal);
}

result_t HttpClient::request(exlib::string url, HttpRequestOptions* opts,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal)
{
    return request("GET", url, opts, callback, retVal);
}

result_t HttpClient::request(exlib::string url, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal)
{
    obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
    return request(url, opts.get(), callback, retVal);
}

result_t HttpClient::request(exlib::string method, exlib::string url,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal)
{
    obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
    return request(method, url, opts.get(), callback, retVal);
}

result_t HttpClient::get(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal)
{
    // D-005: http.get sends automatically (consistent with Node.js http.get),
    // no manual end() needed
    AsyncEvent ac(Isolate::current());
    AsyncHandle h_ac(&ac);
    obj_ptr<HttpMessage_base> msg;
    result_t hr = fire_request("GET", url, opts, msg, h_ac, true);
    if (hr.failed())
        return hr;

    retVal = (HttpRequest_base*)msg.get();
    return result_t();
}

result_t HttpClient::get(exlib::string url, HttpRequestOptions* opts,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal)
{
    // D-005: http.get sends automatically (consistent with Node.js http.get),
    // no manual end() needed
    AsyncEvent ac(Isolate::current());
    AsyncHandle h_ac(&ac);
    obj_ptr<HttpMessage_base> msg;
    result_t hr = fire_callback_request("GET", url, opts, callback, msg, h_ac, true);
    if (hr.failed())
        return hr;

    retVal = (HttpRequest_base*)msg.get();
    return result_t();
}

result_t HttpClient::get(exlib::string url, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal)
{
    // D-005: http.get sends automatically (consistent with Node.js http.get),
    // no manual end() needed
    AsyncEvent ac(Isolate::current());
    AsyncHandle h_ac(&ac);
    obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
    obj_ptr<HttpMessage_base> msg;
    result_t hr = fire_callback_request("GET", url, opts.get(), callback, msg, h_ac, true);
    if (hr.failed())
        return hr;

    retVal = (HttpRequest_base*)msg.get();
    return result_t();
}

result_t HttpClient::post(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal)
{
    return request("POST", url, opts, retVal);
}

result_t HttpClient::post(exlib::string url, HttpRequestOptions* opts,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal)
{
    return request("POST", url, opts, callback, retVal);
}

result_t HttpClient::post(exlib::string url, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal)
{
    obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
    return request("POST", url, opts.get(), callback, retVal);
}

result_t HttpClient::del(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal)
{
    return request("DELETE", url, opts, retVal);
}

result_t HttpClient::del(exlib::string url, HttpRequestOptions* opts,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal)
{
    return request("DELETE", url, opts, callback, retVal);
}

result_t HttpClient::del(exlib::string url, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal)
{
    obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
    return request("DELETE", url, opts.get(), callback, retVal);
}

result_t HttpClient::put(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal)
{
    return request("PUT", url, opts, retVal);
}

result_t HttpClient::put(exlib::string url, HttpRequestOptions* opts,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal)
{
    return request("PUT", url, opts, callback, retVal);
}

result_t HttpClient::put(exlib::string url, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal)
{
    obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
    return request("PUT", url, opts.get(), callback, retVal);
}

result_t HttpClient::patch(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal)
{
    return request("PATCH", url, opts, retVal);
}

result_t HttpClient::patch(exlib::string url, HttpRequestOptions* opts,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal)
{
    return request("PATCH", url, opts, callback, retVal);
}

result_t HttpClient::patch(exlib::string url, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal)
{
    obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
    return request("PATCH", url, opts.get(), callback, retVal);
}

result_t HttpClient::head(exlib::string url, HttpRequestOptions* opts,
    obj_ptr<HttpRequest_base>& retVal)
{
    // D-005: http.head sends automatically, no manual end() needed
    AsyncEvent ac(Isolate::current());
    AsyncHandle h_ac(&ac);
    obj_ptr<HttpMessage_base> msg;
    result_t hr = fire_request("HEAD", url, opts, msg, h_ac, true);
    if (hr.failed())
        return hr;

    retVal = (HttpRequest_base*)msg.get();
    return result_t();
}

result_t HttpClient::head(exlib::string url, HttpRequestOptions* opts,
    v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal)
{
    // D-005: http.head sends automatically, no manual end() needed
    AsyncEvent ac(Isolate::current());
    AsyncHandle h_ac(&ac);
    obj_ptr<HttpMessage_base> msg;
    result_t hr = fire_callback_request("HEAD", url, opts, callback, msg, h_ac, true);
    if (hr.failed())
        return hr;

    retVal = (HttpRequest_base*)msg.get();
    return result_t();
}

result_t HttpClient::head(exlib::string url, v8::Local<v8::Function> callback,
    obj_ptr<HttpRequest_base>& retVal)
{
    // D-005: http.head sends automatically, no manual end() needed
    AsyncEvent ac(Isolate::current());
    AsyncHandle h_ac(&ac);
    obj_ptr<HttpRequestOptions> opts = new HttpRequestOptions();
    obj_ptr<HttpMessage_base> msg;
    result_t hr = fire_callback_request("HEAD", url, opts.get(), callback, msg, h_ac, true);
    if (hr.failed())
        return hr;

    retVal = (HttpRequest_base*)msg.get();
    return result_t();
}

// Async state machine shared by both fetch(url) and fetch(request).
class asyncFetch : public AsyncState {
public:
    asyncFetch(obj_ptr<HttpRequest::Options> o,
        obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac)
        : AsyncState(ac)
        , m_hc((HttpClient*)(HttpClient_base*)o->agent)
        , m_o(o)
        , m_retVal(retVal)
    {
        init(do_request);
    }

    virtual result_t error(result_t v) override
    {
        // Per Fetch spec, network errors are TypeErrors; an abort however keeps
        // its AbortError/TimeoutError DOMException. The description rides with
        // the value.
        exlib::string type_name;
        exlib::string msg;

        // has_payload(), not is_exception(): the description is what matters,
        // not which code carries it (A0.2).
        if (v.has_payload()) {
            const ErrorPayload* p = v.payload();

            if (p) {
                type_name = p->error_type_name;
                msg = p->message;
            }
        }

        if (msg.empty())
            msg = getResultMessage(v);

        // Fetch re-packages the failure with its own vocabulary: an abort keeps
        // its AbortError/TimeoutError DOMException, everything else becomes a
        // TypeError (per spec). The value code must stay OUT of the overload
        // retry band, so CALL_E_TYPEMISMATCH/INVALIDARG are not usable here.
        // A timeout is its own code: collapsing it into CALL_E_ABORT would make
        // the timeline read like an ordinary abort (`number` and `code` both).
        if (type_name == errtype::kTimeoutError)
            return result_t::make(CALL_E_TIMEOUT).with_type_name(type_name.c_str()).with_code("TIMEOUT_ERR").with_message(msg);
        if (type_name == errtype::kAbortError)
            return result_t::make(CALL_E_ABORT).with_type_name(type_name.c_str()).with_code("ABORT_ERR").with_message(msg);

        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_message(msg);
    }

    ON_STATE(asyncFetch, do_request)
    {
        // Reject immediately if the signal is already aborted.
        if (m_o->signal) {
            bool aborted;
            m_o->signal->get_aborted(aborted);
            if (aborted)
                return setAbortError(m_o->signal.get());
        }
        return m_hc->requestSync(m_o.get(), m_httpMsg, next(do_wrap));
    }

    ON_STATE(asyncFetch, do_wrap)
    {
        exlib::string finalUrl;
        m_o->u->toString(finalUrl);

        HttpResponse* resp = (HttpResponse*)m_httpMsg.get();
        resp->m_fetchUrl = finalUrl;
        resp->m_redirected = m_o->redirected;
        resp->m_fetchType = "basic";

        // Transfer abort signal to the body stream so that abort during
        // body consumption (text/json/arrayBuffer/bytes) still works.
        if (m_o->signal) {
            obj_ptr<Stream_base> bodyStream;
            result_t body_hr = resp->get_body(bodyStream);
            if (body_hr.has_value()) {
                Http2Stream_base* h2s = find_h2_body_stream(bodyStream.get());
                if (h2s) {
                    // HTTP/2: register abort callback to reset the stream
                    register_h2_stream_abort(m_o->signal.get(), h2s);
                } else {
                    // HTTP/1.1: register abort callback on BodyStream.
                    // After Content-Encoding decompression, body may be a
                    // MemoryStream (fully buffered) — nothing to hook in that case.
                    BodyStream* bs = dynamic_cast<BodyStream*>(bodyStream.get());
                    if (bs)
                        bs->setAbortSignal(m_o->abort_signal());
                }
            }
        }

        m_retVal = m_httpMsg;
        return next();
    }

private:
    obj_ptr<HttpClient> m_hc;
    obj_ptr<HttpRequest::Options> m_o;
    obj_ptr<HttpResponse_base> m_httpMsg;
    obj_ptr<HttpResponse_base>& m_retVal;
};

result_t HttpClient::fetch(Union_fetch_request request, HttpRequestOptions* opts,
    obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac)
{
    // Sync phase: convert the request source and the init record into ac->m_ctx
    // as a single Options object. fetch follows the Fetch standard: init overrides
    // a request source (init.headers replaces its headers, init.body its body), a
    // GET/HEAD request must not carry a body, and a string body is sent as
    // text/plain;charset=UTF-8 (http.request keeps the historical urlencoded default).
    if (ac.isSync()) {
        obj_ptr<HttpRequest::Options> o = new HttpRequest::Options();
        o->agent = this;

        result_t hr;

        if (std::holds_alternative<exlib::string>(request)) {
            // the url form: the string is the url, init carries method/headers/body
            hr = o->from_opts("GET", std::get<exlib::string>(request), opts, false, true);
            if (hr.failed())
                return hr;

            // Object-only overload: build URL entirely from opts fields
            if (!o->u) {
                o->u = new Url();
                url_format_from_options(o->u, opts);
            }

            o->req = new HttpRequest();
        } else {
            // the request form: the request keeps its method/url/body, init overrides
            HttpRequest_base* req = std::get<obj_ptr<HttpRequest_base>>(request);

            exlib::string req_method;
            req->get_method(req_method);

            hr = o->from_opts(req_method, "", opts, false, true);
            if (hr.failed())
                return hr;

            // an explicit init.headers replaces the headers of the request;
            // WebIDL: a member whose value is undefined is not present, which
            // the record load already turns into an empty field
            bool replace_headers = opts->headers.has_value();

            hr = o->apply_from_request(req, replace_headers);
            if (hr.failed())
                return hr;
        }

        ac.ctxv().resize(1);
        ac.ctxv()[0] = o;
        return result_t::nosync();
    }

    result_t ctx_hr = ac.ctx(0);
    if (ctx_hr.failed())
        return ctx_hr;

    obj_ptr<HttpRequest::Options> o = (HttpRequest::Options*)ac.ctxv()[0].object();
    return (new asyncFetch(o, retVal, std::move(ac)))->post(result_t());
}
}
