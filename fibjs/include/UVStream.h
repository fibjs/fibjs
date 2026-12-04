/*
 * UVStream.h
 *
 *  Created on: Aug 1, 2020
 *      Author: lion
 */

#pragma once

#include "ifs/io.h"
#include "AsyncUV.h"
#include "Buffer.h"
#include "AsyncStream.h"
#include "options.h"
#include "ifs/console.h"
#include <vector>

#define STREAM_BLOCK_SIZE 2048

namespace fibjs {

template <typename T>
class UVStream_tmpl : public AsyncStream<T> {
public:
    class UVTimeout : public uv_timer_t {
    public:
        UVTimeout(UVStream_tmpl* _this)
            : m_this(_this)
            , m_timeout(_this->m_timeout)
            , m_timer_started(false)
        {
        }

        UVTimeout(UVStream_tmpl* _this, int32_t timeout)
            : m_this(_this)
            , m_timeout(timeout)
            , m_timer_started(false)
        {
        }

        // Must be called in uv loop thread (from invoke())
        void start_timer()
        {
            if (m_timeout > 0 && !m_timer_started) {
                m_timer_started = true;
                uv_timer_init(s_uv_loop, this);
                uv_timer_start(this, on_timeout, m_timeout, 0);
            }
        }

        virtual ~UVTimeout()
        {
        }

        static void on_timeout(uv_timer_t* handle)
        {
            UVTimeout* pThis = (UVTimeout*)handle;
            pThis->on_timeout_handler();
        }

        // Default timeout handler: close the stream
        virtual void on_timeout_handler()
        {
            m_this->close(NULL);
        }

        static void on_timer_closed(uv_handle_t* handle)
        {
            delete (UVTimeout*)(uv_timer_t*)handle;
        }

        void cancel_timer()
        {
            if (m_timeout > 0 && m_timer_started) {
                uv_timer_stop(this);
                uv_close((uv_handle_t*)(uv_timer_t*)this, on_timer_closed);
            } else
                delete this;
        }

    public:
        obj_ptr<UVStream_tmpl> m_this;
        int32_t m_timeout;
        bool m_timer_started;
    };

public:
    UVStream_tmpl(int32_t fd = -1)
        : m_fd(fd)
    {
    }

public:
    static void on_delete(uv_handle_t* handle)
    {
        container_of(handle, UVStream_tmpl, m_handle)->safe_release();
    }

    virtual void Delete()
    {
        if (uv_is_closing(&m_handle)) {
            delete this;
            return;
        }

        uv_post([&] {
            uv_close(&m_handle, on_delete);
        });
    }

