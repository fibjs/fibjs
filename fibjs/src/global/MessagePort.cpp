/*
 * MessagePort.cpp
 *
 *  Created on: Mar 16, 2026
 *      Author: lion
 */

#include "object.h"
#include "MessagePort.h"
#include "MessageEvent.h"
#include "MessageChannel.h"
#include "EventEmitter.h"
#include "Fiber.h"
#include "ifs/v8.h"
#include "Worker.h"

namespace fibjs {

namespace {

// The keepalive is booked by this token rather than by the port, so the token
// has to carry the port's name: process.getActiveResourcesInfo() and the
// watchdog's holder report print the holder's class name, and an object_base
// without a class of its own reports a bare "object" (which names nothing in a
// hang report).
ClassInfo& token_class_info()
{
    static ClassData cd = [] {
        ClassData data = {};
        data.name = "MessagePort";
        return data;
    }();
    static ClassInfo ci(cd);
    return ci;
}

class MessagePortKeepAliveToken : public object_base {
public:
    MessagePortKeepAliveToken(MessagePort* port)
        : m_port(port)
    {
        holder(port->holder());
        isolate_ref();
    }

    virtual ClassInfo& Classinfo()
    {
        return token_class_info();
    }

    // isolate 终止时的中断：只关闭 port（其生命周期终点即事务终点）
    virtual result_t stop()
    {
        if (m_port)
            return m_port->close();

        return result_t();
    }

    ~MessagePortKeepAliveToken()
    {
        // 幂等兜底：正常路径由 MessagePort::releaseKeepAliveRef() 释放（电平幂等，重复无害）
        isolate_unref();
    }

private:
    obj_ptr<MessagePort> m_port;
};

} // namespace

result_t MessageEvent_base::_new(exlib::string type, MessageEventInit* eventInitDict,
    obj_ptr<MessageEvent_base>& retVal, v8::Local<v8::Object> This)
{
    Isolate* isolate = Isolate::current();

    bool bubbles, cancelable, composed;
    load_event_init_flags(eventInitDict, bubbles, cancelable, composed);

    // a missing payload is undefined, an explicit null is kept as null: the
    // record reports the two differently (disengaged / engaged with no value)
    v8::Local<v8::Value> data = v8::Undefined(isolate->m_isolate);
    if (eventInitDict->data.has_value()) {
        std::optional<v8::Local<v8::Value>>& v = eventInitDict->data.value();
        data = v.has_value() ? v.value() : v8::Null(isolate->m_isolate);
    }

    obj_ptr<MessageEvent> ev = new MessageEvent(type, bubbles, cancelable, composed, data);
    ev->wrap(This);
    retVal = ev;
    return result_t();
}

result_t MessageChannel_base::_new(obj_ptr<MessageChannel_base>& retVal, v8::Local<v8::Object> This)
{
    obj_ptr<MessagePort> port1 = new MessagePort();
    obj_ptr<MessagePort> port2 = new MessagePort();

    port1->holder(Isolate::current());
    port2->holder(Isolate::current());

    port1->setPeer(port2);
    port2->setPeer(port1);

    obj_ptr<MessageChannel> mc = new MessageChannel(port1, port2);
    mc->wrap(This);
    retVal = mc;
    return result_t();
}

MessagePort::~MessagePort()
{
    std::shared_ptr<PortLink> link = m_link;
    if (link) {
        std::lock_guard<exlib::spinlock> lock(link->lock);
        detachLinkLocked(link.get());
    }
}

void MessagePort::detachLinkLocked(PortLink* link)
{
    if (!link)
        return;
    link->ports[0] = nullptr;
    link->ports[1] = nullptr;
}

void MessagePort::ref_locked()
{
    obj_base::Ref();
}

void MessagePort::Ref()
{
    std::shared_ptr<PortLink> link = m_link;
    if (link) {
        std::lock_guard<exlib::spinlock> lock(link->lock);
        obj_base::Ref();
    } else
        obj_base::Ref();
}

void MessagePort::Unref()
{
    std::shared_ptr<PortLink> link = m_link;
    if (!link) {
        object_base::Unref();
        return;
    }

    bool zero = false;
    link->lock.lock();
    if (internalUnref() == 0) {
        detachLinkLocked(link.get());
        zero = true;
    }
    link->lock.unlock();

    if (zero)
        finishRefsZero(false);
}

void MessagePort::onRefsZero(bool from_handle)
{
    std::shared_ptr<PortLink> link = m_link;
    if (!link) {
        finishRefsZero(from_handle);
        return;
    }

    bool finalize = false;
    link->lock.lock();
    if (refs() == 0) {
        detachLinkLocked(link.get());
        finalize = true;
    }
    link->lock.unlock();

    if (finalize)
        finishRefsZero(from_handle);
}

void MessagePort::Delete()
{
    std::shared_ptr<PortLink> link = m_link;
    if (link) {
        std::lock_guard<exlib::spinlock> lock(link->lock);
        detachLinkLocked(link.get());
    }

    std::list<obj_ptr<Buffer_base>> queue;
    obj_ptr<ValueHolder> pinned;
    obj_ptr<object_base> token;
    bool release_hold = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        queue.swap(m_queue);
        pinned = m_pinned_wrapper;
        m_pinned_wrapper.Release();
        token = m_keepalive_holder;
        m_keepalive_holder.Release();
        m_keepalive_refed = false;
        if (m_isolate_held) {
            m_isolate_held = false;
            release_hold = true;
        }
    }

