/*
 * EventScope.h
 *
 * Native async event lifetime scope for an object_base target.
 *
 * EventScope owns a FIFO queue of native async events for one object_base
 * target and roots the target's JS wrapper while events are queued or pending.
 * Its pump dequeues events in FIFO order and calls the existing
 * object_base::post / object_base::post_error pipeline (AsyncEmitter); it never
 * calls JSTrigger::dispatch itself and never waits for a dispatch to return.
 * Delivery order is therefore the order in which events enter the JS job queue.
 * EventScope depends on the existing delivery pipeline, not the other way
 * around.
 *
 * EventScope is NOT a generic thread-marshalling/timer/async-callback helper
 * and NOT a general wrapper pin: non-event sync/async operations (for example
 * Timer callbacks, handler-chain continuations or object destruction tasks)
 * must not use it. It only manages native events and does not manage JS
 * synchronous events (use object_base::emit) nor JS asynchronous Value events
 * (use the JS-only object_base::post_js / post_js_object path). EventScope
 * never accepts or stores v8::Local/Global event arguments; its event payloads
 * are native-safe Variants or result_t errors.
 */

#pragma once

#include "object.h"
#include <deque>
#include <functional>
#include <mutex>
#include <vector>

namespace fibjs {

class Isolate;

// EventScope maintains a FIFO post queue per scope. The pump only calls
// object_base::post / post_error on the owning JS thread in queue order and
// does not wait for dispatch completion. pause()/resume() gate whether queued
// events are posted. finish() drains the queue and releases the wrapper root
// after all posted AsyncEmitter jobs have completed (pending reaches zero).
// cancel() drops unposted queue entries and lets already posted jobs skip
// dispatch through their cancelled hook.
class EventScope : public obj_base {
public:
    // Only callable on the owning isolate's JS thread, when the async operation
    // starts. Captures the target native ref and its existing JS wrapper root.
    static obj_ptr<EventScope> start(object_base* target);

    EventScope(const EventScope&) = delete;
    EventScope& operator=(const EventScope&) = delete;
    ~EventScope();

public:
    // Any thread; native-safe Variant arguments only (VT_JSValue is rejected).
    // Enqueues the event at the FIFO tail and schedules the pump unless paused.
    // Returns invalid_arg for invalid arguments, invalid_call after
    // finish()/cancel() or when the owning isolate is stopping.
    result_t post(exlib::string ev, Variant* args = nullptr, int32_t argCount = 0);
    result_t post(exlib::string ev, Variant arg);

    // Any thread: build a JS Error with FillError(err) on the owning JS thread
    // and emit "error" on the scope target. `before`, when provided, runs on
    // the JS thread before the error object is built (error-event pre-dispatch
    // ordering hook). With only_if_listened the event is skipped when the
    // target has no "error" listener at dispatch time.
    result_t post_error(result_t err, bool only_if_listened = false);
    result_t post_error(result_t err,
        std::function<void(object_base*)> before,
        bool only_if_listened = false);

    // Pause/resume posting of queued events. pause() does not affect jobs that
    // were already posted; resume() schedules the pump to continue FIFO order.
    void pause();
    void resume();
    bool paused() const;

    // Stop accepting new events; already queued events are still posted in
    // order, and the wrapper root is released on the owning JS thread once
    // pending reaches zero. Idempotent.
    void finish();

    // Cancel queued delivery: unposted queue entries are dropped; already
    // posted jobs skip dispatch through their cancelled hook. The wrapper root
    // is released on the owning JS thread once pending reaches zero.
    // Idempotent.
    void cancel();

    bool closed() const;
    bool cancelled() const;
    int32_t pending() const;

private:
    friend class Isolate;
    class ReleaseTask;
    friend class ReleaseTask;
    class PumpTask;
    friend class PumpTask;

    struct QueuedEvent {
        bool is_error = false;
        exlib::string ev;
        std::vector<Variant> args;
        result_t error;
        std::function<void(object_base*)> before;
        bool only_if_listened = false;
    };

    EventScope(Isolate* isolate, object_base* target);

    bool is_owning_js_thread() const;
    result_t enqueue_event(QueuedEvent&& ev);
    bool can_schedule_pump_locked() const;
    result_t schedule_pump();
    void discard_queued_locked(std::deque<QueuedEvent>& dropped);
    void drain_queue_on_js();
    void deliver_queued(QueuedEvent& ev, obj_ptr<object_base>& target);
    void abort_scheduled_pump();
    void on_event_done();
    void maybe_finish_release();
    void release_root_on_js();
    void cancel_on_isolate_stop();

private:
    Isolate* m_isolate;
    obj_ptr<object_base> m_target;
    v8::Global<v8::Object> m_wrapper;
    mutable std::mutex m_lock;
    std::deque<QueuedEvent> m_queue;
    int32_t m_pending = 0;
    bool m_finished = false;
    bool m_cancelled = false;
    bool m_paused = false;
    bool m_pump_scheduled = false;
    bool m_pumping = false;
    bool m_release_scheduled = false;
    bool m_released = false;
    bool m_registered = false;
};

} // namespace fibjs