    static bool is_stdio_fd(int32_t fd)
    {
        return fd >= 0 && fd <= 2;
    }

public:
    // Stream_base
    class AsyncRead : public AsyncEvent,
                      public UVTimeout {
    public:
        AsyncRead(UVStream_tmpl* pThis, bool bRead, int32_t bytes, typename T::Union_readBuffer_ret& retVal, AsyncHandle ac)
            : UVTimeout(pThis)
            , m_this(pThis)
            , m_bRead(bRead)
            , m_bytes(bytes)
            , m_retVal(retVal)
            , m_ac(std::move(ac))
            , m_pos(0)
        {
        }

        // Override timeout handler: remove self from queue and post timeout error
        virtual void on_timeout_handler() override
        {
            // Remove self from read queue
            m_this->queue_read.remove(this);

            // If queue is empty, stop reading
            if (m_this->queue_read.count() == 0)
                uv_read_stop(&m_this->m_stream);

            // Post timeout error
            post_result(CALL_E_TIMEOUT);
        }

    public:
        virtual void invoke()
        {
            UVTimeout::start_timer();  // Start timer in uv loop thread
            m_this->queue_read.putTail(this);
            if (m_this->queue_read.count() == 1) {
                int32_t ret = uv_read_start(&m_this->m_stream, on_alloc, on_read);
                if (ret < 0)
                    post_all_result(m_this, ret);
            }
        }

    public:
        static void on_alloc(uv_handle_t* handle, size_t suggested_size, uv_buf_t* buf)
        {
            AsyncRead* ar = container_of(handle, UVStream_tmpl, m_handle)->queue_read.head();

            if (ar->m_buf.empty()) {
                if (ar->m_bytes > 0)
                    suggested_size = ar->m_bytes;
                else
                    suggested_size = STREAM_BLOCK_SIZE;

                ar->m_buf.resize(suggested_size);
            }

            buf->base = ar->m_buf.data() + ar->m_pos;
            buf->len = (int32_t)(ar->m_buf.length() - ar->m_pos);
        }

        static void on_read(uv_stream_t* stream, ssize_t nread, const uv_buf_t* buf)
        {
            UVStream_tmpl* pThis = container_of(stream, UVStream_tmpl, m_handle);
            AsyncRead* ar;

            if (nread < 0) {
                uv_read_stop(&pThis->m_stream);
                post_all_result(pThis, (int32_t)nread);
                return;
            }

            ar = pThis->queue_read.head();
            ar->m_pos += nread;
            if (!ar->m_bRead || (ar->m_bytes < 0) || (ar->m_bytes == ar->m_pos)) {
                pThis->queue_read.getHead();
                ar->post_result(0);

                if (pThis->queue_read.count() == 0)
                    uv_read_stop(&pThis->m_stream);
            }
        }

        static void post_all_result(UVStream_tmpl* pThis, int32_t status)
        {
            while (pThis->queue_read.count())
                pThis->queue_read.getHead()->post_result(status);
        }

        void post_result(int32_t status)
        {
            if (status < 0 && status != UV_EOF && status != UV_ENOTCONN && status != UV_ECONNRESET) {
                m_ac.apost(result_t::from_system(status));
            } else {
                if (m_pos) {
                    if (m_pos < m_buf.length())
                        m_buf.resize(m_pos);

                    m_retVal = new Buffer(m_buf.c_str(), m_buf.length());

                    // Add pipedump output for named pipe read
                    if (g_pipedump && m_this->m_handle.type == UV_NAMED_PIPE) {
                        outLog(console_base::C_NOTICE, clean_string(m_buf.c_str(), m_buf.length()));
                    }

                    m_ac.post(result_t());
                } else
                    m_ac.apost(result_t::return_null());
            }
            UVTimeout::cancel_timer();
        }

    private:
        obj_ptr<UVStream_tmpl> m_this;
        bool m_bRead;
        int32_t m_bytes;
        typename T::Union_readBuffer_ret& m_retVal;
        AsyncHandle m_ac;
        size_t m_pos;
        exlib::string m_buf;
    };

