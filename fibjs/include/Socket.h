/*
 * Socket.h
 *
 *  Created on: Apr 22, 2012
 *      Author: lion
 */

#pragma once

#include "ifs/Socket.h"
#include "inetAddr.h"
#include "AsyncIO.h"
#include "Timer.h"
#include "AsyncStream.h"
#include <functional>

namespace fibjs {

result_t socket_isAlive(SOCKET fd, bool& retVal);

// The backend dispatch behind Socket_base::_new, callable outside the JS
// constructor: the async phase builds sockets through it (`_new` is a JS entry
// and must not run off the JS thread,
// plans/async-phase-discipline-audit-2026-10-05.md §3-F14).
result_t create_socket(int32_t family, obj_ptr<Socket_base>& retVal);

// Deliver a failed connect to a once listener after connect() returns to its
// caller: the emission is queued on the owning isolate's job queue. The keep
// reference holds the socket alive until the queued job runs.
void report_connect_error_deferred(obj_ptr<Socket_base> keep, Isolate* isolate,
    std::function<void()> emit);

class Socket : public AsyncStream<Socket_base> {
    FIBER_FREE();

public:
    Socket(bool connected = false)
        : m_aio(INVALID_SOCKET, net_base::C_AF_INET)
        , m_timeout(0)
#ifdef _WIN32
        , m_bBind(FALSE)
#endif
    {
        if (connected)
            m_connected = 1;
        else
            m_needsConnect = true;
    }

    Socket(SOCKET s, int32_t family)
        : m_aio(s, family)
        , m_timeout(0)
#ifdef _WIN32
        , m_bBind(FALSE)
#endif
    {
        // An accepted socket is connected by construction.
        m_connected = 1;
    }

    virtual ~Socket();

public:
    // object_base
    virtual result_t stop()
    {
        return abort();
    }

public:
    // Stream_base
    virtual result_t get_fd(int32_t& retVal);
    virtual result_t readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal,
        AsyncHandle ac);
    virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac);
    virtual result_t flush(AsyncHandle ac);
    virtual result_t close(AsyncHandle ac);
    virtual result_t shutdownWrite(AsyncHandle ac);

public:
    // Socket_base
    virtual result_t get_family(int32_t& retVal);
    virtual result_t get_remoteAddress(exlib::string& retVal);
    virtual result_t get_remotePort(int32_t& retVal);
    virtual result_t get_localAddress(exlib::string& retVal);
    virtual result_t get_localPort(int32_t& retVal);
    virtual result_t get_timeout(int32_t& retVal);
    virtual result_t set_timeout(int32_t newVal);
    virtual result_t connect(int32_t port, exlib::string host, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(exlib::string path, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(ConnectOptions* options, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(int32_t port, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(int32_t port, exlib::string host, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(int32_t port, exlib::string host, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(exlib::string path, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(exlib::string path, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(ConnectOptions* options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t bind(exlib::string addr, int32_t port, bool allowIPv4);
    virtual result_t bind(int32_t port, bool allowIPv4);
    virtual result_t listen(int32_t backlog);
    virtual result_t accept(obj_ptr<Socket_base>& retVal, AsyncHandle ac);
    virtual result_t setKeepAlive(bool enable, int32_t initialDelay, obj_ptr<Socket_base>& retVal);
    virtual result_t setNoDelay(bool noDelay, obj_ptr<Socket_base>& retVal);
    virtual result_t isAlive(bool& retVal);
    virtual result_t recv(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    virtual result_t send(Union_send_data data, int32_t& retVal, AsyncHandle ac);
    // the merged entry dispatches to the per-type implementations: a string is
    // encoded as utf8
    result_t send(Buffer_base* data, int32_t& retVal, AsyncHandle ac);
    result_t send(exlib::string data, int32_t& retVal, AsyncHandle ac);
    virtual result_t abort();
    virtual result_t setTimeout(int32_t timeout, obj_ptr<Socket_base>& retVal);
    virtual result_t setTimeout(int32_t timeout, v8::Local<v8::Function> callback, obj_ptr<Socket_base>& retVal);

public:
    static result_t create(int32_t family, obj_ptr<Socket_base>& retVal);

private:
    result_t create(int32_t family);
    result_t connect_address(int32_t port, exlib::string address, int32_t timeout,
        exlib::string target, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    result_t connect_resolved(int32_t port, exlib::string host, int32_t timeout,
        int32_t family, int32_t hints, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    result_t connect_target(int32_t port, exlib::string host, int32_t timeout,
        int32_t family, int32_t hints, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    void report_connect_error(result_t err, Isolate* isolate);

private:
    AsyncIO m_aio;
    int32_t m_timeout;

#ifdef _WIN32
    BOOL m_bBind;
#endif

    friend class AsyncIO;
};
}
