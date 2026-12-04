/*
 * AsyncStream.h
 *
 *  Created on: Jun 15, 2025
 *      Author: lion
 */

#pragma once

#include "ifs/io.h"
#include "TextEncoder.h"
#include "Buffer.h"
#include "StringBuffer.h"
#include "StreamReader.h"
#include "Isolate.h"
#include "Fiber.h"
#include "Event.h"
#include "Runtime.h"
#include <list>
#include <memory>

namespace fibjs {

class AsyncStreamReader;

// Non-template base class holding readable mode state,
// so AsyncStreamReader can access it via m_this pointer without templates
class AsyncStreamBase {
public:
    // Read state
    bool m_readable = false;
    bool m_paused = false;
    bool m_ended = false;
    bool m_finished = false;
    bool m_openEmitted = false;

    // Stream lifecycle state
    bool m_readEnded = false;
    bool m_writeFinished = false;
    bool m_destroyed = false;
    bool m_autoDestroy = true;
    bool m_allowHalfOpen = false;
    exlib::atomic m_closeEmitted = 0;

    void emitClose(Stream_base* stream, bool hadError = false)
    {
        if (m_closeEmitted.CompareAndSwap(0, 1) != 0)
            return;

        // Node.js passes hadError to the close listener (true when the stream
        // is closed because of an error). The Variant overload marshals the
        // argument across threads on its own.
        Variant arg = hadError;
        stream->_emit("close", arg);
    }

    exlib::spinlock m_lock;
    std::list<obj_ptr<Buffer_base>> m_pendingQueue;
    size_t m_totalBytes = 0;
    size_t m_highWaterMark = 16384;
    obj_ptr<TextDecoder> m_decoder;
    AsyncStreamReader* reader = nullptr;

    // ValueHolder and isolate for async reader, managed by AsyncStream on JS thread
    Isolate* m_streamIsolate = nullptr;
    obj_ptr<ValueHolder> m_streamHolder;

    // Write queue state (all protected by m_writeLock)
    exlib::spinlock m_writeLock;
    std::list<AsyncHandle> m_writeQueue;
    size_t m_writeBytes = 0;
    size_t m_writeHighWaterMark = 16384;
    bool m_needDrain = false;

    static size_t roundUpPow2(size_t n)
    {
        n--;
        n |= n >> 1;
        n |= n >> 2;
        n |= n >> 4;
        n |= n >> 8;
        n |= n >> 16;
        n++;
        return n;
    }
};

class AsyncStreamResume {
public:
    explicit AsyncStreamResume(AsyncHandle& ev)
        : m_ev(std::move(ev))
    {
    }

    ~AsyncStreamResume()
    {
        finish(result_t(), false);
    }

    AsyncStreamResume(const AsyncStreamResume&) = delete;
    AsyncStreamResume& operator=(const AsyncStreamResume&) = delete;

    void commit(result_t v)
    {
        finish(v, true);
    }

private:
    void finish(result_t v, bool do_post)
    {
        if (!m_ev)
            return;

        if (do_post)
            m_ev.apost(v); // 投递即移交：handle 自行置空
        else
            m_ev = nullptr; // 丢弃：不投递，仅清空（borrowed，不删）
    }

private:
    AsyncHandle m_ev;
};

class AsyncStreamReader : public AsyncState {
public:
    enum WaitReason {
        kWaitStart,
        kWaitDelivery,
        kWaitResume,
        kWaitDrain,
        kWaitNone
    };

    enum WakeToken {
        kWakeStart = 0x10000,
        kWakeResume,
        kWakeDrain,
        kWakeDeliveryDone
    };

    // The wake tokens ride the value channel like every other protocol signal
    // (the bridge codes with named constructions): park() hands the ticket back
    // with the token it was issued under, and the wake side posts the token as
    // a value. 0x10000 is above every error code, so the default `!=` compare
    // still tells a wake from an error.
    static result_t wake_token(int32_t token)
    {
        return result_t(token);
    }

    AsyncStreamReader(Stream_base* pThis, AsyncStreamBase* base)
        : AsyncState(NULL)
        , m_this(pThis)
        , m_base(base)
        , m_isolate(base->m_streamIsolate)
        , m_wait(kWaitStart)
    {
        init(wait);
    }

