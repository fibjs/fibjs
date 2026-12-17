/*
 * http2.cpp
 *
 *  Created on: Mar 21, 2026
 *      Author: lion
 */

#include "object.h"
#include "ifs/http2.h"
#include "Http2Server.h"
#include "Http2Session.h"
#include "ifs/tls.h"
#include "ifs/net.h"
#include "SecureContext.h"
#include "ifs/url.h"
#include "TLSSocket.h"
#include "Url.h"
#include "Socket.h"
#include "union_helpers.h"

namespace fibjs {

DECLARE_MODULE(http2);

// the context form of the merged createServer entry
static result_t create_server_by_context(SecureContext_base* context, Handler_base* hdlr,
    obj_ptr<Http2Server_base>& retVal);

result_t http2_base::createServer(Union_createServer_options options, Union_createServer_hdlr hdlr,
    obj_ptr<Http2Server_base>& retVal)
{
    obj_ptr<Handler_base> handler;
    result_t hr = handler_from_union(hdlr, handler);
    if (hr.failed())
        return hr;

    if (std::holds_alternative<obj_ptr<SecureContext_base>>(options))
        return create_server_by_context(std::get<obj_ptr<SecureContext_base>>(options).get(), handler, retVal);

    obj_ptr<SecureContext_base> ctx;
    hr = tls_base::createSecureContext(std::get<obj_ptr<TlsOptions>>(options).get(), true, ctx);
    if (hr.failed())
        return hr;

    return create_server_by_context(ctx.get(), handler, retVal);
}

static result_t create_server_by_context(SecureContext_base* context, Handler_base* hdlr,
    obj_ptr<Http2Server_base>& retVal)
{
    obj_ptr<Http2Server> svr = new Http2Server();
    svr->wrap();

    result_t hr = svr->create(context, hdlr);
    if (hr.failed())
        return hr;

    retVal = svr;
    return result_t();
}

result_t http2_base::connect(exlib::string authority, TlsConnectOptions* options,
    obj_ptr<Http2Session_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        Isolate* isolate = ac.isolate();
        v8::Local<v8::Context> context = isolate->context();

        // Parse URL
        obj_ptr<Url> u = new Url();
        result_t hr = u->parse(authority);
        if (hr.failed())
            return hr;

        exlib::string proto = u->protocol();
        if (proto != "https:")
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_PROTOCOL").with_message("http2.connect: authority must use https:// scheme.");

        exlib::string hostname = u->hostname();
        exlib::string port_str = u->port();
        int32_t port = port_str.empty() ? 443 : atoi(port_str.c_str());

        // Ensure alpnProtocols includes 'h2' when the caller did not supply it
        if (!options->alpnProtocols.has_value())
            options->alpnProtocols = std::vector<exlib::string> { "h2" };

        // Create SecureContext from the options record
        obj_ptr<SecureContext_base> ctx;
        hr = tls_context_from_connect_options(options, ctx);
        if (hr.failed())
            return hr;

        // Create TLS socket
        obj_ptr<TLSSocket> ssl_sock = new TLSSocket();
        ssl_sock->init(ctx);

        // Create session on V8 thread where wrap() is safe
        obj_ptr<Http2Session> session = new Http2Session(false);
        session->wrap();
        session->m_scheme = "https";
        session->m_authority = hostname;
        if (port != 443)
            session->m_authority.append(1, ':').append(port_str);

        ac.ctxv().resize(6);
        ac.ctxv()[0] = ssl_sock;
        ac.ctxv()[1] = hostname;
        ac.ctxv()[2] = port;
        ac.ctxv()[3] = u->isIPv6();
        ac.ctxv()[4] = session;
        ac.ctxv()[5] = options->timeout.value_or(0);

        return result_t::nosync();
    }

    result_t ctx_hr = ac.ctx(0);
    if (ctx_hr.failed())
        return ctx_hr;
    ctx_hr = ac.ctx(1);
    if (ctx_hr.failed())
        return ctx_hr;
    ctx_hr = ac.ctx(2);
    if (ctx_hr.failed())
        return ctx_hr;
    ctx_hr = ac.ctx(3);
    if (ctx_hr.failed())
        return ctx_hr;
    ctx_hr = ac.ctx(4);
    if (ctx_hr.failed())
        return ctx_hr;
    ctx_hr = ac.ctx(5);
    if (ctx_hr.failed())
        return ctx_hr;

