/*
 * HttpServer.cpp
 *
 *  Created on: Dec 8, 2013
 *      Author: lion
 */

#include "object.h"
#include "HttpServer.h"
#include "ifs/http.h"
#include "union_helpers.h"

namespace fibjs {

result_t HttpServer_base::_new(int32_t port, Union_HttpServer_hdlr hdlr,
    obj_ptr<HttpServer_base>& retVal, v8::Local<v8::Object> This)
{
    return _new("", port, hdlr, retVal, This);
}

result_t HttpServer_base::_new(exlib::string addr, int32_t port, Union_HttpServer_hdlr hdlr,
    obj_ptr<HttpServer_base>& retVal, v8::Local<v8::Object> This)
{
    result_t hr;

    obj_ptr<Handler_base> handler;
    hr = handler_from_union(hdlr, handler);
    if (hr.failed())
        return hr;

    obj_ptr<HttpServer> svr = new HttpServer();
    svr->wrap(This);

    hr = svr->create(addr, port, handler);
    if (hr.failed())
        return hr;

    retVal = svr;
    return result_t();
}

result_t HttpServer_base::_new(exlib::string addr, Union_HttpServer_hdlr hdlr,
    obj_ptr<HttpServer_base>& retVal, v8::Local<v8::Object> This)
{
    int32_t n = get_port(addr.c_str());

    if (n >= 0)
        return _new("", n, hdlr, retVal, This);
    return _new(addr, 0, hdlr, retVal, This);
}

result_t HttpServer_base::_new(Union_HttpServer_hdlr hdlr,
    obj_ptr<HttpServer_base>& retVal, v8::Local<v8::Object> This)
{
    // no-port constructor: store handler only, call listen() to bind
    obj_ptr<Handler_base> handler;
    result_t hr = handler_from_union(hdlr, handler);
    if (hr.failed())
        return hr;

    obj_ptr<HttpServer> svr = new HttpServer();
    svr->wrap(This);

    hr = svr->setup(handler);
    if (hr.failed())
        return hr;

    retVal = svr;
    return result_t();
}

result_t HttpServer::setup(Handler_base* hdlr)
{
    // initialize handler and server objects without binding a socket
    result_t hr;
    obj_ptr<HttpHandler_base> _handler;
    hr = HttpHandler_base::_new(hdlr, _handler);
    if (hr.failed())
        return hr;

    obj_ptr<TcpServer> _server = new TcpServer();
    SetPrivate("handler", _handler->wrap());
    m_hdlr = _handler;
    SetPrivate("server", _server->wrap());
    m_server = _server;
    _server->m_eventDelegate = this;
    _server->set_handler(_handler);
    return result_t();
}

result_t HttpServer::create(exlib::string addr, int32_t port, Handler_base* hdlr)
{
    result_t hr;
    obj_ptr<TcpServer> _server;
    obj_ptr<HttpHandler_base> _handler;

    hr = HttpHandler_base::_new(hdlr, _handler);
    if (hr.failed())
        return hr;

    _server = new TcpServer();

    SetPrivate("handler", _handler->wrap());
    m_hdlr = _handler;

    SetPrivate("server", _server->wrap());
    m_server = _server;
    _server->m_eventDelegate = this;

    return _server->create(addr, port, _handler);
}

result_t HttpServer::start(obj_ptr<TcpServer_base>& retVal)
{
    result_t hr = m_server->start(retVal);
    // the inner server wrote itself; the caller keeps the object it called on
    retVal = this;
    return hr;
}

result_t HttpServer::stop(obj_ptr<TcpServer_base>& retVal, AsyncHandle ac)
{
    result_t hr = m_server->stop(retVal, std::move(ac));
    retVal = this;
    return hr;
}

result_t HttpServer::close(obj_ptr<TcpServer_base>& retVal, AsyncHandle ac)
{
    result_t hr = stop(retVal, std::move(ac));
    retVal = this;
    return hr;
}

result_t HttpServer::listen(int32_t port, exlib::string addr, int32_t backlog, obj_ptr<TcpServer_base>& retVal, AsyncHandle ac)
{
    result_t hr = static_cast<TcpServer*>(m_server.get())->listen(port, addr, backlog, retVal, std::move(ac));
    retVal = this;
    return hr;
}

result_t HttpServer::get_timeout(int32_t& retVal)
{
    return m_server->get_timeout(retVal);
}

result_t HttpServer::set_timeout(int32_t newVal)
{
    return m_server->set_timeout(newVal);
}

result_t HttpServer::address(obj_ptr<AddressType>& retVal)
{
    return m_server->address(retVal);
}

result_t HttpServer::get_socket(obj_ptr<Socket_base>& retVal)
{
    return m_server->get_socket(retVal);
}

result_t HttpServer::get_handler(obj_ptr<Handler_base>& retVal)
{
    return m_hdlr->get_handler(retVal);
}

result_t HttpServer::set_handler(Handler_base* newVal)
{
    return m_hdlr->set_handler(newVal);
}

result_t HttpServer::enableCrossOrigin(exlib::string allowHeaders, CorsOptions* options)
{
    return m_hdlr->enableCrossOrigin(allowHeaders, options);
}

result_t HttpServer::get_maxHeadersCount(int32_t& retVal)
{
    return m_hdlr->get_maxHeadersCount(retVal);
}

result_t HttpServer::set_maxHeadersCount(int32_t newVal)
{
    return m_hdlr->set_maxHeadersCount(newVal);
}

result_t HttpServer::get_maxHeaderSize(int32_t& retVal)
{
    return m_hdlr->get_maxHeaderSize(retVal);
}

result_t HttpServer::set_maxHeaderSize(int32_t newVal)
{
    return m_hdlr->set_maxHeaderSize(newVal);
}

result_t HttpServer::get_maxBodySize(int32_t& retVal)
{
    return m_hdlr->get_maxBodySize(retVal);
}

result_t HttpServer::set_maxBodySize(int32_t newVal)
{
    return m_hdlr->set_maxBodySize(newVal);
}

result_t HttpServer::get_enableEncoding(bool& retVal)
{
    return m_hdlr->get_enableEncoding(retVal);
}

result_t HttpServer::set_enableEncoding(bool newVal)
{
    return m_hdlr->set_enableEncoding(newVal);
}

result_t HttpServer::get_serverName(exlib::string& retVal)
{
    return m_hdlr->get_serverName(retVal);
}

result_t HttpServer::set_serverName(exlib::string newVal)
{
    return m_hdlr->set_serverName(newVal);
}

result_t HttpServer::get_listening(bool& retVal)
{
    retVal = static_cast<TcpServer*>(m_server.get())->isListening();
    return result_t();
}

result_t HttpServer::get_connections(int32_t& retVal)
{
    retVal = static_cast<TcpServer*>(m_server.get())->connectionCount();
    return result_t();
}

result_t HttpServer::closeAllConnections()
{
    static_cast<TcpServer*>(m_server.get())->closeAllConnections();
    return result_t();
}

result_t HttpServer::closeIdleConnections()
{
    // fibjs does not track request-level idle state per connection; closing
    // the tracked sockets is the closest match and leaves the listener open.
    static_cast<TcpServer*>(m_server.get())->closeAllConnections();
    return result_t();
}

result_t HttpServer::setTimeout(int32_t msecs, v8::Local<v8::Function> callback,
    obj_ptr<HttpServer_base>& retVal)
{
    m_server->set_timeout(msecs);

    // The callback is accepted for Node API compatibility. fibjs reports socket
    // timeouts through the socket timeout error instead of emitting a separate
    // server timeout event, so the callback is not attached to an event here.
    (void)callback;

    retVal = this;
    return result_t();
}

} /* namespace fibjs */
