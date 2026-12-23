/*
 * WebSocket.h
 *
 *  Created on: Feb 16, 2016
 *      Author: lion
 */

#pragma once

#include "ifs/WebSocket.h"
#include "ifs/Stream.h"
#include "ZlibStream.h"
#include "EventScope.h"
#include <atomic>
#include <memory>
#include <vector>

namespace fibjs {

#define WS_DEF_SIZE 67108864

struct WsBackpressureWake {
    exlib::Semaphore sem;
    std::atomic<bool> armed { false };
};

class WebSocket : public WebSocket_base {
public:
    WebSocket(exlib::string url, exlib::string protocols, exlib::string origin, bool enableCompress, int32_t maxSize)
        : m_ac(NULL)
        , m_url(url)
        , m_protocols(protocols)
        , m_origin(origin)
        , m_masked(true)
        , m_compress(false)
        , m_enableCompress(enableCompress)
        , m_maxSize(maxSize)
        , m_readyState(WebSocket_base::C_CONNECTING)
        , m_closeState(WebSocket_base::C_OPEN)
        , m_ioState(1)
        , m_ioReleased(false)
    {
    }

    WebSocket(Stream_base* stream, exlib::string protocol, AsyncEvent* ac, bool enableCompress, int32_t maxSize)
        : m_stream(stream)
        , m_ac(ac)
        , m_protocol(protocol)
        , m_masked(false)
        , m_compress(false)
        , m_enableCompress(enableCompress)
        , m_maxSize(maxSize)
        , m_readyState(WebSocket_base::C_OPEN)
        , m_closeState(WebSocket_base::C_OPEN)
        , m_ioState(1)
        , m_ioReleased(false)
    {
    }

    ~WebSocket();

public:
    virtual result_t stop();

    // object_base
    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func)
    {
        startRecv(holder());
        return result_t();
    }

    virtual result_t onEventEmit(exlib::string ev)
    {
        if (ev == "close" && m_closeState == WebSocket_base::C_CLOSED)
            m_readyState.xchg(WebSocket_base::C_CLOSED);
        return result_t();
    }

public:
    // WebSocket_base
    virtual result_t get_url(exlib::string& retVal);
    virtual result_t get_protocol(exlib::string& retVal);
    virtual result_t get_origin(exlib::string& retVal);
    virtual result_t get_readyState(int32_t& retVal);
    virtual result_t close(int32_t code, exlib::string reason);
    virtual result_t send(v8::Local<v8::Value> data);
    virtual result_t ref(obj_ptr<WebSocket_base>& retVal);
    virtual result_t unref(obj_ptr<WebSocket_base>& retVal);

public:
    // the two transports of send: a text frame and a binary frame
    result_t send_text(exlib::string data);
    result_t send_binary(Buffer_base* data);

public:
    void startRecv(Isolate* isolate);
    void endConnect(int32_t code, exlib::string reason);
    void endConnect(SeekableStream_base* body);
    void endClose(int32_t code, exlib::string reason);
    void finishClose(int32_t code, exlib::string reason, bool clean);
    void enableCompress();

    // Lifecycle token protocol for m_ioState/m_scope/free_mem. acquire_io()
    // must succeed before an asyncSend is constructed; free_mem() returns a
    // token and performs the idempotent final release when the count hits zero.
    bool acquire_io();
    bool ensureScope();
    void finishEventScope();
    void cancelEventScope();
    void postEvent(exlib::string ev, Variant* args = nullptr, int32_t argCount = 0);
    void free_mem();
    void waitScopeCapacity(int64_t bytes);
    void replyPing(Buffer_base* body);
    bool reserveSend(int64_t bytes);
    void releaseSend(int64_t bytes);

public:
    // Written when the HTTP upgrade completes / constructed with a stream;
    // async send/read/close paths snapshot it with load().
    shared_ptr<Stream_base> m_stream;
    AsyncHandle m_ac;

    shared_ptr<ZlibStream> m_deflate;
    shared_ptr<ZlibStream> m_inflate;
    shared_ptr<Buffer_base> m_flushTail;

    shared_ptr<SeekableStream_base> m_buffer;
    exlib::Locker m_lockEncode;
    exlib::Locker m_lockBuffer;
    exlib::Locker m_lockSend;

    exlib::string m_url;
    exlib::string m_protocols;
    exlib::string m_protocol;
    exlib::string m_origin;

    bool m_masked;
    bool m_compress;
    bool m_enableCompress;
    int32_t m_maxSize;

    exlib::atomic m_readyState;
    exlib::atomic m_readState;
    exlib::atomic m_closeState;
    int32_t m_ioState;
    bool m_ioReleased;
    exlib::spinlock m_stateLock;
    exlib::atomic m_pendingSendBytes;

    int32_t m_code;
    exlib::string m_reason;

    shared_ptr<EventScope> m_scope;
    std::shared_ptr<WsBackpressureWake> m_scopeWake;
};

} /* namespace fibjs */
