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

result_t MessagePort::postMessage(v8::Local<v8::Value> data)
{
    return postMessage(data, v8::Local<v8::Array>());
}

result_t MessagePort::postMessage(v8::Local<v8::Value> data, v8::Local<v8::Array> transfer)
{
    if (m_closed || !m_peer || m_peer->m_closed)
        return result_t();

    obj_ptr<MessagePort> peer = m_peer;
    bool hasTransfer = !transfer.IsEmpty() && transfer->Length() > 0;
    bool isCrossIsolatePort = m_can_deliver_inline;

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

    peer->get_holder()->sync([peer, serialized]() {
        JSFiber::EnterJsScope s;
        peer->enqueueSerializedMessage(serialized);
    });

    return result_t();
}

bool MessagePort::canDeliverMessages()
{
    if (!m_raw_message_mode || !m_message_target)
        return true;

    // The listener count lives in the target's JS wrapper, so it can only be
    // read on a JS thread. close() may run on a pool thread (a worker
    // terminate's async phase closes the parent-side port there); reporting
    // "cannot deliver" makes it drop the queue instead of touching V8 from a
    // thread that has no isolate - JSTrigger's wrap() would build a handle from
    // a null Isolate::current().
    if (!Isolate::current())
        return false;

    Isolate* isolate = holder();
    int32_t listenerCount = 0;
    m_message_target->listenerCount(isolate->NewString("message"), listenerCount);
    return listenerCount > 0;
}

bool MessagePort::contributesKeepAlive()
{
    if (!m_raw_message_mode || !m_message_target)
        return true;

    return false;
}

void MessagePort::ensureKeepAliveRef()
{
    if (!contributesKeepAlive() || m_keepalive_refed)
        return;

    m_keepalive_holder = new MessagePortKeepAliveToken(this);
    m_keepalive_refed = true;
}

void MessagePort::releaseKeepAliveRef()
{
    if (!m_keepalive_refed)
        return;

    if (m_keepalive_holder) {
        m_keepalive_holder->isolate_unref();
        m_keepalive_holder.Release();
    }
    m_keepalive_refed = false;
}

void MessagePort::ensureMessageHold()
{
    if (!m_isolate_held) {
        m_isolate_held = true;
        isolate_ref();
    }
}

void MessagePort::releaseMessageHold()
{
    if (m_isolate_held) {
        m_isolate_held = false;
        isolate_unref();
    }
}

result_t MessagePort::enqueueSerializedMessage(Buffer_base* data)
{
    // 只有「投递已排程」才持有 isolate：未 start 的 port 不 pin isolate
    //（对齐 Node：未启动的端口不维持事件循环）。
    // 消息仍留在队列里，后续 start() 会走 flush() 正常投递，不丢消息。
    // Activity is counted now: hold once per queue/flush batch, not once per
    // message (flush() releases it once when the queue is drained).
    if (m_started && canDeliverMessages())
        ensureMessageHold();

    m_queue.emplace_back(data);
    if (m_started)
        flush();

    return result_t();
}