    if (token) {
        token->isolate_unref();
        token.Release();
    }
    pinned.Release();
    if (release_hold)
        isolate_unref();
    queue.clear();
    delete this;
}

void MessagePort::setPeer(MessagePort* peer)
{
    if (m_link)
        return;

    std::shared_ptr<PortLink> link = std::make_shared<PortLink>();
    link->ports[0] = this;
    link->ports[1] = peer;
    m_link = link;
    if (peer)
        peer->m_link = link;
}

obj_ptr<MessagePort> MessagePort::peerSnapshot()
{
    std::shared_ptr<PortLink> link = m_link;
    if (!link)
        return nullptr;

    MessagePort* raw = nullptr;
    {
        std::lock_guard<exlib::spinlock> lock(link->lock);
        if (link->ports[0] == this)
            raw = link->ports[1];
        else if (link->ports[1] == this)
            raw = link->ports[0];
        if (!raw)
            return nullptr;
        raw->ref_locked();
    }

    // Upgrade the link-lock reference to obj_ptr; Ref/Unref take the link
    // lock again, so the extra reference keeps the object alive across the
    // conversion.
    obj_ptr<MessagePort> peer(raw);
    raw->Unref();
    return peer;
}

bool MessagePort::isClosed()
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    return m_closed;
}

bool MessagePort::runOnOwner(std::function<void()> fn)
{
    Isolate* isolate = get_holder();
    if (!isolate)
        return false;

    if (Isolate::safe_current() == isolate) {
        fn();
        return true;
    }

    if (!isolate->m_isolate || isolate->is_stopping() || isolate->is_terminating())
        return false;

    return isolate->sync([fn]() {
        JSFiber::EnterJsScope s;
        fn();
    });
}

result_t MessagePort::postMessage(v8::Local<v8::Value> data)
{
    return postMessage(data, v8::Local<v8::Array>());
}

result_t MessagePort::postMessage(v8::Local<v8::Value> data, v8::Local<v8::Array> transfer)
{
    if (isClosed())
        return result_t();

    obj_ptr<MessagePort> peer = peerSnapshot();
    if (!peer || peer->isClosed())
        return result_t();

    bool hasTransfer = !transfer.IsEmpty() && transfer->Length() > 0;
    bool isCrossIsolatePort = m_can_deliver_inline.load(std::memory_order_acquire);

    obj_ptr<Buffer_base> serialized;
    result_t hr = v8_base::serialize(data, serialized);
    if (hr.failed())
        return hr;

    if (hasTransfer) {
        Isolate* isolate = holder();
        v8::Local<v8::Context> ctx = isolate->context();
        for (uint32_t i = 0; i < transfer->Length(); i++) {
            v8::Local<v8::Value> item;
            if (transfer->Get(ctx, i).ToLocal(&item) && item->IsArrayBuffer())
                item.As<v8::ArrayBuffer>()->Detach();
        }
    }

    if (!isCrossIsolatePort)
        return peer->enqueueSerializedMessage(serialized);

    Isolate* peerIsolate = peer->get_holder();
    if (!peerIsolate)
        return result_t();
    if (!peerIsolate->m_isolate || peerIsolate->is_stopping() || peerIsolate->is_terminating())
        return result_t();

    peerIsolate->sync([peer, serialized]() {
        JSFiber::EnterJsScope s;
        peer->enqueueSerializedMessage(serialized);
    });

    return result_t();
}

