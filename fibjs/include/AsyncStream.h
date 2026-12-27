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
#include "EventScope.h"
#include "Runtime.h"
#include <list>
#include <memory>
#include <mutex>

namespace fibjs {

class AsyncStreamReader;

// Emits the stream 'connect' event through the standard pipeline (EventInfo +
// post). Defined in src/base/EventEmitter.cpp so this header does not have to
// pull in EventInfo.h.
void emit_connect_event(object_base* obj);

// Non-template base class holding readable mode state,
// so AsyncStreamReader can access it via m_this pointer without templates
class AsyncStreamBase {
public:
    ~AsyncStreamBase()
    {
        obj_ptr<EventScope> scope = m_streamScope.load();
        if (scope && !scope->closed())
            scope->cancel();
    }

    virtual bool allowEventScope()
    {
        return true;
    }

    // Stream implementations that own their full event/lifecycle state machine
    // (HTTP/2) turn off the generic reader/end lifecycle branches; the base
    // class then only performs transport glue (read queue, shutdownWrite).
    virtual bool ownsCloseLifecycle()
    {
        return false;
    }

    // Background open transaction state. A stream returned before its open
    // completes marks itself pending so listener registration does not probe
    // get_fd()/emit 'open' early; the open completion reports the result
    // through completeBackgroundOpen().
    exlib::atomic m_openPending = 0;

    bool isOpenPending() const
    {
        return m_openPending.value() != 0;
    }

    virtual bool isOpenReady(int32_t& fd)
    {
        return false;
    }

    virtual void onOpenEventPosted()
    {
    }

    virtual void beginBackgroundOpen()
    {
    }

    virtual bool completeBackgroundOpen(result_t hr, int32_t fd)
    {
        return false;
    }

    virtual void cancelBackgroundOpenPhase()
    {
    }

    void ensureStreamScope(Stream_base* stream)
    {
        obj_ptr<EventScope> current = m_streamScope.load();
        if (current && !current->closed())
            return;

        object_base* target = static_cast<object_base*>(stream);
        Isolate* isolate = target->get_holder();
        if (!isolate || !isolate->m_isolate || Isolate::safe_current() != isolate)
            return;
        // Emit mode requires the JS wrapper whose event table receives the
        // events. An async connect phase can run after the caller dropped the
        // returned socket and the wrapper was collected; there is nobody left
        // to deliver to, so skip the scope instead of reporting a failed root.
        if (!target->hasJSHandle())
            return;

        obj_ptr<EventScope> scope = EventScope::start(target, EventScope::DeliveryMode::Emit);
        if (scope)
            m_streamScope = scope;
    }

    void finishStreamScope()
    {
        obj_ptr<EventScope> scope = m_streamScope.load();
        if (scope && !scope->closed())
            scope->finish();
    }

    // Optional generic event delivery hooks. Return true when the stream
    // implementation owns ordered delivery of this event (for example an
    // HTTP/2 stream enqueues it into its session event queue); false keeps the
    // default EventScope/post delivery below.
    virtual bool deliverEvent(Stream_base* stream, const exlib::string& ev,
        Variant* args, int32_t argCount,
        const std::function<void()>& on_done, result_t& hr)
    {
        return false;
    }
    virtual bool deliverError(Stream_base* stream, result_t err,
        bool only_if_listened, result_t& hr)
    {
        return false;
    }

    result_t postStreamEvent(Stream_base* stream, exlib::string ev,
        Variant* args = nullptr, int32_t argCount = 0)
    {
        result_t hr;
        std::function<void()> no_on_done;
        if (deliverEvent(stream, ev, args, argCount, no_on_done, hr))
            return hr;

        obj_ptr<EventScope> scope = m_streamScope.load();
        if (scope && !scope->closed()) {
            hr = scope->post(ev, args, argCount);
            if (hr.ok() || scope->cancelled())
                return hr;
            // The scope may have finished between the closed() check and
            // enqueue_event(); fall back to direct delivery instead of
            // dropping the event.
        }
        return stream->post(std::move(ev), args, argCount);
    }

