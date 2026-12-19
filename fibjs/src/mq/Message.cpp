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
    obj_ptr<NArray> params = m_params.load();
    if (!params) {
        obj_ptr<NArray> created = new NArray();
        {
            std::lock_guard<exlib::spinlock> lock(m_stateLock);
            params = m_params.load();
            if (!params) {
                m_params = created;
                params = created;
            }
        }
    }

    retVal = params;
    return result_t();
}

result_t Message::get_body(obj_ptr<Stream_base>& retVal)
{
    // Streaming body takes precedence over buffered body
    obj_ptr<Stream_base> bodyStream = m_bodyStream.load();
    if (bodyStream) {
        retVal = bodyStream;
        return result_t();
    }

    obj_ptr<SeekableStream_base> body = m_body.load();
    if (!body)
        return result_t::return_null();

    // Return null for empty body (Web API compatibility)
    int64_t size = 0;
    body->size(size);
    if (size == 0)
        return result_t::return_null();

    retVal = body;
    return result_t();
}

result_t Message::set_body(Stream_base* newVal)
{
    obj_ptr<SeekableStream_base> seekable;
    obj_ptr<Stream_base> stream;

    if (newVal) {
        seekable = SeekableStream_base::getInstance(newVal);
        if (!seekable)
            stream = newVal;
    }

    obj_ptr<SeekableStream_base> oldBody;
    obj_ptr<Stream_base> oldBodyStream;
    {
        std::lock_guard<exlib::spinlock> lock(m_stateLock);
        oldBody = m_body.load();
        oldBodyStream = m_bodyStream.load();
        if (seekable) {
            m_body = seekable;
            m_bodyStream = nullptr;
        } else if (stream) {
            m_body = nullptr;
            m_bodyStream = stream;
        } else {
            m_body = nullptr;
            m_bodyStream = nullptr;
        }
    }

    return result_t();
}

result_t Message::get_bodyUsed(bool& retVal)
{
    retVal = (m_bodyUsed.value() & kBodyUsed) != 0;
    return result_t();
}

result_t Message::read(int32_t bytes, obj_ptr<Buffer_base>& retVal,
    AsyncHandle ac)
{
    obj_ptr<Stream_base> bodyStream = m_bodyStream.load();
    if (bodyStream)
        return bodyStream->readBuffer(bytes, retVal, std::move(ac));

    obj_ptr<SeekableStream_base> body = m_body.load();
    if (!body)
        return result_t::return_null();

    return body->readBuffer(bytes, retVal, std::move(ac));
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
        obj_ptr<Stream_base> bodyStream = pThis->body_stream_snapshot();
        obj_ptr<SeekableStream_base> body = pThis->body_snapshot();

        // Streaming and empty bodies have no seekable storage to rewind, so a
        // single consumer reserves the body atomically before starting. Buffered
        // bodies (m_body != null) may be re-read as before.
        if (!body && !pThis->try_reserve_body_consume()) {
            init(alreadyUsed);
            return;
        }
        if (!body)
            m_reserved = true;

        if (bodyStream) {
            m_bodyStream = bodyStream;
            init(read);
        } else if (body) {
            m_body = body;
            body->rewind();
            init(read);
        } else
            init(noBody);
    }

    ~asyncConsumeBody()
    {
        if (m_reserved)
            m_pThis->cancel_body_consume_reservation();
    }

    ON_STATE(asyncConsumeBody, read)
    {
        Stream_base* body = m_bodyStream ? m_bodyStream.get() : (Stream_base*)m_body.get();
        return body->readAll(m_data, next(done));
    }

    ON_STATE(asyncConsumeBody, done)
    {
        return next(m_fn(n, m_data));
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
    obj_ptr<Buffer_base> m_data;
    obj_ptr<Stream_base> m_bodyStream;
    obj_ptr<SeekableStream_base> m_body;
    bool m_reserved = false;
};

result_t Message::readAll(obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    obj_ptr<Stream_base> bodyStream = m_bodyStream.load();
    if (bodyStream)
        return bodyStream->readAll(retVal, std::move(ac));

    obj_ptr<SeekableStream_base> body = m_body.load();
    if (body) {
        body->rewind();
        return body->readAll(retVal, std::move(ac));
    }

    return result_t::return_null();
}

result_t Message::bytes(obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    return (new asyncConsumeBody(this, [this, &retVal](result_t n, obj_ptr<Buffer_base> data) -> result_t {
        mark_body_used();
        retVal = (n.is_return_null() || !data) ? new Buffer("", 0) : data;
        return result_t();
    }, std::move(ac)))->post(result_t());
}

result_t Message::blob(exlib::string type, obj_ptr<Blob_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    return (new asyncConsumeBody(this, [this, type, &retVal](result_t n, obj_ptr<Buffer_base> data) -> result_t {
        mark_body_used();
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
    obj_ptr<SeekableStream_base> body = ensure_body();

    // A memory body never blocks: finish the write here and skip the async
    // writer queue (an Event, a queued handle and a writer fiber per write)
    // that a socket-backed stream needs.
    if (MemoryStream* ms = as_memory_stream(body.get())) {
        result_t hr = ms->writeBuffer(data, nullptr);
        retVal = true;
        return hr;
    }

    // the byte count this used to return was never written (the wrapper read an
    // uninitialized slot); the Stream contract behind writeBuffer has the node
    // backpressure answer, so take it from there
    return body->write(data, retVal, std::move(ac));
}

result_t Message::write(exlib::string data, bool& retVal, AsyncHandle ac)
{
    obj_ptr<SeekableStream_base> body = ensure_body();

    if (MemoryStream* ms = as_memory_stream(body.get())) {
        result_t hr = ms->writeString(data);
        retVal = true;
        return hr;
    }

    return body->write(data, "utf8", retVal, std::move(ac));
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
        mark_body_used();
        if (n.is_return_null() || !data) { retVal = ""; return result_t(); }
        return data->toString(retVal);
    }, std::move(ac)))->post(result_t());
}

