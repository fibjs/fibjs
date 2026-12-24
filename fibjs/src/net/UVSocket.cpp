/*
 * UVSocket.cpp
 *
 *  Created on: Mar 29, 2021
 *      Author: lion
 */

#include "object.h"
#include "ifs/io.h"
#include "Socket.h"
#include "UVSocket.h"
#include "Buffer.h"
#include "EventInfo.h"
#include "EventEmitter.h"
#include "net_resolve.h"
#include "AsyncUV.h"

namespace fibjs {

result_t UVSocket::create(int32_t family, obj_ptr<Socket_base>& retVal)
{
    if (family != net_base::C_AF_INET
        && family != net_base::C_AF_INET6
        && family != net_base::C_AF_UNIX
        && family != 0)
        return result_t::invalid_arg();

    obj_ptr<UVSocket> sock = new UVSocket(family);

    result_t hr = uv_call([&] {
        if (family == net_base::C_AF_UNIX)
            return uv_pipe_init(s_uv_loop, &sock->m_pipe, 0);
        return uv_tcp_init(s_uv_loop, &sock->m_tcp);
    });
    if (hr.failed())
        return result_t::from_system(hr).with_syscall("socket");

    retVal = sock;

    return result_t();
}

result_t UVSocket::close(AsyncHandle ac)
{
    cancelConnectEvent();
    releaseKeepAlive();

    if (ac && ac.isSync())
        return result_t::nosync();

    result_t hr = UVStream_tmpl<Socket_base>::close(std::move(ac));

    m_lock.lock();

    m_closing = true;
    m_socks.clear();
    while (m_accepts.size() > 0) {
        m_accepts.front().second.apost(result_t::invalid_call());
        m_accepts.pop_front();
    }

    m_lock.unlock();

    return hr;
}

namespace {
    // uv_shutdown() needs its request to stay alive until the callback; the
    // socket reference keeps the handle from being collected in between.
    class AsyncShutdown : public uv_shutdown_t {
    public:
        AsyncShutdown(UVSocket* sock, AsyncHandle ac)
            : m_sock(sock)
            , m_ac(std::move(ac))
        {
        }

        static void callback(uv_shutdown_t* req, int status)
        {
            AsyncShutdown* pThis = (AsyncShutdown*)req;
            result_t hr;

            // Already gone (peer closed, handle closing, descriptor not a
            // stream anymore): there is nothing left to half-close.
            if (status < 0 && status != UV_ENOTCONN && status != UV_EINVAL
                && status != UV_EBADF && status != UV_ECANCELED)
                hr = result_t::from_system(status).with_syscall("shutdown");

            pThis->m_ac.apost(hr);
            delete pThis;
        }

