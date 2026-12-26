/*
 * HttpResponse.h
 *
 *  Created on: Aug 13, 2012
 *      Author: lion
 */

#pragma once

#include "ifs/HttpResponse.h"
#include "ifs/Message.h"
#include "HttpMessage.h"
#include "HttpCookie.h"
#include <atomic>
#include <boost/preprocessor.hpp>
#include <mutex>

namespace fibjs {

class HttpResponse : public HttpResponse_base {

public:
    HttpResponse()
    {
        m_message = new HttpMessage(true);
        clear();
        extMemory(4096);
    }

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
    virtual result_t json(v8::Local<v8::Value> data, HttpResponseOptions* options, Variant& retVal, AsyncHandle ac);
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
    // HttpResponse_base
    virtual result_t get_statusCode(int32_t& retVal);
    virtual result_t set_statusCode(int32_t newVal);
    virtual result_t get_statusMessage(exlib::string& retVal);
    virtual result_t set_statusMessage(exlib::string newVal);
    virtual result_t get_statusText(exlib::string& retVal);
    virtual result_t set_statusText(exlib::string newVal);
    virtual result_t get_status(int32_t& retVal);
    virtual result_t set_status(int32_t newVal);
    virtual result_t get_ok(bool& retVal);
    virtual result_t writeHead(int32_t statusCode, exlib::string statusMessage, HeaderMap& headers, obj_ptr<HttpResponse_base>& retVal);
    virtual result_t writeHead(int32_t statusCode, HeaderMap& headers, obj_ptr<HttpResponse_base>& retVal);
    virtual result_t get_cookies(std::vector<obj_ptr<HttpCookie_base>>& retVal);
    virtual result_t addCookie(Union_addCookie_cookie cookie);
    virtual result_t redirect(exlib::string url);
    virtual result_t redirect(int32_t statusCode, exlib::string url);
    virtual result_t get_url(exlib::string& retVal);
    virtual result_t get_redirected(bool& retVal);
    virtual result_t get_type(exlib::string& retVal);
    virtual result_t flushHeaders(obj_ptr<HttpResponse_base>& retVal);
    virtual result_t destroy(v8::Local<v8::Value> err, obj_ptr<HttpResponse_base>& retVal);
    virtual result_t get_destroyed(bool& retVal);
    virtual result_t get_writable(bool& retVal);
    virtual result_t get_writableEnded(bool& retVal);
    virtual result_t get_writableFinished(bool& retVal);
    static result_t json(v8::Local<v8::Value> data, HttpResponseOptions* options, obj_ptr<HttpResponse_base>& retVal);
    static result_t redirect(exlib::string url, int32_t status, obj_ptr<HttpResponse_base>& retVal);
    static result_t error(obj_ptr<HttpResponse_base>& retVal);

public:
    // Proxy stream events to body stream via Message
    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func);

public:
    result_t sendHeader(Stream_base* stm, bool content_length, AsyncHandle ac);
    result_t allHeader(exlib::string name, obj_ptr<NArray>& retVal)
    {
        return m_message->allHeader(name, retVal);
    }

    exlib::string prepareHeaders();

    // RFC 9110 8.6: status codes that never carry a Content-Length header.
    bool allows_content_length();

    result_t readHeader(Stream_base* stm, AsyncHandle ac);
    result_t readBody(AsyncHandle ac);

private:
    result_t readFrom(Stream_base* stm, AsyncHandle ac, bool headerOnly);

public:
    obj_ptr<HttpMessage> m_message;
    int32_t m_statusCode;
    exlib::string m_statusMessage;
    // Guards m_statusCode and m_statusMessage: the response is sent on a pool
    // worker while JS can still read or mutate the live response object.
    exlib::spinlock m_statusLock;
    exlib::spinlock m_cookiesLock;
    // m_cookiesLock guards the vector/filled flag; each cookie object guards
    // its own fields (HttpCookie::m_lock).
    std::vector<obj_ptr<HttpCookie_base>> m_cookies;
    bool m_cookies_filled = false;
    // Fetch API metadata
    exlib::string m_fetchUrl;
    bool m_redirected = false;
    exlib::string m_fetchType = "basic";
    std::atomic<bool> m_destroyed { false };
    std::atomic<bool> m_writableEnded { false };
    std::atomic<bool> m_writableFinished { false };
    std::atomic<bool> m_headersFlushed { false };
};

} /* namespace fibjs */
