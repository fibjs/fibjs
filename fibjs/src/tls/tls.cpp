/*
 * tls.cpp
 *
 *  Created on: Mar 1, 2024
 *      Author: lion
 */

#include "crypto_util.h"
#include "ifs/tls.h"
#include "ifs/crypto.h"
#include "ifs/Socket.h"
#include "ifs/TLSServer.h"
#include "SecureContext.h"
#include "Socket.h"
#include "TLSSocket.h"
#include "Url.h"
#include "options.h"
#include "openssl/provider.h"
#include "union_helpers.h"
#include "net_resolve.h"

namespace fibjs {

DECLARE_MODULE(tls);
DECLARE_MODULE_EX(ssl, tls);

void init_bls_provider();

void init_tls()
{
    SSL_library_init();
    SSL_load_error_strings();
    OpenSSL_add_all_algorithms();

    OSSL_PROVIDER_load(NULL, "default");
    if (g_openssl_legacy_provider)
        OSSL_PROVIDER_load(nullptr, "legacy");

    init_bls_provider();
}

result_t tls_base::get_secureContext(obj_ptr<SecureContext_base>& retVal)
{
    Isolate* isolate = Isolate::current();
    retVal = isolate->m_ctx;
    return result_t();
}

class asyncConnect : public AsyncState {
public:
    asyncConnect(const exlib::string& host, const exlib::string& server_name, int32_t port,
        int32_t family, TLSSocket* ssl_sock, int32_t timeout,
        obj_ptr<Stream_base>& retVal, AsyncHandle ac)
        : AsyncState(ac)
        , m_host(host)
        , m_server_name(server_name)
        , m_port(port)
        , m_family(family)
        , m_ssl_sock(ssl_sock)
        , m_timeout(timeout)
        , m_retVal(&retVal)
        , m_isolate(nullptr)
    {
        init(connect);
    }

    // Listener form: the caller gets the socket back immediately and the
    // connect continues on its own; failures are delivered through the
    // stream's 'error'/'close' events instead of being thrown from the call.
    asyncConnect(const exlib::string& host, const exlib::string& server_name, int32_t port,
        int32_t family, TLSSocket* ssl_sock, int32_t timeout, Isolate* isolate)
        : AsyncState(nullptr)
        , m_host(host)
        , m_server_name(server_name)
        , m_port(port)
        , m_family(family)
        , m_ssl_sock(ssl_sock)
        , m_timeout(timeout)
        , m_retVal(nullptr)
        , m_isolate(isolate)
    {
        m_isolate->Ref();
        init(connect);
    }

    ~asyncConnect()
    {
        if (m_isolate)
            m_isolate->Unref();
    }

    virtual Isolate* isolate() override
    {
        return m_isolate ? m_isolate : AsyncState::isolate();
    }

    ON_STATE(asyncConnect, connect)
    {
        if (socket_closing())
            return socket_closed_error();

        ResolvedHost resolved;
        result_t hr = resolve_host(m_host, m_family,
            connect_lookup_hints(m_family, 0), "ipv4first", resolved,
            isolate());
        if (hr.failed())
            return hr;

        if (socket_closing())
            return socket_closed_error();

        hr = Socket_base::_new(resolved.family == 6 ? net_base::C_AF_INET6 : net_base::C_AF_INET, m_sock);
        if (hr.failed())
            return hr;

        m_stream = m_sock;
        return m_sock->connect(m_port, resolved.address, m_timeout,
            m_stream, next(handshake));
    }

    ON_STATE(asyncConnect, handshake)
    {
        return m_ssl_sock->connect(m_sock, m_server_name, next(ok));
    }

    ON_STATE(asyncConnect, ok)
    {
        if (m_retVal)
            *m_retVal = m_ssl_sock;
        return next();
    }

    virtual result_t error(result_t v) override
    {
        if (socket_closing()) {
            if (m_sock)
                m_sock->abort();
            return v;
        }

        if (!m_isolate)
            return v;

        // Event mode: a transport-level failure (name resolution, socket
        // creation, TCP connect) is delivered like a handshake failure: one
        // 'error' event carrying the servername, followed by close(true).
        exlib::string server_name = m_server_name.empty() ? m_host : m_server_name;
        if (v.is_system_error() && !server_name.empty())
            v = result_t::from_system(std::move(v)).arg("servername", server_name);

        m_ssl_sock->postStreamError(static_cast<Stream_base*>(m_ssl_sock.get()), v);

        m_ssl_sock->on_connected(v);
        return v;
    }

private:
    bool socket_closing() const
    {
        int32_t st = m_ssl_sock->tls_state();
        return st == tls_state_closing || st == tls_state_closed || st == tls_state_failed;
    }

