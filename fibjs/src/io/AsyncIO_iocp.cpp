/*
 * AsyncIO_iocp.cpp
 *
 *  Created on: Feb 11, 2016
 *      Author: lion
 */

#ifdef _WIN32

#include "object.h"
#include "utils.h"
#include "Socket.h"
#include "ifs/net.h"
#include "ifs/console.h"
#include "Buffer.h"
#include <atomic>
#include <fcntl.h>
#include <mswsock.h>
#include <mstcpip.h>
#include <exlib/include/thread.h>
#include "options.h"

namespace fibjs {

void setKeepAlive(SOCKET s, int32_t enable, int32_t initialDelay, int32_t keepInterval = 0, int32_t keepCount = 0)
{
    (void)keepCount; // Windows does not support keepCount

    setsockopt(s, SOL_SOCKET, SO_KEEPALIVE, (const char*)&enable, sizeof(enable));

    if (enable && initialDelay > 0) {
        if (keepInterval <= 0)
            keepInterval = 1;
        tcp_keepalive Settings = { 1, (ULONG)initialDelay * 1000, (ULONG)keepInterval * 1000 };
        DWORD dwBytes = 0L;

        WSAIoctl(s, SIO_KEEPALIVE_VALS, &Settings, sizeof(Settings), NULL, 0,
            &dwBytes, NULL, NULL);
    }
}

void setNoDelay(SOCKET s, int32_t enable)
{
    setsockopt(s, IPPROTO_TCP, TCP_NODELAY, (const char*)&enable, sizeof(enable));
}

void setOption(SOCKET s)
{
    setKeepAlive(s, 1, KEEPALIVE_TIMEOUT, 20);
    setNoDelay(s, 1);
}

HANDLE s_hIocp;

class asyncProc;

// Event to post timeout cancellation to IOCP thread
class CancelEvent : public OVERLAPPED,
                    public exlib::Task_base {
public:
    CancelEvent(obj_ptr<AsyncIOTimer> timer, SOCKET s, OVERLAPPED* pOverlapped)
        : m_timer(timer)
        , m_s(s)
        , m_pOverlapped(pOverlapped)
    {
        memset((OVERLAPPED*)this, 0, sizeof(OVERLAPPED));
    }

    virtual void resume()
    {
        PostQueuedCompletionStatus(s_hIocp, -2, -2, (LPOVERLAPPED)this);
    }

    void proc();

private:
    obj_ptr<AsyncIOTimer> m_timer;
    SOCKET m_s;
    OVERLAPPED* m_pOverlapped;
};

class asyncProc : public OVERLAPPED,
                  public exlib::Task_base {
public:
    asyncProc(SOCKET s, AsyncHandle ac, exlib::Locker& locker, int32_t timeout = 0, AsyncIO* pThis = NULL)
        : m_s(s)
        , m_ac(std::move(ac))
        , m_locker(locker)
        , m_next(NULL)
        , m_timeout_cancelled(false)
        , m_pThis(pThis)
        , m_abort_version(pThis ? pThis->get_abort_version() : 0)
    {
        memset((OVERLAPPED*)this, 0, sizeof(OVERLAPPED));
        
        // Create timer if timeout specified
        if (timeout > 0) {
            SOCKET socket_handle = m_s;
            OVERLAPPED* pOverlapped = this;
            m_timer = new AsyncIOTimer(timeout, this, [socket_handle, pOverlapped](AsyncIOTimer* timer) {
                // Post to IOCP thread for safe cancellation check
                (new CancelEvent(timer, socket_handle, pOverlapped))->resume();
            });
            m_timer->start();
        }
    }

    virtual ~asyncProc()
    {
    }

public:
    virtual void resume()
    {
        PostQueuedCompletionStatus(s_hIocp, -1, -1, (LPOVERLAPPED)this);
    }

public:
    void post()
    {
        if (m_locker.lock(this))
            PostQueuedCompletionStatus(s_hIocp, -1, -1, (LPOVERLAPPED)this);
    }

    void proc()
    {
        // Check if timed out while waiting in locker queue
        if (m_timeout_cancelled) {
            cleanup_timer();
            m_locker.unlock(this);
            if (mark_completed())
                m_ac.apost(result_t::timeout());
            delete this;
            return;
        }

        // Check if aborted while waiting in queue
        if (m_pThis && m_pThis->get_abort_version() != m_abort_version) {
            cleanup_timer();
            m_locker.unlock(this);
            if (mark_completed())
                m_ac.apost(result_t::abort());
            delete this;
            return;
        }

        result_t hr = process();
        if (!hr.is_pending())
            asyncProc::ready(0, hr.code());   // the nError channel speaks raw codes
    }

    virtual result_t process()
    {
        return result_t();
    }

    virtual void ready(DWORD dwBytes, int32_t nError)
    {
        cleanup_timer();
        m_locker.unlock(this);

        // A pending operation must complete its caller's event exactly once: the
        // normal IOCP completion, the timeout path and the abort path can all end
        // up here, and completing the same AsyncEvent twice makes the caller's
        // state machine run its terminal transition twice (double delete).
        if (!mark_completed())
            return;

        // The nError channel speaks raw codes; the explicit form is the
        // documented boundary where one becomes a value again.
        m_ac.apost(result_t(nError));
        delete this;
    }

    // One-shot guard for the completion above.
    bool mark_completed()
    {
        return !m_completed.exchange(true);
    }
    
    void cleanup_timer()
    {
        if (m_timer) {
            m_timer->cancel();
            m_timer.Release();
        }
    }
    
    // Check if operation was aborted or timed out
    // Returns adjusted error code
    int32_t check_abort_timeout(int32_t nError)
    {
        if (nError == -ERROR_OPERATION_ABORTED) {
            if (m_timeout_cancelled)
                return CALL_E_TIMEOUT;
            else if (m_pThis && m_pThis->get_abort_version() != m_abort_version)
                return CALL_E_ABORT;
        }
        return nError;
    }

public:
    SOCKET m_s;
    AsyncHandle m_ac;
    exlib::Locker& m_locker;
    asyncProc* m_next;
    obj_ptr<AsyncIOTimer> m_timer;
    bool m_timeout_cancelled;
    AsyncIO* m_pThis;
    intptr_t m_abort_version;
    std::atomic<bool> m_completed { false };
};

// CancelEvent::proc() implementation - must be after asyncProc definition
inline void CancelEvent::proc()
{
    // Check if timer was cancelled during message delivery
    asyncProc* pProc = m_timer->get_data<asyncProc>();
    if (!m_timer->is_cancelled()) {
        // Set flag so ready() knows this was a timeout
        pProc->m_timeout_cancelled = true;
        // Cancel the I/O operation - IOCP will return ERROR_OPERATION_ABORTED
        CancelIoEx((HANDLE)m_s, m_pOverlapped);
    }
    delete this;
}

class _acIO : public exlib::OSThread {
public:
    _acIO()
    {
        WSADATA wsaData;
        int32_t iResult;

        iResult = WSAStartup(MAKEWORD(2, 2), &wsaData);
        if (iResult != 0) {
            printf("WSAStartup failed: %d\n", iResult);
            exit(-1);
        }

        s_hIocp = ::CreateIoCompletionPort(INVALID_HANDLE_VALUE, 0, 0, 0);
    }