result_t MessagePort::emitSerializedMessage(Buffer_base* data)
{
    v8::Local<v8::Value> value;
    result_t hr = v8_base::deserialize(data, value);
    if (hr.ok()) {
        if (m_raw_message_mode) {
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
    if (!m_started || m_flush_pending || m_queue.empty())
        return;

    if (!canDeliverMessages()) {
        return;
    }

    m_flush_pending = true;
    Isolate* isolate = holder();

    // The delivery is a task queued behind the current JS turn, and close()
    // severs the two ports from each other. Neither endpoint then keeps this
    // port reachable, but the task still has to run: a full GC in between
    // collected the wrapper (taking its `message` listeners with it, so the
    // queue drained into nothing) and could free the port that the task only
    // names by raw pointer. Hold both until the task has drained the queue;
    // Node keeps an active port alive the same way.
    //
    // A holder is used because a v8::Global is move-only while the task's
    // std::function has to stay copyable.
    struct FlushKeepAlive {
        obj_ptr<MessagePort> port;
        v8::Global<v8::Object> wrapper;
    };

    std::shared_ptr<FlushKeepAlive> keep = std::make_shared<FlushKeepAlive>();
    keep->port = this;
    // A port without a JS wrapper has no listeners, so there is nothing to
    // keep alive for the delivery; only take the strong handle when one exists
    // (taking it must not create a wrapper during isolate termination).
    if (hasJSHandle()) {
        v8::Local<v8::Object> o = wrap(isolate);
        if (!o.IsEmpty())
            keep->wrapper.Reset(isolate->m_isolate, o);
    }

    isolate->sync([keep]() {
        JSFiber::EnterJsScope s;

        // `keep->port` keeps the port alive; `keep->wrapper` the listeners.
        MessagePort* port = keep->port;

        while (!port->m_queue.empty()) {
            obj_ptr<Buffer_base> data = port->m_queue.front();
            port->m_queue.pop_front();

            port->emitSerializedMessage(data);
        }

        port->releaseMessageHold();
        port->m_flush_pending = false;

    });
}

bool MessagePort::receiveMessage(v8::Local<v8::Value>& retVal)
{
    if (m_queue.empty())
        return false;

    obj_ptr<Buffer_base> data = m_queue.front();
    m_queue.pop_front();

    if (m_queue.empty())
        releaseMessageHold();

    return v8_base::deserialize(data, retVal).ok();
}

bool MessagePort::hasMessageListeners()
{
    int32_t listenerCount = 0;
    JSTrigger(this).listenerCount("message", listenerCount);
    return listenerCount > 0;
}

bool MessagePort::hasPendingMessages()
{
    return !m_queue.empty();
}

result_t MessagePort::start()
{
    if (m_closed)
        return result_t();

    if (!m_started) {
        m_started = true;
        if (contributesKeepAlive())
            pinWrapper();
        ensureKeepAliveRef();
        flush();
    }
    return result_t();
}

void MessagePort::pinWrapper()
{
    // Message listeners live on the JS wrapper's private event table, while
    // the native port can be kept alive by the isolate or the peer port.  A
    // started port is expected to keep receiving messages even if user code
    // dropped its last reference (for example `parentPort.on('message', ...)`
    // inside a worker), so root the wrapper until the port is closed; without
    // this a V8 GC task collected the wrapper and silently lost its listeners.
    if (!m_pinned_wrapper)
        m_pinned_wrapper = create_wrapper_holder(this);
}

void MessagePort::unpinWrapper()
{
    // close() can run on a pool thread; only the owning JS thread may release
    // the wrapper's V8 handle.  When skipped here, the holder is released when
    // the port is destroyed.
    if (!m_pinned_wrapper)
        return;

    Isolate* isolate = get_holder();
    if (!isolate || !isolate->m_isolate)
        return;

    if (Isolate::safe_current() == isolate)
        m_pinned_wrapper = nullptr;
}

result_t MessagePort::close()
{
    if (!m_closed) {
        m_closed = true;
        unpinWrapper();
        releaseKeepAliveRef();

        // D2：关闭不丢已入队消息，同时保留「立即进入 closed 状态 + 立即发 close 事件」的既有语义，
        // 因此允许 close 之后继续把 close 前已入队的消息投递完。
        //   1) 仍有投递路径（已 start 且有监听路径）：排程一次 flush，
        //      hold 由 flush 末尾的 isolate_unref() 自主回收；
        //   2) 完全没有投递路径：丢弃残留队列并立即回收，否则会形成永久 pin。
        if (!m_queue.empty() && !m_flush_pending) {
            if (m_started && canDeliverMessages())
                flush();
            else {
                m_queue.clear();
                releaseMessageHold();
            }
        }

        if (m_peer) {
            m_peer->m_peer = nullptr;
            m_peer = nullptr;
        }
        post("close");
    }
    return result_t();
}

result_t MessagePort::ref()
{
    ensureKeepAliveRef();
    return result_t();
}

result_t MessagePort::unref()
{
    releaseKeepAliveRef();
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
