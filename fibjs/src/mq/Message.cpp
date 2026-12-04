/*
 * _Message.cpp
 *
 *  Created on: Sep 2, 2012
 *      Author: lion
 */

#include "object.h"
#include "Message.h"
#include "MemoryStream.h"
#include "Buffer.h"
#include "Blob.h"
#include "Isolate.h"
#include "ifs/json.h"
#include "ifs/msgpack.h"
#include "ifs/fs.h"
#include "v8_api.h"
#include <functional>

namespace fibjs {

result_t Message::get_sent(bool& retVal)
{
    retVal = false;
    return result_t();
}

result_t Message::get_value(exlib::string& retVal)
{
    retVal = m_value;
    return result_t();
}

result_t Message::set_value(exlib::string newVal)
{
    m_value = std::move(newVal);
    return result_t();
}

result_t Message::get_params(obj_ptr<NArray>& retVal)
{
    if (m_params == NULL)
        m_params = new NArray();

    retVal = m_params;
    return result_t();
}

result_t Message::get_type(int32_t& retVal)
{
    retVal = m_type;
    return result_t();
}

result_t Message::set_type(int32_t newVal)
{
    m_type = newVal;
    return result_t();
}

result_t Message::get_body(obj_ptr<Stream_base>& retVal)
{
    // Streaming body takes precedence over buffered body
    if (m_bodyStream) {
        retVal = m_bodyStream;
        return result_t();
    }

    if (m_body == NULL)
        return result_t::return_null();

    // Return null for empty body (Web API compatibility)
    int64_t size = 0;
    m_body->size(size);
    if (size == 0)
        return result_t::return_null();

    retVal = m_body;
    return result_t();
}

result_t Message::set_body(Stream_base* newVal)
{
    if (newVal) {
        obj_ptr<SeekableStream_base> seekable = SeekableStream_base::getInstance(newVal);
        if (seekable) {
            m_body = seekable;
            m_bodyStream.Release();
        } else {
            m_bodyStream = newVal;
            m_body.Release();
        }
    } else {
        m_body.Release();
        m_bodyStream.Release();
    }
    return result_t();
}

result_t Message::get_bodyUsed(bool& retVal)
{
    retVal = m_bodyUsed;
    return result_t();
}

result_t Message::read(int32_t bytes, Union_read_ret& retVal,
    AsyncHandle ac)
{
    if (m_bodyStream)
        return m_bodyStream->readBuffer(bytes, retVal, std::move(ac));

    if (m_body == NULL)
        return result_t::return_null();

    return m_body->readBuffer(bytes, retVal, std::move(ac));
}

// Reads the full message body then invokes fn(status, data).
// Handles streaming (Stream_base), buffered (SeekableStream_base), and null body.
class asyncConsumeBody : public AsyncState {
public:
    using ProcessFn = std::function<result_t(result_t, obj_ptr<Buffer_base>)>;

    asyncConsumeBody(Message* pThis, ProcessFn fn, AsyncHandle ac)
        : AsyncState(ac)
        , m_pThis(pThis)
        , m_fn(std::move(fn))
    {
        if (pThis->m_bodyUsed && !pThis->m_body) {
            // Enforce single-consumption only for streaming bodies (no seekable
            // m_body to rewind). Buffered bodies (m_body != null) may be re-read.
            init(alreadyUsed);
            return;
        }
        if (pThis->m_bodyStream)
            init(read);
        else if (pThis->m_body) {
            pThis->m_body->rewind();
            init(read);
        } else
            init(noBody);
    }

    ON_STATE(asyncConsumeBody, read)
    {
        Stream_base* body = m_pThis->m_bodyStream
            ? m_pThis->m_bodyStream.get()
            : (Stream_base*)m_pThis->m_body.get();
        return body->readAll(m_data, next(done));
    }

    ON_STATE(asyncConsumeBody, done)
    {
        return next(m_fn(n, std::get<obj_ptr<Buffer_base>>(m_data)));
    }

    // No body path
    ON_STATE(asyncConsumeBody, noBody)
    {
        return next(m_fn(result_t::return_null(), nullptr));
    }

