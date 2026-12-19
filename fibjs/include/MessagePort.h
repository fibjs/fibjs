/*
 * MessagePort.h
 *
 *  Created on: Mar 16, 2026
 *      Author: lion
 */

#pragma once

#include "ifs/MessagePort.h"
#include "MessageEvent.h"
#include "EventEmitter.h"
#include <list>
#include <memory>
#include <atomic>
#include <functional>

namespace fibjs {

class Buffer_base;
class Worker;
class MessagePort;

// Shared peer link between two MessagePorts. The link has no strong references
// to either endpoint; it only stores raw endpoints under its own leaf lock.
// Endpoint strong snapshots are acquired with MessagePort::Ref()/Unref()
// coordinated under this lock so that detach and last-release cannot race.
struct PortLink {
    exlib::spinlock lock;
    MessagePort* ports[2] = { nullptr, nullptr };
};

class MessagePort : public MessagePort_base {
public:
    MessagePort()
    {
    }

    ~MessagePort() override;

public:
    // Coordinate peer snapshots/detach with the object reference count. Normal
    // obj_ptr references also take the link lock so a temporary peer snapshot
    // can never resurrect a port whose last reference is being finalized.
    virtual void Ref() override;
    virtual void Unref() override;
    virtual void Delete() override;

public:
    void setPeer(MessagePort* peer);

    void setRawMessageMode(bool rawMessageMode)
    {
        m_raw_message_mode.store(rawMessageMode, std::memory_order_release);
    }

    void setCanDeliverInline(bool canDeliverInline)
    {
        m_can_deliver_inline.store(canDeliverInline, std::memory_order_release);
    }

    void setMessageTarget(Worker* messageTarget)
    {
        m_message_target = messageTarget;
        m_has_message_target.store(messageTarget != nullptr, std::memory_order_release);
    }

public:
    virtual result_t stop()
    {
        return close();
    }

    // MessagePort_base
    virtual result_t postMessage(v8::Local<v8::Value> data);
    virtual result_t postMessage(v8::Local<v8::Value> data, v8::Local<v8::Array> transfer);
    virtual result_t start();
    virtual result_t close();
    virtual result_t ref();
    virtual result_t unref();
    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func);

public:
    bool receiveMessage(v8::Local<v8::Value>& retVal);
    bool hasMessageListeners();
    bool hasPendingMessages();
    void flush();

private:
    friend struct PortLink;

    virtual void onRefsZero(bool from_handle) override;
    void ref_locked();
    void detachLinkLocked(PortLink* link);
    obj_ptr<MessagePort> peerSnapshot();

    bool isClosed();
    bool canDeliverMessages();
    bool contributesKeepAlive();
    bool runOnOwner(std::function<void()> fn);

    void startOnOwner();
    void syncKeepAliveOwner();
    void finishCloseOwner();
    void finishCloseFallback();
    void flushDeliver();

    void ensureMessageHold();
    void pinWrapper();
    void unpinWrapper();
    result_t enqueueSerializedMessage(Buffer_base* data);
    result_t emitSerializedMessage(Buffer_base* data);

private:
    std::shared_ptr<PortLink> m_link;

    // Leaf lock protecting pure memory state and the buffer queue. No V8,
    // event emission, isolate dispatch, listener queries or last-reference
    // release may happen while it is held.
    exlib::spinlock m_lock;
    bool m_closed = false;
    bool m_started = false;
    bool m_keepalive_refed = false;
    bool m_isolate_held = false;
    bool m_flush_pending = false;
    std::atomic<bool> m_can_deliver_inline { false };
    std::atomic<bool> m_raw_message_mode { false };
    std::atomic<bool> m_has_message_target { false };
    std::list<obj_ptr<Buffer_base>> m_queue;

    // Owner JS thread only (or fetched under m_lock as snapshots on close).
    obj_ptr<object_base> m_keepalive_holder;
    obj_ptr<Worker> m_message_target;
    obj_ptr<ValueHolder> m_pinned_wrapper;
};

} /* namespace fibjs */