    private:
        obj_ptr<UVSocket> m_sock;
        AsyncHandle m_ac;
    };
} // namespace

result_t UVSocket::shutdownWrite(AsyncHandle ac)
{
    if (!ac)
        return result_t();

    if (ac.isSync())
        return result_t::nosync();

    // libuv queues the shutdown after the writes already submitted, so the FIN
    // cannot overtake data that was written before end().
    auto h = std::make_shared<AsyncHandle>(std::move(ac));
    uv_post([this, h] {
        if (uv_is_closing(&this->m_handle)) {
            if (*h)
                h->apost(result_t());
            return;
        }

        AsyncShutdown* req = new AsyncShutdown(this, std::move(*h));
        int32_t ret = uv_shutdown(req, &m_stream, AsyncShutdown::callback);
        if (ret < 0)
            AsyncShutdown::callback(req, ret);
    });

    return result_t::pending();
}

result_t UVSocket::get_family(int32_t& retVal)
{
    retVal = m_family;
    return result_t();
}

result_t UVSocket::abort()
{
    return UVStream_tmpl<Socket_base>::abort();
}

result_t UVSocket::setTimeout(int32_t timeout, obj_ptr<Socket_base>& retVal)
{
    m_timeout = timeout;
    retVal = this;
    return result_t();
}

result_t UVSocket::setTimeout(int32_t timeout, v8::Local<v8::Function> callback, obj_ptr<Socket_base>& retVal)
{
    m_timeout = timeout;
    if (!callback.IsEmpty() && !callback->IsUndefined()) {
        v8::Local<v8::Object> r;
        once(holder()->NewString("timeout"), callback, r);
    }
    retVal = this;
    return result_t();
}

result_t UVSocket::get_remoteAddress(exlib::string& retVal)
{
    inetAddr addr_info;
    int32_t sz = sizeof(addr_info);

    int32_t ret = ::uv_tcp_getpeername(&m_tcp, (sockaddr*)&addr_info, &sz);
    if (ret < 0)
        return result_t::from_system(ret).with_syscall("getpeername");

    retVal = addr_info.str();

    return result_t();
}

result_t UVSocket::get_remotePort(int32_t& retVal)
{
    inetAddr addr_info;
    int32_t sz = sizeof(addr_info);

    int32_t ret = ::uv_tcp_getpeername(&m_tcp, (sockaddr*)&addr_info, &sz);
    if (ret < 0)
        return result_t::from_system(ret).with_syscall("getpeername");

    retVal = addr_info.port();

    return result_t();
}

result_t UVSocket::get_localAddress(exlib::string& retVal)
{
    inetAddr addr_info;
    int32_t sz = sizeof(addr_info);

    int32_t ret = ::uv_tcp_getsockname(&m_tcp, (sockaddr*)&addr_info, &sz);
    if (ret < 0)
        return result_t::from_system(ret).with_syscall("getsockname");

    retVal = addr_info.str();

    return result_t();
}

result_t UVSocket::get_localPort(int32_t& retVal)
{
    inetAddr addr_info;
    int32_t sz = sizeof(addr_info);

    int32_t ret = ::uv_tcp_getsockname(&m_tcp, (sockaddr*)&addr_info, &sz);
    if (ret < 0)
        return result_t::from_system(ret).with_syscall("getsockname");

    retVal = addr_info.port();

    return result_t();
}

result_t UVSocket::bind(exlib::string addr, int32_t port, bool allowIPv4)
{
    if (m_family == net_base::C_AF_UNIX) {
        int32_t ret = uv_pipe_bind(&m_pipe, addr.c_str());
        if (ret < 0)
            return result_t::from_system(ret).with_syscall("bind");

        return result_t();
    } else {
        inetAddr addr_info;

        addr_info.init(m_family);
        addr_info.setPort(port);
        if (addr_info.addr(addr) < 0)
            return result_t::invalid_arg();

        int32_t ret = uv_tcp_bind(&m_tcp, (struct sockaddr*)&addr_info,
                                  m_family == net_base::C_AF_INET ? 0 : (allowIPv4 ? 0 : UV_TCP_IPV6ONLY));
        if (ret < 0)
            return result_t::from_system(ret).with_syscall("bind");

        return result_t();
    }
}

result_t UVSocket::bind(int32_t port, bool allowIPv4)
{
    return bind("", port, allowIPv4);
}

void UVSocket::on_listen(int status)
{
    obj_ptr<UVSocket> sock = new UVSocket(m_family, true); // accepted socket is already connected
    int32_t ret;

    if (sock->m_family == net_base::C_AF_UNIX)
        uv_pipe_init(s_uv_loop, &sock->m_pipe, 0);
    else
        uv_tcp_init(s_uv_loop, &sock->m_tcp);

    ret = uv_accept(&m_stream, &sock->m_stream);
    if (ret < 0) {
        puts(uv_strerror(ret));
        return;
    }

    m_lock.lock();

    if (m_accepts.size() > 0) {
        std::pair<obj_ptr<Socket_base>&, AsyncHandle>& _pair = m_accepts.front();

        _pair.first = sock;
        _pair.second.apost(result_t());

        m_accepts.pop_front();
    } else if (m_socks.size() < 256) {
        m_socks.push_back(sock);
    }

    m_lock.unlock();
}

void UVSocket::on_listen(uv_stream_t* server, int status)
{
    if (status >= 0)
        container_of(server, UVSocket, m_stream)->on_listen(status);
}

result_t UVSocket::listen(int32_t backlog)
{
    result_t hr = uv_call([&] {
        return uv_listen(&m_stream, backlog, on_listen);
    });
    if (hr.failed())
        return result_t::from_system(hr).with_syscall("listen");

    return result_t();
}

namespace {
    class AsyncConnect : public uv_connect_t,
                         public UVSocket::UVTimeout {
    public:
        AsyncConnect(UVSocket* pThis, int32_t timeout, AsyncHandle ac, exlib::string target, bool use_path, int32_t port)
            : UVSocket::UVTimeout(pThis, timeout)
            , m_sock(pThis)
            , m_ac(std::move(ac))
            , m_bEvent(false)
            , m_target(target)
            , m_use_path(use_path)
            , m_port(port)
        {
            // Already in uv loop thread, start timer immediately
            start_timer();
        }

        AsyncConnect(Isolate* isolate, UVSocket* pThis, int32_t timeout, exlib::string target, bool use_path, int32_t port)
            : UVSocket::UVTimeout(pThis, timeout)
            , m_isolate(isolate)
            , m_sock(pThis)
            , m_ac(nullptr)
            , m_bEvent(true)
            , m_target(target)
            , m_use_path(use_path)
            , m_port(port)
        {
            m_sock->isolate_ref();
            // Already in uv loop thread, start timer immediately
            start_timer();
        }

        ~AsyncConnect()
        {
            // The event-mode wrapper owns the isolate reference; the async form
            // is kept alive by the caller's fiber. This is a construction-time
            // property: m_ac is detached by delivery, so it can no longer carry it.
            if (m_bEvent)
                m_sock->isolate_unref();
        }

        // The connect failure with its Node.js context; the value carries it to
        // both consumers: the caller (m_ac) and the reader's error emit
        // (on_connected).
        result_t error_value(result_t status) const
        {
            return m_use_path
                ? result_t::from_system(status).with_syscall("connect").with_path(m_target).arg("path", m_target)
                : result_t::from_system(status).with_syscall("connect").with_hostname(m_target).arg("host", m_target).arg("port", m_port);
        }

        // The generic timeout handler closes the stream, which makes libuv
        // cancel the pending connect request. Remember that the timeout fired
        // so finish() can report the timeout instead of the internal
        // UV_ECANCELED libuv uses to signal the cancellation.
        virtual void on_timeout_handler() override
        {
            m_timedout = true;
            UVSocket::UVTimeout::on_timeout_handler();
        }

        void finish(int status)
        {
            // Once the timer has fired, the timeout owns the failure even if
            // libuv reports another status for the closed socket (normally
            // UV_ECANCELED, but a pending connect result can race with the
            // close).
            if (m_timedout)
                status = CALL_E_TIMEOUT;

            result_t err = status < 0 ? error_value(result_t(status)) : result_t();

            // Deliver before handing the error to the reader (same order as the
            // ev backend): the error event is the single delivery of a failed
            // connect, the reader only finishes the stream (close(hadError)).
            if (m_bEvent) {
                if (status < 0) {
                    obj_ptr<EventInfo> ev = new EventInfo(m_sock, "error", err);
                    Variant var = ev;
                    m_sock->postStreamEvent(static_cast<Stream_base*>(m_sock.get()), "error", &var, 1);
                    // Node.js: a failed connect closes with hadError, right
                    // after the single error delivery (the reader's own close
                    // is then a no-op behind the one-shot guard).
                    m_sock->emitClose(m_sock, true);
                }
                // 'connect' is delivered by on_connected() itself: it is
                // queued before the reader starts, so it can never arrive
                // after 'data'/'end'/'close'.
            }

            m_sock->on_connected(err);

            if (!m_bEvent)
                m_ac.apost(err);

            if (m_timer_started)
                uv_close((uv_handle_t*)(uv_timer_t*)this, UVSocket::UVTimeout::on_timer_closed);
            else
                delete this;
        }

        static void callback(uv_connect_t* req, int status)
        {
            AsyncConnect* pThis = (AsyncConnect*)req;

            if (pThis->m_timer_started)
                uv_timer_stop((uv_timer_t*)pThis);

            uv_post([pThis, status]() {
                pThis->finish(status);
            });
        }

    private:
        Isolate* m_isolate = nullptr;
        obj_ptr<UVSocket> m_sock;
        AsyncHandle m_ac;
        bool m_bEvent;
        exlib::string m_target;
        bool m_use_path;
        int32_t m_port;
        bool m_timedout = false;
    };
} // namespace

result_t UVSocket::connect(int32_t port, exlib::string host, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        startConnectEvent();
        return result_t::nosync();
    }