bool MessagePort::canDeliverMessages()
{
    if (!m_raw_message_mode.load(std::memory_order_acquire)
        || !m_has_message_target.load(std::memory_order_acquire))
        return true;

    Isolate* isolate = get_holder();
    if (!isolate || !isolate->m_isolate || Isolate::safe_current() != isolate)
        return false;

    int32_t listenerCount = 0;
    m_message_target->listenerCount(isolate->NewString("message"), listenerCount);
    return listenerCount > 0;
}

bool MessagePort::contributesKeepAlive()
{
    if (!m_raw_message_mode.load(std::memory_order_acquire)
        || !m_has_message_target.load(std::memory_order_acquire))
        return true;

    return false;
}

void MessagePort::syncKeepAliveOwner()
{
    bool contributes = contributesKeepAlive();
    bool need_create = false;
    bool need_release = false;
    obj_ptr<object_base> old;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        bool want = m_keepalive_refed && !m_closed && contributes;
        if (want && !m_keepalive_holder)
            need_create = true;
        else if (!want && m_keepalive_holder) {
            old = m_keepalive_holder;
            m_keepalive_holder.Release();
            need_release = true;
        }
    }

    if (need_release && old) {
        old->isolate_unref();
        old.Release();
    }

    if (need_create) {
        obj_ptr<object_base> token = new MessagePortKeepAliveToken(this);
        bool stored = false;
        {
            std::lock_guard<exlib::spinlock> lock(m_lock);
            if (m_keepalive_refed && !m_closed && contributes && !m_keepalive_holder) {
                m_keepalive_holder = token;
                stored = true;
            }
        }
        if (!stored) {
            token->isolate_unref();
            token.Release();
        }
    }
}

void MessagePort::ensureMessageHold()
{
    bool acquired = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (!m_isolate_held) {
            m_isolate_held = true;
            acquired = true;
        }
    }
    if (acquired)
        isolate_ref();
}

result_t MessagePort::enqueueSerializedMessage(Buffer_base* data)
{
    bool started = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        started = m_started;
    }

    // postMessage() has already checked both endpoints before dispatching
    // here.  For a cross-isolate port, close() sets m_closed on its owning
    // thread before this task runs on the peer isolate, so an accepted message
    // posted before the close must still enter the queue (D2: close flushes
    // what was accepted earlier instead of dropping it).
    if (started && canDeliverMessages())
        ensureMessageHold();

    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        m_queue.emplace_back(data);
    }

    if (started)
        flush();

    return result_t();
}

result_t MessagePort::emitSerializedMessage(Buffer_base* data)
{
    v8::Local<v8::Value> value;
    result_t hr = v8_base::deserialize(data, value);
    if (hr.ok()) {
        if (m_raw_message_mode.load(std::memory_order_acquire)) {
            if (m_message_target)
                return m_message_target->emitMessage(value);

            v8::Local<v8::Value> args[] = { value };
            bool retVal;
            return emit("message", args, 1, retVal);
        }

        obj_ptr<MessageEvent> ev = new MessageEvent("message", false, false, false, value);
        ev->set_target(this);
        ev->holder(holder());
        return post("message", Variant(ev));
    }

    return hr;
}