    result_t postStreamError(Stream_base* stream, result_t err,
        bool only_if_listened = false)
    {
        result_t hr;
        if (deliverError(stream, err, only_if_listened, hr))
            return hr;

        obj_ptr<EventScope> scope = m_streamScope.load();
        if (scope && !scope->closed()) {
            hr = scope->post_error(err, only_if_listened);
            if (hr.ok() || scope->cancelled())
                return hr;
        }
        return stream->post_error(std::move(err), only_if_listened);
    }

    void emitConnect(Stream_base* stream)
    {
        obj_ptr<EventScope> scope = m_streamScope.load();
        if (scope && !scope->closed()) {
            scope->post("connect");
            return;
        }
        emit_connect_event(static_cast<object_base*>(stream));
    }

    // Read state
    //
    // m_ended is also written by the reader thread (EOF/close) while the JS
    // fiber reads it through writable/readable, so it is an atomic as well.
    bool m_readable = false;
    // pause()/resume() write this on the JS thread while the reader's wait
    // state reads it on its pool thread.
    exlib::atomic m_paused = 0;
    exlib::atomic m_ended = 0;
    bool m_finished = false;
    exlib::atomic m_openEmitted = 0;

    // Stream lifecycle state
    //
    // These flags are written from more than one thread - the JS fiber runs
    // end()/close()/destroy(), while the reader state machine and the transport
    // callbacks run on pool/ev/uv threads - so they are atomics. A plain bool
    // here means the reader's "the peer finished" decision can be missed by the
    // end() machine, which then writes a payload into an already shut down
    // stream (end(data) racing with the peer's FIN).
    exlib::atomic m_readEnded = 0;
    exlib::atomic m_writeFinished = 0;
    exlib::atomic m_destroyed = 0;
    bool m_autoDestroy = true;
    bool m_allowHalfOpen = false;
    exlib::atomic m_closeEmitted = 0;
    exlib::atomic m_finishEmitted = 0;
    // Set once the handle is given up (emitClose() or a close() implementation
    // that releases the keepalive itself). A later ref() has nothing to keep
    // alive, so it must not take the entry back.
    exlib::atomic m_keepAliveClosed = 0;

    // Transport lifecycle, owned by the net/TLS layers. They live here rather
    // than in AsyncStream<T> because the reader's error handler has to tell a
    // connect handoff (the net layer already emitted the failure) from a real
    // read error (nobody did).
    bool m_needsConnect = false; // establish a transport before reading
    exlib::atomic m_connected = 0; // transport connected / handshake done
    shared_ptr<EventScope> m_streamScope;

    // Claim the "destroy once" transition. Several threads can reach an
    // autoDestroy decision at the same time (the reader on EOF, the end()
    // machine once the write side drained, destroy()), and only the winner may
    // run close(): a read-then-write pair would let two of them through.
    bool claimDestroyed()
    {
        return m_destroyed.CompareAndSwap(0, 1) == 0;
    }

    void emitClose(Stream_base* stream, bool hadError = false)
    {
        if (m_closeEmitted.CompareAndSwap(0, 1) != 0)
            return;

        // The handle is gone: end the liveness an explicit .ref() asked for.
        // Without this the keepalive entry has no release point (the reader
        // that would have balanced it does not exist on a stream that never
        // read), so a closed stream pinned the process forever.
        endKeepAlive(stream);

        // Node.js passes hadError to the close listener (true when the stream
        // is closed because of an error). The Variant overload marshals the
        // argument across threads on its own.
        Variant arg = hadError;
        postStreamEvent(stream, "close", &arg, 1);
        finishStreamScope();
    }

    // Ends the liveness an explicit .ref() asked for, on the object the stream
    // state belongs to. Liveness is booked on object_base while the "closed"
    // flag lives here, so both halves of the lifecycle meet in one place:
    // emitClose() calls it for the one-shot close transition, and the close()
    // implementations that never emit 'close' call
    // AsyncStream::releaseKeepAlive(). Idempotent.
    void endKeepAlive(Stream_base* stream)
    {
        m_keepAliveClosed = 1;
        static_cast<object_base*>(stream)->isolate_keepalive_unref();
    }

    // 'finish' is a one-shot event: end() twice, or end() after the peer's EOF
    // already finished the write side, must not deliver it again.
    void emitFinish(Stream_base* stream)
    {
        if (m_finishEmitted.CompareAndSwap(0, 1) != 0)
            return;

        postStreamEvent(stream, "finish");
    }