    markConnectStarted();
    ensureConnectEventScope();

    if (port != 0 && m_family != net_base::C_AF_UNIX) {
        int32_t requested = m_family == net_base::C_AF_INET6 ? 6
            : (m_family == net_base::C_AF_INET ? 4 : 0);

        ResolvedHost resolved;
        result_t hr = resolve_host(host, requested,
            connect_lookup_hints(requested, 0), "ipv4first", resolved,
            ac.isolate());
        if (hr.failed()) {
            report_connect_error(hr, ac.isolate());
            return hr;
        }

        if (m_family == 0)
            m_family = resolved.family == 6 ? net_base::C_AF_INET6 : net_base::C_AF_INET;
        host = resolved.address;
    } else if (port != 0 && m_family == net_base::C_AF_UNIX) {
        result_t hr = result_t::invalid_arg();
        report_connect_error(hr, ac.isolate());
        return hr;
    } else if (port == 0 && m_family == 0) {
        result_t hr = result_t::invalid_arg();
        report_connect_error(hr, ac.isolate());
        return hr;
    }

    return connect_uv(port, host, timeout, retVal, std::move(ac));
}

result_t UVSocket::connect_uv(int32_t port, exlib::string host, int32_t timeout,
    obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    retVal = this;
    bool use_path = m_family == net_base::C_AF_UNIX || port == 0;
    if (m_family == net_base::C_AF_UNIX) {
        if (!m_connect_event)
            return uv_async([&] {
                uv_pipe_connect(new AsyncConnect(this, timeout, std::move(ac), host, use_path, port), &m_pipe, host.c_str(), AsyncConnect::callback);
                return 0;
            });

        uv_async([&] {
            uv_pipe_connect(new AsyncConnect(holder(), this, timeout, host, use_path, port), &m_pipe, host.c_str(), AsyncConnect::callback);
            return 0;
        });

        return result_t();
    } else {
        inetAddr addr_info;

        addr_info.init(m_family);
        addr_info.setPort(port);
        if (addr_info.addr(host) < 0)
            return result_t::invalid_arg();

        if (!m_connect_event)
            return uv_async([&] {
                return uv_tcp_connect(new AsyncConnect(this, timeout, std::move(ac), host, use_path, port), &m_tcp, (sockaddr*)&addr_info, AsyncConnect::callback);
            });

        uv_async([&] {
            return uv_tcp_connect(new AsyncConnect(holder(), this, timeout, host, use_path, port), &m_tcp, (sockaddr*)&addr_info, AsyncConnect::callback);
        });

        return result_t();
    }
}