void MessagePort::flush()
{
    Isolate* isolate = get_holder();
    if (!isolate)
        return;

    if (Isolate::safe_current() != isolate) {
        if (!isolate->m_isolate || isolate->is_stopping() || isolate->is_terminating())
            return;
        obj_ptr<MessagePort> self = this;
        isolate->sync([self]() {
            JSFiber::EnterJsScope s;
            self->flush();
        });
        return;
    }

    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (!m_started || m_flush_pending || m_queue.empty())
            return;
    }

    if (!canDeliverMessages())
        return;

    // The delivery is a task queued behind the current JS turn, and close()
    // severs the two ports from each other. Neither endpoint then keeps this
    // port reachable, but the task still has to run: a full GC in between
    // collected the wrapper (taking its `message` listeners with it, so the
    // queue drained into nothing) and could free the port that the task only
    // names by raw pointer. Hold both until the task has drained the queue;
    // Node keeps an active port alive the same way.
    struct FlushKeepAlive {
        obj_ptr<MessagePort> port;
        v8::Global<v8::Object> wrapper;
    };

    std::shared_ptr<FlushKeepAlive> keep = std::make_shared<FlushKeepAlive>();
    keep->port = this;
    if (hasJSHandle()) {
        v8::Local<v8::Object> o = wrap(isolate);
        if (!o.IsEmpty())
            keep->wrapper.Reset(isolate->m_isolate, o);
    }

    bool scheduled = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (m_started && !m_flush_pending && !m_queue.empty()) {
            m_flush_pending = true;
            scheduled = true;
        }
    }
    if (!scheduled)
        return;

    if (!isolate->m_isolate || isolate->is_stopping() || isolate->is_terminating()) {
        std::list<obj_ptr<Buffer_base>> dropped;
        bool release_hold = false;
        {
            std::lock_guard<exlib::spinlock> lock(m_lock);
            m_flush_pending = false;
            dropped.swap(m_queue);
            if (m_isolate_held) {
                m_isolate_held = false;
                release_hold = true;
            }
        }
        if (release_hold)
            isolate_unref();
        return;
    }

    isolate->sync([keep]() {
        JSFiber::EnterJsScope s;
        keep->port->flushDeliver();
    });
}

void MessagePort::flushDeliver()
{
    while (true) {
        obj_ptr<Buffer_base> data;
        {
            std::lock_guard<exlib::spinlock> lock(m_lock);
            if (m_queue.empty())
                break;
            data = m_queue.front();
            m_queue.pop_front();
        }
        emitSerializedMessage(data.get());
    }

    bool release_hold = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        m_flush_pending = false;
        if (m_queue.empty() && m_isolate_held) {
            m_isolate_held = false;
            release_hold = true;
        }
    }
    if (release_hold)
        isolate_unref();
}

bool MessagePort::receiveMessage(v8::Local<v8::Value>& retVal)
{
    obj_ptr<Buffer_base> data;
    bool release_hold = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (m_queue.empty())
            return false;
        data = m_queue.front();
        m_queue.pop_front();
        if (m_queue.empty() && m_isolate_held) {
            m_isolate_held = false;
            release_hold = true;
        }
    }

    if (release_hold)
        isolate_unref();

    return v8_base::deserialize(data.get(), retVal).ok();
}

bool MessagePort::hasMessageListeners()
{
    int32_t listenerCount = 0;
    JSTrigger(this).listenerCount("message", listenerCount);
    return listenerCount > 0;
}

bool MessagePort::hasPendingMessages()
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    return !m_queue.empty();
}

result_t MessagePort::start()
{
    Isolate* isolate = get_holder();
    if (!isolate)
        return result_t();

    if (Isolate::safe_current() != isolate) {
        if (!isolate->m_isolate || isolate->is_stopping() || isolate->is_terminating())
            return result_t();
        obj_ptr<MessagePort> self = this;
        isolate->sync([self]() {
            JSFiber::EnterJsScope s;
            self->startOnOwner();
        });
        return result_t();
    }

    startOnOwner();
    return result_t();
}

void MessagePort::startOnOwner()
{
    bool contributes = contributesKeepAlive();
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (m_closed || m_started)
            return;
        m_started = true;
        if (contributes)
            m_keepalive_refed = true;
    }

    if (contributes) {
        pinWrapper();
        syncKeepAliveOwner();
    }
    flush();
}

