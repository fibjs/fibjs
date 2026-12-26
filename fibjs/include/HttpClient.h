/*
 * HttpClient.h
 *
 *  Created on: Aug 12, 2016
 */

#pragma once

#include "ifs/HttpClient.h"
#include "HttpCookie.h"
#include "Url.h"
#include "HttpRequest.h"
#include "Http2Session.h"
#include "LruCache.h"
#include <memory>
#include <mutex>

namespace fibjs {

class HttpClient : public HttpClient_base {
    FIBER_FREE();

public:
    HttpClient(SecureContext_base* context)
        : m_context(context)
        , m_keepAlive(true)
        , m_timeout(0)
        , m_enableCookie(true)
        , m_autoRedirect(true)
        , m_enableEncoding(true)
        , m_enableH2(true)
        , m_maxHeadersCount(128)
        , m_maxHeaderSize(8192)
        , m_maxChunkSize(2)
        , m_maxBodySize(-1)
        , m_poolTimeout(10000)
        , m_maxSockets(INT32_MAX)
        , m_maxTotalSockets(INT32_MAX)
        , m_maxFreeSockets(256)
        , m_defaultPort(80)
        , m_protocol("http:")
    {
        m_userAgent = "curl/8.14.1";
    }

public:
    // HttpClient_base
    virtual result_t get_cookies(std::vector<obj_ptr<HttpCookie_base>>& retVal);
    virtual result_t get_keepAlive(bool& retVal);
    virtual result_t set_keepAlive(bool newVal);
    virtual result_t get_timeout(int32_t& retVal);
    virtual result_t set_timeout(int32_t newVal);
    virtual result_t get_enableCookie(bool& retVal);
    virtual result_t set_enableCookie(bool newVal);
    virtual result_t get_autoRedirect(bool& retVal);
    virtual result_t set_autoRedirect(bool newVal);
    virtual result_t get_enableEncoding(bool& retVal);
    virtual result_t set_enableEncoding(bool newVal);
    virtual result_t get_enableH2(bool& retVal);
    virtual result_t set_enableH2(bool newVal);
    virtual result_t get_maxHeadersCount(int32_t& retVal);
    virtual result_t set_maxHeadersCount(int32_t newVal);
    virtual result_t get_maxHeaderSize(int32_t& retVal);
    virtual result_t set_maxHeaderSize(int32_t newVal);
    virtual result_t get_maxChunkSize(int32_t& retVal);
    virtual result_t set_maxChunkSize(int32_t newVal);
    virtual result_t get_maxBodySize(int32_t& retVal);
    virtual result_t set_maxBodySize(int32_t newVal);
    virtual result_t get_userAgent(exlib::string& retVal);
    virtual result_t set_userAgent(exlib::string newVal);
    virtual result_t get_poolTimeout(int32_t& retVal);
    virtual result_t set_poolTimeout(int32_t newVal);
    result_t get_http_proxy(exlib::string& retVal);
    result_t set_http_proxy(exlib::string newVal);
    result_t get_https_proxy(exlib::string& retVal);
    result_t set_https_proxy(exlib::string newVal);
    virtual result_t get_proxyEnv(StringMap& retVal);
    virtual result_t set_proxyEnv(StringMap& newVal);
    virtual result_t get_maxSockets(int32_t& retVal);
    virtual result_t set_maxSockets(int32_t newVal);
    virtual result_t get_maxTotalSockets(int32_t& retVal);
    virtual result_t set_maxTotalSockets(int32_t newVal);
    virtual result_t get_maxFreeSockets(int32_t& retVal);
    virtual result_t set_maxFreeSockets(int32_t newVal);
    virtual result_t get_defaultPort(int32_t& retVal);
    virtual result_t set_defaultPort(int32_t newVal);
    virtual result_t get_protocol(exlib::string& retVal);
    virtual result_t set_protocol(exlib::string newVal);
    virtual result_t get_freeSockets(SocketPool& retVal);
    virtual result_t get_sockets(SocketPool& retVal);
    virtual result_t get_totalSocketCount(int32_t& retVal);
    virtual result_t getName(ClientNameOptions* options, exlib::string& retVal);
    virtual result_t destroy();
    // Interface methods generated from IDL (no AsyncEvent in signature).
    virtual result_t request(Stream_base* conn, HttpRequest_base* req, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t request(exlib::string method, exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t request(HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t request(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t request(exlib::string method, exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t request(HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t request(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t request(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t request(exlib::string method, exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t requestSync(exlib::string method, exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    virtual result_t requestSync(HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    virtual result_t requestSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    virtual result_t getSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    virtual result_t get(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t get(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t get(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t postSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    virtual result_t post(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t post(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t post(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t delSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    virtual result_t del(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t del(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t del(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t putSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    virtual result_t put(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t put(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t put(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t patchSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    virtual result_t patch(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t patch(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t patch(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t headSync(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    virtual result_t head(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t head(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);
    virtual result_t head(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal);

    // Internal async-context helpers.
    virtual result_t request(Stream_base* conn, HttpRequest_base* req, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t request(exlib::string method, exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t request(HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t request(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t request(exlib::string method, exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t request(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t request(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t request(exlib::string method, exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t request(HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t get(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t get(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t get(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t post(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t post(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t post(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t del(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t del(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t del(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t put(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t put(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t put(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t patch(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t patch(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t patch(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t head(exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t head(exlib::string url, HttpRequestOptions* opts, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t head(exlib::string url, v8::Local<v8::Function> callback, obj_ptr<HttpRequest_base>& retVal, AsyncHandle ac);
    virtual result_t fetch(Union_fetch_request request, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);

public:
    result_t init(HttpClientOptions* options);
    bool should_bypass_proxy(exlib::string hostname, int32_t port);
    result_t get_request_opts(exlib::string method, exlib::string url, HttpRequestOptions* opts, AsyncHandle& ac,
        v8::Local<v8::Function> callback = v8::Local<v8::Function>(), bool skip_body = false,
        bool urlEncodedDefault = true);
    result_t prepare_request(HttpRequest::Options* o, HttpRequestOptions* opts, AsyncHandle& ac,
        v8::Local<v8::Function> callback);
    result_t requestSync(HttpRequest::Options* o, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    result_t request(HttpRequest::Options* o, AsyncHandle ac);
    result_t fire_request(exlib::string method, exlib::string url, HttpRequestOptions* opts,
        obj_ptr<HttpMessage_base>& retVal, AsyncHandle& ac, bool auto_send = false);
    result_t fire_callback_request(exlib::string method, exlib::string url, HttpRequestOptions* opts,
        v8::Local<v8::Function> callback, obj_ptr<HttpMessage_base>& retVal, AsyncHandle& ac,
        bool auto_send = false);
    result_t request(exlib::string method, exlib::string url, SeekableStream_base* body,
        Headers_base* headers, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac);
    result_t request(Stream_base* conn, HttpRequest_base* req, obj_ptr<HttpMessage_base>* retVal, AsyncHandle ac, bool streaming,
        obj_ptr<EventScope> req_scope = nullptr);
    result_t requestSync(exlib::string method, exlib::string url, HttpRequestOptions* opts, obj_ptr<HttpResponse_base>& retVal, AsyncHandle ac, bool headerOnly);

    result_t update_cookies(exlib::string url, std::vector<obj_ptr<HttpCookie_base>>& cookies);
    result_t get_cookie(exlib::string url, exlib::string& retVal);

    void setEnvProxy();

    exlib::string agent()
    {
        return m_userAgent;
    }

public:
    void clean_coon(date_t d)
    {
        std::vector<obj_ptr<Conn>> keep_conns;

        m_lock.lock();
        while (((int32_t)m_conns.size() > m_maxFreeSockets)
            || (m_conns.size() && d.diff(m_conns[0]->d) >= (double)m_poolTimeout)) {
            keep_conns.push_back(m_conns[0]);
            m_conns.erase(m_conns.begin());
        }
        m_lock.unlock();
    }

    void save_conn(exlib::string url, Stream_base* _conn)
    {
        obj_ptr<Conn> conn = new Conn();

        conn->d.now();
        conn->url = url;
        conn->conn = _conn;

        clean_coon(conn->d);

        m_lock.lock();
        m_conns.push_back(conn);
        if ((int32_t)m_conns.size() > m_maxFreeSockets) {
            conn = m_conns[0];
            m_conns.erase(m_conns.begin());
        }
        m_lock.unlock();
    }

    bool get_conn(exlib::string url, obj_ptr<Stream_base>& _conn)
    {
        date_t d;

        d.now();
        clean_coon(d);

        m_lock.lock();
        for (std::vector<obj_ptr<Conn>>::iterator it = m_conns.begin(); it != m_conns.end(); it++)
            if ((*it)->url == url) {
                _conn = (*it)->conn;
                m_conns.erase(it);

                m_lock.unlock();
                return true;
            }
        m_lock.unlock();
        return false;
    }

private:
    result_t update(HttpCookie_base* cookie);

public:
    obj_ptr<SecureContext_base> m_context;
    exlib::string m_servername;
    bool m_hasServername = false;
    std::vector<obj_ptr<HttpCookie_base>> m_cookies;
    exlib::spinlock m_lock;
    bool m_keepAlive;
    int32_t m_timeout;
    bool m_enableCookie;
    bool m_autoRedirect;
    bool m_enableEncoding;
    bool m_enableH2;
    int32_t m_maxHeadersCount;
    int32_t m_maxHeaderSize;
    int32_t m_maxChunkSize;
    int32_t m_maxBodySize;
    exlib::string m_userAgent;

private:
    friend class http_base;

    class Conn : public obj_base {
    public:
        date_t d;
        exlib::string url;
        obj_ptr<Stream_base> conn;
    };

    std::vector<obj_ptr<Conn>> m_conns;
    int32_t m_poolTimeout;
    int32_t m_maxSockets;
    int32_t m_maxTotalSockets;
    int32_t m_maxFreeSockets;
    int32_t m_defaultPort;
    exlib::string m_protocol;

public:
    // HTTP/2 session pool (keyed by "origin + transport identity")
    void save_h2session(exlib::string url, Http2Session* session)
    {
        s_h2sessions.set(url, session);
    }

    obj_ptr<Http2Session> get_h2session(exlib::string url)
    {
        obj_ptr<Http2Session> session;
        s_h2sessions.lookup(url, session);
        return session;
    }

    void remove_h2session(exlib::string url)
    {
        s_h2sessions.erase(url);
    }

    void remove_h2session(exlib::string url, Http2Session* session)
    {
        obj_ptr<Http2Session> cached;
        s_h2sessions.lookup(url, cached);
        if (cached == session)
            s_h2sessions.erase(url);
    }

    void track_h2session(Http2Session* session);
    void untrack_h2session(Http2Session* session);

    // Pending H2 handshake queue: prevents redundant TCP+TLS connections
    // when multiple fibers request the same H2 host concurrently.
    struct H2PendingWaiter {
        exlib::spinlock lock;
        bool cancelled = false;
        bool completed = false;
        AsyncHandle ac;
        shared_ptr<Http2Session> session;
        shared_ptr<Stream_base> conn;
    };

    struct H2PendingEntry {
        std::vector<std::shared_ptr<H2PendingWaiter>> waiters;
    };

    // Try to acquire H2 session creation for the given URL.
    // Returns true if this fiber is the leader (should perform handshake).
    // Returns false if queued as a waiter (caller should return CALL_E_PENDDING).
    // 等待者登记的同时挂出票（在锁内完成），leader 完成/失败时持票回投。
    bool h2_acquire(exlib::string url,
        const std::shared_ptr<H2PendingWaiter>& waiter,
        AsyncState* machine, result_t (*wait_fn)(AsyncState*, result_t))
    {
        obj_ptr<Http2Session> oldSession;
        obj_ptr<Stream_base> oldConn;

        s_h2_pending_lock.lock();
        auto it = s_h2_pending.find(url);
        if (it != s_h2_pending.end()) {
            // The waiter is not reachable by other threads until it is pushed
            // into the pending entry below, so resetting its fields needs no
            // waiter->lock. Old handles are released after the pending lock is
            // dropped. machine->next() only issues the state ticket (no
            // allocation/blocking), so it is safe under the pending spinlock.
            oldSession = waiter->session.load();
            oldConn = waiter->conn.load();
            waiter->session = nullptr;
            waiter->conn = nullptr;
            waiter->cancelled = false;
            waiter->completed = false;
            waiter->ac = machine->next(wait_fn);
            it->second->waiters.push_back(waiter);
            s_h2_pending_lock.unlock();
            return false;
        }
        s_h2_pending[url] = new H2PendingEntry();
        s_h2_pending_lock.unlock();
        return true;
    }

    // Cancels a queued waiter, optionally posting an error to its async ticket.
    // Returns true only if the waiter was still in the pending queue.
    static bool cancel_h2_waiter(const std::shared_ptr<H2PendingWaiter>& waiter,
        result_t hr, bool wake)
    {
        if (!waiter)
            return false;

        bool found = false;
        s_h2_pending_lock.lock();
        for (auto& kv : s_h2_pending) {
            auto& waiters = kv.second->waiters;
            for (auto it = waiters.begin(); it != waiters.end(); ++it) {
                if (*it == waiter) {
                    waiters.erase(it);
                    found = true;
                    break;
                }
            }
            if (found)
                break;
        }
        s_h2_pending_lock.unlock();

        if (!found)
            return false;

        AsyncHandle ac;
        obj_ptr<Http2Session> oldSession;
        obj_ptr<Stream_base> oldConn;
        {
            std::lock_guard<exlib::spinlock> guard(waiter->lock);
            if (waiter->cancelled || waiter->completed)
                return false;
            waiter->cancelled = true;
            oldSession = waiter->session.load();
            waiter->session = nullptr;
            oldConn = waiter->conn.load();
            waiter->conn = nullptr;
            ac = std::move(waiter->ac);
        }
        if (wake && ac)
            ac.post(hr);
        return true;
    }

    // Leader calls this after successful H2 session creation.
    // Wakes all queued waiters with the session and connection.
    void h2_complete(exlib::string url, Http2Session* session, Stream_base* conn)
    {
        H2PendingEntry* entry = nullptr;

        s_h2_pending_lock.lock();
        auto it = s_h2_pending.find(url);
        if (it != s_h2_pending.end()) {
            entry = it->second;
            s_h2_pending.erase(it);
        }
        s_h2_pending_lock.unlock();

        if (entry) {
            for (auto& waiter : entry->waiters) {
                AsyncHandle ac;
                obj_ptr<Http2Session> oldSession;
                obj_ptr<Stream_base> oldConn;
                {
                    std::lock_guard<exlib::spinlock> guard(waiter->lock);
                    if (waiter->cancelled || waiter->completed)
                        continue;
                    waiter->completed = true;
                    oldSession = waiter->session.load();
                    oldConn = waiter->conn.load();
                    waiter->session = session;
                    waiter->conn = conn;
                    ac = std::move(waiter->ac);
                }
                if (ac)
                    ac.post(result_t());
            }
            delete entry;
        }
    }

    // Leader calls this on failure. Propagates error to all queued waiters.
    void h2_fail(exlib::string url, result_t hr)
    {
        H2PendingEntry* entry = nullptr;

        s_h2_pending_lock.lock();
        auto it = s_h2_pending.find(url);
        if (it != s_h2_pending.end()) {
            entry = it->second;
            s_h2_pending.erase(it);
        }
        s_h2_pending_lock.unlock();

        if (entry) {
            for (auto& waiter : entry->waiters) {
                AsyncHandle ac;
                {
                    std::lock_guard<exlib::spinlock> guard(waiter->lock);
                    if (waiter->cancelled || waiter->completed)
                        continue;
                    waiter->completed = true;
                    ac = std::move(waiter->ac);
                }
                if (ac)
                    ac.post(hr);
            }
            delete entry;
        }
    }

private:
    static LruCache<obj_ptr<Http2Session>> s_h2sessions;
    static std::unordered_map<exlib::string, H2PendingEntry*> s_h2_pending;
    static exlib::spinlock s_h2_pending_lock;
    static std::unordered_map<Http2Session*, int32_t> s_h2_refs;
    static exlib::spinlock s_h2_refs_lock;

    exlib::spinlock m_h2_track_lock;
    std::unordered_map<Http2Session*, obj_ptr<Http2Session>> m_h2_tracked;

public:
    exlib::string m_http_proxy;
    exlib::string m_https_proxy;
    exlib::string m_no_proxy;
};
} /* namespace fibjs */