void UVSocket::report_connect_error(result_t err, Isolate* isolate)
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

result_t UVSocket::connect(exlib::string path, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(0, path, timeout, retVal, std::move(ac));
}

result_t UVSocket::connect(ConnectOptions* options, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        startConnectEvent();
        return result_t::nosync();
    }

    markConnectStarted();
    ensureConnectEventScope();

    int32_t family = options->family.value_or(0);
    int32_t current = m_family == net_base::C_AF_INET6 ? 6
        : (m_family == net_base::C_AF_INET ? 4 : 0);
    int32_t requested = family == 0 ? current : family;

    if (current != 0 && requested != 0 && current != requested) {
        result_t hr = result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_format("the socket was created for IPv%d and cannot connect with family %d",
                current, requested)
            .arg("family", family);
        report_connect_error(hr, ac.isolate());
        return hr;
    }

    ResolvedHost resolved;
    result_t hr = resolve_host(options->host.value(), requested,
        connect_lookup_hints(requested, options->hints.value_or(0)),
        "ipv4first", resolved, ac.isolate());
    if (hr.failed()) {
        report_connect_error(hr, ac.isolate());
        return hr;
    }

    if (m_family == 0)
        m_family = resolved.family == 6 ? net_base::C_AF_INET6 : net_base::C_AF_INET;

    return connect_uv(options->port.value(), resolved.address,
        options->timeout.value(), retVal, std::move(ac));
}

