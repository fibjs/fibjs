/*
 * AsyncIO_ev.cpp
 *
 *  Created on: Feb 11, 2016
 *      Author: lion
 */

#ifndef _WIN32

#include "object.h"
#include "utils.h"
#include "AsyncIO.h"
#include "Socket.h"
#include "ifs/net.h"
#include "ifs/console.h"
#include "Buffer.h"
#include <ev/ev.h>
#include <fcntl.h>
#include <exlib/include/thread.h>
#include "options.h"
#include <sys/wait.h>

namespace fibjs {

void setKeepAlive(SOCKET sockfd, int32_t enable, int32_t initialDelay, int32_t keepInterval = 0, int32_t keepCount = 0)
{
    setsockopt(sockfd, SOL_SOCKET, SO_KEEPALIVE, (void*)&enable, sizeof(enable));

    if (enable && initialDelay > 0) {
#ifdef TCP_KEEPIDLE
        setsockopt(sockfd, SOL_TCP, TCP_KEEPIDLE, (void*)&initialDelay, sizeof(initialDelay));
#endif

#ifdef TCP_KEEPINTVL
        if (keepInterval <= 0)
            keepInterval = 1;
        setsockopt(sockfd, SOL_TCP, TCP_KEEPINTVL, (void*)&keepInterval, sizeof(keepInterval));
#endif

#ifdef TCP_KEEPCNT
        if (keepCount > 0)
            setsockopt(sockfd, SOL_TCP, TCP_KEEPCNT, (void*)&keepCount, sizeof(keepCount));
#endif
    }
}

void setNoDelay(SOCKET sockfd, int32_t enable)
{
    setsockopt(sockfd, IPPROTO_TCP, TCP_NODELAY, (void*)&enable, sizeof(enable));
}

void setOption(SOCKET sockfd)
{
    setKeepAlive(sockfd, 1, KEEPALIVE_TIMEOUT, 20, 10);
    setNoDelay(sockfd, 1);
}

static struct ev_loop* s_loop;

result_t net_base::backend(exlib::string& retVal)
{
    switch (ev_backend(s_loop)) {
    case EVBACKEND_SELECT:
        retVal = "Select";
        break;
    case EVBACKEND_POLL:
        retVal = "Poll";
        break;
    case EVBACKEND_EPOLL:
        retVal = "EPoll";
        break;
    case EVBACKEND_KQUEUE:
        retVal = "KQueue";
        break;
    case EVBACKEND_DEVPOLL:
        retVal = "DevPoll";
        break;
    case EVBACKEND_PORT:
        retVal = "Port";
        break;
    }

    return result_t();
}

class evAsyncEvent;

static ev_async s_evAsyncWatcher;
static exlib::LockedList<evAsyncEvent> s_evWait;

class evAsyncEvent : public exlib::Task_base {
public:
    virtual ~evAsyncEvent()
    {
    }

    void post()
    {
        m_queued.store(true, std::memory_order_release);
        s_evWait.putTail(this);
        ev_async_send(s_loop, &s_evAsyncWatcher);
    }

