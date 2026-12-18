/*
 * Http2Server.cpp
 *
 *  Created on: Mar 21, 2026
 *      Author: lion
 */

#include "object.h"
#include "Http2Server.h"
#include "Http2Session.h"
#include "ifs/mq.h"
#include "ifs/tls.h"
#include "ifs/TLSSocket.h"
#include "TLSServer.h"
#include "SecureContext.h"
#include "union_helpers.h"
#include "Fiber.h"
#include <list>
#include <vector>


namespace fibjs {

// Http2Handler: accepts a TLS stream and creates an Http2Session
class Http2Handler : public Handler_base {
    FIBER_FREE();

public:
    Http2Handler(Handler_base* hdlr, EventEmitter_base* server)
        : m_hdlr(hdlr)
        , m_server(server)
    {
    }

    void beginStop()
    {
        m_stopping.store(true);
    }

    bool addSession(Http2Session* session)
    {
        m_session_lock.lock();
        if (m_stopping.load()) {
            m_session_lock.unlock();
            return false;
        }
        m_sessions.push_back(session);
        m_session_lock.unlock();
        return true;
    }

    void removeSession(Http2Session* session)
    {
        m_session_lock.lock();
        for (auto it = m_sessions.begin(); it != m_sessions.end(); ++it) {
            if (*it == session) {
                m_sessions.erase(it);
                break;
            }
        }
        m_session_lock.unlock();
    }

    void destroyAllSessions()
    {
        m_session_lock.lock();
        std::vector<obj_ptr<Http2Session>> sessions(m_sessions.begin(), m_sessions.end());
        m_sessions.clear();
        m_session_lock.unlock();

        for (auto& s : sessions)
            s->destroy();
    }

public:
    virtual result_t isRouting(bool& retVal)
    {
        retVal = false;
        return result_t();
    }