    ~AsyncStreamReader()
    {
        m_base->reader = nullptr;
        m_base->m_streamHolder.Release();
        m_this->isolate_unref();
    }

    void start()
    {
        m_this->isolate_ref();
        apost(wake_token(kWakeStart));
    }

    void request_resume()
    {
        wake(kWakeResume);
    }

    void request_drain()
    {
        wake(kWakeDrain);
    }

    // 唤醒等待中的读循环：消费它挂出的票；票不在（读循环未挂起）时记下待处理
    // 唤醒，由下一次挂票时回投，避免丢唤醒。
    void wake(int32_t token)
    {
        // 锁内取、锁外投（投递会运行续体，不能持锁）
        AsyncHandle ticket;
        m_ticket_lock.lock();
        ticket = std::move(m_ticket);
        m_ticket_lock.unlock();

        if (ticket)
            ticket.apost(wake_token(token));
        else
            m_pendingWake.store(token);
    }

    ON_STATE(AsyncStreamReader, recv)
    {
        return m_this->readBuffer(-1, m_buf, next(event));
    }

    ON_STATE(AsyncStreamReader, wait)
    {
        bool matched = false;

        switch (m_wait) {
        case kWaitStart:
            matched = (n.is(kWakeStart));
            break;
        case kWaitDelivery:
            matched = (n.is(kWakeDeliveryDone));
            break;
        case kWaitResume:
            matched = (n.is(kWakeResume) || n.is(kWakeStart));
            break;
        case kWaitDrain:
            matched = (n.is(kWakeDrain) || n.is(kWakeResume));
            break;
        default:
            matched = false;
            break;
        }

        if (!matched)
            return park();

        if (n.is(kWakeDeliveryDone) && m_base->m_paused) {
            m_wait = kWaitResume;
            return park();
        }
        m_wait = kWaitNone;
        return next(recv);
    }

    ON_STATE(AsyncStreamReader, auto_destroy_done)
    {
        m_base->emitClose(m_this);
        return next();
    }

    ON_STATE(AsyncStreamReader, event)
    {
        if (m_isolate->is_terminating()) {
            m_base->m_readEnded = true;
            m_base->m_ended = true;
            if (!m_base->m_destroyed)
                m_base->m_destroyed = true;
            return m_this->close(next(auto_destroy_done));
        }

        if (n.is_return_null()) {
            m_base->m_readEnded = true;
            m_base->m_ended = true;
            m_this->_emit("end");

            if (!m_base->m_allowHalfOpen && !m_base->m_writeFinished) {
                m_base->m_writeFinished = true;
                m_base->m_finished = true;
                m_this->_emit("finish");
            }

            if (m_base->m_autoDestroy && m_base->m_writeFinished && !m_base->m_destroyed) {
                m_base->m_destroyed = true;
                return m_this->close(next(auto_destroy_done));
            }
            return next();
        }

        if (m_base->m_readable) {
            exlib::string buf;
            std::get<obj_ptr<Buffer_base>>(m_buf)->toString(buf);

            bool isFull;
            m_base->m_lock.lock();
            m_base->m_pendingQueue.push_back(std::get<obj_ptr<Buffer_base>>(m_buf));
            m_base->m_totalBytes += buf.length();
            isFull = m_base->m_totalBytes >= m_base->m_highWaterMark;
            m_base->m_lock.unlock();

            m_this->_emit("readable");

            if (isFull) {
                m_wait = kWaitDrain;
                return park();
            }
            return next(recv);
        }

        m_wait = kWaitDelivery;
        m_ticket_lock.lock();
        m_ticket = next(wait);
        m_ticket_lock.unlock();

        Variant data;
        if (!m_base->m_decoder) {
            data = std::get<obj_ptr<Buffer_base>>(m_buf);
        } else {
            exlib::string str;
            m_base->m_decoder->decode(std::get<obj_ptr<Buffer_base>>(m_buf), false, str);
            data = str;
        }

        obj_ptr<Stream_base> stream = m_this;
        // 数据投递期间票面交给 resume，由 commit 在同一线程内消费
        AsyncHandle ticket;
        m_ticket_lock.lock();
        ticket = std::move(m_ticket);
        m_ticket_lock.unlock();
        std::shared_ptr<AsyncStreamResume> resume = std::make_shared<AsyncStreamResume>(ticket);
        m_isolate->sync([stream, data, resume]() mutable {
            JSFiber::EnterJsScope s;

            v8::Local<v8::Value> arg = data;
            bool retVal;
            stream->_emit("data", &arg, 1, retVal);

            resume->commit(AsyncStreamReader::wake_token(AsyncStreamReader::kWakeDeliveryDone));
        });

        return result_t::pending();
    }

