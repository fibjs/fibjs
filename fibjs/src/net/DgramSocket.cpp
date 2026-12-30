/*
 * DgramSocket.cpp
 *
 *  Created on: Jan 1, 2018
 *      Author: lion
 */

#include "object.h"
#include "ifs/dgram.h"
#include "ifs/net.h"
#include "inetAddr.h"
#include "DgramSocket.h"
#include "Buffer.h"
#include "SimpleObject.h"
#include "EventInfo.h"
#include "errhelp.h"
#include "Isolate.h"
#include <cstdio>
#include <cstdlib>
#include <fcntl.h>

namespace fibjs {

DECLARE_MODULE(dgram);

int32_t get_family(exlib::string type)
{
    if (type == "udp4")
        return net_base::C_AF_INET;
    else if (type == "udp6")
        return net_base::C_AF_INET6;
    return -1;
}

// the two forms of the merged createSocket entry: the socket family and the
// options object
static result_t create_socket_by_type(exlib::string type, obj_ptr<DgramSocket_base>& retVal);
static result_t create_socket_by_options(DgramSocketOptions* opts, obj_ptr<DgramSocket_base>& retVal);

static result_t create_socket_by_type(exlib::string type, obj_ptr<DgramSocket_base>& retVal)
{
    int32_t family = get_family(type);
    if (family < 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("dgram: unknown socket type: '%s'.", type.c_str()).with_result(result_t::invalid_arg());

    obj_ptr<DgramSocket> s = new DgramSocket();
    result_t hr = s->create(family, 0);
    if (hr.failed())
        return hr;

    retVal = s;
    return result_t();
}

result_t dgram_base::createSocket(Union_createSocket_opts opts, obj_ptr<DgramSocket_base>& retVal)
{
    if (std::holds_alternative<exlib::string>(opts))
        return create_socket_by_type(std::get<exlib::string>(opts), retVal);

    return create_socket_by_options(std::get<obj_ptr<DgramSocketOptions>>(opts), retVal);
}

result_t dgram_base::createSocket(Union_createSocket_opts opts, v8::Local<v8::Function> callback,
    obj_ptr<DgramSocket_base>& retVal)
{
    result_t hr = createSocket(opts, retVal);
    if (hr.failed())
        return hr;

    v8::Local<v8::Object> r;
    retVal->on(retVal->holder()->NewString("message"), callback, r);

    return result_t();
}

static exlib::string dgram_option_string(const std::optional<std::variant<exlib::string, double>>& value)
{
    if (!value)
        return exlib::string();
    if (auto s = std::get_if<exlib::string>(&*value))
        return *s;

    char buf[32];
    snprintf(buf, sizeof(buf), "%.17g", std::get<double>(*value));
    return exlib::string(buf);
}

static int32_t dgram_option_int(const std::optional<std::variant<exlib::string, int32_t>>& value)
{
    if (!value)
        return 0;
    if (auto n = std::get_if<int32_t>(&*value))
        return *n;
    return atoi(std::get<exlib::string>(*value).c_str());
}

static result_t create_socket_by_options(DgramSocketOptions* opts, obj_ptr<DgramSocket_base>& retVal)
{
    result_t hr;

    if (!opts)
        return result_t::type_mismatch();

    bool reuseAddr = opts->reuseAddr.value_or(false);
    bool ipv6Only = opts->ipv6Only.value_or(false);

    exlib::string type = dgram_option_string(opts->type);
    int32_t family = get_family(type);
    if (family < 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("dgram: unknown socket type: '%s'.", type.c_str()).with_result(result_t::invalid_arg());

    obj_ptr<DgramSocket> s = new DgramSocket();
    hr = s->create(family, (reuseAddr ? UV_UDP_REUSEADDR : 0) | (ipv6Only ? UV_UDP_IPV6ONLY : 0));
    if (hr.failed())
        return hr;

    s->m_recvbuf_size = dgram_option_int(opts->recvBufferSize);
    s->m_sendbuf_size = dgram_option_int(opts->sendBufferSize);

    retVal = s;

    return result_t();
}

result_t DgramSocket::create(int32_t family, int32_t flags)
{
    m_flags = flags;
    m_family = family;

    return uv_call([&] {
        return uv_udp_init_ex(s_uv_loop, &m_udp, 0);
    });
}

void DgramSocket::on_alloc(uv_handle_t* handle, size_t suggested_size, uv_buf_t* buf)
{
    DgramSocket* pThis = container_of(handle, DgramSocket, m_handle);

    pThis->m_buf.resize(suggested_size);
    *buf = uv_buf_init(pThis->m_buf.data(), (int32_t)pThis->m_buf.length());
}

void DgramSocket::on_recv(uv_udp_t* handle, ssize_t nread, const uv_buf_t* buf, const struct sockaddr* addr, unsigned flags)
{
    DgramSocket* pThis = container_of(handle, DgramSocket, m_udp);

    pThis->m_buf.resize(nread);
    if (addr) {
        Variant v[2];

        obj_ptr<Buffer> _buf = new Buffer(pThis->m_buf.c_str(), pThis->m_buf.length());
        v[0] = _buf;

        inetAddr& _addr = *(inetAddr*)addr;
        obj_ptr<NObject> msg = new NObject();
        msg->add("address", _addr.str());
        msg->add("family", _addr.family() == net_base::C_AF_INET6 ? "IPv6" : "IPv4");
        msg->add("port", _addr.port());
        msg->add("size", (int32_t)nread);
        v[1] = msg;

        pThis->postEvent("message", v, 2);
    }
}

bool DgramSocket::ensureScope()
{
    obj_ptr<EventScope> current = m_scope.load();
    if (current && !current->closed())
        return true;

    Isolate* isolate = holder();
    if (!isolate || Isolate::safe_current() != isolate)
        return false;

    // Called from the JS side of bind()/send()/close(); the wrapper exists
    // before listeners or messages are queued on the scope.
    wrap();
    obj_ptr<EventScope> scope = EventScope::start(this);
    if (!scope)
        return false;

    m_scope = scope;
    return true;
}

void DgramSocket::cancelScope()
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->cancel();
}

void DgramSocket::postEvent(exlib::string ev, Variant* args, int32_t argCount)
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->post(std::move(ev), args, argCount);
}

void DgramSocket::stop_bind()
{
    m_bound = false;
    uv_udp_recv_stop(&m_udp);
    isolate_unref();
}

result_t DgramSocket::bind(int32_t port, exlib::string addr, obj_ptr<DgramSocket_base>& retVal, AsyncHandle ac)
{
    retVal = this;

    if (ac.isSync()) {
        if (!ensureScope())
            return result_t::invalid_call();
        return result_t::nosync();
    }

    return bind_core(port, addr);
}

// the continuation-free core: uv_udp_bind, the buffer sizes and the recv start
// are all synchronous in the fiber (uv_call), so send() can chain on it
result_t DgramSocket::bind_core(int32_t port, exlib::string addr)
{
    // A closed socket must not be usable at all. bind() reaches this same
    // guard, and so does the implicit bind that send() does before its first
    // packet -- without the check the send silently "succeeds" against a
    // descriptor that is on its way out.
    if (uv_is_closing(&m_handle))
        return errhelp::closed("ERR_SOCKET_DGRAM_NOT_RUNNING", "dgram: socket is closed.");

    if (m_bound)
        return errhelp::closed("ERR_SOCKET_ALREADY_BOUND", "dgram: socket is already bound.");

    inetAddr addr_info;

    addr_info.init(m_family);
    addr_info.setPort(port);

    if (addr_info.addr(addr) < 0) {
        cancelScope();
        return result_t::invalid_arg();
    }

    int32_t ret = uv_udp_bind(&m_udp, (sockaddr*)&addr_info, m_flags & (UV_UDP_IPV6ONLY | UV_UDP_REUSEADDR));
    if (ret) {
        cancelScope();
        return result_t::from_system(ret);
    }

    if (m_recvbuf_size > 0)
        uv_recv_buffer_size(&m_handle, &m_recvbuf_size);

    if (m_sendbuf_size > 0)
        uv_send_buffer_size(&m_handle, &m_sendbuf_size);

    postEvent("listening");

    m_bound = true;
    isolate_ref();

    return uv_call([&] {
        return uv_udp_recv_start(&m_udp, on_alloc, on_recv);
    });
}

result_t DgramSocket::bind(DgramBindOptions* opts, obj_ptr<DgramSocket_base>& retVal, AsyncHandle ac)
{
    retVal = this;

    if (!opts)
        return result_t(CALL_E_PARAMNOTOPTIONAL);

    int32_t port = opts->port;
    exlib::string addr = opts->address;

    if (ac.isSync()) {
        if (!ensureScope())
            return result_t::invalid_call();
        return result_t::nosync();
    }

    return bind(port, addr, retVal, std::move(ac));
}

result_t DgramSocket::send(Union_send_msg msg, int32_t port, exlib::string address,
    int32_t& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        // Establish the event scope before the async phase can bind
        // implicitly and queue the 'listening' event.
        if (!ensureScope())
            return result_t::invalid_call();
        return result_t::nosync();
    }