result_t Message::arrayBuffer(std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    return (new asyncConsumeBody(this, [this, &retVal](result_t n, obj_ptr<Buffer_base> data) -> result_t {
        mark_body_used();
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
    obj_ptr<SeekableStream_base> body = ms;
    obj_ptr<SeekableStream_base> oldBody;
    {
        std::lock_guard<exlib::spinlock> lock(m_stateLock);
        oldBody = m_body.load();
        m_body = body;
    }
    return result_t();
}

result_t Message::json(Variant& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    return (new asyncConsumeBody(this, [this, &retVal](result_t n, obj_ptr<Buffer_base> data) -> result_t {
        mark_body_used();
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
    obj_ptr<SeekableStream_base> body = m_body.load();
    if (!body) {
        retVal = 0;
        return result_t();
    }
    return body->size(retVal);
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
    obj_ptr<SeekableStream_base> body = ensure_body();

    m_end = true;

    // the inner stream ends into its own slot (it writes itself there); the
    // message re-asserts itself so `end()` chains on the message (B3)
    obj_ptr<Stream_base> stm;
    result_t hr = body->end(data, stm, std::move(ac));
    retVal = this;
    return hr;
}

result_t Message::end(Buffer_base* data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    obj_ptr<SeekableStream_base> body = ensure_body();

    m_end = true;

    obj_ptr<Stream_base> stm;
    result_t hr = body->end(data, encoding, stm, std::move(ac));
    retVal = this;
    return hr;
}

result_t Message::end(exlib::string data, exlib::string encoding, obj_ptr<Message_base>& retVal, AsyncHandle ac)
{
    obj_ptr<SeekableStream_base> body = ensure_body();

    m_end = true;

    obj_ptr<Stream_base> stm;
    result_t hr = body->end(data, encoding, stm, std::move(ac));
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
    // something else still holds (a JS reference) must keep its bytes. The
    // local snapshot accounts for one reference; the field itself is the other.
    obj_ptr<SeekableStream_base> body = m_body.load();
    if (MemoryStream* ms = as_memory_stream(body.get())) {
        if (ms->refCount() == 2) {
            ms->clear();
            return ms;
        }
    }

    obj_ptr<MemoryStream> ms = new MemoryStream();
    obj_ptr<SeekableStream_base> newBody = ms;
    obj_ptr<SeekableStream_base> oldBody;
    {
        std::lock_guard<exlib::spinlock> lock(m_stateLock);
        oldBody = m_body.load();
        m_body = newBody;
    }
    return ms.get();
}

result_t Message::clear()
{
    m_end = false;

    static const int64_t kMaxReusedBody = 8192;
    obj_ptr<NArray> params;
    obj_ptr<Stream_base> bodyStream;
    obj_ptr<SeekableStream_base> body;
    MemoryStream* reused = nullptr;
    {
        std::lock_guard<exlib::spinlock> lock(m_stateLock);
        params = m_params.load();
        bodyStream = m_bodyStream.load();
        body = m_body.load();
        m_params = nullptr;
        m_bodyStream = nullptr;

        // Keep a small, exclusively owned in-memory body instead of releasing
        // it: building a MemoryStream (async stream bookkeeping plus the
        // stringstream) costs more than the write that fills it, and a
        // keep-alive connection would otherwise build one per request. A
        // larger body, or one something else still holds, is released as
        // before so an occasional big response does not pin its buffer. The
        // local snapshot is one reference; the field is the other when the
        // message owns the stream exclusively. The reference count and size
        // reads are pure memory, so the decision stays inside the leaf lock.
        MemoryStream* ms = as_memory_stream(body.get());
        if (ms && ms->refCount() == 2 && ms->buffered_size() <= kMaxReusedBody)
            reused = ms;
        else
            m_body = nullptr;
    }

    m_value.clear();
    if (reused)
        reused->clear();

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
    target->m_value = m_value;
    target->m_lastError = m_lastError;
    target->m_end = m_end;

    // Clone params array
    obj_ptr<NArray> params = m_params.load();
    if (params) {
        obj_ptr<NArray> copied = new NArray();
        int32_t len = params->length();
        for (int32_t i = 0; i < len; i++) {
            Variant v;
            params->_indexed_getter(i, v);
            copied->append(v);
        }
        obj_ptr<NArray> oldParams;
        {
            std::lock_guard<exlib::spinlock> lock(target->m_stateLock);
            oldParams = target->m_params.load();
            target->m_params = copied;
        }
    }

    // Clone body stream
    obj_ptr<SeekableStream_base> body = m_body.load();
    if (body) {
        int64_t pos;
        body->tell(pos);
        body->rewind();

        obj_ptr<Buffer_base> buf;
        obj_ptr<Buffer_base> bodyBuf;
        result_t hr = body->ac_readAll(bodyBuf);

        body->seek(pos, fs_base::C_SEEK_SET);

        buf = bodyBuf;

        if (hr.ok() && buf) {
            obj_ptr<MemoryStream> ms = new MemoryStream();
            ms->writeBuffer(buf, nullptr);
            ms->rewind();
            obj_ptr<SeekableStream_base> newBody = ms;
            obj_ptr<SeekableStream_base> oldBody;
            {
                std::lock_guard<exlib::spinlock> lock(target->m_stateLock);
                oldBody = target->m_body.load();
                target->m_body = newBody;
            }
        }
    }
}

} /* namespace fibjs */