    virtual result_t error(result_t v)
    {
        if (m_isolate->is_terminating()) {
            m_base->m_readEnded = true;
            m_base->m_ended = true;
            if (!m_base->m_destroyed) {
                m_base->m_destroyed = true;
                m_base->emitClose(m_this);
            }
            return v;
        }

        // The read loop never started (m_wait is still kWaitStart): this failure
        // is the connect handoff, and the net layer's own path has already
        // delivered it (the 'error' event in the event mode, the API return
        // value otherwise). The reader only finishes the stream - close with
        // hadError, so a listener can tell a failed connect from a clean close
        // (Node.js: one 'error' plus one 'close' per failure, never two errors).
        if (m_wait == kWaitStart) {
            m_base->m_readEnded = true;
            m_base->m_ended = true;
            if (!m_base->m_destroyed) {
                m_base->m_destroyed = true;
                m_base->emitClose(m_this, true);
            }
            return v;
        }

        if (v.is(CALL_E_BAD_FILE) || v.is(CALL_E_INVALID_CALL)
            || v.is(CALL_E_NETNAME_DELETED) || v.is(CALL_E_CLOSED_SOCKET)) {
            m_base->m_readEnded = true;
            m_base->m_ended = true;
            m_this->_emit("end");

            if (!m_base->m_destroyed) {
                m_base->m_destroyed = true;
                m_base->emitClose(m_this);
            }
            return v;
        }

        if (v.is(CALL_E_TIMEOUT)) {
            obj_ptr<Stream_base> stream = m_this;
            m_isolate->sync([stream]() {
                JSFiber::EnterJsScope s;
                stream->_emit("timeout");
            });
            next(recv);
            return result_t::pending();
        }

        obj_ptr<Stream_base> stream = m_this;
        // The description rides with the value into the emit fiber.
        m_isolate->sync([stream, v]() {
            JSFiber::EnterJsScope s;

            v8::Local<v8::Value> err = FillError(v);
            bool retVal;
            stream->_emit("error", &err, 1, retVal);
        });

        return v;
    }

private:
    // 挂票等待唤醒（wait 状态）：票据存回 m_ticket，由唤醒方消费；
    // 若期间已有待处理唤醒，立即把它作为一次回投发出去。
    result_t park()
    {
        m_ticket_lock.lock();
        m_ticket = next(wait);
        m_ticket_lock.unlock();

        int32_t pending = m_pendingWake.exchange(0);
        if (pending) {
            AsyncHandle ticket;
            m_ticket_lock.lock();
            ticket = std::move(m_ticket);
            m_ticket_lock.unlock();

            if (ticket)
                ticket.apost(wake_token(pending));
        }
        return result_t::pending();
    }

private:
    Isolate* m_isolate;
    obj_ptr<Stream_base> m_this;
    AsyncStreamBase* m_base;
    Stream_base::Union_readBuffer_ret m_buf;
    WaitReason m_wait;
    // 票据槽：handle 非平凡可复制，无法放进 std::atomic，改用 spinlock 保护。
    // 取票在锁内、投递在锁外（投递会运行续体，不能持锁）。
    exlib::spinlock m_ticket_lock;
    AsyncHandle m_ticket;
    std::atomic<int32_t> m_pendingWake { 0 };
};

template <typename T>
class AsyncStream : public T, public AsyncStreamBase {
public:
    // the return union of Stream.read, declared by the IDL in Stream_base; the
    // base is dependent, so the name needs the typename prefix
    typedef typename T::Union_read_ret read_ret_t;
    typedef typename T::Union_readBuffer_ret read_buffer_ret_t;
    typedef typename T::Union_readAll_ret read_all_ret_t;
    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func)
    {
        if (!m_openEmitted) {
            int32_t fd = -1;
            this->get_fd(fd);
            if (fd >= 0) {
                m_openEmitted = true;
                this->_emit("open", Variant(fd));
            }
        }

        if (ev == "data")
            startRecvStream();
        else if (ev == "readable") {
            m_readable = true;
            startRecvStream();
        } else if (ev == "connect")
            m_connect_event = true;

        return result_t();
    }