    // Pre-flight validation for end()/shutdownWrite(). A transport that
    // rejects end() in an invalid state (TLS before connect) returns the error
    // here, before the 'finish' event is queued. The default accepts.
    virtual result_t validateShutdownWrite()
    {
        return result_t();
    }

    // Half-close the write side (a FIN on a socket, a close_notify on TLS and
    // then the transport FIN). The default is a no-op, so every plain stream
    // (file, memory, zlib, ...) keeps the historical all-or-nothing close. A
    // socket implementation that has to wait for the FIN to be queued moves
    // the ticket and returns CALL_E_PENDDING, resuming it from the callback.
    virtual result_t shutdownWrite(AsyncHandle ac)
    {
        return result_t();
    }

    exlib::spinlock m_lock;
    std::list<obj_ptr<Buffer_base>> m_pendingQueue;
    size_t m_totalBytes = 0;
    size_t m_highWaterMark = 16384;
    shared_ptr<TextDecoder> m_decoder;
    exlib::spinlock m_decoderLock;

    // Decode a buffer with the current decoder snapshot. The decoder is
    // stateful and setEncoding() can replace it from the JS thread while a
    // reader/sync read decodes on another thread, so both the pointer load and
    // the decode call are serialized under m_decoderLock. The critical section
    // is pure CPU/memory work (no IO and no fiber yield).
    bool decodeBuffer(Buffer_base* buf, bool end, exlib::string& str)
    {
        std::lock_guard<exlib::spinlock> lock(m_decoderLock);
        obj_ptr<TextDecoder> decoder = m_decoder.load();
        if (!decoder)
            return false;
        decoder->decode(buf, end, str);
        return true;
    }
    // Created on the JS thread, read on the ev/uv/pool threads (on_connected)
    // and cleared by the reader once its state machine finishes: an atomic
    // pointer, so a reader created concurrently with the connect completion is
    // either fully visible or not seen at all.
    //
    // The reader frees itself on the pool fiber that runs its final state, so
    // every dereference from another thread has to happen under m_readerLock:
    // AsyncStreamReader detaches itself under this lock before the state
    // machine is deleted, and a caller that observes a non-null reader under
    // the lock therefore knows the object is still alive for the call.
    exlib::atomic_ptr<AsyncStreamReader> reader = nullptr;
    exlib::spinlock m_readerLock;

    template <typename Fn>
    void withReader(Fn&& fn)
    {
        std::lock_guard<exlib::spinlock> lock(m_readerLock);
        AsyncStreamReader* r = reader;
        if (r)
            fn(r);
    }

    bool hasReader()
    {
        std::lock_guard<exlib::spinlock> lock(m_readerLock);
        return reader.value() != nullptr;
    }

    void attachReader(AsyncStreamReader* r)
    {
        std::lock_guard<exlib::spinlock> lock(m_readerLock);
        reader = r;
    }

    void detachReader(AsyncStreamReader* r)
    {
        std::lock_guard<exlib::spinlock> lock(m_readerLock);
        if (reader.value() == r)
            reader = nullptr;
    }

    // ValueHolder and isolate for async reader, managed by AsyncStream on JS thread
    Isolate* m_streamIsolate = nullptr;
    obj_ptr<ValueHolder> m_streamHolder;

    // Write queue state (all protected by m_writeLock)
    exlib::spinlock m_writeLock;
    std::list<AsyncHandle> m_writeQueue;
    // end() parked while the queue drains: the writer resumes every waiter when
    // it finds the queue empty (guarded by m_writeLock).
    std::list<AsyncHandle> m_flushWaiters;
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
        m_base->detachReader(this);
        m_base->m_streamHolder.Release();
        m_this->isolate_unref();
    }

    // Remove the stream's reader pointer before the state machine completes
    // and post_() deletes it. Every terminal state calls this; detachReader()
    // serializes with the external callers that enter through withReader().
    void detach()
    {
        m_base->detachReader(this);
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
        detach();
        return next();
    }

