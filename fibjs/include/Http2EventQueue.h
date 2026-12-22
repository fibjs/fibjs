/*
 * Http2EventQueue.h
 *
 * Single ordered event dispatcher for one Http2Session.
 *
 * Every JS-visible HTTP/2 event (session or stream target) is enqueued into
 * this FIFO from the thread that produces it and dispatched synchronously on
 * the owning isolate's JS thread by one pump task. The queue preserves the
 * production order across session/stream events, carries optional completion
 * callbacks (data backpressure, close notification) and pins listener-bearing
 * wrappers until their close event has been delivered.
 *
 * The queue is registered as an IsolateEventSink so isolate teardown releases
 * all wrapper roots while V8 is still alive, matching EventScope.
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

class Http2EventQueue : public obj_base, public IsolateEventSink {
public:
    static obj_ptr<Http2EventQueue> start(Isolate* isolate);

    Http2EventQueue(const Http2EventQueue&) = delete;
    Http2EventQueue& operator=(const Http2EventQueue&) = delete;
    ~Http2EventQueue();

public:
    // Any thread; native-safe Variant arguments only (VT_JSValue is rejected).
    // Enqueues an event at the FIFO tail and schedules the pump.
    result_t post(object_base* target, exlib::string ev,
        Variant* args = nullptr, int32_t argCount = 0,
        const std::function<void()>& on_done = nullptr);

    // Any thread: enqueue an "error" event built with FillError(err) on the JS
    // thread. With only_if_listened the event is skipped when the target has no
    // "error" listener at dispatch time.
    result_t post_error(object_base* target, result_t err,
        bool only_if_listened = false);

    // Owning JS thread only: enqueue an "error" event carrying an existing JS
    // value (used by Http2Stream::destroy(err)). With only_if_listened the
    // event is skipped when the target has no "error" listener at dispatch.
    result_t post_error_value(object_base* target, v8::Local<v8::Value> err,
        bool only_if_listened = false);

    // Stop accepting new events and drain already queued items in FIFO order.
    // Wrapper roots are released on the owning JS thread once pending reaches
    // zero. Idempotent.
    void finish();

    // JS thread only: capture a listener-bearing target's wrapper root until
    // its close event (or the whole session) has been delivered.
    bool ensure_root(object_base* target);

public:
    // IsolateEventSink: release all queued items and wrapper roots during
    // isolate teardown while V8 is still alive.
    virtual void cancel_on_isolate_stop() override;

private:
    class PumpTask;
    class ReleaseTask;

    struct Item {
        obj_ptr<object_base> target;
        exlib::string ev;
        std::vector<Variant> args;
        result_t error;
        bool is_error = false;
        bool only_if_listened = false;
        std::unique_ptr<v8::Global<v8::Value>> js_error;
        std::function<void()> on_done;

        Item() = default;
        Item(Item&&) = default;
        Item& operator=(Item&&) = default;
        Item(const Item&) = delete;
        Item& operator=(const Item&) = delete;
    };

    struct Root {
        // Keeps the native target alive while its wrapper root is pinned.
        obj_ptr<object_base> target;
        v8::Global<v8::Object> wrapper;
    };

    explicit Http2EventQueue(Isolate* isolate);

    bool is_owning_js_thread() const;
    result_t enqueue(Item&& item);
    result_t schedule_pump();
    void drain_on_js();
    result_t deliver(Item& item);
    void release_root(object_base* target);
    void maybe_release_all_roots();
    void release_all_roots_on_js();

private:
    Isolate* m_isolate;
    mutable std::mutex m_lock;
    std::deque<Item> m_queue;
    int32_t m_pending = 0;
    bool m_finished = false;
    bool m_cancelled = false;
    bool m_pump_scheduled = false;
    bool m_pumping = false;
    bool m_release_scheduled = false;
    bool m_registered = false;
    std::mutex m_root_lock;
    std::map<object_base*, std::unique_ptr<Root>> m_roots;
};

} // namespace fibjs