    // Stream_base
    class AsyncReadVariant : public AsyncState {
    public:
        AsyncReadVariant(AsyncStream<T>* pThis, int32_t bytes, read_ret_t& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_bytes(bytes)
            , m_retVal(retVal)
        {
            init(doRead);
        }

        ON_STATE(AsyncReadVariant, doRead)
        {
            return m_pThis->readBuffer(m_bytes, m_buf, next(done));
        }

        ON_STATE(AsyncReadVariant, done)
        {
            if (n.is_return_null())
                return next(result_t::return_null());

            if (!m_pThis->m_decoder) {
                m_retVal = std::get<obj_ptr<Buffer_base>>(m_buf);
            } else {
                exlib::string str;
                m_pThis->m_decoder->decode(std::get<obj_ptr<Buffer_base>>(m_buf), true, str);
                m_retVal = str;
            }
            return next(0);
        }

    private:
        AsyncStream<T>* m_pThis;
        int32_t m_bytes;
        read_ret_t& m_retVal;
        read_buffer_ret_t m_buf;
    };

    virtual result_t read(int32_t bytes, read_ret_t& retVal, AsyncHandle ac)
    {
        // 受控同步快路径（C 类例外，见审计报告 §3-C）：readable 模式下先看
        // 待读队列，命中就同步返回（未命中也是同步的“暂无数据”语义）；只有
        // 非 readable 流才进下面的 async 相位。NOSYNC 时第二次进入只多做
        // 一次空队列检查。
        if (m_readable) {
            m_lock.lock();

            if (m_pendingQueue.empty()) {
                m_lock.unlock();
                return result_t::return_null();
            }

            // read(n) with n > 0: check if enough bytes buffered
            if (bytes > 0) {
                if ((size_t)bytes > m_totalBytes) {
                    // not enough data, auto-grow highWaterMark if needed
                    if ((size_t)bytes > m_highWaterMark)
                        m_highWaterMark = roundUpPow2(bytes);
                    m_lock.unlock();
                    return result_t::return_null();
                }
            }

            bool wasFull = m_totalBytes >= m_highWaterMark;
            obj_ptr<Buffer_base> buf;

            if (bytes <= 0) {
                if (m_pendingQueue.size() == 1) {
                    buf = m_pendingQueue.front();
                } else {
                    exlib::string all;
                    for (auto& b : m_pendingQueue) {
                        exlib::string s;
                        b->toString(s);
                        all.append(s);
                    }
                    buf = new Buffer(all.c_str(), all.length());
                }
                m_pendingQueue.clear();
                m_totalBytes = 0;
            } else {
                // read(n): take exactly n bytes
                exlib::string result;
                size_t remaining = bytes;
                while (remaining > 0 && !m_pendingQueue.empty()) {
                    obj_ptr<Buffer_base> front = m_pendingQueue.front();
                    exlib::string s;
                    front->toString(s);

                    if (s.length() <= remaining) {
                        result.append(s);
                        remaining -= s.length();
                        m_pendingQueue.pop_front();
                    } else {
                        result.append(s.c_str(), remaining);
                        m_pendingQueue.front() = new Buffer(
                            s.c_str() + remaining, s.length() - remaining);
                        remaining = 0;
                    }
                }
                m_totalBytes -= bytes;
                buf = new Buffer(result.c_str(), result.length());
            }

            m_lock.unlock();

            if (!this->m_decoder) {
                retVal = buf;
            } else {
                exlib::string str;
                this->m_decoder->decode(buf, false, str);
                retVal = str;
            }

            // if buffer was at/above highWaterMark, wake reader to continue
            if (wasFull && reader) {
                reader->request_drain();
            }

            return result_t();
        }

        if (ac.isSync())
            return result_t::nosync();

        (new AsyncReadVariant(this, bytes, retVal, std::move(ac)))->apost(result_t());
        return result_t::pending();
    }