    virtual void start()
    {
    }

public:
    virtual void resume()
    {
        post();
    }

public:
    // True from post() until as_cb() starts this event. A queued event is
    // owned by the event-loop job list and must not be deleted by another
    // event (for example an abort completing a queued AsyncSockProc); its
    // own start() deletes it once the list reaches it.
    std::atomic<bool> m_queued { false };
};

class AsyncSockProc : public evAsyncEvent {
public:
    AsyncSockProc(intptr_t& sockfd, int32_t ev_op_t, AsyncHandle ac, exlib::Locker& locker, void*& opt, int32_t timeout, AsyncIO* pThis)
        : m_sockfd(sockfd)
        , m_ev_op_t(ev_op_t)
        , m_ac(std::move(ac))
        , m_locker(locker)
        , m_opt(opt)
        , m_pThis(pThis)
        , m_abort_version(pThis ? pThis->get_abort_version() : 0)
        , m_timedout(false)
        , m_watching(false)
        , m_completed(false)
    {
        // Create timer if timeout specified
        if (timeout > 0) {
            m_timer = new AsyncIOTimer(timeout, this, [](AsyncIOTimer* timer) {
                // Post to ev loop for safe cancellation
                class CancelEvent : public evAsyncEvent {
                public:
                    CancelEvent(obj_ptr<AsyncIOTimer> timer)
                        : m_timer(timer)
                    {
                    }

                    virtual void start()
                    {
                        // Check if timer was cancelled during message delivery
                        AsyncSockProc* pProc = m_timer->get_data<AsyncSockProc>();
                        if (!m_timer->is_cancelled())
                            pProc->on_timeout();

                        delete this;
                    }

                private:
                    obj_ptr<AsyncIOTimer> m_timer;
                };

                (new CancelEvent(timer))->post();
            });
            m_timer->start();
        }
    }

    virtual void start()
    {
        // An abort/close event processed before this queued task may have
        // already completed it (but deferred deletion because it was still
        // linked in the job list). Do not touch the AsyncIO members anymore:
        // the socket may already be released; just drop the task.
        if (m_completed.load(std::memory_order_acquire)) {
            delete this;
            return;
        }

        if (m_sockfd == SOCKET_ERROR) {
            complete(result_t(SOCKET_ERROR), false);
            return;
        }

        // Timed out while waiting in locker queue. The lock ownership has
        // been transferred to this task before resume(), so we can release it safely here.
        if (m_timedout) {
            complete(result_t::timeout());
            return;
        }

        // Check if aborted while waiting in queue
        if (m_pThis && m_pThis->get_abort_version() != m_abort_version) {
            complete(result_t::abort());
            return;
        }

        m_opt = this;

        ev_io_init(&m_io_watcher, io_cb, m_sockfd, m_ev_op_t);
        ev_io_start(s_loop, &m_io_watcher);
        m_watching = true;
    }

public:
    result_t request()
    {
        if (m_locker.lock(this)) {
            result_t hr = process();
            if (!hr.is_pending()) {
                cleanup_timer();
                m_locker.unlock(this);
                delete this;

                return hr;
            }

            post();
        }

        return result_t::pending();
    }

    virtual result_t process()
    {
        return result_t();
    }

    virtual void after_unwatch()
    {
        result_t hr = process();

        if (hr.is_pending())
            post();
        else
            ready(hr);
    }

    // 唯一完成出口（一次且仅一次）。正常 io 完成 / 超时 / abort / close 都可能
    // 到达这里；二次完成会让调用方状态机跑两次终态转换（double delete）。
    // unlock=false 仅用于排队期早退的 SOCKET_ERROR 路径（fd 已失效，该方向不会
    // 再有新操作排队，不归还 socket 锁）。
    void complete(result_t v, bool unlock = true)
    {
        if (m_completed.exchange(true))
            return;

        m_opt = NULL;
        m_watching = false;
        cleanup_timer();

        if (unlock)
            m_locker.unlock(this);

        m_ac.apost(v);

        // A still-queued task stays owned by the job list (it may sit behind
        // the event that completed it, e.g. asyncAbort cancelling a queued
        // AsyncSockProc); start() will delete it when the list reaches it.
        if (!m_queued.load(std::memory_order_acquire))
            delete this;
    }

    void ready(result_t v)
    {
        complete(v);
    }

    void on_watched()
    {
        if (!m_watching)
            return;

        m_watching = false;
        ev_io_stop(s_loop, &m_io_watcher);

        // Check if aborted
        if (m_pThis && m_pThis->get_abort_version() != m_abort_version) {
            ready(result_t::abort());
            return;
        }

        after_unwatch();
    }

    void cleanup_timer()
    {
        if (m_timer) {
            m_timer->cancel();
            m_timer.Release();
        }
    }