    // Body already consumed path: throw TypeError
    ON_STATE(asyncConsumeBody, alreadyUsed)
    {
        return next(result_t::make(CALL_E_INVALID_DATA).with_code("ERR_INVALID_STATE").with_type_name(errtype::kTypeError).with_message("body has already been consumed"));
    }

private:
    obj_ptr<Message> m_pThis;
    ProcessFn m_fn;
    Message_base::Union_readAll_ret m_data;
};

result_t Message::readAll(Union_readAll_ret& retVal, AsyncHandle ac)
{
    if (m_bodyStream)
        return m_bodyStream->readAll(retVal, std::move(ac));

    if (m_body) {
        m_body->rewind();
        return m_body->readAll(retVal, std::move(ac));
    }

    return result_t::return_null();
}

result_t Message::bytes(obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    return (new asyncConsumeBody(this, [this, &retVal](result_t n, obj_ptr<Buffer_base> data) -> result_t {
        m_bodyUsed = true;
        retVal = (n.is_return_null() || !data) ? new Buffer("", 0) : data;
        return result_t();
    }, std::move(ac)))->post(result_t());
}

result_t Message::blob(exlib::string type, obj_ptr<Blob_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    return (new asyncConsumeBody(this, [this, type, &retVal](result_t n, obj_ptr<Buffer_base> data) -> result_t {
        m_bodyUsed = true;
        if (n.is_return_null() || !data)
            data = new Buffer("", 0);
        retVal = new Blob(data, type);
        return result_t();
    }, std::move(ac)))->post(result_t());
}

result_t Message::write(Union_write_data data, bool& retVal, AsyncHandle ac)
{
    if (std::holds_alternative<obj_ptr<Buffer_base>>(data))
        return write(std::get<obj_ptr<Buffer_base>>(data).get(), retVal, std::move(ac));

    return write(std::get<exlib::string>(data), retVal, std::move(ac));
}

result_t Message::write(Buffer_base* data, bool& retVal, AsyncHandle ac)
{
    if (m_body == NULL)
        m_body = new MemoryStream();

    // A memory body never blocks: finish the write here and skip the async
    // writer queue (an Event, a queued handle and a writer fiber per write)
    // that a socket-backed stream needs.
    if (MemoryStream* ms = as_memory_stream(m_body.get())) {
        result_t hr = ms->writeBuffer(data, nullptr);
        retVal = true;
        return hr;
    }

    // the byte count this used to return was never written (the wrapper read an
    // uninitialized slot); the Stream contract behind writeBuffer has the node
    // backpressure answer, so take it from there
    return m_body->write(data, retVal, std::move(ac));
}

result_t Message::write(exlib::string data, bool& retVal, AsyncHandle ac)
{
    if (m_body == NULL)
        m_body = new MemoryStream();

    if (MemoryStream* ms = as_memory_stream(m_body.get())) {
        result_t hr = ms->writeString(data);
        retVal = true;
        return hr;
    }

    return m_body->write(data, "utf8", retVal, std::move(ac));
}

result_t Message::text(exlib::string data, AsyncHandle ac)
{
    // The body is pure bytes: an in-memory body can be filled here and the
    // call completes without the async phase.
    reset_memory_body()->writeString(data);
    return result_t();
}

result_t Message::text(exlib::string& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    return (new asyncConsumeBody(this, [this, &retVal](result_t n, obj_ptr<Buffer_base> data) -> result_t {
        m_bodyUsed = true;
        if (n.is_return_null() || !data) { retVal = ""; return result_t(); }
        return data->toString(retVal);
    }, std::move(ac)))->post(result_t());
}

result_t Message::arrayBuffer(std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    return (new asyncConsumeBody(this, [this, &retVal](result_t n, obj_ptr<Buffer_base> data) -> result_t {
        m_bodyUsed = true;
        if (n.is_return_null() || !data) { retVal = NewBackingStore(0); return result_t(); }
        retVal = data.As<Buffer>()->backingStore();
        return result_t();
    }, std::move(ac)))->post(result_t());
}

result_t Message::json(v8::Local<v8::Value> data, AsyncHandle ac)
{
    if (ac.isSync()) {
        // Encode and fill the in-memory body in one step; no Buffer has to be
        // carried through m_ctx into a separate async phase.
        exlib::string str;
        result_t hr = json_base::encode(data, str);
        if (hr.failed())
            return hr;

        reset_memory_body()->writeString(str);
        return result_t();
    }

    result_t ctx_hr = ac.ctx(0);
    if (ctx_hr.failed())
        return ctx_hr;

    obj_ptr<Buffer_base> buf = (Buffer_base*)ac.ctxv()[0].object();
    obj_ptr<MemoryStream> ms = new MemoryStream();
    ms->writeBuffer(buf, nullptr);
    m_body = ms;
    return result_t();
}

result_t Message::json(Variant& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    return (new asyncConsumeBody(this, [this, &retVal](result_t n, obj_ptr<Buffer_base> data) -> result_t {
        m_bodyUsed = true;
        if (n.is_return_null() || !data)
            return result_t::return_null();
        exlib::string str;
        data->toString(str);
        retVal.setJSON(str);
        return result_t();
    }, std::move(ac)))->post(result_t());
}

result_t Message::consumeBody(std::function<result_t(result_t, obj_ptr<Buffer_base>)> fn, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    return (new asyncConsumeBody(this, std::move(fn), std::move(ac)))->post(result_t());
}

result_t Message::pack(v8::Local<v8::Value> data, AsyncHandle ac)
{
    if (ac.isSync()) {
        obj_ptr<Buffer_base> buf;
        result_t hr = msgpack_base::encode(data, buf);
        if (hr.failed())
            return hr;

        reset_memory_body()->writeBuffer(buf, nullptr);
        return result_t();
    }

    result_t ctx_hr = ac.ctx(0);
    if (ctx_hr.failed())
        return ctx_hr;

    obj_ptr<Buffer_base> buf = (Buffer_base*)ac.ctxv()[0].object();
    reset_memory_body()->writeBuffer(buf, nullptr);
    return result_t();
}

result_t Message::pack(Variant& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    return (new asyncConsumeBody(this, [this, &retVal](result_t n, obj_ptr<Buffer_base> data) -> result_t {
        if (n.is_return_null() || !data)
            return result_t::return_null();
        Buffer* buf = data.As<Buffer>();
        retVal.setMsgpack(exlib::string((const char*)buf->data(), buf->length()));
        return result_t();
    }, std::move(ac)))->post(result_t());
}

result_t Message::get_length(int64_t& retVal)
{
    if (m_body == NULL) {
        retVal = 0;
        return result_t();
    }
    return m_body->size(retVal);
}

result_t Message_base::_new(obj_ptr<Message_base>& retVal, v8::Local<v8::Object> This)
{
    retVal = new Message();
    return result_t();
}

result_t Message::end(obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    m_end = true;
    retVal = this;
    return result_t();
}

result_t Message::end(Buffer_base* data, obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    if (m_body == NULL)
        m_body = new MemoryStream();

    m_end = true;

    // the inner stream ends into its own slot (it writes itself there); the
    // message re-asserts itself so `end()` chains on the message (B3)
    obj_ptr<Stream_base> stm;
    result_t hr = m_body->end(data, stm, std::move(ac));
    retVal = this;
    return hr;
}

result_t Message::end(Buffer_base* data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    if (m_body == NULL)
        m_body = new MemoryStream();

    m_end = true;

    obj_ptr<Stream_base> stm;
    result_t hr = m_body->end(data, encoding, stm, std::move(ac));
    retVal = this;
    return hr;
}

result_t Message::end(exlib::string data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    if (m_body == NULL)
        m_body = new MemoryStream();

    m_end = true;

    obj_ptr<Stream_base> stm;
    result_t hr = m_body->end(data, encoding, stm, std::move(ac));
    retVal = this;
    return hr;
}

result_t Message::isEnded(bool& retVal)
{
    retVal = m_end;
    return result_t();
}

MemoryStream* Message::reset_memory_body()
{
    // Reuse the current body only when this message is its sole owner: a body
    // something else still holds (a JS reference) must keep its bytes.
    if (MemoryStream* ms = as_memory_stream(m_body.get())) {
        if (ms->refCount() == 1) {
            ms->clear();
            return ms;
        }
    }

    obj_ptr<MemoryStream> ms = new MemoryStream();
    m_body = ms;
    return ms;
}

result_t Message::clear()
{
    m_end = false;
    m_params.Release();
    m_value.clear();
    m_bodyStream.Release();

    // Keep a small, exclusively owned in-memory body instead of releasing it:
    // building a MemoryStream (async stream bookkeeping plus the stringstream)
    // costs more than the write that fills it, and a keep-alive connection
    // would otherwise build one per request. A larger body, or one something
    // else still holds, is released as before so an occasional big response
    // does not pin its buffer.
    static const int64_t kMaxReusedBody = 8192;
    MemoryStream* ms = as_memory_stream(m_body.get());

    if (ms && ms->refCount() == 1 && ms->buffered_size() <= kMaxReusedBody)
        ms->clear();
    else
        m_body.Release();

    return result_t();
}

result_t Message::sendTo(Stream_base* stm, Options_Message_sendTo_options* options, AsyncHandle ac)
{
    return result_t::invalid_call();
}

result_t Message::readFrom(Stream_base* stm, Options_Message_readFrom_options* options, AsyncHandle ac)
{
    return result_t::invalid_call();
}

result_t Message::get_stream(obj_ptr<Stream_base>& retVal)
{
    return result_t::invalid_call();
}

result_t Message::get_lastError(exlib::string& retVal)
{
    retVal = m_lastError;
    return result_t();
}

result_t Message::set_lastError(exlib::string newVal)
{
    m_lastError = newVal;
    return result_t();
}

static bool is_stream_event(exlib::string& ev)
{
    return ev == "data" || ev == "end" || ev == "close"
        || ev == "error" || ev == "readable";
}

result_t Message::onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func)
{
    if (type == "newListener" && is_stream_event(ev)) {
        obj_ptr<Stream_base> body;
        if (get_body(body).has_value()) {
            v8::Local<v8::Object> retVal;
            body->on(body->holder()->NewString(ev), func, retVal);
        }
    } else if (type == "removeListener" && is_stream_event(ev)) {
        obj_ptr<Stream_base> body;
        if (get_body(body).has_value()) {
            v8::Local<v8::Object> retVal;
            body->off(body->holder()->NewString(ev), func, retVal);
        }
    }

    return result_t();
}