    ON_STATE(AsyncStreamReader, event)
    {
        if (m_isolate->is_terminating()) {
            m_base->m_readEnded = true;
            m_base->m_ended = true;
            m_base->claimDestroyed();
            return m_this->close(next(auto_destroy_done));
        }

        if (n.is_return_null()) {
            m_base->m_readEnded = true;
            m_base->m_ended = true;
            if (m_base->ownsCloseLifecycle()) {
                detach();
                return next();
            }
            m_base->postStreamEvent(m_this, "end");

            // allowHalfOpen == false means the peer's EOF finishes the write
            // side too.  Do not gate this on !m_writeFinished: the end()
            // machine sets that flag before its shutdownWrite() completes, so
            // an EOF arriving inside that window must not be skipped here,
            // which would let this path close() first and deliver 'finish'
            // from the shutdown callback afterwards (close before finish).
            // emitFinish() is a one-shot CAS, so the later callback becomes a no-op.
            if (!m_base->m_allowHalfOpen) {
                m_base->m_writeFinished = true;
                m_base->m_finished = true;
                m_base->emitFinish(m_this);
            }

            if (m_base->m_autoDestroy && m_base->m_writeFinished && m_base->claimDestroyed())
                return m_this->close(next(auto_destroy_done));
            detach();
            return next();
        }

        if (m_base->m_readable) {
            exlib::string buf;
            m_buf->toString(buf);

            bool isFull;
            m_base->m_lock.lock();
            m_base->m_pendingQueue.push_back(m_buf);
            m_base->m_totalBytes += buf.length();
            isFull = m_base->m_totalBytes >= m_base->m_highWaterMark;
            m_base->m_lock.unlock();

            m_base->postStreamEvent(m_this, "readable");

            if (isFull) {
                m_wait = kWaitDrain;
                return park();
            }
            return next(recv);
        }

        m_wait = kWaitDelivery;

        // The delivery ticket belongs to this data event: take it directly
        // instead of parking it in m_ticket, where a concurrent pause()/
        // resume() wake would steal it from the pending delivery.
        AsyncHandle ticket;
        m_ticket_lock.lock();
        ticket = next(wait);
        m_ticket_lock.unlock();

        Variant data;
        exlib::string str;
        if (m_base->decodeBuffer(m_buf, false, str))
            data = str;
        else
            data = m_buf;

        obj_ptr<Stream_base> stream = m_this;
        AsyncStreamBase* base = m_base;
        std::shared_ptr<AsyncStreamResume> resume = std::make_shared<AsyncStreamResume>(ticket);

        std::function<void()> delivered = [resume]() {
            resume->commit(AsyncStreamReader::wake_token(AsyncStreamReader::kWakeDeliveryDone));
        };
        result_t dr;
        if (base->deliverEvent(stream, "data", &data, 1, delivered, dr)) {
            if (dr.failed())
                delivered();
            return result_t::pending();
        }

        m_isolate->sync([stream, data, delivered]() mutable {
            JSFiber::EnterJsScope s;

            v8::Local<v8::Value> arg = data;
            bool retVal;
            stream->emit("data", &arg, 1, retVal);

            delivered();
        });

        return result_t::pending();
    }