    result_t socket_closed_error() const
    {
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("socket closed.");
    }

    const exlib::string m_host;
    const exlib::string m_server_name;
    int32_t m_port;
    int32_t m_family;
    obj_ptr<TLSSocket> m_ssl_sock;
    int32_t m_timeout;
    obj_ptr<Stream_base>* m_retVal;
    Isolate* m_isolate;
    obj_ptr<Socket_base> m_sock;
    obj_ptr<Stream_base> m_stream;
};

static result_t start_async_connect(exlib::string host, exlib::string server_name,
    int32_t port, int32_t family, TLSSocket* ssl_sock, int32_t timeout,
    obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (timeout != 0)
        ssl_sock->m_timeout = timeout;

    ssl_sock->set_session_target(host, port);

    if (ssl_sock->hasConnectListener()) {
        // The listener form must return the socket before the connect or
        // handshake produces any event: blocking on the transport connect
        // yields the JS fiber while the handshake is already running, and a
        // fast handshake failure could be delivered to an empty listener list.
        retVal = ssl_sock;
        (new asyncConnect(host, server_name, port, family, ssl_sock, timeout, ssl_sock->holder()))->apost(result_t());
        return result_t();
    }

    return (new asyncConnect(host, server_name, port, family, ssl_sock, timeout, retVal, std::move(ac)))
        ->post(result_t());
}

result_t tls_base::connect(exlib::string url, SecureContext_base* secureContext, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(url, secureContext, timeout, v8::Local<v8::Function>(), retVal, std::move(ac));
}

result_t tls_base::connect(exlib::string url, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    Isolate* isolate = ac.isolate();
    return connect(url, isolate->m_ctx, timeout, v8::Local<v8::Function>(), retVal, std::move(ac));
}

// the three forms of the merged arity-2 entry: the url, the port and the
// options object, each with a once connect listener
static result_t connect_by_options(TlsConnectOptions* options, v8::Local<v8::Function> connectListener,
    obj_ptr<Stream_base>& retVal, AsyncHandle ac);

result_t tls_base::connect(exlib::string url, TlsConnectOptions* options, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(url, options, v8::Local<v8::Function>(), retVal, std::move(ac));
}

result_t tls_base::connect(int32_t port, exlib::string host, TlsConnectOptions* options, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(port, host, options, v8::Local<v8::Function>(), retVal, std::move(ac));
}

result_t tls_base::connect(TlsConnectOptions* options, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect_by_options(options, v8::Local<v8::Function>(), retVal, std::move(ac));
}

static result_t connect_by_url(exlib::string url, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    Isolate* isolate = ac.isolate();
    return tls_base::connect(url, isolate->m_ctx, 0, connectListener, retVal, std::move(ac));
}

result_t tls_base::connect(exlib::string url, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    Isolate* isolate = ac.isolate();
    return connect(url, isolate->m_ctx, timeout, connectListener, retVal, std::move(ac));
}

result_t tls_base::connect(exlib::string url, SecureContext_base* secureContext, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(url, secureContext, 0, connectListener, retVal, std::move(ac));
}

result_t tls_base::connect(exlib::string url, SecureContext_base* secureContext, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (qstrcmp(url.c_str(), "ssl:", 4))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("tls.connect: url must start with 'ssl:', got '%s'.", url.c_str()).with_result(result_t::invalid_arg());

    if (ac.isSync()) {
        // only the listener registration needs the sync phase; without one the
        // socket is built in the async phase (no `_new` off the JS thread,
        // plans/async-phase-discipline-audit-2026-10-05.md §3-F16)
        if (!connectListener.IsEmpty()) {
            ac.ctxv().resize(1);

            obj_ptr<TLSSocket> ssl_sock = new TLSSocket();
            result_t init_hr = ssl_sock->init(secureContext);
            if (init_hr.failed())
                return init_hr;

            v8::Local<v8::Object> _retVal;
            ssl_sock->once(ssl_sock->holder()->NewString("connect"), connectListener, _retVal);

            // The handshake runs in the async phase, so mark the connect phase
            // here: a 'data' listener registered before the handshake finishes
            // needs the reader to exist by then.
            ssl_sock->startConnectEvent();

            ac.ctxv()[0] = ssl_sock;
        }

        return result_t::nosync();
    }

    obj_ptr<Url> u = new Url();

    result_t hr = u->parse(url);
    if (hr.failed())
        return hr;

    exlib::string port = u->port();
    if (port.length() == 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("tls.connect: missing port in url '%s'.", url.c_str()).with_result(result_t::invalid_arg());

    int32_t nPort = atoi(port.c_str());
    obj_ptr<TLSSocket> ssl_sock;
    if (ac.ctxv().size() == 0) {
        ssl_sock = new TLSSocket();
        result_t init_hr = ssl_sock->init(secureContext);
        if (init_hr.failed())
            return init_hr;
    } else
        ssl_sock = (TLSSocket*)ac.ctxv()[0].object();

    exlib::string server_name = u->hostname();
    if (ac.ctxv().size() > 3 && ac.ctxv()[3].boolVal())
        server_name = ac.ctxv()[2].string();

    return start_async_connect(u->hostname(), server_name,
        nPort, u->isIPv6() ? 6 : (Url::isIPv4(u->hostname()) ? 4 : 0),
        ssl_sock, timeout, retVal, std::move(ac));
}

result_t tls_base::connect(exlib::string url, TlsConnectOptions* options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        ac.ctxv().resize(4);

        obj_ptr<SecureContext_base> ctx;
        result_t hr = tls_context_from_connect_options(options, ctx);
        if (hr.failed())
            return hr;

        obj_ptr<TLSSocket> ssl_sock = new TLSSocket();
        hr = ssl_sock->init(ctx);
        if (hr.failed())
            return hr;

        if (!connectListener.IsEmpty()) {
            v8::Local<v8::Object> _retVal;
            ssl_sock->once(ssl_sock->holder()->NewString("connect"), connectListener, _retVal);
        }

        // See the url form: a listener registered before the handshake
        // completes must find a reader when it is created.
        ssl_sock->startConnectEvent();

        ac.ctxv()[0] = ssl_sock;
        ac.ctxv()[1] = options->timeout.value_or(0);
        ac.ctxv()[2] = options->servername.value_or("");
        ac.ctxv()[3] = options->servername.has_value();

        return result_t::nosync();
    }

    if (ac.ctxv().size() < 2) {
        // no sync phase (cc_ from the port form): the default context, no timeout
        // hoisted: the call below moves the handle, and the argument expressions
        // are only indeterminately sequenced with that move
        obj_ptr<SecureContext_base> ctxo = ac.isolate()->m_ctx;

        return connect(url, ctxo, 0, connectListener, retVal, std::move(ac));
    }

    int32_t timeout = ac.ctxv()[1].intVal();
    return connect(url, nullptr, timeout, connectListener, retVal, std::move(ac));
}

static result_t connect_by_port(int32_t port, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return tls_base::connect(port, "localhost", connectListener, retVal, std::move(ac));
}

result_t tls_base::connect(int32_t port, exlib::string host, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    obj_ptr<TlsConnectOptions> options = new TlsConnectOptions();

    return connect(port, host, (TlsConnectOptions*)options, connectListener, retVal, std::move(ac));
}

result_t tls_base::connect(int32_t port, TlsConnectOptions* options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    return connect(port, options->host.value_or("localhost"), options, connectListener, retVal, std::move(ac));
}

result_t tls_base::connect(int32_t port, exlib::string host, TlsConnectOptions* options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        ac.ctxv().resize(3);

        obj_ptr<SecureContext_base> ctx;
        result_t hr = tls_context_from_connect_options(options, ctx);
        if (hr.failed())
            return hr;

        obj_ptr<TLSSocket> ssl_sock = new TLSSocket();
        hr = ssl_sock->init(ctx);
        if (hr.failed())
            return hr;

        if (!connectListener.IsEmpty()) {
            v8::Local<v8::Object> _retVal;
            ssl_sock->once(ssl_sock->holder()->NewString("connect"), connectListener, _retVal);
        }

        ssl_sock->startConnectEvent();

        ac.ctxv()[0] = ssl_sock;
        ac.ctxv()[1] = options->timeout.value_or(0);
        ac.ctxv()[2] = options->servername.has_value() ? options->servername.value() : host;

        return result_t::nosync();
    }

