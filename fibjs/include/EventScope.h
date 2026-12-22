/*
 * EventScope.h
 *
 * Native async event lifetime scope for an object_base target.
 *
 * EventScope owns a FIFO queue of native async events for one object_base
 * target and roots the target's JS wrapper while events are queued or pending.
 * It supports two opt-in delivery modes:
 *
 * - Post (default): the pump calls object_base::post / post_error, which post
 *   AsyncEmitter jobs to the isolate job queue. Delivery order is the enqueue
 *   order; a posted event does not wait for listener completion and the next
 *   queued event may be posted before the previous listener fiber finishes.
 * - Emit: the pump runs on the owning JS thread and calls object_base::emit
 *   synchronously for each queued event. The synchronous listener dispatch
 *   completes before the next queued event is delivered, similar to Node's
 *   EventEmitter.emit (an async listener's Promise is not awaited). Emit mode
 *   requires the target's JS wrapper to already exist at start().
 *
 * All events in one scope use the same delivery mode. EventScope depends on
 * the existing delivery pipeline, not the other way around.
 *
 * EventScope is NOT a generic thread-marshalling/timer/async-callback helper
 * and NOT a general wrapper pin: non-event sync/async operations (for example
 * Timer callbacks, handler-chain continuations or object destruction tasks)
 * must not use it. It only manages native events and does not manage JS
 * asynchronous Value events (use the JS-only object_base::post_js /
 * post_js_object path). EventScope never accepts or stores v8::Local/Global
 * event arguments; its event payloads are native-safe Variants or result_t
 * errors.
 */

#pragma once

#include "object.h"
#include "IsolateEventSink.h"
#include <deque>
#include <functional>
#include <mutex>
#include <vector>

namespace fibjs {

class Isolate;

// EventScope maintains a FIFO event queue per scope. The delivery mode decides
// how the pump dispatches each queued event on the owning JS thread:
// - Post: object_base::post / post_error via AsyncEmitter (default).
// - Emit: synchronous object_base::emit; the next queued event starts only
//   after the current synchronous listener dispatch returns.
// pause()/resume() gate whether queued events are delivered. finish() drains
// the queue and releases the wrapper root after all deliveries have completed
// (pending reaches zero). cancel() drops queued entries and lets already posted
// AsyncEmitter jobs skip dispatch through their cancelled hook.
class EventScope : public obj_base, public IsolateEventSink {
public:
    enum class DeliveryMode {
        Post,
        Emit
    };

    // Only callable on the owning isolate's JS thread, when the async operation
    // starts. Captures the target native ref and its existing JS wrapper root.
    // Emit mode requires the wrapper to already exist; Post mode keeps the
    // historical best-effort root capture when the handle is already present.
    static obj_ptr<EventScope> start(object_base* target,
        DeliveryMode delivery = DeliveryMode::Post);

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
    // Variant of post() whose on_done callback runs on the owning JS thread
    // after the event listeners have finished dispatching.
    result_t post(exlib::string ev, Variant* args, int32_t argCount,
        std::function<void()> on_done);

    // Any thread: build a JS Error with FillError(err) on the owning JS thread
    // and emit "error" on the scope target. `before`, when provided, runs on
    // the JS thread before the error object is built (error-event pre-dispatch
    // ordering hook). With only_if_listened the event is skipped when the
    // target has no "error" listener at dispatch time.
    result_t post_error(result_t err, bool only_if_listened = false);
    result_t post_error(result_t err,
        std::function<void(object_base*)> before,
        bool only_if_listened = false);

    // Pause/resume delivery of queued events. pause() does not interrupt an
    // event already being dispatched; resume() schedules the pump to continue
    // in FIFO order.
    void pause();
    void resume();
    bool paused() const;

    // Stop accepting new events; already queued events are still delivered in
    // order, and the wrapper root is released on the owning JS thread once
    // pending reaches zero. Idempotent.
    void finish();

    // Run `callback` on the owning JS thread once every event queued before
    // this call has finished dispatching. Callbacks run in registration order.
    void on_idle(std::function<void()> callback);

    // Cancel queued delivery: unposted queue entries are dropped; already posted
    // AsyncEmitter jobs skip dispatch through their cancelled hook and an
    // in-progress Emit dispatch finishes normally. The wrapper root is released
    // on the owning JS thread once pending reaches zero.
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
    class IdleTask;
    friend class IdleTask;

    struct QueuedEvent {
        bool is_error = false;
        exlib::string ev;
        std::vector<Variant> args;
        result_t error;
        std::function<void(object_base*)> before;
        std::function<void()> on_done;
        bool only_if_listened = false;
    };

    EventScope(Isolate* isolate, object_base* target, DeliveryMode delivery);

    bool is_owning_js_thread() const;
    result_t enqueue_event(QueuedEvent&& ev);
    bool can_schedule_pump_locked() const;
    result_t schedule_pump();
    void discard_queued_locked(std::deque<QueuedEvent>& dropped);
    void drain_queue_on_js();
    void deliver_queued(QueuedEvent& ev, obj_ptr<object_base>& target);
    result_t deliver_emit_queued(QueuedEvent& ev, obj_ptr<object_base>& target);
    void abort_scheduled_pump();
    void on_event_done();
    void maybe_finish_release();
    void release_root_on_js();
    void cancel_on_isolate_stop() override;
    void schedule_idle();
    void trigger_idle();
    void run_idle_on_js();

private:
    Isolate* m_isolate;
    obj_ptr<object_base> m_target;
    DeliveryMode m_delivery;
    v8::Global<v8::Object> m_wrapper;
    mutable std::mutex m_lock;
    std::deque<QueuedEvent> m_queue;
    std::vector<std::function<void()>> m_idle_callbacks;
    int32_t m_pending = 0;
    bool m_finished = false;
    bool m_cancelled = false;
    bool m_paused = false;
    bool m_pump_scheduled = false;
    bool m_pumping = false;
    bool m_idle_scheduled = false;
    bool m_release_scheduled = false;
    bool m_released = false;
    bool m_registered = false;
};

} // namespace fibjs
