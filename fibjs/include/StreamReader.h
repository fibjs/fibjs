/*
 * StreamReader.h
 *
 *  Created on: Feb 28, 2026
 *      Author: lion
 */

#pragma once

#include "ifs/StreamReader.h"
#include "ifs/Stream.h"
#include "Buffer.h"
#include "Fiber.h"

namespace fibjs {

class StreamReader : public StreamReader_base {
public:
    StreamReader(Stream_base* stream)
        : m_stream(stream)
    {
    }

public:
    // StreamReader_base
    class AsyncRead : public AsyncState {
    public:
        AsyncRead(StreamReader* reader, obj_ptr<Stream_base> stream, obj_ptr<ReadType>& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_reader(reader)
            , m_stream(stream)
            , m_retVal(retVal)
        {
            init(doRead);
        }

        ON_STATE(AsyncRead, doRead)
        {
            if (!m_stream)
                return result_t::closed();
            return m_stream->readBuffer(-1, m_buf, next(done));
        }

        ON_STATE(AsyncRead, done)
        {
            m_retVal = new ReadType();
            obj_ptr<Buffer_base> buf = m_buf;
            if (n.is_return_null() || !buf) {
                m_retVal->done = true;
                m_retVal->value = new Buffer();
                m_reader->resolve_closed();
            } else {
                m_retVal->done = false;
                m_retVal->value = buf;
            }
            return next(0);
        }

    private:
        obj_ptr<StreamReader> m_reader;
        obj_ptr<Stream_base> m_stream;
        obj_ptr<ReadType>& m_retVal;
        obj_ptr<Buffer_base> m_buf;
    };

    virtual result_t read(obj_ptr<ReadType>& retVal, AsyncHandle ac)
    {
        if (ac.isSync())
            return result_t::nosync();

        obj_ptr<Stream_base> stream = m_stream.load();
        if (!stream)
            return result_t::invalid_call();

        return (new AsyncRead(this, stream, retVal, std::move(ac)))->post(result_t());
    }

    virtual result_t releaseLock()
    {
        m_stream = nullptr;
        return result_t();
    }

    class AsyncCancel : public AsyncState {
    public:
        AsyncCancel(StreamReader* reader, AsyncHandle ac)
            : AsyncState(ac)
            , m_reader(reader)
        {
            init(doClose);
        }

        ON_STATE(AsyncCancel, doClose)
        {
            m_stream = m_reader->m_stream.load();
            if (!m_stream)
                return next(0);

            return m_stream->close(next(done));
        }

        ON_STATE(AsyncCancel, done)
        {
            m_reader->m_stream = nullptr;
            m_stream = nullptr;
            m_reader->resolve_closed();
            return next(0);
        }

    private:
        obj_ptr<StreamReader> m_reader;
        obj_ptr<Stream_base> m_stream;
    };

    virtual result_t cancel(exlib::string reason, AsyncHandle ac)
    {
        if (ac.isSync())
            return result_t::nosync();

        if (!m_stream.load())
            return result_t();

        return (new AsyncCancel(this, std::move(ac)))->post(result_t());
    }

    virtual result_t get_closed(v8::Local<v8::Promise>& retVal)
    {
        Isolate* isolate = holder();
        if (!isolate)
            return result_t::invalid_call();

        if (m_closed_promise.IsEmpty()) {
            v8::Local<v8::Context> context = isolate->context();
            v8::Local<v8::Promise::Resolver> resolver;
            if (!v8::Promise::Resolver::New(context).ToLocal(&resolver))
                return result_t(CALL_E_JAVASCRIPT);
            m_closed_resolver.Reset(isolate->m_isolate, resolver);
            m_closed_promise.Reset(isolate->m_isolate, resolver->GetPromise());
        }

        retVal = m_closed_promise.Get(isolate->m_isolate);
        return result_t();
    }

private:
    void resolve_closed()
    {
        Isolate* isolate = holder();
        if (!isolate)
            return;

        obj_ptr<StreamReader> pThis(this);
        isolate->sync([pThis, isolate]() {
            JSFiber::EnterJsScope s;

            if (!pThis->m_closed_resolver.IsEmpty()) {
                v8::Local<v8::Promise::Resolver> resolver = pThis->m_closed_resolver.Get(isolate->m_isolate);
                v8::Local<v8::Context> context = isolate->context();
                resolver->Resolve(context, v8::Undefined(isolate->m_isolate)).FromMaybe(false);
                pThis->m_closed_resolver.Reset();
            }
        });
    }

private:
    shared_ptr<Stream_base> m_stream;
    v8::Global<v8::Promise::Resolver> m_closed_resolver;
    v8::Global<v8::Promise> m_closed_promise;
};

} // namespace fibjs