    obj_ptr<TLSSocket> ssl_sock;
    int32_t timeout = 0;
    exlib::string server_name = host;

    if (ac.ctxv().size() > 1) {
        ssl_sock = (TLSSocket*)ac.ctxv()[0].object();
        timeout = ac.ctxv()[1].intVal();
        if (ac.ctxv().size() > 2)
            server_name = ac.ctxv()[2].string();
    } else {
        // no sync phase (cc_ from connect_by_port): the default context
        ssl_sock = new TLSSocket();
        result_t init_hr = ssl_sock->init(ac.isolate()->m_ctx);
        if (init_hr.failed())
            return init_hr;
    }

    return start_async_connect(host, server_name,
        port, Url::isIPv6(host) ? 6 : (Url::isIPv4(host) ? 4 : 0),
        ssl_sock, timeout, retVal, std::move(ac));
}

static result_t connect_by_options(TlsConnectOptions* options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        ac.ctxv().resize(5);

        obj_ptr<SecureContext_base> ctx;
        result_t hr = tls_context_from_connect_options(options, ctx);
        if (hr.failed())
            return hr;

        obj_ptr<TLSSocket> ssl_sock = new TLSSocket();
        hr = ssl_sock->init(ctx);
        if (hr.failed())
            return hr;

        if (!connectListener.IsEmpty()) {
            v8::Local<v8::Object> _retVal;
            ssl_sock->once(ssl_sock->holder()->NewString("connect"), connectListener, _retVal);
        }

        ssl_sock->startConnectEvent();

        ac.ctxv()[0] = ssl_sock;
        ac.ctxv()[1] = options->host.value_or("localhost");
        ac.ctxv()[2] = options->port.value_or(0);
        ac.ctxv()[3] = options->timeout.value_or(0);
        ac.ctxv()[4] = options->servername.has_value()
            ? options->servername.value()
            : options->host.value_or("localhost");

        return result_t::nosync();
    }

    result_t ctx_hr;
    for (int32_t i = 0; i < 5; i++) {
        ctx_hr = ac.ctx(i);
        if (ctx_hr.failed())
            return ctx_hr;
    }

    TLSSocket* ssl_sock = (TLSSocket*)ac.ctxv()[0].object();
    exlib::string host = ac.ctxv()[1].string();
    int32_t port = ac.ctxv()[2].intVal();
    int32_t timeout = ac.ctxv()[3].intVal();
    exlib::string server_name = ac.ctxv()[4].string();
    return start_async_connect(host, server_name,
        port, Url::isIPv6(host) ? 6 : (Url::isIPv4(host) ? 4 : 0),
        ssl_sock, timeout, retVal, std::move(ac));
}

