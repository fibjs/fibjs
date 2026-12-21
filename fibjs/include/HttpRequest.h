/*
 * HttpRequest.h
 *
 *  Created on: Aug 9, 2012
 *      Author: lion
 */

#pragma once

#include "ifs/HttpRequest.h"
#include "HttpMessage.h"
#include "HttpResponse.h"
#include "Headers.h"
#include "HttpCollection.h"
#include "Url.h"
#include "AbortController.h"
#include "EventScope.h"

#include <exlib/include/utils.h>
#include <mutex>

namespace fibjs {

class HttpClient_base;
class HttpRequestOptions;

// Decode and normalize a URL path exactly once; shared by the request parser,
// Routing and the static file handler.
result_t canonicalize_request_path(const exlib::string& path, exlib::string& retVal);
result_t canonicalize_request_path(const char* path, size_t sz, exlib::string& retVal);

// Build a URL from the native request record. The only JS value it reads is
// `query`, so a Url override never round-trips through a JS object.
result_t url_format_from_options(Url* u, HttpRequestOptions* options);

class HttpRequest : public HttpRequest_base {
public:
    HttpRequest()
    {
        m_message = new HttpMessage();
        clear();
        extMemory(4096);
    }

public:
    bool value_is_canonical() const { return m_valueCanonical.value() != 0; }
    result_t set_canonical_value(exlib::string newVal);

    // parameter count of the wrapped message, without creating its array
    int32_t params_count() const { return m_message->params_count(); }