    virtual void Run()
    {
        int32_t bRet;
        ULONG_PTR v;
        DWORD dwBytes, dwError;
        LPOVERLAPPED pOverlap;

        Runtime rtForThread(NULL);

        while (true) {
            v = 0;
            pOverlap = NULL;

            bRet = GetQueuedCompletionStatus(s_hIocp, &dwBytes, &v, &pOverlap,
                INFINITE);

            if (!bRet)
                dwError = ::GetLastError();
            else
                dwError = 0;

            if (dwBytes == -2 && v == -2 && bRet)
                ((CancelEvent*)pOverlap)->proc();
            else if (dwBytes == -1 && v == -1 && bRet)
                ((asyncProc*)pOverlap)->proc();
            else if (bRet || (dwError != WAIT_TIMEOUT))
                ((asyncProc*)pOverlap)->ready(dwBytes, -(int32_t)dwError);
        }
    }
};

void InitializeAsyncIOThread()
{
    static _acIO s_acIO;
    s_acIO.start();
}

result_t net_base::backend(exlib::string& retVal)
{
    retVal = "IOCP";
    return result_t();
}

result_t AsyncIO::connect(exlib::string host, int32_t port, AsyncHandle ac, int32_t timeout)
{
    class asyncConnect : public asyncProc {
    public:
        asyncConnect(SOCKET s, inetAddr& ai, AsyncHandle ac, exlib::Locker& locker, int32_t timeout, AsyncIO* pThis)
            : asyncProc(s, std::move(ac), locker, timeout, pThis)
            , m_ai(ai)
        {
        }

        virtual result_t process()
        {
            static LPFN_CONNECTEX ConnectEx;
            int32_t nError;

            if (!ConnectEx) {
                GUID guidConnectEx = WSAID_CONNECTEX;
                DWORD dwBytes;

                if (SOCKET_ERROR
                    == WSAIoctl(m_s, SIO_GET_EXTENSION_FUNCTION_POINTER,
                        &guidConnectEx, sizeof(guidConnectEx),
                        &ConnectEx, sizeof(ConnectEx), &dwBytes, NULL,
                        NULL)) {
                    return result_t::from_system(SocketError());
                }
            }

            if (ConnectEx(m_s, (sockaddr*)&m_ai, (int32_t)m_ai.size(), NULL, 0,
                    NULL, this))
                return result_t::pending();

            nError = WSAGetLastError();
            if (nError == WSA_IO_PENDING)
                return result_t::pending();

            return result_t::from_system(-nError);
        }

        virtual void ready(DWORD dwBytes, int32_t nError)
        {
            nError = check_abort_timeout(nError);
            
            if (!nError) {
                setsockopt(m_s, SOL_SOCKET, SO_UPDATE_CONNECT_CONTEXT, NULL, 0);
                setOption(m_s);
            }
            asyncProc::ready(dwBytes, nError);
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
    if (addr_info.addr(host.c_str()) < 0) {
        exlib::string strAddr;
        result_t hr = net_base::cc_resolve(host, m_family, strAddr);
        if (hr.failed())
            return hr;

        if (addr_info.addr(strAddr.c_str()) < 0)
            return result_t::invalid_arg();
    }

    (new asyncConnect(m_fd, addr_info, std::move(ac), m_lockRecv, timeout, this))->post();
    return result_t::pending();
}

result_t AsyncIO::accept(obj_ptr<Socket_base>& retVal, AsyncHandle ac)
{
    class asyncAccept : public asyncProc {
    public:
        asyncAccept(SOCKET s, SOCKET sListen, obj_ptr<Socket_base>& retVal,
            AsyncHandle ac, exlib::Locker& locker)
            : asyncProc(s, std::move(ac), locker)
            , m_sListen(sListen)
            , m_retVal(retVal)
        {
        }

        virtual result_t process()
        {
            static LPFN_ACCEPTEX AcceptEx;
            int32_t nError;

            if (!AcceptEx) {
                GUID guidAcceptEx = WSAID_ACCEPTEX;
                DWORD dwBytes;

                if (SOCKET_ERROR
                    == WSAIoctl(m_s, SIO_GET_EXTENSION_FUNCTION_POINTER,
                        &guidAcceptEx, sizeof(guidAcceptEx), &AcceptEx,
                        sizeof(AcceptEx), &dwBytes, NULL, NULL))
                    return result_t::from_system(SocketError());
            }

            if (AcceptEx(m_sListen, m_s, &m_Buf, 0, sizeof(inetAddr) + 16,
                    sizeof(inetAddr) + 16, NULL, this))
                return result_t::pending();

            nError = GetLastError();
            return (nError == ERROR_IO_PENDING) ? result_t::pending() : result_t::from_system(-nError);
        }

        virtual void ready(DWORD dwBytes, int32_t nError)
        {
            if (!nError) {
                setsockopt(m_s, SOL_SOCKET, SO_UPDATE_ACCEPT_CONTEXT,
                    (char*)&m_sListen, sizeof(m_sListen));
                setOption(m_s);
            }
            asyncProc::ready(dwBytes, nError);
        }

    public:
        SOCKET m_sListen;
        obj_ptr<Socket_base>& m_retVal;
        char m_Buf[(sizeof(inetAddr) + 16) * 2];
    };

    if (ac.isSync())
        return result_t::nosync();

    if (m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    obj_ptr<Socket> s = new Socket(true);
    result_t hr = s->create(m_family);
    if (hr.failed())
        return hr;

    retVal = s;

    asyncAccept* pa = new asyncAccept(s->m_aio.m_fd, m_fd, retVal, std::move(ac), m_lockRecv);
    s.Release();

    pa->post();
    return result_t::pending();
}

result_t AsyncIO::read(int32_t bytes, obj_ptr<Buffer_base>& retVal,
    AsyncHandle ac, bool bRead, int32_t timeout)
{
    class asyncRecv : public asyncProc {
    public:
        asyncRecv(SOCKET s, int32_t bytes, obj_ptr<Buffer_base>& retVal,
            AsyncHandle ac, bool bRead, exlib::Locker& locker, int32_t timeout, AsyncIO* pThis)
            : asyncProc(s, std::move(ac), locker, timeout, pThis)
            , m_retVal(retVal)
            , m_pos(0)
            , m_bRead(bRead)
        {
            m_read_buf = new Buffer(NULL, bytes > 0 ? bytes : SOCKET_BUFF_SIZE);
        }

        virtual result_t process()
        {
            int32_t nError;

            DWORD len = (DWORD)m_read_buf->length() - m_pos;
            if (ReadFile((HANDLE)m_s, m_read_buf->data() + m_pos, (len <= 65536) ? len : 65536, NULL, this))
                return result_t::pending();

            nError = GetLastError();

            if (nError == ERROR_BROKEN_PIPE)
                return result_t::return_null();

            if (nError == ERROR_IO_PENDING)
                return result_t::pending();

            return result_t::from_system(-nError);
        }

        virtual void ready(DWORD dwBytes, int32_t nError)
        {
            nError = check_abort_timeout(nError);
            if (nError == CALL_E_TIMEOUT || nError == CALL_E_ABORT) {
                asyncProc::ready(dwBytes, nError);
                return;
            }

            if (nError == -ERROR_BROKEN_PIPE || nError == -ERROR_NETNAME_DELETED) {
                nError = 0;
                dwBytes = 0;
            }

            if (dwBytes == 0)
                m_bRead = false;

            if (!nError) {
                m_pos += dwBytes;

                if (m_bRead && m_pos < (int32_t)m_read_buf->length()) {
                    proc();
                    return;
                }

                if (m_pos) {
                    m_read_buf->resize(m_pos);
                    m_retVal = m_read_buf;

                    if (g_tcpdump)
                        outLog(console_base::C_NOTICE, clean_string((char*)m_read_buf->data(), m_pos));
                } else
                    nError = CALL_RETURN_NULL;
            }

            asyncProc::ready(dwBytes, nError);
        }

    public:
        obj_ptr<Buffer_base>& m_retVal;
        int32_t m_pos;
        bool m_bRead;
        obj_ptr<Buffer> m_read_buf;
    };

    if (ac.isSync())
        return result_t::nosync();

    if (m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    (new asyncRecv(m_fd, bytes, retVal, std::move(ac), bRead, m_lockRecv, timeout, this))->post();
    return result_t::pending();
}

result_t AsyncIO::write(Buffer_base* data, AsyncHandle ac, int32_t timeout)
{
    class asyncSend : public asyncProc {
    public:
        asyncSend(SOCKET s, Buffer_base* data, AsyncHandle ac, exlib::Locker& locker, int32_t timeout, AsyncIO* pThis)
            : asyncProc(s, std::move(ac), locker, timeout, pThis)
        {
            m_buf = Buffer::Cast(data);
            m_p = (const char*)m_buf->data();
            m_sz = m_buf->length();

            if (g_tcpdump)
                outLog(console_base::C_WARN, clean_string(m_p, (int32_t)(m_sz > 0x7fffffff ? 0x7fffffff : m_sz)));
        }

        virtual result_t process()
        {
            int32_t nError;

            DWORD len = (DWORD)((m_sz <= 65536) ? m_sz : 65536);
            if (WriteFile((HANDLE)m_s, (LPCSTR)m_p, len, NULL, this))
                return result_t::pending();

            nError = GetLastError();
            return (nError == ERROR_IO_PENDING) ? result_t::pending() : result_t::from_system(-nError);
        }

        virtual void ready(DWORD dwBytes, int32_t nError)
        {
            nError = check_abort_timeout(nError);
            if (nError == CALL_E_TIMEOUT || nError == CALL_E_ABORT) {
                asyncProc::ready(dwBytes, nError);
                return;
            }

            if (!nError) {
                m_p += dwBytes;
                m_sz -= dwBytes;

                if (m_sz > 0) {
                    proc();
                    return;
                }
            }

            asyncProc::ready(dwBytes, nError);
        }

    public:
        obj_ptr<Buffer> m_buf;
        const char* m_p;
        size_t m_sz;
    };

    if (ac.isSync())
        return result_t::nosync();

    if (m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    (new asyncSend(m_fd, data, std::move(ac), m_lockSend, timeout, this))->post();
    return result_t::pending();
}

void AsyncIO::abort(obj_base* keep)
{
    (void)keep;

    // Increment abort version to invalidate all pending operations
    m_abort_version.inc();
    
    // For IOCP backend, cancel all pending I/O operations
    if (m_fd != INVALID_SOCKET)
        CancelIoEx((HANDLE)m_fd, NULL);
    
    // Note: We don't clear the flag immediately because IOCP operations
    // complete asynchronously. The flag serves as a generation counter.
    // Operations remember the generation when they started and compare.
}
}

#endif