    // Async state machine for readAll: loop readBuffer(-1) until EOF
    class AsyncReadAll : public AsyncState {
    public:
        AsyncReadAll(AsyncStream<T>* pThis, read_all_ret_t& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_retVal(retVal)
        {
            init(doRead);
        }

        ON_STATE(AsyncReadAll, doRead)
        {
            return m_pThis->readBuffer(-1, m_chunk, next(process));
        }

        ON_STATE(AsyncReadAll, process)
        {
            if (n.is_return_null()) {
                if (m_buf.size() == 0)
                    return next(result_t::return_null());
                m_retVal = m_buf.buffer();
                return next(0);
            }
            if (std::get<obj_ptr<Buffer_base>>(m_chunk)) {
                Buffer* b = (Buffer*)std::get<obj_ptr<Buffer_base>>(m_chunk).get();
                m_buf.append((const char*)b->data(), (int32_t)b->length());
                m_chunk = obj_ptr<Buffer_base>();
            }
            return next(doRead);
        }

    private:
        AsyncStream<T>* m_pThis;
        read_all_ret_t& m_retVal;
        read_buffer_ret_t m_chunk;
        // Chunks are collected and merged once at the end: appending into a single
        // growing exlib::string reallocates and copies the whole prefix on every
        // append, which is O(n^2) for streams that hand back small pieces (a
        // chunked HTTP body is one HTTP chunk per read).
        StringBuffer m_buf;
    };

    virtual result_t readAll(read_all_ret_t& retVal, AsyncHandle ac)
    {
        if (ac.isSync())
            return result_t::nosync();

        (new AsyncReadAll(this, retVal, std::move(ac)))->apost(result_t());
        return result_t::pending();
    }

    virtual result_t setEncoding(exlib::string encoding, obj_ptr<Stream_base>& retVal)
    {
        this->m_encoding = encoding;
        this->m_decoder = new TextDecoder(encoding, false, false);
        retVal = this;
        return result_t();
    }

    virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac)
    {
        return static_cast<T*>(this)->writeBuffer(data, std::move(ac));
    }

    // String form of writeBuffer(): the string is decoded as utf8 once, in the
    // async phase, and the Buffer implementation does the write (every write
    // implementation keeps the buffer alive through its own async state).
    virtual result_t writeBuffer(exlib::string data, AsyncHandle ac)
    {
        if (ac.isSync())
            return result_t::nosync();

        obj_ptr<Buffer_base> buf;

        result_t hr = Buffer_base::from(data, "utf8", buf);
        if (hr.failed())
            return hr;

        return static_cast<T*>(this)->writeBuffer(buf, std::move(ac));
    }

    // Enqueue buffer into write queue during sync phase. The completion event
    // travels in m_ctx[2] with the other parameters: m_ctxo is the
    // callback-style return-value slot, never a parameter carrier
    // (plans/async-phase-discipline-audit-2026-10-05.md §3-G).
    result_t enqueueWrite(Buffer_base* data, bool& retVal, AsyncHandle ac)
    {
        ac.ctxv().resize(3);
        ac.ctxv()[0] = data;
        ac.ctxv()[2] = new Event();

        int32_t len;
        data->get_length(len);

        bool needStartWriter;
        m_writeLock.lock();
        m_writeBytes += len;
        bool backpressure = (m_writeBytes >= m_writeHighWaterMark);
        if (backpressure)
            m_needDrain = true;
        needStartWriter = (m_writer == nullptr);
        if (needStartWriter)
            m_writer = new AsyncStreamWriter(this);
        // The ctx slot must be complete *before* the handle enters the queue:
        // the writer consumes the event (and its ctx) as soon as it is started.
        ac.ctxv()[1] = !backpressure;
        m_writeQueue.push_back(std::move(ac));
        m_writeLock.unlock();

        if (needStartWriter)
            m_writer->start();

        return result_t::nosync();
    }

    virtual result_t write(Buffer_base* data, bool& retVal, AsyncHandle ac)
    {
        if (ac.isSync())
            return enqueueWrite(data, retVal, std::move(ac));

        Event_base* ev = ac.ctxv().size() > 2 ? Event_base::getInstance(ac.ctxv()[2].object()) : NULL;

        if (ev == NULL) {
            retVal = true;
            return static_cast<T*>(this)->writeBuffer(data, std::move(ac));
        }

        retVal = ac.ctxv()[1].boolVal();
        ev->set();
        return result_t::pending();
    }