    if (std::holds_alternative<obj_ptr<Buffer_base>>(msg))
        return send(std::get<obj_ptr<Buffer_base>>(msg).get(), port, address, retVal, std::move(ac));

    return send(std::get<exlib::string>(msg), port, address, retVal, std::move(ac));
}

result_t DgramSocket::send(exlib::string msg, int32_t port, exlib::string address,
    int32_t& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<Buffer_base> buf;
    result_t hr = Buffer_base::from(msg, "utf8", buf);
    if (hr.failed())
        return hr;

    return send(buf.get(), port, address, retVal, std::move(ac));
}

result_t DgramSocket::send(Buffer_base* msg, int32_t port, exlib::string address,
    int32_t& retVal, AsyncHandle ac)
{
    class AsyncSend : public uv_udp_send_t {
    public:
        AsyncSend(Buffer_base* msg, int32_t port, AsyncHandle ac)
            : m_ac(std::move(ac))
            , m_port(port)
        {
            m_msg = Buffer::Cast(msg);
            m_buf = uv_buf_init((char*)m_msg->data(), (unsigned int)m_msg->length());
        }

        static void callback(uv_udp_send_t* req, int status)
        {
            AsyncSend* pThis = (AsyncSend*)req;

            if (status < 0)
                pThis->m_ac.apost(result_t::from_system(status));
            else
                pThis->m_ac.apost(result_t());

            delete pThis;
        }

    public:
        AsyncHandle m_ac;
        obj_ptr<Buffer> m_msg;
        uv_buf_t m_buf;
        int32_t m_port;
    };

    result_t hr;

    // A closed socket must not be usable at all: once close() has run but before
    // the close callback clears m_bound, the implicit bind below is skipped and
    // the packet would reach a descriptor that is on its way out (ENOTSOCK on
    // Windows, EBADF on POSIX). Report the documented closed-state error, the
    // same one bind_core() produces.
    if (uv_is_closing(&m_handle))
        return errhelp::closed("ERR_SOCKET_DGRAM_NOT_RUNNING", "dgram: socket is closed.");

    // send() on an unbound socket binds it implicitly; make sure the scope is
    // ready before bind_core() can queue the 'listening' event.
    if (ac.isSync() && !ensureScope())
        return result_t::invalid_call();

    if (!m_bound) {
        hr = bind_core(0, "");
        if (hr.failed())
            return hr;
    }

    if (ac.isSync())
        return result_t::nosync();

    if (Buffer::Cast(msg)->length() > (size_t)INT32_MAX)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("dgram: message is too large.");

    inetAddr addr_info;

    addr_info.init(m_family);
    addr_info.setPort(port);

    if (address.empty())
        address = m_family == net_base::C_AF_INET6 ? "::1" : "127.0.0.1";

    if (addr_info.addr(address.c_str()) < 0) {
        exlib::string strAddr;
        hr = net_base::cc_resolve(address, m_family, strAddr);
        if (hr.failed())
            return hr;

        if (addr_info.addr(strAddr.c_str()) < 0)
            return result_t::invalid_arg();
    }

    // the datagram is all-or-nothing: either uv_udp_send hands the whole datagram
    // to the kernel or the call fails, so the byte count is known up front and the
    // async completion above does not have to report one
    retVal = (int32_t)Buffer::Cast(msg)->length();

    AsyncSend* _send = new AsyncSend(msg, port, std::move(ac));
    int32_t status = uv_udp_try_send(&m_udp, &_send->m_buf, 1, (sockaddr*)&addr_info);
    if (status >= 0) {
        delete _send;
        return result_t();
    } else if (status != UV_ENOSYS && status != UV_EAGAIN)
        return result_t::from_system(status);

    return uv_async([&] {
        return uv_udp_send(_send, &m_udp, &_send->m_buf, 1, (sockaddr*)&addr_info, AsyncSend::callback);
    });
}

