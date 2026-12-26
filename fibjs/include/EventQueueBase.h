/*
 * EventQueueBase.h
 *
 * Shared FIFO event-queue core for EventScope and Http2EventQueue.
 *
 * The base owns the queue, pending/pump state, IsolateEventSink registration
 * and wrapper-root registry. Concrete adapters keep their own delivery policy
 * (Post vs Emit, multi-target, on_done/JS error payloads) and lifecycle API.
 *
 * Threading contract:
 * - Queue/root normal operations run on the owning isolate's JS thread where
 *   V8 is touched.
 * - Isolate teardown may run on an ancestor/teardown JS thread while the
 *   target isolate's V8 is still alive. Teardown resets V8 handles/roots
 *   whenever the target V8 is alive, regardless of Isolate::safe_current().
 * - V8 handles are never touched from non-JS threads.
 */

#pragma once

#include "object.h"
#include "IsolateEventSink.h"
#include <deque>
#include <functional>
#include <map>
#include <memory>
#include <mutex>
#include <vector>

namespace fibjs {

class Isolate;

class EventQueueBase : public obj_base, public IsolateEventSink {
public:
    struct Item {
        obj_ptr<object_base> target;
        exlib::string ev;
        std::vector<Variant> args;
        result_t error;
        std::function<void(object_base*)> before;
        std::unique_ptr<v8::Global<v8::Value>> js_error;
        bool is_error = false;
        bool only_if_listened = false;
        std::function<void()> on_done;

        Item() = default;
        Item(Item&&) = default;
        Item& operator=(Item&&) = default;
        Item(const Item&) = delete;
        Item& operator=(const Item&) = delete;
    };

    EventQueueBase(Isolate* isolate, bool drop_on_schedule_failure,
        bool require_owning_for_pending_items = false);
    EventQueueBase(const EventQueueBase&) = delete;
    EventQueueBase& operator=(const EventQueueBase&) = delete;
    virtual ~EventQueueBase() override;

public:
    // IsolateEventSink: release all queued items and wrapper roots during
    // isolate teardown while the target V8 is still alive.
    virtual void cancel_on_isolate_stop() override;

protected:
    friend class Isolate;
    class PumpTask;
    class ReleaseTask;
    friend class PumpTask;
    friend class ReleaseTask;

    struct Root {
        // Keeps the native target alive while its wrapper root is pinned.
        obj_ptr<object_base> target;
        v8::Global<v8::Object> wrapper;
    };

    bool is_owning_js_thread() const;
    bool v8_alive() const;

    // Queue core. The adapter must call complete_item() exactly once per
    // queued item (synchronously from dispatch_item or asynchronously for
    // Post-style delivery).
    result_t enqueue_item(Item&& item);
    void complete_item();
    bool set_finished();
    void discard_queued_locked(std::deque<Item>& dropped);
    void cancel_and_take(std::deque<Item>& dropped);
    result_t schedule_pump();
    void drain_on_js();
    bool register_sink();

    // Root registry primitives. Normal add/release calls require the owning
    // JS thread and a live target V8 isolate.
    bool ensure_root_impl(object_base* target, bool require_wrapper);
    bool release_root_impl(object_base* target);
    void maybe_release_all_roots(bool allow_cancelled);
    void release_roots_on_js();

protected:
    // Adapter hooks.
    virtual result_t dispatch_item(Item& item) = 0;
    virtual void on_pump_finished()
    {
    }
    virtual void on_schedule_pump_failed(bool dropped)
    {
        (void)dropped;
    }
    virtual void on_roots_released()
    {
    }
    virtual void on_isolate_stop_cleanup()
    {
    }

protected:
    Isolate* m_isolate;
    mutable exlib::spinlock m_lock;
    std::deque<Item> m_queue;
    int32_t m_pending = 0;
    bool m_finished = false;
    bool m_cancelled = false;
    bool m_paused = false;
    bool m_pump_scheduled = false;
    bool m_pumping = false;
    bool m_release_scheduled = false;
    bool m_released = false;
    bool m_registered = false;

    exlib::spinlock m_root_lock;
    std::map<object_base*, std::unique_ptr<Root>> m_roots;

private:
    bool m_drop_on_schedule_failure;
    bool m_require_owning_for_pending_items;
};

} // namespace fibjs