    virtual result_t write(Buffer_base* data, exlib::string encoding, bool& retVal, AsyncHandle ac)
    {
        if (ac.isSync())
            return enqueueWrite(data, retVal, std::move(ac));

        Event_base* ev = ac.ctxv().size() > 2 ? Event_base::getInstance(ac.ctxv()[2].object()) : NULL;

        if (ev == NULL) {
            retVal = true;
            return static_cast<T*>(this)->writeBuffer(data, std::move(ac));
        }

        retVal = ac.ctxv()[1].boolVal();
        ev->set();
        return result_t::pending();
    }

    virtual result_t write(exlib::string data, exlib::string encoding, bool& retVal, AsyncHandle ac)
    {
        if (ac.isSync()) {
            obj_ptr<Buffer_base> buf;
            result_t hr = Buffer_base::from(data, encoding, buf);
            if (hr.failed())
                return hr;
            return enqueueWrite(buf, retVal, std::move(ac));
        }

        Event_base* ev = ac.ctxv().size() > 2 ? Event_base::getInstance(ac.ctxv()[2].object()) : NULL;

        if (ev == NULL) {
            obj_ptr<Buffer_base> buf;
            result_t hr = Buffer_base::from(data, encoding, buf);
            if (hr.failed())
                return hr;
            retVal = true;
            return static_cast<T*>(this)->writeBuffer(buf, std::move(ac));
        }

        retVal = ac.ctxv()[1].boolVal();
        ev->set();
        return result_t::pending();
    }

    virtual result_t copyTo(Stream_base* stm, int64_t bytes, int64_t& retVal, AsyncHandle ac)
    {
        return io_base::copyStream(this, stm, bytes, retVal, std::move(ac));
    }

    virtual result_t get_writable(bool& retVal)
    {
        retVal = !m_ended;
        return result_t();
    }

    virtual result_t get_readable(bool& retVal)
    {
        retVal = !m_ended;
        return result_t();
    }

    virtual result_t get__readableState(v8::Local<v8::Object>& retVal)
    {
        Isolate* isolate = this->holder();
        v8::Local<v8::Context> context = isolate->context();
        retVal = v8::Object::New(isolate->m_isolate);
        retVal->Set(context, isolate->NewString("ended"), v8::Boolean::New(isolate->m_isolate, m_ended)).IsJust();
        return result_t();
    }

    virtual result_t get__writableState(v8::Local<v8::Object>& retVal)
    {
        Isolate* isolate = this->holder();
        retVal = v8::Object::New(isolate->m_isolate);
        return result_t();
    }

    class AsyncDestroyEmitter : public AsyncState {
    public:
        AsyncDestroyEmitter(AsyncStream<T>* pThis, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
        {
            init(doClose);
        }

        ON_STATE(AsyncDestroyEmitter, doClose)
        {
            return static_cast<T*>(m_pThis)->close(next(done));
        }

        ON_STATE(AsyncDestroyEmitter, done)
        {
            m_pThis->emitClose(m_pThis);
            return next(0);
        }

    private:
        AsyncStream<T>* m_pThis;
    };