result_t UVSocket::connect(int32_t port, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(port, "localhost", 0, connectListener, retVal, std::move(ac));
}

result_t UVSocket::connect(int32_t port, exlib::string host, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(port, host, 0, connectListener, retVal, std::move(ac));
}

result_t UVSocket::connect(int32_t port, exlib::string host, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        v8::Local<v8::Object> _retVal;
        once(holder()->NewString("connect"), connectListener, _retVal);
    }

    return connect(port, host, timeout, retVal, std::move(ac));
}

result_t UVSocket::connect(exlib::string path, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(0, path, 0, connectListener, retVal, std::move(ac));
}

result_t UVSocket::connect(exlib::string path, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(0, path, timeout, connectListener, retVal, std::move(ac));
}

result_t UVSocket::connect(ConnectOptions* options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        v8::Local<v8::Object> _retVal;
        once(holder()->NewString("connect"), connectListener, _retVal);
    }

    return connect(options, retVal, std::move(ac));
}

result_t UVSocket::accept(obj_ptr<Socket_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    result_t hr;

    m_lock.lock();

    if (m_closing || uv_is_closing(&m_handle))
        hr = result_t::invalid_call();
    else if (m_socks.size() > 0) {
        retVal = m_socks.front();
        m_socks.pop_front();
    } else {
        m_accepts.push_back(std::pair<obj_ptr<Socket_base>&, AsyncHandle>(retVal, std::move(ac)));
        hr = result_t::pending();
    }

    m_lock.unlock();

    return hr;
}

result_t UVSocket::send(Union_send_data data, int32_t& retVal, AsyncHandle ac)
{
    if (std::holds_alternative<obj_ptr<Buffer_base>>(data))
        return send(std::get<obj_ptr<Buffer_base>>(data).get(), retVal, std::move(ac));

    return send(std::get<exlib::string>(data), retVal, std::move(ac));
}

result_t UVSocket::send(Buffer_base* data, int32_t& retVal, AsyncHandle ac)
{
    retVal = Buffer::Cast(data)->length();
    bool _retVal;
    return write(data, _retVal, std::move(ac));
}

result_t UVSocket::send(exlib::string data, int32_t& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<Buffer_base> buf;
    result_t hr = Buffer_base::from(data, "utf8", buf);
    if (hr.failed())
        return hr;

    retVal = (int32_t)data.length();

    bool _retVal;
    return write(buf, _retVal, std::move(ac));
}

result_t UVSocket::recv(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    uv_post(new AsyncRead(this, false, bytes, retVal, std::move(ac)));
    return result_t::pending();
}

result_t UVSocket::setKeepAlive(bool enable, int32_t initialDelay, obj_ptr<Socket_base>& retVal)
{
    if (m_family == net_base::C_AF_UNIX)
        return result_t::invalid_call();

    int32_t hr = uv_tcp_keepalive(&m_tcp, enable ? 1 : 0, initialDelay);
    if (hr < 0)
        return result_t::from_system(hr);

    retVal = this;
    return result_t();
}

result_t UVSocket::setNoDelay(bool noDelay, obj_ptr<Socket_base>& retVal)
{
    if (m_family == net_base::C_AF_UNIX)
        return result_t::invalid_call();

    int32_t hr = uv_tcp_nodelay(&m_tcp, noDelay ? 1 : 0);
    if (hr < 0)
        return result_t::from_system(hr);

    retVal = this;
    return result_t();
}

result_t UVSocket::isAlive(bool& retVal)
{
    retVal = false;

    if (!m_connected.value() || m_readEnded || m_destroyed)
        return result_t();

    if (uv_is_closing(&m_handle))
        return result_t();

    int32_t fd;
    result_t hr = get_fd(fd);
    if (hr.failed())
        return result_t();

    return socket_isAlive((SOCKET)fd, retVal);
}
}