    virtual result_t error(result_t v)
    {
        if (m_base->ownsCloseLifecycle()) {
            m_base->m_readEnded = true;
            m_base->m_ended = true;
            detach();
            return v;
        }

        if (m_isolate->is_terminating()) {
            m_base->m_readEnded = true;
            m_base->m_ended = true;
            if (m_base->claimDestroyed())
                m_base->emitClose(m_this);
            detach();
            return v;
        }

        // The read loop never ran a read yet (m_wait is still kWaitStart) and
        // the transport never came up: this failure is the connect handoff, and
        // the net layer's own path has already delivered it (the 'error' event
        // in the event mode, the API return value otherwise). The reader only
        // finishes the stream - close with hadError, so a listener can tell a
        // failed connect from a clean close (Node.js: one 'error' plus one
        // 'close' per failure, never two errors).
        //
        // A stream that never connects (file, memory, zlib, ...) and a stream
        // that connected and then failed its first read are real read errors:
        // they fall through and deliver 'error' like any other.
        if (m_wait == kWaitStart && m_base->m_needsConnect
            && !m_base->m_connected.value()) {
            m_base->m_readEnded = true;
            m_base->m_ended = true;
            if (m_base->claimDestroyed())
                m_base->emitClose(m_this, true);
            detach();
            return v;
        }

        if (v.is(CALL_E_BAD_FILE) || v.is(CALL_E_INVALID_CALL)
            || v.is(CALL_E_NETNAME_DELETED) || v.is(CALL_E_CLOSED_SOCKET)
            || v.is(UV_EINVAL)) {
            m_base->m_readEnded = true;
            m_base->m_ended = true;
            m_base->postStreamEvent(m_this, "end");

            if (m_base->claimDestroyed())
                m_base->emitClose(m_this);
            detach();
            return v;
        }

        if (v.is(CALL_E_TIMEOUT)) {
            obj_ptr<Stream_base> stream = m_this;
            AsyncStreamBase* base = m_base;
            m_isolate->sync([stream, base]() {
                JSFiber::EnterJsScope s;
                base->postStreamEvent(stream, "timeout");
            });
            next(recv);
            return result_t::pending();
        }

        m_base->postStreamError(m_this, v);

        // A terminal read error finishes the stream. Node destroys the stream
        // on error, so 'close' follows 'error'; without this the read side just
        // stopped, the state machine exited, and nothing ever emitted 'close'
        // (close() does not emit it - only the reader's teardown does), leaving
        // a listener that waits for 'close' and a stream that never finishes.
        m_base->m_readEnded = true;
        m_base->m_ended = true;
        if (m_base->claimDestroyed())
            m_base->emitClose(m_this, true);

        detach();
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
    obj_ptr<Buffer_base> m_buf;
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
    // readBuffer/readAll are nullable-only returns: the C++ value is the bare
    // Buffer pointer and result_t carries the null marker.
    typedef obj_ptr<Buffer_base> read_buffer_ret_t;
    typedef obj_ptr<Buffer_base> read_all_ret_t;
    virtual void beginBackgroundOpen() override
    {
        m_openPending = 1;
        m_needsConnect = true;
        m_connectStarted = 1;
    }

    virtual bool completeBackgroundOpen(result_t hr, int32_t fd) override
    {
        if (m_openPending.CompareAndSwap(1, 0) != 1)
            return false;

        if (hr.ok()) {
            if (m_eventMode.value() && m_openEmitted.CompareAndSwap(0, 1) == 0) {
                // Publish availability before posting the event: completeOpen
                // runs on a pool worker and the JS listener runs as soon as
                // the event is queued, so marking afterwards left a window
                // where fd/read/write reported "file is not open".
                onOpenEventPosted();
                Variant fdArg = fd;
                postStreamEvent(static_cast<T*>(this), "open", &fdArg, 1);
            }
            on_connected(result_t());
        } else {
            postStreamError(static_cast<T*>(this), hr);
            on_connected(hr);
        }
        return true;
    }

    virtual void cancelBackgroundOpenPhase() override
    {
        m_openPending = 0;
        finishStreamScope();
    }

    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func)
    {
        // A listener makes the caller an event consumer: a 'connect' that
        // completed before any listener existed is delivered here, and it is
        // queued before anything the read side can emit.
        if (type == "newListener") {
            if (ev == "connect")
                m_connectListenerSeen = 1;

            enterEventMode();
        }

        if (!m_openEmitted.value() && !isOpenPending()) {
            int32_t fd = -1;
            bool opened = isOpenReady(fd);
            if (!opened)
                opened = this->get_fd(fd).ok() && fd >= 0;
            if (opened && m_openEmitted.CompareAndSwap(0, 1) == 0) {
                onOpenEventPosted();
                Variant fdArg = fd;
                postStreamEvent(static_cast<T*>(this), "open", &fdArg, 1);
            }
        }

        if (ev == "data")
            startRecvStream();
        else if (ev == "readable") {
            m_readable = true;
            startRecvStream();
        } else if (ev == "connect") {
            m_connect_event = true;

            // A connect listener registered after the connection completed
            // (the blocking form) is served here; only a registration can
            // deliver the event, removing one must not.
            if (type == "newListener")
                flushConnectEvent();
        }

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

            exlib::string str;
            if (m_pThis->decodeBuffer(m_buf, true, str))
                m_retVal = str;
            else
                m_retVal = m_buf;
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

            exlib::string str;
            if (this->decodeBuffer(buf, false, str))
                retVal = str;
            else
                retVal = buf;

            // if buffer was at/above highWaterMark, wake reader to continue
            if (wasFull) {
                withReader([](AsyncStreamReader* r) {
                    r->request_drain();
                });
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
            if (m_chunk) {
                Buffer* b = (Buffer*)m_chunk.get();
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
        obj_ptr<TextDecoder> old_decoder;
        {
            std::lock_guard<exlib::spinlock> lock(m_decoderLock);
            this->m_encoding = encoding;
            old_decoder = m_decoder.load();
            this->m_decoder = new TextDecoder(encoding, false, false);
        }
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
    //
    // outEvent hands the freshly created completion event back to a caller that
    // has to signal it itself (end()'s chunk is queued by a state machine, not
    // by the sync phase of write()).
    result_t enqueueWrite(Buffer_base* data, AsyncHandle ac,
        obj_ptr<Event_base>* outEvent = nullptr)
    {
        ac.ctxv().resize(3);
        ac.ctxv()[0] = data;
        obj_ptr<Event_base> ev = new Event();
        ac.ctxv()[2] = ev;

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

        if (outEvent)
            *outEvent = ev;

        return result_t::nosync();
    }

    virtual result_t write(Buffer_base* data, bool& retVal, AsyncHandle ac)
    {
        if (ac.isSync())
            return enqueueWrite(data, std::move(ac));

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
            return enqueueWrite(data, std::move(ac));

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
            return enqueueWrite(buf, std::move(ac));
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
            if (!claimDestroyed()) {
                retVal = this;
                return result_t();
            }

            if (!err.IsEmpty() && !err->IsUndefined() && !err->IsNull()) {
                bool r;
                this->emit("error", &err, 1, r);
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
        // resume() consumes the stream without a listener: it is an event-mode
        // entry as well, so a completed connect is still delivered.
        enterEventMode();

        if (m_paused) {
            m_paused = 0;
            withReader([this](AsyncStreamReader* r) {
                object_base::isolate_ref();
                r->request_resume();
            });
        } else {
            startRecvStream();
        }
        retVal = this;
        return result_t();
    }

    virtual result_t pause(obj_ptr<Stream_base>& retVal)
    {
        bool unref = false;
        {
            std::lock_guard<exlib::spinlock> lock(m_readerLock);
            if (!m_paused && reader) {
                m_paused = 1;
                unref = true;
            }
        }
        if (unref)
            object_base::isolate_unref();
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

                // end() is waiting for the queue to drain: hand every parked
                // continuation its wakeup outside the lock (the post runs user
                // code and may close the stream).
                std::list<AsyncHandle> waiters = std::move(m_pThis->m_flushWaiters);
                m_pThis->m_writeLock.unlock();

                for (auto& w : waiters)
                    w.apost(result_t());

                if (needDrain)
                    m_pThis->postStreamEvent(static_cast<T*>(m_pThis), "drain");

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
            init(write);
        }

        ON_STATE(AsyncEndEmitter, write)
        {
            // The write side is already finished (end() called before, or the
            // peer's EOF closed it), or there is no final chunk: only the
            // queued writes have to drain.
            if (m_pThis->m_writeFinished || !m_data)
                return next(flush);

            // end(data) must not overtake the chunks queued before it: the
            // final chunk goes through the same FIFO queue as write(), so it is
            // written after every earlier chunk and before the FIN.
            result_t hr = m_pThis->enqueueWrite(m_data, next(flush), &m_ev);
            if (hr.failed() && !hr.is_nosync())
                return next(hr);

            // enqueueWrite() stored the completion event in the queue; the
            // writer waits for the caller to consume the enqueue result before
            // it reports the chunk written (write()'s async phase does the
            // same). The completion then resumes this machine at flush.
            m_ev->set();

            return result_t::pending();
        }

        ON_STATE(AsyncEndEmitter, flush)
        {
            m_pThis->m_writeLock.lock();
            if (m_pThis->m_writeQueue.empty() && m_pThis->m_writer == nullptr) {
                m_pThis->m_writeLock.unlock();
                return next(emitEvents);
            }

            // Park until the writer drains the queue: it resumes every waiter
            // as soon as it finds the queue empty, so the half-close below can
            // never overtake a pending chunk.
            m_pThis->m_flushWaiters.push_back(next(flush));
            m_pThis->m_writeLock.unlock();

            return result_t::pending();
        }

        ON_STATE(AsyncEndEmitter, emitEvents)
        {
            m_pThis->m_finished = true;
            m_pThis->m_writeFinished = true;

            // HTTP/2 owns its finish/close lifecycle and emits finish from
            // shutdownWrite().
            if (m_pThis->ownsCloseLifecycle())
                return m_pThis->shutdownWrite(next(emitFinish));

            // Validate before queueing 'finish': a rejected end() (TLS before
            // connect) must still fail without emitting finish.
            result_t hr = m_pThis->validateShutdownWrite();
            if (hr.failed())
                return hr;

            // Queue 'finish' before the FIN reaches the peer. The peer can only
            // reply after it sees the FIN, and that reply travels on the still
            // open read direction. The reader posts 'data' outside the scope
            // FIFO, so 'finish' has to enter it before the FIN goes out to keep
            // finish ordered ahead of the reply.
            m_pThis->emitFinish(m_pThis);

            // Half-close the write side before the close decision: the peer
            // sees the EOF while the read direction stays open, which is the
            // contract idl/Stream.idl documents for end().
            return m_pThis->shutdownWrite(next(emitFinish));
        }

        ON_STATE(AsyncEndEmitter, emitFinish)
        {
            if (m_pThis->ownsCloseLifecycle())
                return next(0);

            // 'finish' was queued before shutdownWrite; only autoDestroy is
            // left here.
            // autoDestroy: if read side also ended (or no reader exists), close and emit close
            if (m_pThis->m_autoDestroy && (m_pThis->m_readEnded || !m_pThis->reader)
                && m_pThis->claimDestroyed())
                return static_cast<T*>(m_pThis)->close(next(autoDestroyDone));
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
        obj_ptr<Event_base> m_ev; // completion of the queued final chunk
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
        // Liveness only: pending stream work has its own activity entry (the
        // reader's start()), so .ref() must not add a second transaction that
        // .unref() could not balance in the counted model. A closed stream has
        // no handle left to keep alive (Node treats ref() on a destroyed
        // stream as a no-op); taking the entry now would never be released.
        if (m_keepAliveClosed == 0)
            object_base::isolate_keepalive_ref();
        retVal = this;
        return result_t();
    }

    virtual result_t unref(obj_ptr<Stream_base>& retVal)
    {
        object_base::isolate_keepalive_unref();
        retVal = this;
        return result_t();
    }

    // Ends the liveness an explicit .ref() asked for. Reached from every path
    // that gives up the underlying handle: emitClose() (the one-shot close
    // transition) and the close() implementations that do not emit a 'close'
    // event (a plain socket close, a file close, ...). Idempotent, and it also
    // closes the door on a later .ref() (see m_keepAliveClosed).
    void releaseKeepAlive()
    {
        endKeepAlive(static_cast<Stream_base*>(this));
    }

public:
    // Start the async read stream: a 'data'/'readable' listener or resume().
    // Idempotent: the reader is created once, on the JS thread, and started
    // once both the read request and the connection exist.
    void startRecvStream()
    {
        m_recvRequested = 1;

        // One reader per stream lifetime: a finished reader means the stream is
        // at EOF or closed, so a later listener must not spawn a second one.
        if (!hasReader() && m_readerStarted.value() == 0 && canCreateReader())
            createReader();

        tryStartReader();
    }

    // Enter the connect phase. JS thread only: it may create the reader, which
    // needs holder()/wrap(). Any other thread uses markConnectStarted().
    void startConnectEvent()
    {
        markConnectStarted();
        ensureConnectEventScope();
        if (!hasReader() && m_readerStarted.value() == 0 && m_recvRequested.value())
            createReader();
        tryStartReader();
    }

    void ensureConnectEventScope()
    {
        if (m_eventMode.value() && (!m_needsConnect || m_connectStarted.value())
            && allowEventScope())
            ensureStreamScope(static_cast<T*>(this));
    }

    // Any thread. Records that connect()/accept() was entered, so a 'data'
    // listener registered later in the JS phase can create the reader before
    // the transport is ready (TLS convenience forms).
    void markConnectStarted()
    {
        m_connectStarted = 1;
    }

    // Called when the connection is established (net) or the handshake finished
    // (TLS). May run on the ev/uv/handshake thread: it must not touch V8, so the
    // reader is never created here.
    // err: 0 = success, other = error code
    void on_connected(result_t err = result_t())
    {
        if (err.ok()) {
            m_connected = 1;
            m_connectDone = 1;
            flushConnectEvent(); // event mode only, and only once
            tryStartReader();
        } else {
            bool had_reader = false;
            withReader([&](AsyncStreamReader* r) {
                had_reader = true;
                r->apost(err);
            });
            if (!had_reader && m_needsConnect && claimDestroyed())
                // No reader took the failure, so nobody else can finish the stream.
                // The net/TLS layer already delivered it ('error' in the event mode,
                // the API return value or an exception otherwise); the stream is
                // destroyed all the same, so 'close' follows with hadError.
                emitClose(static_cast<T*>(this), true);
        }
    }

protected:
    // Event mode is entered by the first listener of any name (or resume()); a
    // blocking connect has no listener at completion, so its 'connect' is
    // delivered here. Delivery itself uses the standard emit pipeline, which is
    // asynchronous and shares the isolate job queue with every other stream
    // event: a listener registered later in the same synchronous block still
    // receives it, and it can never be delivered after 'data'/'end'/'close'.
    void enterEventMode()
    {
        bool first = m_eventMode.CompareAndSwap(0, 1) == 0;
        ensureConnectEventScope();
        if (first)
            flushConnectEvent();
    }

    void flushConnectEvent()
    {
        // No connect listener has ever been registered: keep the event pending
        // instead of consuming it with nobody to hear it. A listener added
        // later (the blocking form) still receives it exactly once.
        if (!m_eventMode.value() || !m_connectDone.value() || !m_connectListenerSeen.value())
            return;

        if (m_connectEventSent.CompareAndSwap(0, 1) != 0)
            return;

        emitConnect(static_cast<Stream_base*>(static_cast<T*>(this)));
    }

    // A closed stream must not deliver a late 'connect' to a listener that is
    // registered afterwards: the connection it would describe is gone.
    void cancelConnectEvent()
    {
        m_connectEventSent = 1;
    }

private:
    bool canCreateReader() const
    {
        return m_recvRequested.value()
            && (!m_needsConnect || m_connectStarted.value());
    }

    bool canStartReader() const
    {
        return m_recvRequested.value()
            && (!m_needsConnect || m_connected.value());
    }

    // JS thread only: ValueHolder/holder()/wrap() need the JS context.
    void createReader()
    {
        m_streamIsolate = this->holder();
        m_streamHolder = new ValueHolder(this->wrap());
        attachReader(new AsyncStreamReader(this, this));
    }

    void tryStartReader()
    {
        if (!canStartReader())
            return;

        std::lock_guard<exlib::spinlock> lock(m_readerLock);
        if (!reader)
            return;

        if (m_readerStarted.CompareAndSwap(0, 1) == 0)
            reader->start();
    }

protected:
    exlib::string m_encoding;
    // Stream state. A stream that has to establish a transport (Socket, UVSocket,
    // TLSSocket) sets m_needsConnect at construction; its reader then starts
    // only after both the read request and the connection exist. A plain stream
    // leaves it false and starts its reader as soon as reading is requested.
    // m_needsConnect / m_connected live in AsyncStreamBase (the reader reads
    // them to classify a failed read).
    exlib::atomic m_connectStarted = 0; // connect()/accept() entered
    exlib::atomic m_recvRequested = 0; // 'data'/'readable' listener or resume()
    exlib::atomic m_readerStarted = 0; // reader->start() called once
    // 'connect' delivery: at most one connection, at most one emit, and never
    // before a listener exists (see enterEventMode).
    exlib::atomic m_eventMode = 0;
    exlib::atomic m_connectDone = 0;
    exlib::atomic m_connectEventSent = 0;
    exlib::atomic m_connectListenerSeen = 0;
    bool m_connect_event = false;
    AsyncStreamWriter* m_writer = nullptr; // write queue state machine (protected by m_writeLock)
};

}