    virtual result_t destroy(v8::Local<v8::Value> err, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
    {
        if (ac.isSync()) {
            // Idempotent: if already destroyed, return immediately
            if (m_destroyed) {
                retVal = this;
                return result_t();
            }
            m_destroyed = true;

            if (!err.IsEmpty() && !err->IsUndefined() && !err->IsNull()) {
                bool r;
                this->_emit("error", &err, 1, r);
            }
            m_ended = true;
            retVal = this;
            return result_t::nosync();
        }

        retVal = this;
        (new AsyncDestroyEmitter(this, std::move(ac)))->apost(result_t());
        return result_t::pending();
    }

    virtual result_t resume(obj_ptr<Stream_base>& retVal)
    {
        if (m_paused) {
            m_paused = false;
            if (reader) {
                object_base::isolate_ref();
                reader->request_resume();
            }
        } else {
            startRecvStream();
        }
        retVal = this;
        return result_t();
    }

    virtual result_t pause(obj_ptr<Stream_base>& retVal)
    {
        if (!m_paused && reader) {
            m_paused = true;
            object_base::isolate_unref();
        }
        retVal = this;
        return result_t();
    }

    virtual result_t pipe(v8::Local<v8::Value> destination, PipeOptions* options, v8::Local<v8::Value>& retVal)
    {
        return object_base::holder()->call_pipe(this->wrap(), destination, options == nullptr || options->end.value_or(true), retVal);
    }

    virtual result_t unpipe(Stream_base* destination)
    {
        return result_t();
    }

    // Write queue state machine: processes enqueued writes one at a time (FIFO)
    class AsyncStreamWriter : public AsyncState {
    public:
        AsyncStreamWriter(AsyncStream<T>* pThis)
            : AsyncState(NULL)
            , m_pThis(pThis)
        {
            setAsync();
            init(doWrite);
        }

        void start()
        {
            apost(result_t());
        }

        ON_STATE(AsyncStreamWriter, doWrite)
        {
            m_pThis->m_writeLock.lock();

            if (m_pThis->m_writeQueue.empty()) {
                bool needDrain = m_pThis->m_needDrain;
                m_pThis->m_needDrain = false;
                m_pThis->m_writer = nullptr;
                m_pThis->m_writeLock.unlock();

                if (needDrain)
                    m_pThis->_emit("drain");

                return next();
            }

            m_ac = std::move(m_pThis->m_writeQueue.front());
            m_pThis->m_writeQueue.pop_front();
            m_buf = (Buffer_base*)m_ac.ctxv()[0].object();
            int32_t len;
            m_buf->get_length(len);
            m_pThis->m_writeBytes -= len;
            m_pThis->m_writeLock.unlock();

            return static_cast<T*>(m_pThis)->writeBuffer(m_buf, next(write_done));
        }

        ON_STATE(AsyncStreamWriter, write_done)
        {
            Event_base::getInstance(m_ac.ctxv()[2].object())->wait(this);

            m_ac.post(n);
            m_ac = nullptr;
            m_buf.Release();
            return next(doWrite);
        }

        virtual result_t error(result_t v)
        {
            if (m_ac) {
                Event_base::getInstance(m_ac.ctxv()[2].object())->wait(this);

                m_ac.post(v);
                m_ac = nullptr;
            }
            m_buf.Release();
            return next(doWrite);
        }

    private:
        AsyncStream<T>* m_pThis;
        AsyncHandle m_ac;
        obj_ptr<Buffer_base> m_buf;
    };

    // Async state machine to emit finish + close after optional write
    class AsyncEndEmitter : public AsyncState {
    public:
        AsyncEndEmitter(AsyncStream<T>* pThis, obj_ptr<Buffer_base> data, AsyncHandle ac)
            : AsyncState(ac)
            , m_pThis(pThis)
            , m_data(data)
        {
            if (m_data)
                init(doWrite);
            else
                init(emitEvents);
        }

        ON_STATE(AsyncEndEmitter, doWrite)
        {
            return static_cast<T*>(m_pThis)->writeBuffer(m_data, next(emitEvents));
        }

        ON_STATE(AsyncEndEmitter, emitEvents)
        {
            m_pThis->m_finished = true;
            m_pThis->m_writeFinished = true;
            m_pThis->_emit("finish");

            // autoDestroy: if read side also ended (or no reader exists), close and emit close
            if (m_pThis->m_autoDestroy && (m_pThis->m_readEnded || !m_pThis->reader) && !m_pThis->m_destroyed) {
                m_pThis->m_destroyed = true;
                return static_cast<T*>(m_pThis)->close(next(autoDestroyDone));
            }
            return next(0);
        }

        ON_STATE(AsyncEndEmitter, autoDestroyDone)
        {
            m_pThis->emitClose(m_pThis);
            return next(0);
        }

    private:
        AsyncStream<T>* m_pThis;
        obj_ptr<Buffer_base> m_data;
    };

    virtual result_t end(obj_ptr<Stream_base>& retVal, AsyncHandle ac)
    {
        if (ac.isSync())
            return result_t::nosync();

        retVal = this;
        (new AsyncEndEmitter(this, nullptr, std::move(ac)))->apost(result_t());
        return result_t::pending();
    }

    virtual result_t end(Buffer_base* data, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
    {
        if (ac.isSync())
            return result_t::nosync();

        retVal = this;
        (new AsyncEndEmitter(this, data, std::move(ac)))->apost(result_t());
        return result_t::pending();
    }

    virtual result_t end(Buffer_base* data, exlib::string encoding, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
    {
        if (ac.isSync())
            return result_t::nosync();

        retVal = this;
        (new AsyncEndEmitter(this, data, std::move(ac)))->apost(result_t());
        return result_t::pending();
    }

    virtual result_t end(exlib::string data, exlib::string encoding, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
    {
        if (ac.isSync())
            return result_t::nosync();

        obj_ptr<Buffer_base> buf;
        result_t hr = Buffer_base::from(data, encoding, buf);
        if (hr.failed())
            return hr;

        retVal = this;
        (new AsyncEndEmitter(this, buf, std::move(ac)))->apost(result_t());
        return result_t::pending();
    }

    virtual result_t getReader(obj_ptr<StreamReader_base>& retVal)
    {
        retVal = new StreamReader(this);
        return result_t();
    }

    virtual result_t ref(obj_ptr<Stream_base>& retVal)
    {
        object_base::isolate_ref();
        retVal = this;
        return result_t();
    }

    virtual result_t unref(obj_ptr<Stream_base>& retVal)
    {
        object_base::isolate_unref();
        retVal = this;
        return result_t();
    }

public:
    // Start async read stream, called when "data" event is listened or resume() is called
    // Decrements m_state by 1, only executed once via m_recvStarted guard
    void startRecvStream()
    {
        // Ensure only executed once
        if (m_recvStarted.CompareAndSwap(0, 1) != 0)
            return;

        // Only create reader when m_state <= 2, meaning either:
        // - m_state was 1 (non-socket / already-connected stream), or
        // - startConnectEvent already ran (Socket, m_state went from 3 to 2)
        // For naked unconnected sockets (m_state=3, no connect called),
        // skip creation to allow GC. startConnectEvent will create it later
        // if connect() is called.
        if (m_state.value() <= 2) {
            m_streamIsolate = this->holder();
            m_streamHolder = new ValueHolder(this->wrap());

            // Create reader BEFORE atomic decrement so that when on_connected()
            // on the ev thread sees state==0, the reader pointer write is
            // guaranteed visible via the full barrier of m_state.dec().
            reader = new AsyncStreamReader(this, this);
        }

        if (m_state.dec() == 0)
            reader->start();
    }

    void startConnectEvent()
    {
        if (m_connectStarted.CompareAndSwap(0, 1) != 0)
            return;

        // If startRecvStream already ran but skipped reader creation because
        // m_state was 3, create reader now. This only happens when user calls
        // on('data') before connect() on a manually-created Socket, so this
        // code runs in Socket::connect's sync phase with V8 context available.
        if (m_state.value() <= 2 && !reader) {
            m_streamIsolate = this->holder();
            m_streamHolder = new ValueHolder(this->wrap());
            reader = new AsyncStreamReader(this, this);
        }

        if (m_state.dec() == 0)
            reader->start();
    }

    // Called when connection is established (for Socket)
    // Decrements m_state by 1
    // err: 0 = success, other = error code
    void on_connected(result_t err = result_t())
    {
        if (m_state.dec() == 0) {
            if (err.ok()) {
                reader->start();
            } else {
                reader->apost(err);
            }
        }
    }

protected:
    exlib::string m_encoding;
    // Stream state as counter:
    // 0 = ready to start async read (all conditions met)
    // 1 = waiting for one condition (either startRecvStream or setConnected)
    // 2 = waiting for two conditions (both startRecvStream and setConnected needed)
    exlib::atomic m_state = 1; // default: 1 (only need startRecvStream for non-socket streams)
    exlib::atomic m_recvStarted = 0; // guard to ensure startRecvStream only runs once
    exlib::atomic m_connectStarted = 0; // guard to ensure startConnectEvent only runs once
    bool m_connect_event = false;
    AsyncStreamWriter* m_writer = nullptr; // write queue state machine (protected by m_writeLock)
};

}