    class AsyncWrite : public AsyncEvent,
                       public UVTimeout {
    public:
        AsyncWrite(UVStream_tmpl* pThis, Buffer_base* data, AsyncHandle ac, int32_t timeout)
            : UVTimeout(pThis, timeout)
            , m_this(pThis)
            , m_ac(std::move(ac))
            , m_inflight(false)
            , m_in_queue(false)
            , m_timedout(false)
            , m_posted(false)
        {
            m_data = Buffer::Cast(data);
            m_buf.base = (char*)m_data->data();
            m_buf.len = (uint32_t)m_data->length();

            // Add pipedump output for named pipe write
            if (g_pipedump && pThis->m_handle.type == UV_NAMED_PIPE) {
                outLog(console_base::C_WARN, clean_string((char*)m_data->data(), m_data->length()));
            }
        }

        // Override timeout handler: remove self from queue and post timeout error
        virtual void on_timeout_handler() override
        {
            if (m_posted)
                return;

            m_posted = true;
            m_timedout = true;

            if (!m_inflight && m_in_queue) {
                m_this->queue_write.remove(this);
                m_in_queue = false;
            }

            // If request is in-flight, keep queue ownership until uv callback.
            // Otherwise we can complete and release immediately.
            m_ac.apost(result_t::timeout());

            if (!m_inflight)
                finalize();
        }

    public:
        virtual void invoke()
        {
            m_this->queue_write.putTail(this);
            m_in_queue = true;
            if (m_this->queue_write.count() == 1) {
                m_inflight = true;
                UVTimeout::start_timer();
                int32_t ret = uv_write(&m_req, &m_this->m_stream, &m_buf, 1, on_write);
                if (ret < 0)
                    post_all_result(m_this, ret);
            }
        }

    public:
        static void on_write(uv_write_t* req, int32_t status)
        {
            UVStream_tmpl* pThis = container_of(req->handle, UVStream_tmpl, m_handle);
            AsyncWrite* done_wr = container_of(req, AsyncWrite, m_req);
            AsyncWrite* wr;

            done_wr->m_inflight = false;

            if (done_wr->m_in_queue) {
                if (pThis->queue_write.head() == done_wr)
                    pThis->queue_write.getHead();
                else
                    pThis->queue_write.remove(done_wr);

                done_wr->m_in_queue = false;
            }

            if (!done_wr->m_posted)
                done_wr->post_result_only(status);

            done_wr->finalize();

            if (status < 0) {
                post_all_result(pThis, status);
                return;
            }

            if (pThis->queue_write.count() > 0) {
                wr = pThis->queue_write.head();
                wr->m_inflight = true;
                wr->UVTimeout::start_timer();
                int32_t ret = uv_write(&wr->m_req, &pThis->m_stream, &wr->m_buf, 1, on_write);
                if (ret)
                    post_all_result(pThis, ret);
            } else {
                notify_flush_waiters(pThis, 0);
            }
        }

        static void notify_flush_waiters(UVStream_tmpl* pThis, int32_t status)
        {
            for (auto& flush_ac : pThis->m_flush_waiters)
                flush_ac.apost(uv_status(status));
            pThis->m_flush_waiters.clear();
        }

        static void post_all_result(UVStream_tmpl* pThis, int32_t status)
        {
            while (pThis->queue_write.count()) {
                AsyncWrite* wr = pThis->queue_write.getHead();
                wr->m_in_queue = false;

                if (!wr->m_posted)
                    wr->post_result_only(status);

                // Never release an in-flight request until uv callback returns.
                if (!wr->m_inflight)
                    wr->finalize();
            }
            notify_flush_waiters(pThis, status);
        }

        void post_result(int32_t status)
        {
            post_result_only(status);
            finalize();
        }

        void post_result_only(int32_t status)
        {
            if (m_posted)
                return;

            m_posted = true;
            m_ac.apost(uv_status(status));
        }

        void finalize()
        {
            if (this->m_timeout > 0 && this->m_timer_started)
                UVTimeout::cancel_timer();
            else
                delete this;
        }

    private:
        obj_ptr<UVStream_tmpl> m_this;
        AsyncHandle m_ac;
        obj_ptr<Buffer> m_data;
        uv_buf_t m_buf;
        uv_write_t m_req;
        bool m_inflight;
        bool m_in_queue;
        bool m_timedout;
        bool m_posted;
    };

    virtual result_t get_fd(int32_t& retVal)
    {
        if (is_stdio_fd(m_fd)) {
            retVal = m_fd;
            return result_t();
        }

        uv_os_fd_t fd;
        // In-place framing, not uv_call: get_fd() is reached from fs entry
        // points that may run on the loop thread (uv_call posts and waits).
        int32_t err = uv_fileno(&m_handle, &fd);
        if (err < 0)
            return result_t::from_system(err);

        retVal = (int32_t)(intptr_t)fd;
        return result_t();
    };

    virtual result_t readBuffer(int32_t bytes, typename T::Union_readBuffer_ret& retVal, AsyncHandle ac)
    {
        if (ac.isSync())
            return result_t::nosync();

        uv_post(new AsyncRead(this, true, bytes, retVal, std::move(ac)));
        return result_t::pending();
    }

    virtual result_t read(int32_t bytes, typename AsyncStream<T>::read_ret_t& retVal, AsyncHandle ac)
    {
        // 受控例外（§3-C）：非后台 stdio 流直接委托 AsyncStream::read，其内部
        // 有自己的同步快路径；不能把 guard 提到委托之前，否则会破坏"缓冲数据
        // 立即可读"的同步语义。
        if (this->m_readable || !is_stdio_fd(m_fd))
            return AsyncStream<T>::read(bytes, retVal, std::move(ac));

        if (ac.isSync())
            return result_t::nosync();

        (new AsyncStream<T>::AsyncReadVariant(this, bytes, retVal, std::move(ac)))->post(result_t());
        return result_t::pending();
    }

    // Background write event for stdio fd:
    // a simple AsyncEvent that fires and forgets, emits "error" on failure
    // Background write event for stdio fd:
    // a simple AsyncEvent that fires and forgets, emits "error" on failure.
    // The work lives in post(): delivery always goes through AsyncHandle::post
    // (or the handle apost, which lands here as well), so an apost-only event
    // would never run and never be deleted.
    class AsyncBackgroundWrite : public AsyncEvent {
    public:
        AsyncBackgroundWrite(UVStream_tmpl* pThis)
            : m_pThis(pThis)
            , m_retVal(true)
        {
            m_isolate = pThis->holder();
            setAsync();
        }

