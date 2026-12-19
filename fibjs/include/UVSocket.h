/*
 * UVSocket.h
 *
 *  Created on: Mar 29, 2021
 *      Author: lion
 */

#pragma once

#include "ifs/Socket.h"
#include "inetAddr.h"
#include "AsyncUV.h"
#include "UVStream.h"

namespace fibjs {

class UVSocket : public UVStream_tmpl<Socket_base> {
    FIBER_FREE();

public:
    UVSocket(int32_t family, bool connected = false)
        : m_family(family)
    {
        if (connected)
            m_connected = 1;
        else
            m_needsConnect = true;
    }

public:
    // Stream_base
    virtual result_t close(AsyncHandle ac);
    virtual result_t shutdownWrite(AsyncHandle ac);

public:
    virtual result_t stop()
    {
        return abort();
    }

public:
    // Socket_base
    virtual result_t get_family(int32_t& retVal);
    virtual result_t get_remoteAddress(exlib::string& retVal);
    virtual result_t get_remotePort(int32_t& retVal);
    virtual result_t get_localAddress(exlib::string& retVal);
    virtual result_t get_localPort(int32_t& retVal);
    virtual result_t connect(int32_t port, exlib::string host, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(exlib::string path, int32_t timeout, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(ConnectOptions* options, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(int32_t port, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(int32_t port, exlib::string host, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(int32_t port, exlib::string host, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(exlib::string path, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(exlib::string path, int32_t timeout, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t connect(ConnectOptions* options, v8::Local<v8::Function> connectListener, obj_ptr<Stream_base>& retVal, AsyncHandle ac);
    virtual result_t bind(exlib::string addr, int32_t port, bool allowIPv4);
    virtual result_t bind(int32_t port, bool allowIPv4);
    virtual result_t listen(int32_t backlog);
    virtual result_t accept(obj_ptr<Socket_base>& retVal, AsyncHandle ac);
    virtual result_t setKeepAlive(bool enable, int32_t initialDelay, obj_ptr<Socket_base>& retVal);
    virtual result_t setNoDelay(bool noDelay, obj_ptr<Socket_base>& retVal);
    virtual result_t isAlive(bool& retVal);
    virtual result_t recv(int32_t bytes, obj_ptr<Buffer_base>& retVal, AsyncHandle ac);
    virtual result_t send(Union_send_data data, int32_t& retVal, AsyncHandle ac);
    result_t send(Buffer_base* data, int32_t& retVal, AsyncHandle ac);
    result_t send(exlib::string data, int32_t& retVal, AsyncHandle ac);
    virtual result_t abort();
    virtual result_t setTimeout(int32_t timeout, obj_ptr<Socket_base>& retVal);
    virtual result_t setTimeout(int32_t timeout, v8::Local<v8::Function> callback, obj_ptr<Socket_base>& retVal);

public:
    static result_t create(int32_t family, obj_ptr<Socket_base>& retVal);

private:
    void report_connect_error(result_t err, Isolate* isolate);
    result_t connect_uv(int32_t port, exlib::string host, int32_t timeout,
        obj_ptr<Stream_base>& retVal, AsyncHandle ac);

private:
    static void on_listen(uv_stream_t* server, int status);
    void on_listen(int status);

private:
    int32_t m_family;
    exlib::spinlock m_lock;
    // Set under m_lock before the pending accept list is drained. uv_close()
    // is posted to the uv loop thread, so uv_is_closing() alone still lets an
    // accept() racing close() enqueue itself after the drain and hang forever.
    bool m_closing = false;
    std::list<obj_ptr<UVSocket>> m_socks;
    std::list<std::pair<obj_ptr<Socket_base>&, AsyncHandle>> m_accepts;
};
}
