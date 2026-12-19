/*
 * HttpMessage.h
 *
 *  Created on: Aug 10, 2012
 *      Author: lion
 */

#pragma once

#include "Message.h"
#include "HttpCollection.h"
#include "Headers.h"
#include "ifs/HttpMessage.h"
#include "ifs/FormData.h"
#include "ifs/BufferedStream.h"

namespace fibjs {

// Narrow header read for internal callers that hold the message through the
// IDL base pointer: the IDL member returns a std::variant now, while these
// call sites only need the value and the old "null when absent" result code.
result_t firstHeaderValue(HttpMessage_base* msg, exlib::string name, exlib::string& retVal);

// Helper function to convert body value to SeekableStream
// Handles: null/undefined, string, Buffer, Blob, FormData, URLSearchParams, SeekableStream
// defaultFormUrlEncoded: true for HttpClient (historical), false for Response (Web API standard)
result_t body_to_stream(Isolate* isolate, v8::Local<v8::Value> body,
    obj_ptr<SeekableStream_base>& retVal, Headers_base* headers = NULL, bool defaultFormUrlEncoded = false);

class HttpMessage : public Message {
public:
    HttpMessage(bool bResponse = false)
        : m_bResponse(bResponse)
        , m_bNoBody(false)
        , m_expectContinue(false)
        , m_maxHeadersCount(128)
        , m_maxHeaderSize(8192)
        , m_maxChunkSize(2)
        , m_maxBodySize(64)
        , m_contentLength(-1)
        , m_bChunked(false)
        , m_sent(false)
    {
        m_headers = new Headers();
        clear();
    }

public:
    // Message_base
    virtual result_t get_sent(bool& retVal);
    virtual result_t text(exlib::string data, AsyncHandle ac);
    virtual result_t arrayBuffer(std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac);
    virtual result_t json(v8::Local<v8::Value> data, AsyncHandle ac);
    virtual result_t json(Variant& retVal, AsyncHandle ac);
    virtual result_t pack(v8::Local<v8::Value> data, AsyncHandle ac);
    virtual result_t pack(Variant& retVal, AsyncHandle ac);
    virtual result_t formData(obj_ptr<FormData_base>& retVal, AsyncHandle ac);

public:
    result_t get_protocol(exlib::string& retVal);
    result_t set_protocol(exlib::string newVal);
    result_t get_headers(obj_ptr<Headers_base>& retVal);
    result_t get_keepAlive(bool& retVal);
    result_t set_keepAlive(bool newVal);
    result_t get_upgrade(bool& retVal);
    result_t set_upgrade(bool newVal);
    result_t get_maxHeadersCount(int32_t& retVal);
    result_t set_maxHeadersCount(int32_t newVal);
    result_t get_maxHeaderSize(int32_t& retVal);
    result_t set_maxHeaderSize(int32_t newVal);
    result_t get_maxChunkSize(int32_t& retVal);
    result_t set_maxChunkSize(int32_t newVal);
    result_t get_maxBodySize(int32_t& retVal);
    result_t set_maxBodySize(int32_t newVal);
    result_t get_socket(obj_ptr<Stream_base>& retVal);
    result_t hasHeader(exlib::string name, bool& retVal);
    result_t firstHeader(exlib::string name, exlib::string& retVal);
    result_t allHeader(exlib::string name, HttpMessage_base::Union_allHeader_ret& retVal);
    result_t appendHeader(HeaderMap& map);
    result_t appendHeader(Headers_base* headers);
    result_t appendHeader(exlib::string name, std::vector<HttpMessage_base::Union_appendHeader_values>& values);
    result_t appendHeader(exlib::string name, HttpMessage_base::Union_appendHeader_value value);
    result_t setHeader(HeaderMap& map);
    result_t setHeader(Headers_base* headers);
    result_t setHeader(exlib::string name, std::vector<HttpMessage_base::Union_setHeader_values>& values);
    result_t setHeader(exlib::string name, HttpMessage_base::Union_setHeader_value value);
    // string-only fast paths: validate once, then move the value into the
    // collection without the Variant conversion/copy round trip
    result_t appendHeaderString(exlib::string name, exlib::string value);
    result_t setHeaderString(exlib::string name, exlib::string value);
    result_t removeHeader(exlib::string name);
    result_t getHeader(exlib::string name, v8::Local<v8::Value>& retVal);
    result_t getHeaders(HeaderMap& retVal);
    result_t get_headersSent(bool& retVal);
    result_t get_trailers(obj_ptr<Headers_base>& retVal);
    result_t addTrailers(HeaderMap& headers);
    result_t get_stream(obj_ptr<Stream_base>& retVal);

