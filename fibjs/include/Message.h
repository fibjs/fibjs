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
    virtual result_t pipe(v8::Local<v8::Value> destination, PipeOptions* options, v8::Local<v8::Value>& retVal);
    virtual result_t unpipe(Stream_base* destination);

public:
    Message()
        : m_end(false)
    {
    }

public:
    obj_ptr<NArray> params_snapshot() const
    {
        return m_params.load();
    }

    obj_ptr<SeekableStream_base> body_snapshot() const
    {
        return m_body.load();
    }

    obj_ptr<Stream_base> body_stream_snapshot() const
    {
        return m_bodyStream.load();
    }

    void set_body_stream(Stream_base* stream)
    {
        obj_ptr<Stream_base> newStream = stream;
        obj_ptr<Stream_base> oldStream;
        {
            std::lock_guard<exlib::spinlock> lock(m_stateLock);
            oldStream = m_bodyStream.load();
            m_bodyStream = newStream;
        }
    }

    // Ensure body stream exists for writing, creates MemoryStream if needed
    obj_ptr<SeekableStream_base> ensure_body()
    {
        obj_ptr<SeekableStream_base> body = m_body.load();
        if (!body) {
            obj_ptr<SeekableStream_base> created = new MemoryStream();
            {
                std::lock_guard<exlib::spinlock> lock(m_stateLock);
                body = m_body.load();
                if (!body) {
                    m_body = created;
                    body = created;
                }
            }
        }
        return body;
    }

    // Proxy stream events (data/end/close/error/readable) to body stream
    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func);

    // Clone this message - must be implemented by concrete subclasses
    virtual result_t clone(obj_ptr<Message_base>& retVal);

    // Consume the message body once and hand the bytes to fn (internal helper).
    result_t consumeBody(std::function<result_t(result_t, obj_ptr<Buffer_base>)> fn, AsyncHandle ac);

    // Single-consumer reservation. Bit 0 is the observable bodyUsed flag; the
    // reservation value keeps a second concurrent consumer out while leaving
    // the flag false until the first consumer completes, preserving the
    // existing single-thread timing.
    static constexpr intptr_t kBodyUnused = 0;
    static constexpr intptr_t kBodyUsed = 1;
    static constexpr intptr_t kBodyConsuming = 2;

    bool try_reserve_body_consume()
    {
        return m_bodyUsed.CompareAndSwap(kBodyUnused, kBodyConsuming) == kBodyUnused;
    }

    void mark_body_used()
    {
        m_bodyUsed = kBodyUsed;
    }

    void cancel_body_consume_reservation()
    {
        m_bodyUsed.CompareAndSwap(kBodyConsuming, kBodyUnused);
    }

    // Body slot for a full replacement (text/json/pack): the current memory
    // body is emptied and reused when this message is its only owner, so a
    // keep-alive response does not build a stream per request. Any other body
    // is replaced by a fresh one.
    MemoryStream* reset_memory_body();

    // Helper method to copy base Message properties to another Message instance
    void copyTo(Message* target);
    // Number of handler parameters without materializing the array: the
    // get_params() accessor creates an empty NArray because callers may push
    // into it, but the dispatch path only needs the count.
    int32_t params_count() const
    {
        obj_ptr<NArray> params = m_params.load();
        return params ? params->length() : 0;
    }

    shared_ptr<NArray> m_params;
    exlib::string m_value;
    shared_ptr<SeekableStream_base> m_body;    // buffered (seekable) body
    shared_ptr<Stream_base> m_bodyStream;      // streaming (non-seekable) body
    exlib::string m_lastError;
    bool m_end;
    exlib::atomic m_bodyUsed;

protected:
    mutable exlib::spinlock m_stateLock;
};

} /* namespace fibjs */
