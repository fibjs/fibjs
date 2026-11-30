/*
 * Message.h
 *
 *  Created on: Sep 2, 2012
 *      Author: lion
 */

#pragma once

#include "ifs/Message.h"
#include "ifs/SeekableStream.h"
#include "ifs/Blob.h"
#include "MemoryStream.h"

namespace fibjs {

class Message : public Message_base {
public:
    // Message_base
    virtual result_t get_sent(bool& retVal);
    virtual result_t get_value(exlib::string& retVal);
    virtual result_t set_value(exlib::string newVal);
    virtual result_t get_params(obj_ptr<NArray>& retVal);
    virtual result_t get_type(int32_t& retVal);
    virtual result_t set_type(int32_t newVal);
    virtual result_t get_body(obj_ptr<Stream_base>& retVal);
    virtual result_t set_body(Stream_base* newVal);
    virtual result_t get_bodyUsed(bool& retVal);
    virtual result_t read(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    virtual result_t readAll(obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    // Node parity: node's IncomingMessage is a Readable, and packages that read a
    // response in the node way call setEncoding() on it before listening for data
    virtual result_t setEncoding(exlib::string encoding, obj_ptr<Message_base>& retVal);
    virtual result_t write(Union_write_data data, bool& retVal, AsyncHandle ac);
    // the merged entry dispatches to the per-type implementations: a string is
    // encoded as utf8
    result_t write(Buffer_base* data, bool& retVal, AsyncHandle ac);
    result_t write(exlib::string data, bool& retVal, AsyncHandle ac);
    virtual result_t text(exlib::string data, AsyncHandle ac);
    virtual result_t text(exlib::string& retVal, AsyncHandle ac);
    virtual result_t arrayBuffer(std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac);
    virtual result_t blob(exlib::string type, obj_ptr<Blob_base>& retVal, AsyncHandle ac);
    virtual result_t bytes(obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    virtual result_t json(v8::Local<v8::Value> data, AsyncHandle ac);
    virtual result_t json(Variant& retVal, AsyncHandle ac);
    virtual result_t pack(v8::Local<v8::Value> data, AsyncHandle ac);
    virtual result_t pack(Variant& retVal, AsyncHandle ac);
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
    virtual result_t resume(obj_ptr<Message_base>& retVal);
    virtual result_t pause(obj_ptr<Message_base>& retVal);
    virtual result_t pipe(v8::Local<v8::Value> destination, v8::Local<v8::Object> options, v8::Local<v8::Value>& retVal);
    virtual result_t unpipe(Stream_base* destination);

public:
    Message()
        : m_type(C_BINARY)
        , m_end(false)
    {
    }

public:
    obj_ptr<SeekableStream_base>& body()
    {
        return m_body;
    }

    // Ensure body stream exists for writing, creates MemoryStream if needed
    obj_ptr<SeekableStream_base>& ensure_body()
    {
        if (m_body == NULL)
            m_body = new MemoryStream();
        return m_body;
    }

    // Proxy stream events (data/end/close/error/readable) to body stream
    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func);

    // Clone this message - must be implemented by concrete subclasses
    virtual result_t clone(obj_ptr<Message_base>& retVal);

    // Consume the message body once and hand the bytes to fn (internal helper).
    result_t consumeBody(std::function<result_t(result_t, obj_ptr<Buffer_base>)> fn, AsyncHandle ac);

    // Body slot for a full replacement (text/json/pack): the current memory
    // body is emptied and reused when this message is its only owner, so a
    // keep-alive response does not build a stream per request. Any other body
    // is replaced by a fresh one.
    MemoryStream* reset_memory_body();

    // Helper method to copy base Message properties to another Message instance
    void copyTo(Message* target);
    int32_t m_type;
    // Number of handler parameters without materializing the array: the
    // get_params() accessor creates an empty NArray because callers may push
    // into it, but the dispatch path only needs the count.
    int32_t params_count() const
    {
        return m_params ? m_params->length() : 0;
    }

    obj_ptr<NArray> m_params;
    exlib::string m_value;
    obj_ptr<SeekableStream_base> m_body;    // buffered (seekable) body
    obj_ptr<Stream_base> m_bodyStream;      // streaming (non-seekable) body
    exlib::string m_lastError;
    bool m_end;
    bool m_bodyUsed = false;
};

} /* namespace fibjs */