result_t DgramSocket::send(Union_send_msg msg, int32_t offset, int32_t length, int32_t port,
    exlib::string address, int32_t& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        if (!ensureScope())
            return result_t::invalid_call();
        return result_t::nosync();
    }

    if (std::holds_alternative<obj_ptr<Buffer_base>>(msg))
        return send(std::get<obj_ptr<Buffer_base>>(msg).get(), offset, length, port, address, retVal, std::move(ac));

    return send(std::get<exlib::string>(msg), offset, length, port, address, retVal, std::move(ac));
}

result_t DgramSocket::send(exlib::string msg, int32_t offset, int32_t length, int32_t port,
    exlib::string address, int32_t& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    if (offset < 0 || length <= 0 || offset > INT32_MAX - length)
        return result_t::invalid_arg();

    obj_ptr<Buffer_base> buf;
    result_t hr = Buffer_base::from(msg, "utf8", buf);
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> msg1;
    buf->slice(offset, offset + length, msg1);

    return send(msg1.get(), port, address, retVal, std::move(ac));
}

result_t DgramSocket::send(Buffer_base* msg, int32_t offset, int32_t length, int32_t port,
    exlib::string address, int32_t& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    if (offset < 0 || length <= 0 || offset > INT32_MAX - length)
        return result_t::invalid_arg();

    result_t hr;
    if (!m_bound) {
        hr = bind_core(0, "");
        if (hr.failed())
            return hr;
    }

    obj_ptr<Buffer_base> msg1;
    msg->slice(offset, offset + length, msg1);

    return send(msg1.get(), port, address, retVal, std::move(ac));
}