    result_t clear();

    // Clone this message - must be implemented by concrete subclasses
    virtual result_t clone(obj_ptr<Message_base>& retVal);

    // Helper method to copy HttpMessage properties to another HttpMessage instance
    void copyTo(HttpMessage* target);

public:
    result_t send(Stream_base* stm, exlib::string& strCommand,
        AsyncHandle ac, bool content_length = true);
    result_t sendHeader(Stream_base* stm, exlib::string& strCommand, bool content_length,
        AsyncHandle ac);
    result_t readFrom(Stream_base* stm, AsyncHandle ac);
    result_t readHeader(Stream_base* stm, AsyncHandle ac);
    result_t readHeader(Stream_base* stm, AsyncHandle ac, bool read_body);
    result_t readBody(AsyncHandle ac);

public:
    void appendHeader(const char* name, int32_t szName, const char* value,
        int32_t szValue);
    result_t appendHeader(exlib::string& strLine);
    // Applies the keep-alive/upgrade semantics of a Connection header value.
    void apply_connection_value(const exlib::string& value);
    // Serializes the header block into buf, with the body length supplied by
    // the caller: a send path that already queried it must not ask the body
    // stream again, because for a file stream every query is three lseek
    // syscalls. A null length means "no Content-Length header".
    size_t getDataWithLength(char* buf, size_t sz, const int64_t* contentLength);
    size_t getDataWithLength(Headers* headers, bool keepAlive, bool upgrade,
        bool response, char* buf, size_t sz, const int64_t* contentLength);

    // Presence (and, for Cache-Control, the first value) of the headers the
    // response path inspects before sending. Five separate lookups walk the
    // header vector five times; this reads it once. First match wins, like
    // firstHeader().
    struct ResponseHeaders {
        bool server = false;
        bool cacheControl = false;
        bool lastModified = false;
        bool expires = false;
        bool date = false;
        exlib::string cacheControlValue;
    };
    void scanResponseHeaders(ResponseHeaders& out) const;

    result_t allHeader(exlib::string name, obj_ptr<NArray>& retVal)
    {
        obj_ptr<Headers> headers = m_headers.load();
        return headers->all(name, retVal);
    }

    obj_ptr<Headers> headers_snapshot() const
    {
        return m_headers.load();
    }

    obj_ptr<Headers> trailers_snapshot() const
    {
        return m_trailers.load();
    }

    obj_ptr<Headers> ensure_trailers()
    {
        obj_ptr<Headers> trailers = m_trailers.load();
        if (!trailers) {
            obj_ptr<Headers> created = new Headers();
            {
                std::lock_guard<exlib::spinlock> lock(m_stateLock);
                trailers = m_trailers.load();
                if (!trailers) {
                    m_trailers = created;
                    trailers = created;
                }
            }
        }
        return trailers;
    }

    // Publish a completed local trailer collection; the old reference is
    // released outside m_stateLock.
    void publish_trailers(Headers* trailers)
    {
        obj_ptr<Headers> newTrailers = trailers;
        obj_ptr<Headers> oldTrailers;
        {
            std::lock_guard<exlib::spinlock> lock(m_stateLock);
            oldTrailers = m_trailers.load();
            m_trailers = newTrailers;
        }
    }

public:
    // Transport handles can be observed from JS while the read state runs on a
    // worker thread; readers take a load() snapshot, clear() drops the shared
    // reference (the old handle is released outside the shared_ptr lock).
    shared_ptr<Stream_base> m_stm;
    shared_ptr<Stream_base> m_socket;
    bool m_bResponse;
    bool m_bNoBody;
    bool m_expectContinue;
    exlib::string m_protocol;
    bool m_keepAlive;
    bool m_upgrade;
    int32_t m_maxHeadersCount;
    int32_t m_maxHeaderSize;
    int32_t m_maxChunkSize;
    int32_t m_maxBodySize;
    exlib::string m_origin;
    exlib::string m_encoding;
    shared_ptr<Headers> m_headers;
    shared_ptr<Headers> m_trailers;

    int64_t m_contentLength;
    bool m_bChunked;
    bool m_sent;
};

} /* namespace fibjs */
