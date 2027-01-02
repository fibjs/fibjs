/*
 * TcpServer.cpp
 *
 *  Created on: Aug 8, 2012
 *      Author: lion
 */

#include "object.h"
#include "TcpServer.h"
#include "ifs/mq.h"
#include "ifs/console.h"
#include "ifs/TcpServerOptions.h"
#include "Url.h"
#include "union_helpers.h"

namespace fibjs {

result_t _new_tcpServer(exlib::string addr, int32_t port,
    TcpServer_base::Union_TcpServer_listener listener, obj_ptr<TcpServer_base>& retVal,
    v8::Local<v8::Object> This)
{
    obj_ptr<Handler_base> handler;
    result_t hr = handler_from_union(listener, handler);
    if (hr.failed())
        return hr;

    obj_ptr<TcpServer> svr = new TcpServer();
    svr->wrap(This);

    hr = svr->create(addr, port, handler);
    if (hr.failed())
        return hr;

    retVal = svr;

    return result_t();
}

result_t TcpServer_base::_new(int32_t port, Union_TcpServer_listener listener,
    obj_ptr<TcpServer_base>& retVal, v8::Local<v8::Object> This)
{
    return _new("", port, listener, retVal, This);
}

result_t TcpServer_base::_new(exlib::string addr, int32_t port,
    Union_TcpServer_listener listener, obj_ptr<TcpServer_base>& retVal,
    v8::Local<v8::Object> This)
{
    return _new_tcpServer(addr, port, listener, retVal, This);
}

result_t TcpServer_base::_new(exlib::string addr, Union_TcpServer_listener listener,
    obj_ptr<TcpServer_base>& retVal, v8::Local<v8::Object> This)
{
    int32_t n = get_port(addr.c_str());

    if (n >= 0)
        return _new_tcpServer("", n, listener, retVal, This);
    return _new_tcpServer(addr, 0, listener, retVal, This);
}

result_t TcpServer_base::_new(Union_TcpServer_listener listener,
    obj_ptr<TcpServer_base>& retVal, v8::Local<v8::Object> This)
{
    // no-port constructor: store handler only, call listen() to bind
    obj_ptr<Handler_base> handler;
    result_t hr = handler_from_union(listener, handler);
    if (hr.failed())
        return hr;

    obj_ptr<TcpServer> svr = new TcpServer();
    svr->wrap(This);
    svr->set_handler(handler);
    retVal = svr;
    return result_t();
}

result_t TcpServer_base::_new(TcpServerOptions* options, Union_TcpServer_listener listener,
    obj_ptr<TcpServer_base>& retVal, v8::Local<v8::Object> This)
{
    exlib::string address;
    int32_t port = 0;
    bool has_port = false;

    if (options) {
        if (options->address.has_value())
            address = options->address.value();
        if (options->port.has_value()) {
            port = options->port.value();
            has_port = true;
        }
    }

    // if port is provided, bind immediately; otherwise deferred mode
    if (!has_port) {
        if (!address.empty())
            return _new(address, listener, retVal, This);
        return _new(listener, retVal, This);
    }

    return _new(address, port, listener, retVal, This);
}

TcpServer::TcpServer()
{
    m_running = false;
}

result_t TcpServer::create(exlib::string addr, int32_t port,
    Handler_base* listener)
{
    result_t hr;
    bool ipv4 = false;
    bool ipv6 = false;

    if (addr.empty())
        ipv4 = true;
    else
        ipv4 = Url::isIPv4(addr);
    if (!ipv4)
        ipv6 = Url::isIPv6(addr);

    hr = Socket_base::_new(ipv6 ? net_base::C_AF_INET6 : ipv4 ? net_base::C_AF_INET
                                                              : net_base::C_AF_UNIX,
        m_socket);
    if (hr.failed())
        return hr;

    hr = m_socket->bind(addr, port, false);
    if (hr.failed())
        return hr;

    hr = m_socket->listen(1024);
    if (hr.failed())
        return hr;

    set_handler(listener);

    return result_t();
}

result_t TcpServer::start(obj_ptr<TcpServer_base>& retVal)
{
    class asyncInvoke : public AsyncState {
    public:
        asyncInvoke(TcpServer* pThis, Socket_base* pSock, ValueHolder* holder)
            : AsyncState(NULL)
            , m_pThis(pThis)
            , m_sock(pSock)
            , m_hdlr(pThis->m_hdlr.load())
            , m_holder(holder)
        {
            init(invoke);
        }

        virtual ~asyncInvoke()
        {
            if (m_pThis.get())
                m_pThis->removeConnection(m_sock);
        }

    public:
        ON_STATE(asyncInvoke, invoke)
        {
            m_sock->set_timeout(m_pThis->m_timeout);
            return mq_base::invoke(m_hdlr, m_sock, next(close));
        }

        ON_STATE(asyncInvoke, close)
        {
            m_pThis->removeConnection(m_sock);
            return m_sock->close(next());
        }

        virtual result_t error(result_t v)
        {
            errorLog("TcpServer: " + getResultMessage(v));
            return next(close);
        }

        virtual Isolate* isolate()
        {
            return m_pThis->holder();
        }

    private:
        obj_ptr<TcpServer> m_pThis;
        obj_ptr<Socket_base> m_sock;
        obj_ptr<Handler_base> m_hdlr;
        obj_ptr<ValueHolder> m_holder;
    };

    class asyncAccept : public AsyncState {
    public:
        asyncAccept(TcpServer* pThis, ValueHolder* holder,
            obj_ptr<EventScope> selfScope, obj_ptr<EventScope> delegateScope)
            : AsyncState(NULL)
            , m_pThis(pThis)
            , m_holder(holder)
            , m_selfScope(std::move(selfScope))
            , m_delegateScope(std::move(delegateScope))
        {
            m_pThis->isolate_ref();
            init(accept);
        }

        virtual ~asyncAccept()
        {
            if (m_selfScope && !m_selfScope->closed())
                m_selfScope->finish();
            if (m_delegateScope && !m_delegateScope->closed())
                m_delegateScope->finish();
        }

    public:
        ON_STATE(asyncAccept, accept)
        {
            if (m_pThis->holder()->is_terminating()) {
                if (m_pThis->m_running) {
                    obj_ptr<TcpServer_base> r;
                    return m_pThis->stop(r, next(terminate));
                }
                m_pThis->isolate_unref();
                return next();
            }

            return acceptNext();
        }

        ON_STATE(asyncAccept, invoke)
        {
            if (m_pThis->holder()->is_terminating()) {
                if (m_accept)
                    m_accept->cc_close();
                obj_ptr<TcpServer_base> r;
                return m_pThis->stop(r, next(terminate));
            }

            if (m_accept) {
                m_pThis->addConnection(m_accept);
                // emit 'connection' with the accepted socket
                Variant sockArg = m_accept;
                m_pThis->postEvent("connection", &sockArg, 1);

                (new asyncInvoke(m_pThis, m_accept, m_holder))->apost(result_t());
                m_accept.Release();
            }

            return acceptNext();
        }

        // Register the next accept. Termination can race with this call: the
        // is_terminating() check above may already have passed when
        // TcpServer::stop() (from quiesce) aborted the socket - the abort has
        // nothing to cancel because this operation did not exist yet, and the
        // accept would park forever with the isolate's activity and holder
        // still held. Re-check after registering: when the server was stopped
        // or the isolate is terminating, abort again so the operation
        // completes through error() and the loop ends.
        result_t acceptNext()
        {
            result_t hr = m_pThis->m_socket->accept(m_accept, next(invoke));
            if (hr.is_pending()
                && (!m_pThis->m_running || m_pThis->holder()->is_terminating()))
                m_pThis->m_socket->stop();
            return hr;
        }

        // stop() completes asynchronously under termination and the machine
        // ends on that completion: the isolate_ref() taken in the constructor
        // has to be returned here. Ending through the plain next() (m_next ==
        // NULL) deleted the machine without the unref - the TcpServer stayed
        // registered with activity 1 and the worker isolate never reached
        // onIsolateIdle, so terminate() never emitted 'exit'.
        ON_STATE(asyncAccept, terminate)
        {
            m_pThis->isolate_unref();
            return next();
        }

        virtual result_t error(result_t v)
        {
            if (m_pThis->holder()->is_terminating()) {
                if (m_pThis->m_running) {
                    // Stop through the no-argument virtual (flag + socket
                    // abort) instead of the two-argument JS entry: the latter
                    // runs the close-event path and an empty-handle close from
                    // the pool fiber, racing the teardown's stopHoldingObjects
                    // on the worker thread.
                    m_pThis->stop();
                }
                m_pThis->isolate_unref();
                return next();
            }

            // A server that was stopped while an accept was pending gets the
            // closed socket back as an error, and the code differs per platform
            // (Windows reports WSAENOTSOCK, which has no fibjs error of its
            // own). Nobody is waiting for connections any more, so that is the
            // normal end of the accept loop, not something the caller can act
            // on.
            bool stopping = !m_pThis->m_running;

            if (stopping || v.is(CALL_E_BAD_FILE) || v.is(CALL_E_INVALID_CALL)
                || v.is(CALL_E_NETNAME_DELETED) || v.is(CALL_E_CLOSED_SOCKET)) {
                // only emit 'close' if stop() hasn't already done so
                if (m_pThis->m_running) {
                    m_pThis->m_running = false;
                    m_pThis->postEvent("close");
                    m_pThis->clearEventDelegate();
                }
                m_pThis->isolate_unref();
                return next();
            }

            Variant errArg = getResultMessage(v);
            m_pThis->postEvent("error", &errArg, 1);
            return result_t();
        }

    private:
        obj_ptr<TcpServer> m_pThis;
        obj_ptr<Socket_base> m_accept;
        obj_ptr<ValueHolder> m_holder;
        obj_ptr<EventScope> m_selfScope;
        obj_ptr<EventScope> m_delegateScope;
    };

    if (!m_socket)
        return result_t::invalid_call();

    if (m_running)
        return result_t::invalid_call();

    m_running = true;

    if (m_eventDelegate)
        m_eventDelegateRef = m_eventDelegate;
    obj_ptr<object_base> delegate = m_eventDelegateRef.load();

    // Hold the object the user actually holds -- the event delegate
    // (HttpServer / TLSServer / Http2Server) when there is one, this server
    // otherwise. A native object only *borrows* its V8 wrapper
    // (object_base::wrap stores a weak handle), so without this a server
    // dropped by JS keeps accepting while the wrapper, the handler chain in
    // its private slots and its listeners are collected.
    //
    // The hold lives in the accept machine, so it is dropped when the loop
    // ends: a scoped root, never a cycle.
    object_base* owner = delegate ? (object_base*)delegate : this;
    obj_ptr<ValueHolder> holder = new ValueHolder(owner->wrap());
    startEventScopes(delegate);
    obj_ptr<EventScope> selfScope = m_selfScope.load();
    obj_ptr<EventScope> delegateScope = m_delegateScope.load();
    (new asyncAccept(this, holder, std::move(selfScope), std::move(delegateScope)))->apost(result_t());
    postEvent("listening");

    retVal = this;
    return result_t();
}

void TcpServer::startEventScopes(object_base* delegate)
{
    obj_ptr<EventScope> selfScope = EventScope::start(this, EventScope::DeliveryMode::Emit);
    obj_ptr<EventScope> delegateScope;
    if (delegate)
        delegateScope = EventScope::start(delegate, EventScope::DeliveryMode::Emit);
    m_selfScope = selfScope;
    m_delegateScope = delegateScope;
}

void TcpServer::postEvent(exlib::string ev, Variant* args, int32_t argCount)
{
    obj_ptr<EventScope> selfScope = m_selfScope.load();
    if (selfScope && !selfScope->closed()) {
        if (args)
            selfScope->post(ev, args, argCount);
        else
            selfScope->post(ev);
    } else if (args)
        post(ev, args, argCount);
    else
        post(ev);

    obj_ptr<EventScope> delegateScope = m_delegateScope.load();
    if (delegateScope && !delegateScope->closed()) {
        if (args)
            delegateScope->post(ev, args, argCount);
        else
            delegateScope->post(ev);
    } else {
        obj_ptr<object_base> delegate = m_eventDelegateRef.load();
        if (delegate) {
            if (args)
                delegate->post(ev, args, argCount);
            else
                delegate->post(ev);
        }
    }
}

result_t TcpServer::stop(obj_ptr<TcpServer_base>& retVal, AsyncHandle ac)
{
    retVal = this;

    // a server that never listened has nothing to close; node treats close()
    // on a non-listening server as a no-op instead of failing
    if (!m_socket)
        return result_t();

    // emit 'close' immediately when m_running transitions to false,
    // so JS listeners fire on next yield regardless of asyncAccept timing
    if (m_running) {
        m_running = false;
        postEvent("close");
        clearEventDelegate();
    }

    return m_socket->close(std::move(ac));
}

result_t TcpServer::close(obj_ptr<TcpServer_base>& retVal, AsyncHandle ac)
{
    return stop(retVal, std::move(ac));
}

result_t TcpServer::listen(int32_t port, exlib::string addr, int32_t backlog, obj_ptr<TcpServer_base>& retVal, AsyncHandle ac)
{
    retVal = this;

    if (m_running || m_socket) {
        // Node.js reports a second listen on the same server as
        // ERR_SERVER_ALREADY_LISTEN; align code and message.
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_SERVER_ALREADY_LISTEN").with_message("Listen method has been called more than once without closing.");
    }

    obj_ptr<Handler_base> hdlr = m_hdlr.load();
    result_t hr = create(addr, port, hdlr);
    if (hr.failed()) {
        // Node.js reports a failed listen with syscall "listen"; the bind is an
        // implementation detail of it. The socket's value degrades to its code
        // across this junction and the server layer -- the one that knows the
        // user-visible operation -- builds the value once.
        if (hr.is_system_error())
            hr = result_t::from_system(hr).with_syscall("listen");

        return hr;
    }

    return start(retVal);
}

result_t TcpServer::get_timeout(int32_t& retVal)
{
    retVal = m_timeout;
    return result_t();
}

result_t TcpServer::set_timeout(int32_t newVal)
{
    m_timeout = newVal;
    return result_t();
}

result_t TcpServer::get_socket(obj_ptr<Socket_base>& retVal)
{
    if (!m_socket)
        return result_t::invalid_call();

    retVal = m_socket;
    return result_t();
}

result_t TcpServer::address(obj_ptr<AddressType>& retVal)
{
    if (!m_socket)
        return result_t::invalid_call();

    retVal = new AddressType();

    m_socket->get_localAddress(retVal->address);
    m_socket->get_localPort(retVal->port);

    int32_t family;
    m_socket->get_family(family);
    retVal->family = family == net_base::C_AF_INET6 ? "IPv6" : "IPv4";

    return result_t();
}

void TcpServer::addConnection(Socket_base* sock)
{
    if (sock) {
        std::lock_guard<exlib::spinlock> lock(m_connectionsLock);
        m_connections.push_back(sock);
    }
}

void TcpServer::removeConnection(Socket_base* sock)
{
    std::lock_guard<exlib::spinlock> lock(m_connectionsLock);

    for (auto it = m_connections.begin(); it != m_connections.end(); ++it) {
        if (*it == sock) {
            m_connections.erase(it);
            return;
        }
    }
}

void TcpServer::closeAllConnections()
{
    // Copy under the lock and hold a reference on every socket: closing a
    // socket schedules its close callback which may mutate the connection list
    // (and drop the last owner of another socket) while we iterate.
    std::vector<obj_ptr<Socket_base>> conns;
    {
        std::lock_guard<exlib::spinlock> lock(m_connectionsLock);
        conns.reserve(m_connections.size());
        for (auto sock : m_connections)
            if (sock)
                conns.emplace_back(sock);
    }

    for (auto& conn : conns)
        conn->cc_close();
}

int32_t TcpServer::connectionCount()
{
    std::lock_guard<exlib::spinlock> lock(m_connectionsLock);
    return (int32_t)m_connections.size();
}

bool TcpServer::isListening()
{
    return m_running && m_socket != nullptr;
}

result_t TcpServer::get_handler(obj_ptr<Handler_base>& retVal)
{
    retVal = m_hdlr.load();
    return result_t();
}

result_t TcpServer::set_handler(Handler_base* newVal)
{
    SetPrivate("handler", newVal->wrap());
    m_hdlr = newVal;

    return result_t();
}

} /* namespace fibjs */
