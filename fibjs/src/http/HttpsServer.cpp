/*
 * HttpsServer.cpp
 *
 *  Created on: Apr 22, 2014
 *      Author: lion
 */

#include "object.h"
#include "HttpsServer.h"
#include "ifs/http.h"
#include "ifs/tls.h"
#include "ifs/TLSServer.h"
#include "TLSServer.h"
#include "union_helpers.h"

namespace fibjs {

result_t HttpsServer_base::_new(SecureContext_base* context, int32_t port, Union_HttpsServer_hdlr hdlr,
    obj_ptr<HttpsServer_base>& retVal, v8::Local<v8::Object> This)
{
    return _new(context, "", port, hdlr, retVal, This);
}

result_t HttpsServer_base::_new(SecureContext_base* context, exlib::string addr, int32_t port, Union_HttpsServer_hdlr hdlr,
    obj_ptr<HttpsServer_base>& retVal, v8::Local<v8::Object> This)
{
    obj_ptr<Handler_base> handler;
    result_t hr = handler_from_union(hdlr, handler);
    if (hr.failed())
        return hr;

    obj_ptr<HttpsServer> svr = new HttpsServer();
    svr->wrap(This);

    hr = svr->create(context, addr, port, handler);
    if (hr.failed())
        return hr;

    retVal = svr;

    return result_t();
}

result_t HttpsServer_base::_new(TlsOptions* options, Union_HttpsServer_hdlr hdlr,
    obj_ptr<HttpsServer_base>& retVal, v8::Local<v8::Object> This)
{
    obj_ptr<SecureContext_base> ctx;
    result_t hr = tls_base::createSecureContext(options, true, ctx);
    if (hr.failed())
        return hr;

    if (!options || !options->port.has_value())
        return _new(ctx, hdlr, retVal, This);

    return _new(ctx, options->address.value_or(""), options->port.value(), hdlr, retVal, This);
}

result_t HttpsServer_base::_new(SecureContext_base* context, Union_HttpsServer_hdlr hdlr,
    obj_ptr<HttpsServer_base>& retVal, v8::Local<v8::Object> This)
{
    // no-port constructor: store handler and context, call listen() to bind
    obj_ptr<Handler_base> handler;
    result_t hr = handler_from_union(hdlr, handler);
    if (hr.failed())
        return hr;

    obj_ptr<HttpsServer> svr = new HttpsServer();
    svr->wrap(This);

    hr = svr->setup(context, handler);
    if (hr.failed())
        return hr;

    retVal = svr;
    return result_t();
}

result_t HttpsServer::setup(SecureContext_base* context, Handler_base* hdlr)
{
    // initialize handler and server objects without binding a socket
    result_t hr;
    obj_ptr<HttpHandler_base> _handler;
    hr = HttpHandler_base::_new(hdlr, _handler);
    if (hr.failed())
        return hr;

    obj_ptr<TLSServer_base> _server;
    hr = TLSServer_base::_new(context, _handler, _server);
    if (hr.failed())
        return hr;

    SetPrivate("handler", _handler->wrap());
    m_handler = _handler;
    SetPrivate("server", _server->wrap());
    m_server = _server;
    static_cast<TLSServer*>(_server.get())->set_event_delegate(this);
    return result_t();
}

result_t HttpsServer::create(SecureContext_base* context, exlib::string addr, int32_t port, Handler_base* hdlr)
{
    result_t hr;
    obj_ptr<TLSServer_base> _server;
    obj_ptr<HttpHandler_base> _handler;

    hr = HttpHandler_base::_new(hdlr, _handler);
    if (hr.failed())
        return hr;

    hr = TLSServer_base::_new(context, addr, port, _handler, _server);
    if (hr.failed())
        return hr;

    SetPrivate("handler", _handler->wrap());
    m_handler = _handler;

    SetPrivate("server", _server->wrap());
    m_server = _server;
    // override inner TcpServer's delegate to forward events to HttpsServer
    static_cast<TLSServer*>(_server.get())->set_event_delegate(this);

    return result_t();
}

result_t HttpsServer::start(obj_ptr<TcpServer_base>& retVal)
{
    result_t hr = m_server->start(retVal);
    retVal = this;
    return hr;
}

result_t HttpsServer::stop(obj_ptr<TcpServer_base>& retVal, AsyncHandle ac)
{
    result_t hr = m_server->stop(retVal, std::move(ac));
    retVal = this;
    return hr;
}

result_t HttpsServer::close(obj_ptr<TcpServer_base>& retVal, AsyncHandle ac)
{
    result_t hr = stop(retVal, std::move(ac));
    retVal = this;
    return hr;
}

result_t HttpsServer::listen(int32_t port, exlib::string addr, int32_t backlog, obj_ptr<TcpServer_base>& retVal, AsyncHandle ac)
{
    result_t hr = static_cast<TLSServer*>(m_server.get())->listen(port, addr, backlog, retVal, std::move(ac));
    retVal = this;
    return hr;
}

result_t HttpsServer::get_timeout(int32_t& retVal)
{
    return m_server->get_timeout(retVal);
}

result_t HttpsServer::set_timeout(int32_t newVal)
{
    return m_server->set_timeout(newVal);
}

result_t HttpsServer::address(obj_ptr<AddressType>& retVal)
{
    return m_server->address(retVal);
}

result_t HttpsServer::get_socket(obj_ptr<Socket_base>& retVal)
{
    return m_server->get_socket(retVal);
}

result_t HttpsServer::get_handler(obj_ptr<Handler_base>& retVal)
{
    return m_handler->get_handler(retVal);
}

result_t HttpsServer::set_handler(Handler_base* newVal)
{
    return m_handler->set_handler(newVal);
}

result_t HttpsServer::enableCrossOrigin(exlib::string allowHeaders, CorsOptions* options)
{
    return m_handler->enableCrossOrigin(allowHeaders, options);
}

result_t HttpsServer::get_maxHeadersCount(int32_t& retVal)
{
    return m_handler->get_maxHeadersCount(retVal);
}

result_t HttpsServer::set_maxHeadersCount(int32_t newVal)
{
    return m_handler->set_maxHeadersCount(newVal);
}

result_t HttpsServer::get_maxHeaderSize(int32_t& retVal)
{
    return m_handler->get_maxHeaderSize(retVal);
}

result_t HttpsServer::set_maxHeaderSize(int32_t newVal)
{
    return m_handler->set_maxHeaderSize(newVal);
}

result_t HttpsServer::get_maxBodySize(int32_t& retVal)
{
    return m_handler->get_maxBodySize(retVal);
}

result_t HttpsServer::set_maxBodySize(int32_t newVal)
{
    return m_handler->set_maxBodySize(newVal);
}

result_t HttpsServer::get_enableEncoding(bool& retVal)
{
    return m_handler->get_enableEncoding(retVal);
}

result_t HttpsServer::set_enableEncoding(bool newVal)
{
    return m_handler->set_enableEncoding(newVal);
}

result_t HttpsServer::get_serverName(exlib::string& retVal)
{
    return m_handler->get_serverName(retVal);
}

result_t HttpsServer::set_serverName(exlib::string newVal)
{
    return m_handler->set_serverName(newVal);
}

result_t HttpsServer::get_listening(bool& retVal)
{
    retVal = static_cast<TLSServer*>(m_server.get())->isListening();
    return result_t();
}

result_t HttpsServer::get_connections(int32_t& retVal)
{
    retVal = static_cast<TLSServer*>(m_server.get())->connectionCount();
    return result_t();
}

result_t HttpsServer::closeAllConnections()
{
    static_cast<TLSServer*>(m_server.get())->closeAllConnections();
    return result_t();
}

result_t HttpsServer::closeIdleConnections()
{
    static_cast<TLSServer*>(m_server.get())->closeAllConnections();
    return result_t();
}

result_t HttpsServer::setTimeout(int32_t msecs, v8::Local<v8::Function> callback,
    obj_ptr<HttpServer_base>& retVal)
{
    m_server->set_timeout(msecs);
    (void)callback;
    retVal = this;
    return result_t();
}

result_t HttpsServer::get_secureContext(obj_ptr<SecureContext_base>& retVal)
{
    return m_server->get_secureContext(retVal);
}

result_t HttpsServer::setSecureContext(SecureContext_base* context)
{
    return m_server->setSecureContext(context);
}

result_t HttpsServer::setSecureContext(TlsOptions* options)
{
    return m_server->setSecureContext(options);
}

} /* namespace fibjs */
