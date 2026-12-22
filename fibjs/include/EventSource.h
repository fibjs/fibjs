/*
 * EventSource.h
 *
 *  Created on: Dec 31, 2024
 *      Author: lion
 */

#pragma once

#include "ifs/EventSource.h"
#include "ifs/sse.h"
#include "EventScope.h"
#include "Buffer.h"
#include <atomic>
#include <deque>

namespace fibjs {

class EventSource : public EventSource_base {
public:
    using SendOptions = Options_EventSource_send_options;

    // 一次性票据：把 sse.upgrade 交出的「票」（AsyncState 的 continuation）包一层，
    // 保证**回投有且只有一次**（对齐 WebSocket::m_closeState 的仲裁语义）。
    // 票指向的机器是自删除对象（AsyncState::post_ 结尾 delete this），所以裸指针的
    // 第二次回投就是对已释放对象的虚调用 —— Windows worker 套件 core dump 的成因。
    class Ticket;

    // sender 的串行写队列条目（server-side）。
    struct SenderOp {
        bool isClose = false;
        obj_ptr<Buffer> buf;
        AsyncHandle ac;
        AsyncHandle ticket;
    };

public:
    EventSource() = default;
    ~EventSource();

    // EventSource_base
    virtual result_t close(AsyncHandle ac);
    virtual result_t send(exlib::string data, SendOptions* options, int32_t& retVal, AsyncHandle ac);
    virtual result_t get_readyState(int32_t& retVal);
    virtual result_t get_url(exlib::string& retVal);
    virtual result_t get_withCredentials(bool& retVal);
    virtual result_t get_response(obj_ptr<HttpResponse_base>& retVal);

public:
    // sse.upgrade 的 accept 状态调用：接管票据（唯一入口，保证票只有一张）
    void setTicket(AsyncHandle target);

    // client 事件派发 scope：close() 用它取消已入队事件
    void setScope(EventScope* scope)
    {
        m_scope = scope;
    }

    // server-side sender 串行写队列
    void enqueueSend(obj_ptr<Buffer> buf, AsyncHandle ac);

private:
    void scheduleWriter();
    void runWriter();

public:
    exlib::string m_url;
    std::atomic<int32_t> m_readyState { sse_base::C_CONNECTING };
    shared_ptr<HttpResponse_base> m_response;
    obj_ptr<Stream_base> m_stream;
    obj_ptr<EventScope> m_scope;
    AsyncHandle m_ac; // owned: 本对象持有 Ticket；被 close() 消费或投递后由 handle 释放

private:
    std::deque<SenderOp> m_sendQueue;
    exlib::spinlock m_sendLock;
    bool m_writerRunning = false;
};

}