result_t Message::clone(obj_ptr<Message_base>& retVal)
{
    // Message is an abstract base class, cannot be cloned directly
    return result_t::invalid_call();
}

result_t Message::setEncoding(exlib::string encoding, obj_ptr<Message_base>& retVal)
{
    obj_ptr<Stream_base> body;
    if (get_body(body).has_value()) {
        obj_ptr<Stream_base> r;
        body->setEncoding(encoding, r);
    }
    retVal = this;
    return result_t();
}

result_t Message::resume(obj_ptr<Message_base>& retVal)
{
    obj_ptr<Stream_base> body;
    if (get_body(body).has_value()) {
        obj_ptr<Stream_base> r;
        body->resume(r);
    }
    retVal = this;
    return result_t();
}
result_t Message::pause(obj_ptr<Message_base>& retVal)
{
    obj_ptr<Stream_base> body;
    if (get_body(body).has_value()) {
        obj_ptr<Stream_base> r;
        body->pause(r);
    }
    retVal = this;
    return result_t();
}

result_t Message::pipe(v8::Local<v8::Value> destination, PipeOptions* options, v8::Local<v8::Value>& retVal)
{
    return holder()->call_pipe(wrap(), destination, options == nullptr || options->end.value_or(true), retVal);
}

result_t Message::unpipe(Stream_base* destination)
{
    obj_ptr<Stream_base> body;
    if (get_body(body).has_value())
        body->unpipe(destination);
    return result_t();
}

void Message::copyTo(Message* target)
{
    target->m_type = m_type;
    target->m_value = m_value;
    target->m_lastError = m_lastError;
    target->m_end = m_end;

    // Clone params array
    if (m_params) {
        target->m_params = new NArray();
        int32_t len = m_params->length();
        for (int32_t i = 0; i < len; i++) {
            Variant v;
            m_params->_indexed_getter(i, v);
            target->m_params->append(v);
        }
    }

    // Clone body stream
    if (m_body) {
        int64_t pos;
        m_body->tell(pos);
        m_body->rewind();

        obj_ptr<Buffer_base> buf;
        Union_readAll_ret bodyBuf;
        result_t hr = m_body->ac_readAll(bodyBuf);

        m_body->seek(pos, fs_base::C_SEEK_SET);

        buf = std::get<obj_ptr<Buffer_base>>(bodyBuf);

        if (hr.ok() && buf) {
            obj_ptr<MemoryStream> ms = new MemoryStream();
            ms->writeBuffer(buf, nullptr);
            ms->rewind();
            target->m_body = ms;
        }
    }
}

} /* namespace fibjs */