result_t tls_base::connect(Union_connect_options options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac)
{
    if (std::holds_alternative<obj_ptr<TlsConnectOptions>>(options))
        return connect_by_options(std::get<obj_ptr<TlsConnectOptions>>(options).get(), connectListener, retVal, std::move(ac));

    if (std::holds_alternative<exlib::string>(options))
        return connect_by_url(std::get<exlib::string>(options), connectListener, retVal, std::move(ac));

    return connect_by_port(std::get<int32_t>(options), connectListener, retVal, std::move(ac));
}

result_t tls_base::createServer(Union_createServer_options options, Union_createServer_listener listener,
    obj_ptr<TLSServer_base>& retVal)
{
    obj_ptr<Handler_base> handler;
    result_t hr = handler_from_union(listener, handler);
    if (hr.failed())
        return hr;

    if (std::holds_alternative<obj_ptr<SecureContext_base>>(options))
        return TLSServer_base::_new(std::get<obj_ptr<SecureContext_base>>(options).get(), handler, retVal);

    obj_ptr<SecureContext_base> ctx;
    hr = tls_base::createSecureContext(std::get<obj_ptr<TlsOptions>>(options).get(), true, ctx);
    if (hr.failed())
        return hr;
    return TLSServer_base::_new(ctx, handler, retVal);
}
}