        virtual result_t post(result_t v) override
        {
            if (v.failed()) {
                obj_ptr<Stream_base> stream = m_pThis;
                Isolate* isolate = m_isolate;
                // The description rides with the value into the emit fiber.
                isolate->sync([stream, v]() {
                    JSFiber::EnterJsScope s;

                    v8::Local<v8::Value> err = FillError(v);
                    bool retVal;
                    stream->_emit("error", &err, 1, retVal);
                });
            }
            delete this;

            return result_t();
        }

        bool m_retVal;

    private:
        Isolate* m_isolate;
        obj_ptr<UVStream_tmpl> m_pThis;
    };

    // 受控例外（§3-C）：stdio/非阻塞写在 AC 的 sync 相位就以"后台写"方式
    // fire-and-forget，无须进入 async 相位。
    bool isBackgroundWrite(AsyncHandle& ac)
    {
        return (is_stdio_fd(m_fd) || m_nonblockWrite) && ac.isSync() && ac.callType() == AsyncEvent::kAsyncCall;
    }

    virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac)
    {
        if (ac.isSync())
            return result_t::nosync();

        uv_post(new AsyncWrite(this, data, std::move(ac), m_timeout));
        return result_t::pending();
    }

    virtual result_t write(Buffer_base* data, bool& retVal, AsyncHandle ac) override
    {
        if (isBackgroundWrite(ac)) {
            retVal = true;
            auto bgw = new AsyncBackgroundWrite(this);
            AsyncStream<T>::write(data, bgw->m_retVal, bgw);
            return result_t();
        }

        return AsyncStream<T>::write(data, retVal, std::move(ac));
    }

    virtual result_t write(Buffer_base* data, exlib::string encoding, bool& retVal, AsyncHandle ac) override
    {
        if (isBackgroundWrite(ac)) {
            retVal = true;
            auto bgw = new AsyncBackgroundWrite(this);
            AsyncStream<T>::write(data, encoding, bgw->m_retVal, bgw);
            return result_t();
        }

        return AsyncStream<T>::write(data, encoding, retVal, std::move(ac));
    }

    virtual result_t write(exlib::string data, exlib::string encoding, bool& retVal, AsyncHandle ac) override
    {
        if (isBackgroundWrite(ac)) {
            retVal = true;
            auto bgw = new AsyncBackgroundWrite(this);
            AsyncStream<T>::write(data, encoding, bgw->m_retVal, bgw);
            return result_t();
        }

        return AsyncStream<T>::write(data, encoding, retVal, std::move(ac));
    }

    virtual result_t flush(AsyncHandle ac)
    {
        if (ac.isSync())
            return result_t::nosync();

        // The uv callback outlives this frame, so the continuation travels in a
        // heap box (the box is the unique holder; the callback moves it out or
        // delivers it).
        auto h = std::make_shared<AsyncHandle>(std::move(ac));
        uv_post([this, h] {
            if (queue_write.count() == 0)
                h->apost(result_t());
            else
                m_flush_waiters.push_back(std::move(*h));
        });

        return result_t::pending();
    }

    static void on_close(uv_handle_t* handle)
    {
        UVStream_tmpl* pThis = container_of(handle, UVStream_tmpl, m_handle);

        AsyncRead::post_all_result(pThis, CALL_E_CLOSED_SOCKET);
        AsyncWrite::post_all_result(pThis, CALL_E_CLOSED_SOCKET);

        pThis->on_handle_closed();

        if (pThis->ac_close)
            pThis->ac_close.apost(result_t());
    }

    virtual void on_handle_closed()
    {
    }

    virtual result_t close(AsyncHandle ac)
    {
        if (ac && ac.isSync())
            return result_t::nosync();

        // Same heap-box rule as flush(): the uv callback owns the continuation.
        auto h = std::make_shared<AsyncHandle>(std::move(ac));
        uv_post([this, h] {
            if (uv_is_closing(&this->m_handle)) {
                // Handle is already closing — still need to abort any pending
                // reads/writes so callers don't block forever.
                AsyncRead::post_all_result(this, CALL_E_CLOSED_SOCKET);
                AsyncWrite::post_all_result(this, CALL_E_CLOSED_SOCKET);
                if (*h)
                    h->apost(result_t());
                return;
            }

            this->ac_close = std::move(*h);
            uv_close(&this->m_handle, on_close);
        });

        return result_t::pending();
    }