    void on_timeout()
    {
        m_timedout = true;

        // Only active watched operation can be completed immediately.
        // Queued operations will be completed in start() after they own the locker.
        if (m_opt == this && m_watching) {
            ev_io_stop(s_loop, &m_io_watcher);
            m_watching = false;
            ready(result_t::timeout());
        }
    }

public:
    intptr_t& m_sockfd;
    int32_t m_ev_op_t;
    AsyncHandle m_ac;
    exlib::Locker& m_locker;
    void*& m_opt;
    AsyncIO* m_pThis;
    ev_io m_io_watcher;
    obj_ptr<AsyncIOTimer> m_timer;
    intptr_t m_abort_version;
    bool m_timedout;
    bool m_watching;
    std::atomic<bool> m_completed;

private:
    static void io_cb(struct ev_loop* loop, struct ev_io* watcher, int32_t revents)
    {
        AsyncSockProc* p = NULL;
        ((AsyncSockProc*)((intptr_t)watcher - (intptr_t)&p->m_io_watcher))->on_watched();
    }
};

class _acIO : public exlib::OSThread {
public:
    _acIO()
    {
        m_lock.lock();
        s_loop = EV_DEFAULT;
    }

    virtual void Run()
    {
        Runtime rtForThread(NULL);

        ev_async_init(&s_evAsyncWatcher, as_cb);
        ev_async_start(s_loop, &s_evAsyncWatcher);

        m_lock.unlock();
        ev_run(s_loop, 0);
    }

private:
    static void as_cb(struct ev_loop* loop, struct ev_async* watcher,
        int32_t revents)
    {
        exlib::List<evAsyncEvent> jobs;
        evAsyncEvent* p1;

        s_evWait.getList(jobs);

        while ((p1 = jobs.getHead()) != 0) {
            p1->m_queued.store(false, std::memory_order_release);
            p1->start();
        }
    }

public:
    exlib::spinlock m_lock;
};

void InitializeAsyncIOThread()
{
    static _acIO s_acIO;

    s_acIO.start();
    s_acIO.m_lock.lock();
}

result_t AsyncIO::close(AsyncHandle ac, obj_base* keep)
{
    class asyncClose : public evAsyncEvent {
    public:
        asyncClose(intptr_t& sockfd, void*& recvProc, void*& sendProc, AsyncHandle ac, obj_base* keep)
            : m_keep(keep)
            , m_ac(std::move(ac))
            , m_sockfd(sockfd)
            , m_pRecvProc(recvProc)
            , m_pSendProc(sendProc)
        {
        }

        virtual void start()
        {
            // Invalidate the descriptor before it is closed. Other threads read
            // this field without the aio lock (Socket::shutdownWrite sends the
            // half-close FIN, isAlive()/get_fd() probe it), and a descriptor
            // number that is already closed can be handed to an unrelated
            // socket by the next connect()/open() - the reader must never see
            // the stale number as usable.
            intptr_t fd = m_sockfd;
            m_sockfd = INVALID_SOCKET;

            if (fd != INVALID_SOCKET) {
                ::closesocket(fd);

                if (m_pRecvProc)
                    ((AsyncSockProc*)m_pRecvProc)->on_watched();

                if (m_pSendProc)
                    ((AsyncSockProc*)m_pSendProc)->on_watched();
            }

            m_ac.apost(result_t());
            delete this;
        }

    public:
        obj_ptr<obj_base> m_keep;
        AsyncHandle m_ac;
        intptr_t& m_sockfd;
        void*& m_pRecvProc;
        void*& m_pSendProc;
    };

    (new asyncClose(m_fd, m_RecvOpt, m_SendOpt, std::move(ac), keep))->post();
    return result_t::pending();
}

result_t AsyncIO::connect(exlib::string host, int32_t port, AsyncHandle ac, int32_t timeout)
{
    class asyncConnect : public AsyncSockProc {
    public:
        asyncConnect(intptr_t& sockfd, inetAddr& ai, AsyncHandle ac, exlib::Locker& locker, void*& opt, int32_t timeout, AsyncIO* pThis)
            : AsyncSockProc(sockfd, EV_WRITE, std::move(ac), locker, opt, timeout, pThis)
            , m_ai(ai)
        {
        }

        virtual result_t process()
        {
            int32_t n = ::connect(m_sockfd, (struct sockaddr*)&m_ai, m_ai.size());
            if (n == SOCKET_ERROR) {
                int32_t nError = errno;
                if (nError == EINPROGRESS)
                    return result_t::pending();

                return result_t::from_system(-nError);
            }

            return result_t();
        }

        // State of the non-blocking connect: the queued error (the real
        // failure), success, or still in flight.
        result_t connect_state()
        {
#if defined(__linux__)
            // On Linux a repeated connect() reports the error queued by the
            // failed non-blocking attempt and clears it; a completed connect
            // answers 0/EISCONN and one still in flight EALREADY/EINPROGRESS.
            // The value arrives through the syscall return, so it is in the
            // target's errno domain. SO_ERROR is not: under qemu-user it is
            // copied raw from the host, e.g. mips64 gets 111 (x86
            // ECONNREFUSED) where its own ECONNREFUSED is 146, and the error
            // name lookup then finds nothing.
            if (::connect(m_sockfd, (struct sockaddr*)&m_ai, m_ai.size()) == 0)
                return result_t();

            int32_t nError = errno;
            if (nError == EISCONN)
                return result_t();
            if (nError == EALREADY || nError == EINPROGRESS)
                return result_t::pending();

            return result_t::from_system(-nError);
#else
            int32_t nError = 0;
            socklen_t nErrorSize = sizeof(nError);

            if (::getsockopt(m_sockfd, SOL_SOCKET, SO_ERROR, (char*)&nError,
                    &nErrorSize)
                == SOCKET_ERROR)
                return result_t::from_system(-errno);

            // Reading SO_ERROR clears it, so report it now and never retry.
            if (nError != 0)
                return result_t::from_system(-nError);

            inetAddr addr_info;
            socklen_t sz1 = sizeof(addr_info);
            if (::getpeername(m_sockfd, (sockaddr*)&addr_info, &sz1) == SOCKET_ERROR) {
                int32_t nPeerError = errno;

                // ENOTCONN/EINPROGRESS: the handshake has not finished;
                // EINVAL: Darwin reports it for a socket whose attempt failed
                // and whose SO_ERROR was already consumed by an earlier probe.
                if (nPeerError == ENOTCONN || nPeerError == EINPROGRESS
                    || nPeerError == EINVAL)
                    return result_t::pending();

                return result_t::from_system(-nPeerError);
            }

            return result_t();
#endif
        }

        virtual void after_unwatch()
        {
            // A closed descriptor has no state to query (the operation was
            // cancelled by close()); keep the historical answer for it, like the
            // writable event that arrives with the handshake still pending.
            result_t hr = m_sockfd == INVALID_SOCKET
                ? result_t::from_system(-ECONNREFUSED)
                : connect_state();

            if (hr.is_pending())
                hr = result_t::from_system(-ECONNREFUSED);

            if (hr.failed())
                ready(hr);
            else {
                setOption(m_sockfd);
                ready(result_t());
            }
        }

    public:
        inetAddr m_ai;
    };

    if (ac.isSync())
        return result_t::nosync();

    if (m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    inetAddr addr_info;

    addr_info.init(m_family);
    addr_info.setPort(port);
    if (addr_info.addr(host) < 0) {
        exlib::string strAddr;
        result_t hr = net_base::cc_resolve(host, m_family, strAddr);
        if (hr.failed())
            return hr;

        if (addr_info.addr(strAddr) < 0)
            return result_t::invalid_arg();
    }

    return (new asyncConnect(m_fd, addr_info, std::move(ac), m_lockRecv, m_RecvOpt, timeout, this))->request();
}

result_t AsyncIO::accept(obj_ptr<Socket_base>& retVal, AsyncHandle ac)
{
    class asyncAccept : public AsyncSockProc {
    public:
        asyncAccept(intptr_t& sockfd, obj_ptr<Socket_base>& retVal,
            AsyncHandle ac, exlib::Locker& locker, void*& opt)
            : AsyncSockProc(sockfd, EV_READ, std::move(ac), locker, opt, 0, nullptr)
            , m_retVal(retVal)
        {
        }

        virtual result_t process()
        {
            inetAddr ai;
            socklen_t sz = sizeof(ai);
            intptr_t c = ::accept(m_sockfd, (sockaddr*)&ai, &sz);
            if (c == INVALID_SOCKET) {
                int32_t nError = errno;
                return (nError == EWOULDBLOCK) ? result_t::pending() : result_t::from_system(-nError);
            }

            fcntl(c, F_SETFL, fcntl(c, F_GETFL, 0) | O_NONBLOCK);
            fcntl(c, F_SETFD, FD_CLOEXEC);

#ifdef Darwin
            int32_t set_option = 1;
            setsockopt(c, SOL_SOCKET, SO_NOSIGPIPE, &set_option,
                sizeof(set_option));
#endif
            setOption(c);

            obj_ptr<Socket> sock = new Socket(c, ai.family());

            m_retVal = sock;

            return result_t();
        }

    public:
        obj_ptr<Socket_base>& m_retVal;
    };

    if (ac.isSync())
        return result_t::nosync();

    if (m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    return (new asyncAccept(m_fd, retVal, std::move(ac), m_lockRecv, m_RecvOpt))->request();
}

result_t AsyncIO::read(int32_t bytes, obj_ptr<Buffer_base>& retVal,
    AsyncHandle ac, bool bRead, int32_t timeout)
{
    class asyncRecv : public AsyncSockProc {
    public:
        asyncRecv(intptr_t& sockfd, int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac,
            int32_t family, bool bRead, exlib::Locker& locker, void*& opt, int32_t timeout, AsyncIO* pThis)
            : AsyncSockProc(sockfd, EV_READ, std::move(ac), locker, opt, timeout, pThis)
            , m_retVal(retVal)
            , m_pos(0)
            , m_bytes(bytes > 0 ? bytes : SOCKET_BUFF_SIZE)
            , m_family(family)
            , m_bRead(bRead)
        {
        }

        virtual result_t process()
        {
            if (!m_read_buf)
                m_read_buf = new Buffer(NULL, m_bytes);

            char* _buf = (char*)m_read_buf->data();
            do {
                int32_t n;

                if (m_family)
                    n = (int32_t)::recv(m_sockfd, _buf + m_pos, m_read_buf->length() - m_pos,
                        MSG_NOSIGNAL);
                else
                    n = (int32_t)::read(m_sockfd, _buf + m_pos, m_read_buf->length() - m_pos);
                if (n == SOCKET_ERROR) {
                    int32_t nError = errno;
                    if (nError == ECONNRESET)
                        n = 0;
                    else {
                        if (m_pos == 0)
                            m_read_buf.Release();

                        if (nError == EWOULDBLOCK)
                            return result_t::pending();

                        return result_t::from_system(-nError);
                    }
                }

                if (n == 0)
                    m_bRead = false;

                m_pos += n;
                if (m_pos == 0) {
                    return result_t::return_null();
                }
            } while (m_bRead && m_pos < (int32_t)m_read_buf->length());

            m_read_buf->resize(m_pos);
            m_retVal = m_read_buf;
            if (g_tcpdump)
                outLog(console_base::C_NOTICE, clean_string((char*)m_read_buf->data(), m_pos));

            return result_t();
        }

    public:
        obj_ptr<Buffer_base>& m_retVal;
        int32_t m_pos;
        int32_t m_bytes;
        int32_t m_family;
        bool m_bRead;
        obj_ptr<Buffer> m_read_buf;
    };

    if (ac.isSync())
        return result_t::nosync();

    if (m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    return (new asyncRecv(m_fd, bytes, retVal, std::move(ac), m_family, bRead, m_lockRecv, m_RecvOpt, timeout, this))->request();
}

result_t AsyncIO::write(Buffer_base* data, AsyncHandle ac, int32_t timeout)
{
    class asyncSend : public AsyncSockProc {
    public:
        asyncSend(intptr_t& sockfd, Buffer_base* data, AsyncHandle ac, int32_t family, exlib::Locker& locker, void*& opt, int32_t timeout, AsyncIO* pThis)
            : AsyncSockProc(sockfd, EV_WRITE, std::move(ac), locker, opt, timeout, pThis)
            , m_family(family)
        {
            m_data = Buffer::Cast(data);
            m_p = (const char*)m_data->data();
            m_sz = m_data->length();

            if (g_tcpdump)
                outLog(console_base::C_WARN, clean_string(m_p, m_sz));
        }

        virtual result_t process()
        {
            while (m_sz) {
                size_t chunk = m_sz > (1 << 20) ? (1 << 20) : m_sz;
                int64_t n;

                if (m_family)
                    n = (int64_t)::send(m_sockfd, m_p, chunk, MSG_NOSIGNAL);
                else
                    n = (int64_t)::write(m_sockfd, m_p, chunk);
                if (n == SOCKET_ERROR) {
                    int32_t nError = errno;
                    if (nError == EWOULDBLOCK)
                        return result_t::pending();
                    return result_t::from_system(-nError);
                }
                if (n == 0)
                    return result_t::from_system(-EIO);

                m_sz -= (size_t)n;
                m_p += n;
            }

            return result_t();
        }

    public:
        obj_ptr<Buffer> m_data;
        const char* m_p;
        size_t m_sz;
        int32_t m_family;
    };

    if (ac.isSync())
        return result_t::nosync();

    if (m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    return (new asyncSend(m_fd, data, std::move(ac), m_family, m_lockSend, m_SendOpt, timeout, this))->request();
}

void AsyncIO::run(void (*watchProc)(void*))
{
    class asyncRun : public evAsyncEvent {
    public:
        asyncRun(void (*watchProc)(void*))
            : m_proc(watchProc)
        {
        }

        virtual void start()
        {
            m_proc(s_loop);
            delete this;
        }

    public:
        void (*m_proc)(void*);
    };

    (new asyncRun(watchProc))->post();
}

void AsyncIO::abort(obj_base* keep)
{
    class asyncAbort : public evAsyncEvent {
    public:
        asyncAbort(void*& recvProc, void*& sendProc, obj_base* keep)
            : m_keep(keep)
            , m_pRecvProc(recvProc)
            , m_pSendProc(sendProc)
        {
        }

        virtual void start()
        {
            if (m_pRecvProc) {
                AsyncSockProc* pProc = (AsyncSockProc*)m_pRecvProc;
                ev_io_stop(s_loop, &pProc->m_io_watcher);
                pProc->ready(result_t::abort());
            }

            if (m_pSendProc) {
                AsyncSockProc* pProc = (AsyncSockProc*)m_pSendProc;
                ev_io_stop(s_loop, &pProc->m_io_watcher);
                pProc->ready(result_t::abort());
            }

            delete this;
        }

    public:
        obj_ptr<obj_base> m_keep;
        void*& m_pRecvProc;
        void*& m_pSendProc;
    };

    // Increment abort version to invalidate all pending operations
    m_abort_version.inc();
    (new asyncAbort(m_RecvOpt, m_SendOpt, keep))->post();
}
}

#endif