    virtual result_t invoke(object_base* v, obj_ptr<Handler_base>& retVal,
        AsyncHandle ac)
    {
        class asyncInvoke : public AsyncState {
        public:
            asyncInvoke(Http2Handler* pThis, Stream_base* stm, Isolate* isolate, AsyncHandle ac)
                : AsyncState(ac)
                , m_pThis(pThis)
                , m_stm(stm)
            {
                m_session = new Http2Session(true);
                // Pre-set the isolate so post() works from callbacks.
                // The V8 wrapper will be created lazily on first JS access.
                // (the isolate is passed in: `ac` was moved into AsyncState above,
                //  and reading a moved-from handle is a null dereference)
                m_session->holder(isolate);
                init(init_session);
            }

        public:
            ON_STATE(asyncInvoke, init_session)
            {
                obj_ptr<TLSSocket_base> tls = TLSSocket_base::getInstance(m_stm);
                if (tls) {
                    exlib::string alpn;
                    result_t alpn_hr = tls->get_alpnProtocol(alpn);
                    if (alpn_hr.failed() || alpn_hr.is_return_undefined() || alpn != "h2")
                        return result_t::make(CALL_E_INVALID_DATA)
                            .with_type_name(errtype::kError)
                            .with_code("ERR_HTTP2_INVALID_PROTOCOL")
                            .with_message("Http2Server: ALPN protocol must be h2.");
                }

                result_t hr = m_session->init(m_stm);
                if (hr.failed())
                    return hr;

                if (!m_pThis->addSession(m_session)) {
                    m_session->destroy();
                    return result_t::return_null();
                }

                // Emit "session" before starting loops, so user listeners
                // (including error/close handlers) are registered before the
                // read loop can fail immediately on malformed client input.
                // Run the synchronous emit on the JS thread, then start the
                // protocol loops after the JS scope has exited.
                m_session->m_done_lock.lock();
                m_session->m_done_ac = next(wait_done);
                m_session->m_done_lock.unlock();

                Isolate* isolate = m_session->holder();
                if (isolate && !isolate->is_terminating()) {
                    obj_ptr<Http2Session> session = m_session;
                    obj_ptr<EventEmitter_base> server = m_pThis->m_server;
                    isolate->sync([server, session, isolate]() {
                        {
                            JSFiber::EnterJsScope s;
                            v8::HandleScope handle_scope(isolate->m_isolate);
                            Variant arg = (object_base*)session;
                            v8::Local<v8::Value> args[] = { arg };
                            bool retVal = false;
                            static_cast<object_base*>(server.get())->emit("session", args, 1, retVal);
                        }
                        session->startLoops();
                    });
                } else {
                    m_session->startLoops();
                }

                return result_t::pending();
            }

            ON_STATE(asyncInvoke, wait_done)
            {
                m_pThis->removeSession(m_session);
                return next(result_t::return_null());
            }

        private:
            obj_ptr<Http2Handler> m_pThis;
            obj_ptr<Stream_base> m_stm;
            obj_ptr<Http2Session> m_session;
        };

        if (ac.isSync())
            return result_t::nosync();

        obj_ptr<Stream_base> stm = Stream_base::getInstance(v);
        if (stm == NULL)
            return result_t::bad_vartype();

        Isolate* isolate = ac.isolate();
        return (new asyncInvoke(this, stm, isolate, std::move(ac)))->post(result_t());
    }

private:
    obj_ptr<Handler_base> m_hdlr;
    obj_ptr<EventEmitter_base> m_server;
    exlib::spinlock m_session_lock;
    std::list<obj_ptr<Http2Session>> m_sessions;
    std::atomic<bool> m_stopping { false };
};

// -- Http2Server_base constructors --

result_t Http2Server_base::_new(SecureContext_base* context, Union_Http2Server_hdlr hdlr,
    obj_ptr<Http2Server_base>& retVal, v8::Local<v8::Object> This)
{
    obj_ptr<Handler_base> handler;
    result_t hr = handler_from_union(hdlr, handler);
    if (hr.failed())
        return hr;

    obj_ptr<Http2Server> svr = new Http2Server();
    svr->wrap(This);

    hr = svr->create(context, handler);
    if (hr.failed())
        return hr;

    retVal = svr;
    return result_t();
}

result_t Http2Server_base::_new(SecureContext_base* context, int32_t port,
    Union_Http2Server_hdlr hdlr, obj_ptr<Http2Server_base>& retVal, v8::Local<v8::Object> This)
{
    return _new(context, "", port, hdlr, retVal, This);
}

result_t Http2Server_base::_new(SecureContext_base* context, exlib::string addr,
    int32_t port, Union_Http2Server_hdlr hdlr, obj_ptr<Http2Server_base>& retVal,
    v8::Local<v8::Object> This)
{
    obj_ptr<Handler_base> handler;
    result_t hr = handler_from_union(hdlr, handler);
    if (hr.failed())
        return hr;

    obj_ptr<Http2Server> svr = new Http2Server();
    svr->wrap(This);

    hr = svr->create(context, addr, port, handler);
    if (hr.failed())
        return hr;

    retVal = svr;
    return result_t();
}

result_t Http2Server_base::_new(TlsOptions* options, Union_Http2Server_hdlr hdlr,
    obj_ptr<Http2Server_base>& retVal, v8::Local<v8::Object> This)
{
    obj_ptr<SecureContext_base> ctx;
    result_t hr = tls_base::createSecureContext(options, true, ctx);
    if (hr.failed())
        return hr;

    return _new(ctx, hdlr, retVal, This);
}

// -- Http2Server implementation --

result_t Http2Server::create(SecureContext_base* context, Handler_base* hdlr)
{
    result_t hr;

    m_ctx = context;
    m_handler = hdlr;

    obj_ptr<Http2Handler> h2handler = new Http2Handler(hdlr, this);
    m_h2handler = h2handler;

    obj_ptr<TLSServer_base> _server;
    hr = TLSServer_base::_new(context, h2handler, _server);
    if (hr.failed())
        return hr;

    SetPrivate("handler", h2handler->wrap());
    SetPrivate("server", _server->wrap());
    m_server = _server;
    static_cast<TLSServer*>(_server.get())->set_event_delegate(this);

    return result_t();
}

result_t Http2Server::create(SecureContext_base* context, exlib::string addr,
    int32_t port, Handler_base* hdlr)
{
    result_t hr;

    m_ctx = context;
    m_handler = hdlr;

    obj_ptr<Http2Handler> h2handler = new Http2Handler(hdlr, this);
    m_h2handler = h2handler;

    obj_ptr<TLSServer_base> _server;
    hr = TLSServer_base::_new(context, addr, port, h2handler, _server);
    if (hr.failed())
        return hr;

    SetPrivate("handler", h2handler->wrap());
    SetPrivate("server", _server->wrap());
    m_server = _server;
    static_cast<TLSServer*>(_server.get())->set_event_delegate(this);

    return result_t();
}

result_t Http2Server::start(obj_ptr<TcpServer_base>& retVal)
{
    result_t hr = m_server->start(retVal);
    retVal = this;
    return hr;
}

result_t Http2Server::stop(obj_ptr<TcpServer_base>& retVal, AsyncHandle ac)
{
    retVal = this;

    if (ac.isSync())
        return result_t::nosync();

    class asyncStop : public AsyncState {
    public:
        asyncStop(Http2Server* server, AsyncHandle ac)
            : AsyncState(ac)
            , m_server(server)
        {
            init(stop_server);
        }

        ON_STATE(asyncStop, stop_server)
        {
            if (m_server->m_h2handler)
                m_server->m_h2handler->beginStop();
            obj_ptr<TcpServer_base> r;
            return m_server->m_server->stop(r, next(destroy_sessions));
        }

        // Destroy sessions AFTER the server has fully stopped,
        // so in-flight connections that completed during shutdown
        // are also cleaned up.
        ON_STATE(asyncStop, destroy_sessions)
        {
            if (m_server->m_h2handler)
                m_server->m_h2handler->destroyAllSessions();
            return next();
        }

    private:
        obj_ptr<Http2Server> m_server;
    };

    return (new asyncStop(this, std::move(ac)))->post(result_t());
}

result_t Http2Server::close(obj_ptr<TcpServer_base>& retVal, AsyncHandle ac)
{
    return stop(retVal, std::move(ac));
}

result_t Http2Server::listen(int32_t port, exlib::string addr, int32_t backlog, obj_ptr<TcpServer_base>& retVal, AsyncHandle ac)
{
    result_t hr = static_cast<TLSServer*>(m_server.get())->listen(port, addr, backlog, retVal, std::move(ac));
    retVal = this;
    return hr;
}

result_t Http2Server::get_timeout(int32_t& retVal)
{
    return m_server->get_timeout(retVal);
}

result_t Http2Server::set_timeout(int32_t newVal)
{
    return m_server->set_timeout(newVal);
}

result_t Http2Server::address(obj_ptr<AddressType>& retVal)
{
    return m_server->address(retVal);
}

result_t Http2Server::get_socket(obj_ptr<Socket_base>& retVal)
{
    return m_server->get_socket(retVal);
}

result_t Http2Server::get_handler(obj_ptr<Handler_base>& retVal)
{
    retVal = m_handler;
    return result_t();
}

result_t Http2Server::set_handler(Handler_base* newVal)
{
    m_handler = newVal;
    return result_t();
}

result_t Http2Server::get_secureContext(obj_ptr<SecureContext_base>& retVal)
{
    retVal = m_ctx;
    return result_t();
}

result_t Http2Server::setSecureContext(SecureContext_base* context)
{
    m_ctx = context;
    return m_server->setSecureContext(context);
}

result_t Http2Server::setSecureContext(TlsOptions* options)
{
    obj_ptr<SecureContext_base> ctx;
    result_t hr = tls_base::createSecureContext(options, true, ctx);
    if (hr.failed())
        return hr;

    m_ctx = ctx;
    return m_server->setSecureContext(ctx);
}

} /* namespace fibjs */