    obj_ptr<TLSSocket> ssl_sock = (TLSSocket*)(object_base*)ac.ctxv()[0].object();
    exlib::string hostname = ac.ctxv()[1].string();
    int32_t port = ac.ctxv()[2].intVal();
    bool ipv6 = ac.ctxv()[3].boolVal();
    obj_ptr<Http2Session> session = (Http2Session*)(object_base*)ac.ctxv()[4].object();
    int32_t timeout = ac.ctxv()[5].intVal();

    class asyncConnect : public AsyncState {
    public:
        asyncConnect(TLSSocket* ssl_sock, const exlib::string& host, int32_t port,
            bool ipv6, Http2Session* session, int32_t timeout, obj_ptr<Http2Session_base>& retVal, AsyncHandle ac)
            : AsyncState(ac)
            , m_ssl_sock(ssl_sock)
            , m_host(host)
            , m_port(port)
            , m_timeout(timeout)
            , m_ipv6(ipv6)
            , m_session(session)
            , m_retVal(retVal)
        {
            init(tcp_connect);
        }

    public:
        ON_STATE(asyncConnect, tcp_connect)
        {
            Socket_base::_new(m_ipv6 ? net_base::C_AF_INET6 : net_base::C_AF_INET, m_sock);
            return m_sock->connect(m_port, m_host, m_timeout,
                reinterpret_cast<obj_ptr<Stream_base>&>(m_sock), next(tls_handshake));
        }

        ON_STATE(asyncConnect, tls_handshake)
        {
            if (m_timeout > 0)
                m_sock->set_timeout(m_timeout);
            return m_ssl_sock->connect(m_sock, m_host, next(init_session));
        }

        ON_STATE(asyncConnect, init_session)
        {
            if (m_timeout > 0)
                m_sock->set_timeout(0);
            exlib::string alpn;
            result_t alpn_hr = m_ssl_sock->get_alpnProtocol(alpn);
            if (alpn_hr.failed() || alpn_hr.is_return_undefined() || alpn != "h2") {
                if (m_sock)
                    m_sock->abort();
                return result_t::make(CALL_E_INVALID_DATA)
                    .with_type_name(errtype::kError)
                    .with_code("ERR_HTTP2_INVALID_PROTOCOL")
                    .with_message("http2.connect: TLS ALPN did not negotiate h2.");
            }

            result_t hr = m_session->init(m_ssl_sock);
            if (hr.failed())
                return hr;

            // Collect pending SETTINGS frame for async write
            hr = m_session->collectPendingData(m_pending_buf);
            if (hr.failed())
                return hr;

            if (m_pending_buf)
                return m_ssl_sock->writeBuffer(m_pending_buf, next(send_settings));

            m_session->startLoops();
            m_retVal = m_session;
            return next(0);
        }

        ON_STATE(asyncConnect, send_settings)
        {
            m_pending_buf.Release();
            m_session->startLoops();
            m_retVal = m_session;
            return next(0);
        }

    private:
        obj_ptr<TLSSocket> m_ssl_sock;
        exlib::string m_host;
        int32_t m_port;
        int32_t m_timeout;
        bool m_ipv6;
        obj_ptr<Http2Session> m_session;
        obj_ptr<Http2Session_base>& m_retVal;
        obj_ptr<Socket_base> m_sock;
        obj_ptr<Buffer_base> m_pending_buf;
    };

    return (new asyncConnect(ssl_sock, hostname, port, ipv6, session, timeout, retVal, std::move(ac)))->post(result_t());
}

result_t http2_base::getDefaultSettings(obj_ptr<GetDefaultSettingsType>& retVal)
{
    retVal = new GetDefaultSettingsType();

    retVal->headerTableSize = 4096;
    retVal->enablePush = true;
    retVal->maxConcurrentStreams = 100;
    retVal->initialWindowSize = 65535;
    retVal->maxFrameSize = 16384;
    retVal->maxHeaderListSize = 65535;
    retVal->enableConnectProtocol = false;

    return result_t();
}

} /* namespace fibjs */