void MessagePort::pinWrapper()
{
    // Message listeners live on the JS wrapper's private event table, while
    // the native port can be kept alive by the isolate or the peer port.  A
    // started port is expected to keep receiving messages even if user code
    // dropped its last reference (for example `parentPort.on('message', ...)`
    // inside a worker), so root the wrapper until the port is closed; without
    // this a V8 GC task collected the wrapper and silently lost its listeners.
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (m_pinned_wrapper)
            return;
    }

    obj_ptr<ValueHolder> holder = create_wrapper_holder(this);
    if (!holder)
        return;

    std::lock_guard<exlib::spinlock> lock(m_lock);
    if (!m_pinned_wrapper)
        m_pinned_wrapper = holder;
}

void MessagePort::unpinWrapper()
{
    // Only the owning JS thread may release the wrapper's V8 handle.
    Isolate* isolate = get_holder();
    if (!isolate || !isolate->m_isolate || Isolate::safe_current() != isolate)
        return;

    obj_ptr<ValueHolder> holder;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (!m_pinned_wrapper)
            return;
        holder = m_pinned_wrapper;
        m_pinned_wrapper.Release();
    }
}

result_t MessagePort::close()
{
    bool first = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (!m_closed) {
            m_closed = true;
            first = true;
        }
    }
    if (!first)
        return result_t();

    std::shared_ptr<PortLink> link = m_link;
    if (link) {
        std::lock_guard<exlib::spinlock> lock(link->lock);
        detachLinkLocked(link.get());
    }

    obj_ptr<MessagePort> self = this;
    if (!runOnOwner([self]() { self->finishCloseOwner(); }))
        finishCloseFallback();
    return result_t();
}

void MessagePort::finishCloseOwner()
{
    bool contributes = contributesKeepAlive();
    if (contributes)
        unpinWrapper();

    obj_ptr<object_base> token;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        m_keepalive_refed = false;
        if (m_keepalive_holder) {
            token = m_keepalive_holder;
            m_keepalive_holder.Release();
        }
    }
    if (token) {
        token->isolate_unref();
        token.Release();
    }

    // D2：关闭不丢已入队消息，同时保留「立即进入 closed 状态 + 立即发 close 事件」的既有语义，
    // 因此允许 close 之后继续把 close 前已入队的消息投递完。
    //   1) 仍有投递路径（已 start 且有监听路径）：排程一次 flush，
    //      hold 由 flush 末尾的 isolate_unref() 自主回收；
    //   2) 完全没有投递路径：丢弃残留队列并立即回收，否则会形成永久 pin。
    bool can_deliver = canDeliverMessages();
    bool need_flush = false;
    bool release_hold = false;
    std::list<obj_ptr<Buffer_base>> dropped;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (!m_queue.empty() && !m_flush_pending) {
            if (m_started && can_deliver)
                need_flush = true;
            else {
                dropped.swap(m_queue);
                if (m_isolate_held) {
                    m_isolate_held = false;
                    release_hold = true;
                }
            }
        }
    }
    if (release_hold)
        isolate_unref();
    dropped.clear();
    if (need_flush)
        flush();
    post("close");
}

void MessagePort::finishCloseFallback()
{
    obj_ptr<object_base> token;
    std::list<obj_ptr<Buffer_base>> dropped;
    bool release_hold = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        m_keepalive_refed = false;
        token = m_keepalive_holder;
        m_keepalive_holder.Release();
        dropped.swap(m_queue);
        if (m_isolate_held) {
            m_isolate_held = false;
            release_hold = true;
        }
    }
    if (token) {
        token->isolate_unref();
        token.Release();
    }
    if (release_hold)
        isolate_unref();
    dropped.clear();
}

result_t MessagePort::ref()
{
    bool changed = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (!m_closed && contributesKeepAlive() && !m_keepalive_refed) {
            m_keepalive_refed = true;
            changed = true;
        }
    }
    if (changed) {
        obj_ptr<MessagePort> self = this;
        runOnOwner([self]() { self->syncKeepAliveOwner(); });
    }
    return result_t();
}

result_t MessagePort::unref()
{
    bool changed = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (m_keepalive_refed) {
            m_keepalive_refed = false;
            changed = true;
        }
    }
    if (changed) {
        obj_ptr<MessagePort> self = this;
        runOnOwner([self]() { self->syncKeepAliveOwner(); });
    }
    return result_t();
}

result_t MessagePort::onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func)
{
    if (type == "newListener" && ev == "message") {
        start();
    }

    return result_t();
}

} /* namespace fibjs */