    // The parsed message, for the server plumbing that would otherwise copy
    // strings and re-validate through the IDL accessors.
    HttpMessage* message() { return m_message.get(); }
public:
    // Message_base
    virtual result_t get_sent(bool& retVal);
    virtual result_t get_value(exlib::string& retVal);
    virtual result_t set_value(exlib::string newVal);
    virtual result_t get_params(obj_ptr<NArray>& retVal);
    virtual result_t get_body(obj_ptr<Stream_base>& retVal);
    virtual result_t set_body(Stream_base* newVal);
    virtual result_t get_bodyUsed(bool& retVal);
    virtual result_t read(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    virtual result_t readAll(obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    virtual result_t setEncoding(exlib::string encoding, obj_ptr<Message_base>& retVal);
    virtual result_t write(Union_write_data data, bool& retVal, AsyncHandle ac);
    result_t write(Buffer_base* data, bool& retVal, AsyncHandle ac);
    result_t write(exlib::string data, bool& retVal, AsyncHandle ac);
    virtual result_t text(exlib::string data, AsyncHandle ac);
    virtual result_t text(exlib::string& retVal, AsyncHandle ac);
    virtual result_t arrayBuffer(std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac);
    virtual result_t formData(obj_ptr<FormData_base>& retVal, AsyncHandle ac);
    virtual result_t json(v8::Local<v8::Value> data, AsyncHandle ac);
    virtual result_t json(Variant& retVal, AsyncHandle ac);
    virtual result_t pack(v8::Local<v8::Value> data, AsyncHandle ac);
    virtual result_t pack(Variant& retVal, AsyncHandle ac);
    virtual result_t blob(exlib::string type, obj_ptr<Blob_base>& retVal, AsyncHandle ac);
    virtual result_t bytes(obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    virtual result_t get_length(int64_t& retVal);
    virtual result_t end(obj_ptr<Message_base>& retVal, AsyncHandle ac);
    virtual result_t end(Buffer_base* data, obj_ptr<Message_base>& retVal, AsyncHandle ac);
    virtual result_t end(Buffer_base* data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac);
    virtual result_t end(exlib::string data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac);
    virtual result_t isEnded(bool& retVal);
    virtual result_t clear();
    virtual result_t sendTo(Stream_base* stm, Options_Message_sendTo_options* options, AsyncHandle ac);
    virtual result_t readFrom(Stream_base* stm, Options_Message_readFrom_options* options, AsyncHandle ac);
    virtual result_t get_stream(obj_ptr<Stream_base>& retVal);
    virtual result_t get_lastError(exlib::string& retVal);
    virtual result_t set_lastError(exlib::string newVal);
    virtual result_t clone(obj_ptr<Message_base>& retVal);
    virtual result_t pipe(v8::Local<v8::Value> destination, PipeOptions* options, v8::Local<v8::Value>& retVal);
    virtual result_t resume(obj_ptr<Message_base>& retVal);
    virtual result_t pause(obj_ptr<Message_base>& retVal);
    virtual result_t unpipe(Stream_base* destination);

public:
    // HttpMessage_base
    virtual result_t get_protocol(exlib::string& retVal);
    virtual result_t set_protocol(exlib::string newVal);
    virtual result_t get_headers(obj_ptr<Headers_base>& retVal);
    virtual result_t get_keepAlive(bool& retVal);
    virtual result_t set_keepAlive(bool newVal);
    virtual result_t get_upgrade(bool& retVal);
    virtual result_t set_upgrade(bool newVal);
    virtual result_t get_maxHeadersCount(int32_t& retVal);
    virtual result_t set_maxHeadersCount(int32_t newVal);
    virtual result_t get_maxHeaderSize(int32_t& retVal);
    virtual result_t set_maxHeaderSize(int32_t newVal);
    virtual result_t get_maxChunkSize(int32_t& retVal);
    virtual result_t set_maxChunkSize(int32_t newVal);
    virtual result_t get_maxBodySize(int32_t& retVal);
    virtual result_t set_maxBodySize(int32_t newVal);
    virtual result_t get_socket(obj_ptr<Stream_base>& retVal);
    virtual result_t hasHeader(exlib::string name, bool& retVal);
    virtual result_t firstHeader(exlib::string name, exlib::string& retVal);
    virtual result_t allHeader(exlib::string name, Union_allHeader_ret& retVal);
    virtual result_t appendHeader(HeaderMap& map, obj_ptr<HttpMessage_base>& retVal);
    virtual result_t appendHeader(Headers_base* headers, obj_ptr<HttpMessage_base>& retVal);
    virtual result_t appendHeader(exlib::string name, std::vector<Union_appendHeader_values>& values, obj_ptr<HttpMessage_base>& retVal);
    virtual result_t appendHeader(exlib::string name, Union_appendHeader_value value, obj_ptr<HttpMessage_base>& retVal);
    virtual result_t setHeader(HeaderMap& map, obj_ptr<HttpMessage_base>& retVal);
    virtual result_t setHeader(Headers_base* headers, obj_ptr<HttpMessage_base>& retVal);
    virtual result_t setHeader(exlib::string name, std::vector<Union_setHeader_values>& values, obj_ptr<HttpMessage_base>& retVal);
    virtual result_t setHeader(exlib::string name, Union_setHeader_value value, obj_ptr<HttpMessage_base>& retVal);
    virtual result_t removeHeader(exlib::string name);
    virtual result_t getHeader(exlib::string name, exlib::string& retVal);
    virtual result_t getHeaders(HeaderMap& retVal);
    virtual result_t get_headersSent(bool& retVal);
    virtual result_t get_trailers(obj_ptr<Headers_base>& retVal);
    virtual result_t addTrailers(HeaderMap& headers);

public:
    // Proxy stream events to body stream via Message
    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func);

public:
    // HttpRequest_base
    virtual result_t get_response(obj_ptr<HttpResponse_base>& retVal);
    virtual result_t get_method(exlib::string& retVal);
    virtual result_t set_method(exlib::string newVal);
    virtual result_t get_address(exlib::string& retVal);
    virtual result_t set_address(exlib::string newVal);
    virtual result_t get_url(exlib::string& retVal);
    virtual result_t set_url(exlib::string newVal);
    virtual result_t get_href(exlib::string& retVal);
    virtual result_t get_queryString(exlib::string& retVal);
    virtual result_t set_queryString(exlib::string newVal);
    virtual result_t get_cookies(obj_ptr<HttpCollection_base>& retVal);
    virtual result_t get_form(obj_ptr<FormData_base>& retVal);
    virtual result_t get_query(obj_ptr<URLSearchParams_base>& retVal);
    virtual result_t abort();
    virtual result_t get_path(exlib::string& retVal);
    virtual result_t get_destroyed(bool& retVal);
    virtual result_t setTimeout(int32_t msecs, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t destroy(v8::Local<v8::Value> err, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t setNoDelay(bool noDelay, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t setSocketKeepAlive(bool enable, int32_t initialDelay, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t flushHeaders(obj_ptr<HttpRequest_base>& retVal);

public:
    // Options holds all parsed fetch/request parameters.
    // Inherits obj_base so it can be stored as a single slot in AsyncEvent::m_ctx.
    class Options : public obj_base {
    public:
        exlib::string method;
        obj_ptr<Url> u;
        obj_ptr<Headers_base> headers;
        obj_ptr<SeekableStream_base> body;
        bool keepAlive = true;
        bool has_keepAlive = false;
        int32_t timeout = -1;
        bool has_timeout = false;
        exlib::string redirect = "follow"; // "follow" | "manual" | "error"
        bool redirected = false;
        bool streaming = true;
        obj_ptr<AbortSignal_base> signal;
        obj_ptr<HttpRequest> req;
        obj_ptr<EventScope> req_scope;
        bool is_async = false;
        bool auto_send = false; // D-005: get/head convenience methods send automatically, no manual end()
        obj_ptr<HttpClient_base> agent;
        // Transparent H2 retry attempts already spent on this request; the
        // retried request starts with the budget consumed so it cannot loop.
        int32_t h2_retries = 0;

        // Cast to concrete AbortSignal for internal C++ use (addAbortCallback / clearAbort).
        // Safe because AbortSignal is the only concrete implementation.
        AbortSignal* abort_signal() const { return static_cast<AbortSignal*>((AbortSignal_base*)signal); }

        // Apply an option record. The Value fields of the record (query,
        // body, json, pack) are read here, in the synchronous phase, and are
        // converted into the owned members of this object; the async phase
        // only sees the owned members.
        result_t from_opts(exlib::string default_method, exlib::string url, HttpRequestOptions* options,
            bool urlEncoded_default, bool strict = false, bool skip_body = false);

        // Fill u (URL), body fallback, and merged headers from an existing request.
        // Must be called after from_opts so that opts-supplied values take precedence.
        // When replace_headers is set (the fetch entry saw an explicit init.headers)
        // the headers of the request are not merged in, the way `new Request(request, init)` does.
        result_t apply_from_request(HttpRequest_base* req, bool replace_headers = false);

        // Resolve u from a base URL string + URL-override fields in opts.
        result_t resolve_url(exlib::string url, HttpRequestOptions* options);

        // Sync-phase payload helpers. They set body and the default
        // Content-Type.
        result_t set_headers(HttpRequestOptions* options);
        result_t set_body(Isolate* isolate, v8::Local<v8::Value> body, bool strict, bool urlEncoded_default);
        result_t set_json(Isolate* isolate, v8::Local<v8::Value> json);
        result_t set_pack(Isolate* isolate, v8::Local<v8::Value> pack);


    };

public:
    // Apply parsed Options to this request (method, headers, body, keepAlive).
    // Apply the options onto this request. Following the Fetch standard an explicit
    // init.headers replaces the headers already present instead of being appended.
    void set_options(const Options& o, bool replace_headers = false);

    // Bind the runtime response object used by the request lifecycle.
    // This keeps req.response aligned with the object emitted in 'response'.
    void _set_response(HttpResponse_base* resp)
    {
        obj_ptr<HttpResponse_base> old;
        {
            std::lock_guard<exlib::spinlock> lock(m_stateLock);
            old = m_response.load();
            m_response = resp;
        }
    }

    // Deferred send: asyncRequest saves itself here so that end() can wake it.
    // 票来自 asyncRequest 的 next(prepare)（borrowed，机器自拥）。
    AsyncHandle m_asyncState;

    // Set the connection socket for abort support.
    void _set_socket(Stream_base* socket)
    {
        m_socket = socket;
        _apply_timeout();
    }
    obj_ptr<Stream_base> _get_socket() const { return m_socket.load(); }

    // Node's ClientRequest.setTimeout: the idle timeout the caller asked for, which
    // outlives the client's own `timeout` option (-1 when it was never set)
    int32_t _node_timeout() const
    {
        std::lock_guard<exlib::spinlock> lock(m_stateLock);
        return m_has_node_timeout ? m_node_timeout : -1;
    }

    // Called by the client when the request failed with a timeout, to run the
    // callback passed to setTimeout(). Must run inside a JS scope.
    void _fire_timeout();

    // destroy(): no transport error is reported for a request the caller dropped
    bool _is_destroyed() const { return m_destroyed.value() != 0; }

    // Abort a socket (TCP or TLS-wrapped). Used by abort() and BodyStream.
    static void abort_socket(Stream_base* socket);

public:
    void _appendHeader(exlib::string name, exlib::string value)
    {
        if (!qstricmp(name.c_str(), "connection")) {
            if (qstristr(value.c_str(), "upgrade")) {
                m_message->set_upgrade(true);
                m_message->set_keepAlive(true);
                return;
            } else if (qstristr(value.c_str(), "keep-alive")) {
                m_message->set_keepAlive(true);
                return;
            } else if (qstristr(value.c_str(), "close")) {
                m_message->set_keepAlive(false);
                return;
            }
        }

        m_message->appendHeader(name, value);
    }

private:
    // Push the timeout setTimeout() recorded onto the connection, if one is
    // assigned. The client also reads `_node_timeout()` for the operations that
    // start after this call, so a socket that appears later is covered too
    void _apply_timeout();

    // Request state shared with the worker/async state. Scalar strings and
    // pointer caches use m_stateLock to publish/read snapshots; the cache
    // shared_ptrs keep objects alive while a getter uses its local snapshot.
    shared_ptr<HttpResponse_base> m_response;
    obj_ptr<HttpMessage> m_message;
    shared_ptr<Stream_base> m_socket;
    exlib::string m_method;
    exlib::string m_address;
    exlib::string m_queryString;
    shared_ptr<HttpCollection_base> m_cookies;
    shared_ptr<URLSearchParams_base> m_query;
    shared_ptr<FormData_base> m_form;

    // request.setTimeout(): the value the caller asked for, whether it was set at
    // all, the one-shot callback, and whether destroy() has been called
    v8::Global<v8::Function> m_timeout_cb;
    mutable exlib::spinlock m_stateLock;
    int32_t m_node_timeout = 0;
    bool m_has_node_timeout = false;
    exlib::atomic m_destroyed;
    exlib::atomic m_valueCanonical;
};

} /* namespace fibjs */
