/*
 * Socket.cpp
 *
 *  Created on: Apr 22, 2012
 *      Author: lion
 */

#include "object.h"
#include "ifs/io.h"
#include "Socket.h"
#include "UVSocket.h"
#include "Buffer.h"
#include "Stat.h"
#include <string.h>
#include <fcntl.h>
#include "options.h"
#include "EventInfo.h"
#include "EventEmitter.h"
#include "net_resolve.h"
#include "AsyncUV.h"
#ifndef _WIN32
#include <poll.h>
#endif

namespace fibjs {

result_t socket_isAlive(SOCKET fd, bool& retVal)
{
    retVal = false;

    if (fd == INVALID_SOCKET)
        return result_t();

#ifdef _WIN32
    fd_set readfds;
    fd_set exceptfds;
    FD_ZERO(&readfds);
    FD_ZERO(&exceptfds);
    FD_SET(fd, &readfds);
    FD_SET(fd, &exceptfds);

    timeval tv;
    tv.tv_sec = 0;
    tv.tv_usec = 0;

    int pr = ::select(0, &readfds, NULL, &exceptfds, &tv);
    if (pr == SOCKET_ERROR) {
        int32_t err = WSAGetLastError();
        retVal = err == WSAEINTR;
        return result_t();
    }

    if (pr == 0) {
        retVal = true;
        return result_t();
    }

    if (FD_ISSET(fd, &exceptfds))
        return result_t();

    if (FD_ISSET(fd, &readfds)) {
        char ch;
        int rr = ::recv(fd, &ch, 1, MSG_PEEK);
        if (rr > 0)
            retVal = true;
        else if (rr == SOCKET_ERROR) {
            int32_t err = WSAGetLastError();
            retVal = err == WSAEWOULDBLOCK || err == WSAEINTR;
        }

        return result_t();
    }

    retVal = true;
    return result_t();
#else
    struct pollfd pfd;
    pfd.fd = fd;
    pfd.events = POLLIN | POLLERR | POLLHUP;
#ifdef POLLRDHUP
    pfd.events |= POLLRDHUP;
#endif
    pfd.revents = 0;

    int pr = ::poll(&pfd, 1, 0);
    if (pr < 0) {
        retVal = errno == EINTR;
        return result_t();
    }

    if (pr == 0) {
        retVal = true;
        return result_t();
    }

    if (pfd.revents & (POLLERR | POLLHUP | POLLNVAL
#ifdef POLLRDHUP
            | POLLRDHUP
#endif
            ))
        return result_t();

    if (pfd.revents & POLLIN) {
        char ch;
        int rr = (int)::recv(fd, &ch, 1, MSG_PEEK | MSG_DONTWAIT);
        if (rr > 0)
            retVal = true;
        else if (rr < 0)
            retVal = errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR;

        return result_t();
    }

    retVal = true;
    return result_t();
#endif
}

// The backend dispatch of Socket_base::_new, callable without the JS
// constructor (see the declaration in Socket.h).
result_t create_socket(int32_t family, obj_ptr<Socket_base>& retVal)
{
    if (g_uv_socket || family == net_base::C_AF_UNIX)
        return UVSocket::create(family, retVal);

    return Socket::create(family, retVal);
}

result_t Socket_base::_new(int32_t family, obj_ptr<Socket_base>& retVal,
    v8::Local<v8::Object> This)
{
    return create_socket(family, retVal);
}

Socket::~Socket()
{
    if (m_aio.m_fd != INVALID_SOCKET)
        async([fd = m_aio.m_fd]() {
            ::closesocket(fd);
        });
}

#ifdef _WIN32
extern HANDLE s_hIocp;
#endif

result_t Socket::create(int32_t family, obj_ptr<Socket_base>& retVal)
{
    obj_ptr<Socket> sock = new Socket();

    result_t hr = sock->create(family);
    if (hr.failed())
        return hr;

    retVal = sock;

    return result_t();
}

result_t Socket::create(int32_t family)
{
    if (m_aio.m_fd != INVALID_SOCKET)
        return result_t::invalid_call();

    m_aio.m_family = family;

    // A family-neutral socket defers the fd until connect() resolves the
    // target.  It is used by net.connect's listener form and by Socket(0).
    if (family == 0)
        return result_t();

    if (family == net_base::C_AF_INET)
        family = AF_INET;
    else if (family == net_base::C_AF_INET6)
        family = AF_INET6;
    else
        return result_t::invalid_arg();

#ifdef _WIN32
    m_aio.m_fd = WSASocketW(family, SOCK_STREAM, IPPROTO_IP, NULL, 0, WSA_FLAG_OVERLAPPED);
    if (m_aio.m_fd == INVALID_SOCKET)
        return SocketError("socket");

    CreateIoCompletionPort((HANDLE)m_aio.m_fd, s_hIocp, 0, 0);
#else
    m_aio.m_fd = socket(family, SOCK_STREAM, 0);
    if (m_aio.m_fd == INVALID_SOCKET)
        return SocketError("socket");

    fcntl(m_aio.m_fd, F_SETFL, fcntl(m_aio.m_fd, F_GETFL, 0) | O_NONBLOCK);
    fcntl(m_aio.m_fd, F_SETFD, FD_CLOEXEC);
#endif

#ifdef Darwin
    int32_t set_option = 1;
    setsockopt(m_aio.m_fd, SOL_SOCKET, SO_NOSIGPIPE, &set_option,
        sizeof(set_option));
#endif

    return result_t();
}

result_t Socket::get_fd(int32_t& retVal)
{
    retVal = (int32_t)m_aio.m_fd;
    return result_t();
}

result_t Socket::readBuffer(int32_t bytes, obj_ptr<Buffer_base>& retVal,
    AsyncHandle ac)
{
    return m_aio.read(bytes, retVal, std::move(ac), bytes > 0, m_timeout);
}

result_t Socket::writeBuffer(Buffer_base* data, AsyncHandle ac)
{
    return m_aio.write(data, std::move(ac), m_timeout);
}

result_t Socket::flush(AsyncHandle ac)
{
    return result_t();
}

result_t Socket::close(AsyncHandle ac)
{
    cancelConnectEvent();
    releaseKeepAlive();

    if (ac && ac.isSync())
        return result_t::nosync();

    if (m_aio.m_fd == INVALID_SOCKET)
        return result_t();

    return m_aio.close(std::move(ac), this);
}

result_t Socket::shutdownWrite(AsyncHandle)
{
    // Half-close: the queued writes are already flushed (AsyncEndEmitter calls
    // this after the write queue drained and after the end() payload was
    // written), so a plain shutdown(SHUT_WR) is enough to deliver the FIN.
    //
    // The descriptor is read without the aio lock, like get_fd()/isAlive() do:
    // a close() racing on the ev thread names the same member, but AsyncIO
    // invalidates it before ::closesocket(), so the value read here is either a
    // still open descriptor or INVALID_SOCKET - never a number that was already
    // closed and handed to another socket.
    if (m_aio.m_fd == INVALID_SOCKET)
        return result_t();

#ifdef _WIN32
    // A named pipe has no half-close; end() keeps its close() behaviour.
    if (m_aio.m_family == net_base::C_AF_PIPE)
        return result_t();
#endif

    if (::shutdown(m_aio.m_fd, SHUT_WR) == SOCKET_ERROR) {
        // SocketError() reports the code negated (POSIX errno / WSA error).
        int32_t err = -SocketError();

        // The peer is already gone (ENOTCONN), the descriptor is not a
        // connected socket anymore (EINVAL/EBADF) or the connection was reset:
        // there is nothing left to half-close, so end() still completes.
#ifdef _WIN32
        bool ignorable = err == WSAENOTCONN || err == WSAEINVAL
            || err == WSAENOTSOCK || err == WSAECONNRESET;
#else
        bool ignorable = err == ENOTCONN || err == EINVAL || err == EBADF
            || err == EPIPE || err == ECONNRESET;
#endif

        if (!ignorable)
            return SocketError("shutdown");
    }

    return result_t();
}

result_t Socket::get_family(int32_t& retVal)
{
    // A family-neutral socket has no fd until its first connect(); its family
    // is still meaningful (0 = select from the resolved address).
    if (m_aio.m_fd == INVALID_SOCKET && m_aio.m_family != 0)
        return result_t::invalid_call();

    retVal = m_aio.m_family;

    return result_t();
}

result_t Socket::get_remoteAddress(exlib::string& retVal)
{
    if (m_aio.m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    inetAddr addr_info;
    socklen_t sz = sizeof(addr_info);

    if (::getpeername(m_aio.m_fd, (sockaddr*)&addr_info, &sz) == SOCKET_ERROR)
        return SocketError("getpeername");

    retVal = addr_info.str();

    return result_t();
}

result_t Socket::get_remotePort(int32_t& retVal)
{
    if (m_aio.m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    inetAddr addr_info;
    socklen_t sz = sizeof(addr_info);

    if (::getpeername(m_aio.m_fd, (sockaddr*)&addr_info, &sz) == SOCKET_ERROR)
        return SocketError("getpeername");

    retVal = addr_info.port();

    return result_t();
}

result_t Socket::get_localAddress(exlib::string& retVal)
{
    if (m_aio.m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    inetAddr addr_info;
    socklen_t sz = sizeof(addr_info);

    if (::getsockname(m_aio.m_fd, (sockaddr*)&addr_info, &sz) == SOCKET_ERROR)
        return SocketError("getsockname");

    retVal = addr_info.str();

    return result_t();
}

result_t Socket::get_localPort(int32_t& retVal)
{
    if (m_aio.m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    inetAddr addr_info;
    socklen_t sz = sizeof(addr_info);

    if (::getsockname(m_aio.m_fd, (sockaddr*)&addr_info, &sz) == SOCKET_ERROR)
        return SocketError("getsockname");

    retVal = addr_info.port();

    return result_t();
}

result_t Socket::get_timeout(int32_t& retVal)
{
    retVal = m_timeout;
    return result_t();
}
result_t Socket::set_timeout(int32_t newVal)
{
    m_timeout = newVal;
    return result_t();
}

result_t Socket::setTimeout(int32_t timeout, obj_ptr<Socket_base>& retVal)
{
    m_timeout = timeout;
    retVal = this;
    return result_t();
}

result_t Socket::setTimeout(int32_t timeout, v8::Local<v8::Function> callback, obj_ptr<Socket_base>& retVal)
{
    m_timeout = timeout;
    if (!callback.IsEmpty() && !callback->IsUndefined()) {
        v8::Local<v8::Object> r;
        once(holder()->NewString("timeout"), callback, r);
    }
    retVal = this;
    return result_t();
}

result_t Socket::abort()
{
    m_aio.abort(this);
    return result_t();
}

result_t Socket::bind(exlib::string addr, int32_t port, bool allowIPv4)
{
    if (m_aio.m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    inetAddr addr_info;

    addr_info.init(m_aio.m_family);
    addr_info.setPort(port);
    if (addr_info.addr(addr) < 0)
        return result_t::invalid_arg();

    int32_t on = 1;
#ifndef _WIN32
    setsockopt(m_aio.m_fd, SOL_SOCKET, SO_REUSEADDR, (const char*)&on, sizeof(on));
#endif

    if (m_aio.m_family == net_base::C_AF_INET6) {
        if (allowIPv4)
            on = 0;

        setsockopt(m_aio.m_fd, IPPROTO_IPV6, IPV6_V6ONLY, (const char*)&on,
            sizeof(on));
    }

    if (::bind(m_aio.m_fd, (struct sockaddr*)&addr_info, addr_info.size())
        == SOCKET_ERROR)
        return SocketError("bind");

#ifdef _WIN32
    m_bBind = TRUE;
#endif

    return result_t();
}

result_t Socket::bind(int32_t port, bool allowIPv4)
{
    if (m_aio.m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    return bind("", port, allowIPv4);
}

result_t Socket::listen(int32_t backlog)
{
    if (m_aio.m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    if (::listen(m_aio.m_fd, backlog) == SOCKET_ERROR)
        return SocketError("listen");

    return result_t();
}

class connectWrapper : public AsyncEvent {
public:
    connectWrapper(Socket* sock, AsyncHandle ac, exlib::string target, bool use_path, int32_t port)
        : m_sock(sock)
        , m_ac(std::move(ac))
        , m_bEvent(false)
        , m_target(target)
        , m_use_path(use_path)
        , m_port(port)
    {
        setAsync();
    }

    connectWrapper(Isolate* isolate, Socket* sock, exlib::string target, bool use_path, int32_t port)
        : AsyncEvent(isolate)
        , m_sock(sock)
        , m_ac(nullptr)
        , m_bEvent(true)
        , m_target(target)
        , m_use_path(use_path)
        , m_port(port)
    {
        setAsync();
        m_sock->isolate_ref();
    }

    ~connectWrapper()
    {
        // The event-mode wrapper owns the isolate reference; the async form is
        // kept alive by the caller's fiber. This is a construction-time
        // property: m_ac is detached by delivery, so it can no longer carry it.
        if (m_bEvent)
            m_sock->isolate_unref();
    }

        // The connect failure with its Node.js context; the value carries it to
        // both consumers: the caller (m_ac.post) and the reader's error emit
        // (on_connected).
        result_t error_value(result_t v) const
        {
            return m_use_path
                ? result_t::from_system(v).with_syscall("connect").with_path(m_target).arg("path", m_target)
                : result_t::from_system(v).with_syscall("connect").with_hostname(m_target).arg("host", m_target).arg("port", m_port);
        }

        virtual result_t post(result_t v)
        {
            if (!m_bEvent) {
                if (v.failed())
                    v = error_value(v);

                m_sock->on_connected(v.failed() ? v : result_t());
                m_ac.post(v);
            } else {
                if (v.failed()) {
                    v = error_value(v);

                    obj_ptr<EventInfo> ev = new EventInfo(m_sock, "error", v);
                    Variant var = ev;
                    m_sock->postStreamEvent(static_cast<Stream_base*>(m_sock.get()), "error", &var, 1);
                    // Node.js: a failed connect closes with hadError, right
                    // after the single error delivery (the reader's own close
                    // is then a no-op behind the one-shot guard).
                    m_sock->emitClose(m_sock, true);
                    m_sock->on_connected(v);
                } else {
                    // 'connect' is delivered by on_connected() itself: it is
                    // queued before the reader starts, so it can never arrive
                    // after 'data'/'end'/'close'.
                    m_sock->on_connected();
                }
            }
            delete this;
            return result_t();
        }

private:
    obj_ptr<Socket> m_sock;
    AsyncHandle m_ac;
    bool m_bEvent;
    exlib::string m_target;
    bool m_use_path;
    int32_t m_port;
};

void report_connect_error_deferred(obj_ptr<Socket_base> keep, Isolate* isolate,
    std::function<void()> emit)
{
    if (!isolate || isolate->is_terminating())
        return;

    // Post to the owner isolate's job queue instead of emitting inline:
    // connect() can fail synchronously (resolution or argument errors) while
    // the JS call is still on the stack, and the queued job runs only after
    // connect() returns, so listeners attached later in the same turn see it.
    isolate->sync([keep, isolate, emit]() {
        if (!isolate->is_terminating())
            emit();
    });
}

void Socket::report_connect_error(result_t err, Isolate* isolate)
{
    if (m_connect_event) {
        obj_ptr<Socket_base> keep = this;
        report_connect_error_deferred(keep, isolate, [this, err]() {
            obj_ptr<EventInfo> ev = new EventInfo(this, "error", err);
            Variant var = ev;
            postStreamEvent(static_cast<Stream_base*>(this), "error", &var, 1);
            emitClose(this, true);
            on_connected(err);
        });
        return;
    }
    on_connected(err);
}

result_t Socket::connect_address(int32_t port, exlib::string address,
    int32_t timeout, exlib::string target, obj_ptr<Stream_base>& retVal,
    AsyncHandle ac)
{
    retVal = this;

    bool use_path = port == 0;

#ifdef _WIN32
    if (!m_bBind && !use_path) {
        result_t hr = bind(0, TRUE);
        if (hr.failed())
            return hr;
    }
#endif

    if (!m_connect_event)
        return m_aio.connect(address, port, new connectWrapper(this, std::move(ac), target, use_path, port), timeout);

    m_aio.connect(address, port, new connectWrapper(holder(), this, target, use_path, port), timeout);
    return result_t();
}

result_t Socket::connect_resolved(int32_t port, exlib::string host, int32_t timeout,
    int32_t family, int32_t hints, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    // Direct Socket options may be used from a fiber without a JS isolate (for
    // example during worker teardown); keep the old AsyncIO resolution path in
    // that case instead of posting through a dying isolate.
    Isolate* isolate = Isolate::current();
    if (!isolate) {
        if (m_aio.m_family == 0) {
            result_t hr = create(net_base::C_AF_INET);
            if (hr.failed()) {
                on_connected(hr);
                return hr;
            }
        }

        return connect_address(port, host, timeout, host, retVal, std::move(ac));
    }

    ResolvedHost resolved;
    result_t hr = resolve_host(host, family,
        connect_lookup_hints(family, hints), "ipv4first", resolved, isolate);
    if (hr.failed()) {
        report_connect_error(hr, isolate);
        return hr;
    }

    if (m_aio.m_family == 0) {
        hr = create(resolved.family == 6 ? net_base::C_AF_INET6 : net_base::C_AF_INET);
        if (hr.failed()) {
            report_connect_error(hr, isolate);
            return hr;
        }
    }

    return connect_address(port, resolved.address, timeout, host, retVal,
        std::move(ac));
}

result_t Socket::connect_target(int32_t port, exlib::string host, int32_t timeout,
    int32_t family, int32_t hints, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (port == 0) {
        if (m_aio.m_family == 0) {
            result_t hr = create(net_base::C_AF_UNIX);
            if (hr.failed()) {
                report_connect_error(hr, Isolate::current());
                return hr;
            }
        }

        return connect_address(0, host, timeout, host, retVal, std::move(ac));
    }

    int32_t current = m_aio.m_family == net_base::C_AF_INET6 ? 6
        : (m_aio.m_family == net_base::C_AF_INET ? 4 : 0);
    int32_t requested = family == 0 ? current : family;

    if (current != 0 && requested != 0 && current != requested) {
        result_t hr = result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_format("the socket was created for IPv%d and cannot connect with family %d",
                current, requested)
            .arg("family", family);
        report_connect_error(hr, Isolate::current());
        return hr;
    }

    return connect_resolved(port, host, timeout, requested, hints, retVal,
        std::move(ac));
}

result_t Socket::connect(int32_t port, exlib::string host, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        startConnectEvent();
        return result_t::nosync();
    }

    markConnectStarted();
    ensureConnectEventScope();

    if (m_aio.m_family != 0) {
        if (port == 0)
            return connect_address(0, host, timeout, host, retVal, std::move(ac));

        int32_t family = m_aio.m_family == net_base::C_AF_INET6 ? 6 : 4;
        return connect_resolved(port, host, timeout, family, 0, retVal,
            std::move(ac));
    }

    return connect_target(port, host, timeout, 0, 0, retVal, std::move(ac));
}

result_t Socket::connect(exlib::string path, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(0, path, timeout, retVal, std::move(ac));
}

result_t Socket::connect(ConnectOptions* options, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        startConnectEvent();
        return result_t::nosync();
    }

    markConnectStarted();
    ensureConnectEventScope();

    int32_t family = options->family.value_or(0);
    int32_t hints = options->hints.value_or(0);

    return connect_target(options->port.value(), options->host.value(),
        options->timeout.value(), family, hints, retVal, std::move(ac));
}

result_t Socket::connect(int32_t port, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(port, "localhost", 0, connectListener, retVal, std::move(ac));
}

result_t Socket::connect(int32_t port, exlib::string host, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(port, host, 0, connectListener, retVal, std::move(ac));
}

result_t Socket::connect(int32_t port, exlib::string host, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        v8::Local<v8::Object> _retVal;
        once(holder()->NewString("connect"), connectListener, _retVal);
    }

    return connect(port, host, timeout, retVal, std::move(ac));
}

result_t Socket::connect(exlib::string path, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(0, path, 0, connectListener, retVal, std::move(ac));
}

result_t Socket::connect(exlib::string path, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(0, path, timeout, connectListener, retVal, std::move(ac));
}

result_t Socket::connect(ConnectOptions* options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        v8::Local<v8::Object> _retVal;
        once(holder()->NewString("connect"), connectListener, _retVal);
    }

    return connect(options, retVal, std::move(ac));
}

result_t Socket::accept(obj_ptr<Socket_base>& retVal, AsyncHandle ac)
{
    return m_aio.accept(retVal, std::move(ac));
}

result_t Socket::send(Union_send_data data, int32_t& retVal, AsyncHandle ac)
{
    if (std::holds_alternative<obj_ptr<Buffer_base>>(data))
        return send(std::get<obj_ptr<Buffer_base>>(data).get(), retVal, std::move(ac));

    return send(std::get<exlib::string>(data), retVal, std::move(ac));
}

result_t Socket::send(Buffer_base* data, int32_t& retVal, AsyncHandle ac)
{
    retVal = Buffer::Cast(data)->length();
    return m_aio.write(data, std::move(ac), m_timeout);
}

result_t Socket::send(exlib::string data, int32_t& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<Buffer_base> buf;
    result_t hr = Buffer_base::from(data, "utf8", buf);
    if (hr.failed())
        return hr;

    retVal = (int32_t)data.length();
    return m_aio.write(buf, std::move(ac), m_timeout);
}

result_t Socket::recv(int32_t bytes, obj_ptr<Buffer_base>& retVal,
    AsyncHandle ac)
{
    return m_aio.read(bytes, retVal, std::move(ac), false, m_timeout);
}

extern void setKeepAlive(SOCKET sockfd, int32_t enable, int32_t initialDelay, int32_t keepInterval, int32_t keepCount);
extern void setNoDelay(SOCKET sockfd, int32_t enable);

result_t Socket::setKeepAlive(bool enable, int32_t initialDelay, obj_ptr<Socket_base>& retVal)
{
    if (m_aio.m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    retVal = this;
    fibjs::setKeepAlive(m_aio.m_fd, enable ? 1 : 0, initialDelay, 0, 0);
    return result_t();
}

result_t Socket::setNoDelay(bool noDelay, obj_ptr<Socket_base>& retVal)
{
    if (m_aio.m_fd == INVALID_SOCKET)
        return result_t::invalid_call();

    retVal = this;
    fibjs::setNoDelay(m_aio.m_fd, noDelay ? 1 : 0);
    return result_t();
}

result_t Socket::isAlive(bool& retVal)
{
    retVal = false;

    if (m_aio.m_fd == INVALID_SOCKET || !m_connected.value() || m_readEnded || m_destroyed)
        return result_t();

    return socket_isAlive((SOCKET)m_aio.m_fd, retVal);
}
}