    virtual result_t get_timeout(int32_t& retVal)
    {
        retVal = m_timeout;
        return result_t();
    }

    virtual result_t set_timeout(int32_t newVal)
    {
        m_timeout = newVal;
        return result_t();
    }

    virtual result_t abort()
    {
        uv_post([this] {
            if (queue_read.count() > 0) {
                uv_read_stop(&m_stream);
                AsyncRead::post_all_result(this, CALL_E_ABORT);
            }

            if (queue_write.count() > 0) {
                AsyncWrite::post_all_result(this, CALL_E_ABORT);
            }
        });

        return result_t();
    }

public:
    // object_base：isolate 终止时的中断，只打断 pending 读写，不做 isolate_unref()。
    // 覆盖管道类流（子进程 stdio、fd、TTY）；UVSocket 有自己的 stop() 覆写，不受影响。
    // 释放点：AsyncStreamReader 析构（AsyncStream.h:95）
    virtual result_t stop()
    {
        return abort();
    }

public:
    int32_t m_fd;
    int32_t m_timeout = -1;
    // When true, synchronous JS write() calls are fire-and-forget (non-blocking),
    // matching Node's child-process stdio pipes. This preserves byte order for
    // framed protocols (e.g. CDP over --remote-debugging-pipe): consecutive
    // write() calls in a fiber enqueue to the uv write queue without the fiber
    // yielding between them, so concurrent writers cannot interleave their bytes.
    bool m_nonblockWrite = false;

public:
    union {
        uv_handle_t m_handle;
        uv_stream_t m_stream;
        uv_pipe_t m_pipe;
        uv_tty_t m_tty;
        uv_tcp_t m_tcp;
    };
    exlib::List<AsyncRead> queue_read;
    exlib::List<AsyncWrite> queue_write;
    std::vector<AsyncHandle> m_flush_waiters;
    AsyncHandle ac_close;
};

class UVStream : public UVStream_tmpl<Stream_base> {
    FIBER_FREE();

public:
    UVStream(int32_t fd, int32_t ipc = 0)
        : UVStream_tmpl<Stream_base>(fd)
    {
        uv_call([&] {
            if (is_stdio_fd(fd) && uv_guess_handle(fd) == UV_TTY) {
                uv_tty_init(s_uv_loop, &m_tty, fd, 0);
                return uv_stream_set_blocking(&m_stream, 1);
            }

            uv_pipe_init(s_uv_loop, &m_pipe, ipc);
            return uv_pipe_open(&m_pipe, fd);
        });
    }

    ~UVStream()
    {
        if (m_on_close) {
            m_on_close(m_fd);
            m_on_close = nullptr;
        }
    }

public:
    virtual void on_handle_closed()
    {
        if (m_on_close) {
            m_on_close(m_fd);
            m_on_close = nullptr;
        }
    }

    virtual result_t onEventEmit(exlib::string ev)
    {
        if (ev == "close") {
            if (m_on_close) {
                m_on_close(m_fd);
                m_on_close = nullptr;
            }
        }

        return result_t();
    }

public:
    static result_t create_pipe(obj_ptr<UVStream>& retVal, int32_t ipc, std::function<void(int32_t)> onClose)
    {
        obj_ptr<UVStream> stream = new UVStream(onClose);
        result_t hr = uv_call([&] {
            return uv_pipe_init(s_uv_loop, &stream->m_pipe, ipc);
        });
        if (hr.failed())
            return hr;

        stream->m_nonblockWrite = true;
        retVal = stream;

        return result_t();
    }

    static result_t uv_pipe(obj_ptr<UVStream>& retVal, int32_t fd, std::function<void(int32_t)> onClose)
    {
        obj_ptr<UVStream> stream = new UVStream(onClose);
        uv_pipe_init(s_uv_loop, &stream->m_pipe, 0);
        int ret = uv_pipe_open(&stream->m_pipe, fd);
        if (ret < 0)
            return result_t::from_system(ret);

        stream->m_nonblockWrite = true;
        retVal = stream;

        return result_t();
    }

private:
    UVStream(std::function<void(int32_t)> onClose)
        : m_on_close(onClose)
    {
    }

private:
    std::function<void(int32_t)> m_on_close;
};
}