result_t DgramSocket::address(obj_ptr<AddressType>& retVal)
{
    inetAddr addr_info;
    int32_t sz = (int32_t)sizeof(addr_info);

    int32_t ret = uv_udp_getsockname(&m_udp, (sockaddr*)&addr_info, &sz);
    if (ret < 0)
        return result_t::from_system(ret);

    retVal = new AddressType();

    retVal->family = addr_info.family() == net_base::C_AF_INET6 ? "IPv6" : "IPv4";
    retVal->address = addr_info.str();
    retVal->port = addr_info.port();

    return result_t();
}

static void on_close(uv_handle_t* handle)
{
    DgramSocket* pThis = container_of(handle, DgramSocket, m_handle);
    obj_ptr<EventScope> scope = pThis->m_scope.load();

    if (scope && !scope->closed())
        scope->post("close");

    if (pThis->m_bound)
        pThis->stop_bind();

    if (scope)
        scope->finish();
}

result_t DgramSocket::close(obj_ptr<DgramSocket_base>& retVal)
{
    if (uv_is_closing(&m_handle))
        return errhelp::closed("ERR_SOCKET_DGRAM_NOT_RUNNING", "dgram: socket is already closing.");

    retVal = this;

    // Ensure the scope exists even when close() is called on a socket that
    // was never bound or sent on, so the close event has a wrapper root.
    ensureScope();

    // The uv_call lambda speaks the raw uv status (int32_t) by contract.
    return uv_call([&] {
        uv_close(&m_handle, on_close);
        return 0;
    });
}

result_t DgramSocket::close(v8::Local<v8::Function> callback, obj_ptr<DgramSocket_base>& retVal)
{
    v8::Local<v8::Object> r;
    on(holder()->NewString("close"), callback, r);
    return close(retVal);
}

result_t DgramSocket::addMembership(exlib::string multicastAddress, exlib::string multicastInterface)
{
    return uv_call([&] {
        return uv_udp_set_membership(&m_udp, multicastAddress.c_str(),
            multicastInterface.empty() ? nullptr : multicastInterface.c_str(),
            UV_JOIN_GROUP);
    });
}

result_t DgramSocket::dropMembership(exlib::string multicastAddress, exlib::string multicastInterface)
{
    return uv_call([&] {
        return uv_udp_set_membership(&m_udp, multicastAddress.c_str(),
            multicastInterface.empty() ? nullptr : multicastInterface.c_str(),
            UV_LEAVE_GROUP);
    });
}

result_t DgramSocket::setMulticastTTL(int32_t ttl)
{
    return uv_call([&] {
        return uv_udp_set_multicast_ttl(&m_udp, ttl);
    });
}

result_t DgramSocket::getRecvBufferSize(int32_t& retVal)
{
    retVal = 0;
    return uv_call([&] {
        return uv_recv_buffer_size(&m_handle, &retVal);
    });
}

result_t DgramSocket::getSendBufferSize(int32_t& retVal)
{
    retVal = 0;
    return uv_call([&] {
        return uv_send_buffer_size(&m_handle, &retVal);
    });
}

result_t DgramSocket::setRecvBufferSize(int32_t size)
{
    return uv_call([&] {
        return uv_recv_buffer_size(&m_handle, &size);
    });
}

result_t DgramSocket::setSendBufferSize(int32_t size)
{
    return uv_call([&] {
        return uv_send_buffer_size(&m_handle, &size);
    });
}

result_t DgramSocket::setBroadcast(bool flag)
{
    return uv_call([&] {
        return uv_udp_set_broadcast(&m_udp, flag ? 1 : 0);
    });
}

result_t DgramSocket::ref(obj_ptr<DgramSocket_base>& retVal)
{
    isolate_keepalive_ref();
    retVal = this;
    return result_t();
}

result_t DgramSocket::unref(obj_ptr<DgramSocket_base>& retVal)
{
    isolate_keepalive_unref();
    retVal = this;
    return result_t();
}
}