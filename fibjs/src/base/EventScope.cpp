/*
 * EventScope.cpp
 *
 * Native async event scope implementation: FIFO event queue, wrapper root
 * lifetime and pending tracking for Post (object_base::post / post_error) and
 * Emit (owning JS thread synchronous object_base::emit) delivery modes.
 */

#include "object.h"
#include "Fiber.h"
#include "EventScope.h"
#include "EventEmitter.h"
#include "Isolate.h"
#include "utils.h"
#include <functional>

namespace fibjs {

// One-shot root release task used when finish()/cancel() is called from a
// non-JS thread with no pending events left.
class EventScope::ReleaseTask : public AsyncEvent {
public:
    explicit ReleaseTask(EventScope* scope)
        : AsyncEvent(scope->m_isolate)
        , m_scope(scope)
    {
    }

    virtual result_t js_invoke() override
    {
        JSFiber::EnterJsScope s;
        if (m_scope)
            m_scope->release_root_on_js();

        delete this;
        return result_t();
    }

private:
    obj_ptr<EventScope> m_scope;
};

// One-shot idle barrier task: runs registered callbacks on the owning JS
// thread after the queued events have finished dispatching.
class EventScope::IdleTask : public AsyncEvent {
public:
    explicit IdleTask(EventScope* scope)
        : AsyncEvent(scope->m_isolate)
        , m_scope(scope)
    {
    }

    virtual result_t js_invoke() override
    {
        JSFiber::EnterJsScope s;
        if (m_scope)
            m_scope->run_idle_on_js();

        delete this;
        return result_t();
    }

private:
    obj_ptr<EventScope> m_scope;
};

// One-shot queue pump task. It posts queued events through the existing
// object_base::post pipeline in FIFO order and does not wait for dispatch to
// return before posting the next event.
class EventScope::PumpTask : public AsyncEvent {
public:
    explicit PumpTask(EventScope* scope)
        : AsyncEvent(scope->m_isolate)
        , m_scope(scope)
    {
    }

    virtual result_t js_invoke() override
    {
        JSFiber::EnterJsScope s;
        if (m_scope)
            m_scope->drain_queue_on_js();

        delete this;
        return result_t();
    }

private:
    obj_ptr<EventScope> m_scope;
};

obj_ptr<EventScope> EventScope::start(object_base* target, DeliveryMode delivery)
{
    if (!target) {
        ex_assert(false);
        ex_report(false, "EventScope::start requires a target");
        return nullptr;
    }

    Isolate* isolate = target->get_holder();
    if (!isolate || !isolate->m_isolate || Isolate::safe_current() != isolate) {
        ex_assert(isolate && isolate->m_isolate && Isolate::safe_current() == isolate);
        ex_report(false, "EventScope::start must run on the owning JS thread");
        return nullptr;
    }

    if (isolate->is_stopping() || isolate->is_terminating())
        return nullptr;

    obj_ptr<EventScope> scope = new EventScope(isolate, target, delivery);

    if (target->hasJSHandle()) {
        v8::Local<v8::Object> wrapper = target->wrap(isolate);
        if (!wrapper.IsEmpty())
            scope->m_wrapper.Reset(isolate->m_isolate, wrapper);
    }

    // Synchronous emit dispatch needs the target's wrapper to exist when the
    // scope starts; unlike Post mode it cannot tolerate an empty root because
    // the pump dispatches directly through object_base::emit.
    if (delivery == DeliveryMode::Emit && scope->m_wrapper.IsEmpty()) {
        ex_assert(false);
        ex_report(false, "EventScope::start emit mode requires an existing JS wrapper");
        return nullptr;
    }

    {
        std::lock_guard<std::mutex> lock(scope->m_lock);
        scope->m_registered = true;
    }
    isolate->register_event_scope(scope.get());

    return scope;
}

EventScope::EventScope(Isolate* isolate, object_base* target, DeliveryMode delivery)
    : m_isolate(isolate)
    , m_target(target)
    , m_delivery(delivery)
{
}

EventScope::~EventScope()
{
    bool registered = false;
    {
        std::lock_guard<std::mutex> lock(m_lock);
        registered = m_registered;
        m_registered = false;
    }

    if (!m_wrapper.IsEmpty()) {
        // Normal paths release the root on the owning JS thread through
        // release_root_on_js(); this is only a debug-visible invariant guard.
        ex_assert(m_isolate && m_isolate->m_isolate
            && !m_isolate->is_v8_disposed()
            && Isolate::safe_current() == m_isolate);
        ex_report(m_isolate && m_isolate->m_isolate
                && !m_isolate->is_v8_disposed()
                && Isolate::safe_current() == m_isolate,
            "EventScope wrapper root released off the owning JS thread");
        if (m_isolate && m_isolate->m_isolate && !m_isolate->is_v8_disposed())
            m_wrapper.Reset();
    }

    if (registered && m_isolate)
        m_isolate->unregister_event_scope(this);
}

bool EventScope::is_owning_js_thread() const
{
    return m_isolate && m_isolate->m_isolate
        && Isolate::safe_current() == m_isolate;
}

result_t EventScope::post(exlib::string ev, Variant* args, int32_t argCount)
{
    return post(std::move(ev), args, argCount, std::function<void()>());
}

result_t EventScope::post(exlib::string ev, Variant* args, int32_t argCount,
    std::function<void()> on_done)
{
    if (!validate_native_event_args(args, argCount))
        return result_t::invalid_arg();

    QueuedEvent queued;
    queued.ev = std::move(ev);
    queued.args.resize(argCount);
    for (int32_t i = 0; i < argCount; i++)
        queued.args[i] = args[i];
    queued.on_done = std::move(on_done);

    return enqueue_event(std::move(queued));
}

result_t EventScope::post(exlib::string ev, Variant arg)
{
    return post(std::move(ev), &arg, 1);
}

result_t EventScope::post_error(result_t err, bool only_if_listened)
{
    return post_error(std::move(err), std::function<void(object_base*)>(),
        only_if_listened);
}

result_t EventScope::post_error(result_t err,
    std::function<void(object_base*)> before, bool only_if_listened)
{
    if (!err.failed()) {
        ex_assert(false);
        ex_report(false, "EventScope::post_error requires a failed result");
        return result_t::invalid_arg();
    }

    QueuedEvent queued;
    queued.is_error = true;
    queued.ev = "error";
    queued.error = err;
    queued.before = std::move(before);
    queued.only_if_listened = only_if_listened;

    return enqueue_event(std::move(queued));
}

void EventScope::on_idle(std::function<void()> callback)
{
    if (!callback)
        return;

    bool schedule = false;
    {
        std::lock_guard<std::mutex> lock(m_lock);
        if (m_released || !m_isolate || !m_isolate->m_isolate
            || m_isolate->is_stopping() || m_isolate->is_terminating())
            return;

        m_idle_callbacks.push_back(std::move(callback));
        if (m_queue.empty() && m_pending == 0 && !m_idle_scheduled) {
            m_idle_scheduled = true;
            schedule = true;
        }
    }

    if (schedule)
        schedule_idle();
}

void EventScope::schedule_idle()
{
    IdleTask* task = new IdleTask(this);
    if (!m_isolate->post_task(task)) {
        delete task;
        std::lock_guard<std::mutex> lock(m_lock);
        m_idle_scheduled = false;
        if (m_queue.empty() && m_pending == 0)
            m_idle_callbacks.clear();
    }
}

void EventScope::trigger_idle()
{
    bool schedule = false;
    {
        std::lock_guard<std::mutex> lock(m_lock);
        if (!m_idle_scheduled && !m_idle_callbacks.empty()
            && m_queue.empty() && m_pending == 0) {
            m_idle_scheduled = true;
            schedule = true;
        }
    }

    if (schedule)
        schedule_idle();
}

void EventScope::run_idle_on_js()
{
    std::vector<std::function<void()>> callbacks;
    {
        std::lock_guard<std::mutex> lock(m_lock);
        m_idle_scheduled = false;
        if (!m_queue.empty() || m_pending != 0)
            return;

        callbacks.swap(m_idle_callbacks);
    }

    for (auto& callback : callbacks)
        callback();
}

void EventScope::pause()
{
    std::lock_guard<std::mutex> lock(m_lock);
    m_paused = true;
}

void EventScope::resume()
{
    {
        std::lock_guard<std::mutex> lock(m_lock);
        if (m_cancelled)
            return;
        m_paused = false;
    }

    schedule_pump();
}

bool EventScope::paused() const
{
    std::lock_guard<std::mutex> lock(m_lock);
    return m_paused;
}

void EventScope::finish()
{
    {
        std::lock_guard<std::mutex> lock(m_lock);
        m_finished = true;
    }

    schedule_pump();
    maybe_finish_release();
    trigger_idle();
}

void EventScope::cancel()
{
    std::deque<QueuedEvent> dropped;
    {
        std::lock_guard<std::mutex> lock(m_lock);
        m_cancelled = true;
        m_finished = true;
        discard_queued_locked(dropped);
    }

    // Queued native payloads are released outside the scope lock; already
    // posted jobs skip dispatch through their cancelled hook.
    dropped.clear();
    maybe_finish_release();
    trigger_idle();
}

bool EventScope::closed() const
{
    std::lock_guard<std::mutex> lock(m_lock);
    return m_finished;
}

bool EventScope::cancelled() const
{
    std::lock_guard<std::mutex> lock(m_lock);
    return m_cancelled;
}

int32_t EventScope::pending() const
{
    std::lock_guard<std::mutex> lock(m_lock);
    return m_pending;
}

void EventScope::on_event_done()
{
    {
        std::lock_guard<std::mutex> lock(m_lock);
        if (m_pending > 0)
            --m_pending;
    }

    maybe_finish_release();
    trigger_idle();
}

result_t EventScope::enqueue_event(QueuedEvent&& ev)
{
    {
        std::lock_guard<std::mutex> lock(m_lock);

        if (m_finished || m_cancelled)
            return result_t::invalid_call();
        if (!m_isolate || !m_isolate->m_isolate
            || m_isolate->is_stopping() || m_isolate->is_terminating())
            return result_t::invalid_call();
        if (!m_target)
            return result_t::invalid_call();

        m_queue.push_back(std::move(ev));
        ++m_pending;
    }

    return schedule_pump();
}

bool EventScope::can_schedule_pump_locked() const
{
    if (m_cancelled || m_released || m_pump_scheduled || m_pumping)
        return false;
    if (m_queue.empty())
        return false;
    if (m_paused && !m_finished)
        return false;
    if (!m_isolate || !m_isolate->m_isolate
        || m_isolate->is_stopping() || m_isolate->is_terminating())
        return false;
    return true;
}

result_t EventScope::schedule_pump()
{
    Isolate* isolate = nullptr;
    {
        std::lock_guard<std::mutex> lock(m_lock);
        if (!can_schedule_pump_locked())
            return result_t();
        m_pump_scheduled = true;
        isolate = m_isolate;
    }

    PumpTask* task = new PumpTask(this);
    if (!isolate || !isolate->post_task(task)) {
        delete task;
        abort_scheduled_pump();
        return result_t::invalid_call();
    }

    return result_t();
}

void EventScope::discard_queued_locked(std::deque<QueuedEvent>& dropped)
{
    dropped.swap(m_queue);
    int32_t n = (int32_t)dropped.size();
    m_pending -= n;
    if (m_pending < 0)
        m_pending = 0;
}

void EventScope::abort_scheduled_pump()
{
    std::deque<QueuedEvent> dropped;
    {
        std::lock_guard<std::mutex> lock(m_lock);
        m_pump_scheduled = false;
        discard_queued_locked(dropped);
    }

    dropped.clear();
    maybe_finish_release();
}

void EventScope::drain_queue_on_js()
{
    obj_ptr<EventScope> self = this;

    {
        std::lock_guard<std::mutex> lock(m_lock);
        m_pump_scheduled = false;
        m_pumping = true;
    }

    bool reschedule = false;
    for (;;) {
        QueuedEvent ev;
        obj_ptr<object_base> target;
        bool has_event = false;

        {
            std::lock_guard<std::mutex> lock(m_lock);

            if (m_cancelled || m_released) {
                m_pumping = false;
                break;
            }

            if (m_queue.empty()) {
                m_pumping = false;
                break;
            }

            // finish() drains even when paused; pause() holds otherwise.
            if (m_paused && !m_finished) {
                m_pumping = false;
                break;
            }

            if (!m_isolate || !m_isolate->m_isolate
                || m_isolate->is_stopping() || m_isolate->is_terminating()) {
                m_pumping = false;
                break;
            }

            ev = std::move(m_queue.front());
            m_queue.pop_front();
            target = m_target;
            has_event = true;
        }

        if (!has_event)
            break;

        if (m_delivery == DeliveryMode::Emit) {
            std::function<void()> done = std::move(ev.on_done);
            result_t hr = deliver_emit_queued(ev, target);
            on_event_done();
            if (done)
                done();
            if (hr.failed()) {
                // A listener threw or an unhandled error event set a V8
                // exception. Stop using V8 in this task and let EnterJsScope
                // report it; remaining queued events continue in a new task.
                {
                    std::lock_guard<std::mutex> lock(m_lock);
                    m_pumping = false;
                }
                reschedule = true;
                break;
            }
        } else {
            deliver_queued(ev, target);
        }
    }

    maybe_finish_release();
    if (reschedule)
        schedule_pump();
}

void EventScope::deliver_queued(QueuedEvent& ev, obj_ptr<object_base>& target)
{
    obj_ptr<EventScope> self = this;
    std::function<void()> on_done = std::move(ev.on_done);
    std::function<void()> done = [self, on_done]() {
        self->on_event_done();
        if (on_done)
            on_done();
    };
    std::function<bool()> is_cancelled = [self]() {
        return self->cancelled();
    };

    result_t hr;
    if (!target) {
        hr = result_t::invalid_call();
    } else if (ev.is_error) {
        hr = target->post_error(ev.error, std::move(ev.before),
            ev.only_if_listened, std::move(done), std::move(is_cancelled));
    } else {
        hr = target->post(std::move(ev.ev), ev.args.data(),
            (int32_t)ev.args.size(), std::move(done), std::move(is_cancelled));
    }

    if (hr.failed()) {
        on_event_done();
        if (on_done)
            on_done();
    }
}

result_t EventScope::deliver_emit_queued(QueuedEvent& ev, obj_ptr<object_base>& target)
{
    Isolate* isolate = m_isolate;
    if (!isolate || !isolate->m_isolate || isolate->is_stopping()
        || isolate->is_terminating() || isolate->m_isolate->IsExecutionTerminating())
        return result_t();

    exlib::string ev_name = ev.is_error ? "error" : ev.ev;
    if (!target || !target->canEmit(ev_name))
        return result_t();

    if (ev.is_error && ev.only_if_listened) {
        int32_t count = 0;
        result_t hr = target->listenerCount(isolate->NewString(ev_name), count);
        if (hr.failed() || count == 0)
            return result_t();
    }

    v8::HandleScope handle_scope(isolate->m_isolate);
    std::vector<v8::Local<v8::Value>> argv;

    if (ev.is_error) {
        if (ev.before) {
            ev.before(target.get());
            if (isolate->is_terminating()
                || isolate->m_isolate->IsExecutionTerminating()
                || cancelled())
                return result_t();
        }
        argv.push_back(FillError(ev.error));
    } else {
        argv.resize(ev.args.size());
        for (size_t i = 0; i < ev.args.size(); i++)
            argv[i] = ev.args[i];
    }

    bool retVal = false;
    return target->emit(ev_name, argv.data(), (int32_t)argv.size(), retVal);
}

void EventScope::maybe_finish_release()
{
    obj_ptr<EventScope> self = this;
    Isolate* isolate = m_isolate;
    bool direct = false;
    bool schedule = false;

    {
        std::lock_guard<std::mutex> lock(m_lock);

        if (m_pending != 0 || !m_finished || m_released || m_release_scheduled)
            return;

        if (!isolate || !isolate->m_isolate || isolate->is_v8_disposed())
            return;

        if (is_owning_js_thread()) {
            m_release_scheduled = true;
            direct = true;
        } else if (!isolate->is_stopping() && !isolate->is_terminating()) {
            m_release_scheduled = true;
            schedule = true;
        } else {
            return;
        }
    }

    if (direct) {
        release_root_on_js();
        return;
    }

    if (schedule) {
        ReleaseTask* task = new ReleaseTask(this);
        if (!isolate->post_task(task)) {
            delete task;
            std::lock_guard<std::mutex> lock(m_lock);
            if (!m_released)
                m_release_scheduled = false;
        }
    }
}

void EventScope::release_root_on_js()
{
    obj_ptr<EventScope> self = this;
    Isolate* isolate = m_isolate;

    if (!isolate || !isolate->m_isolate || isolate->is_v8_disposed()
        || Isolate::safe_current() != isolate) {
        ex_assert(isolate && isolate->m_isolate && !isolate->is_v8_disposed()
            && Isolate::safe_current() == isolate);
        ex_report(false, "EventScope root release must run on the owning JS thread");
        return;
    }

    bool unregister = false;
    bool had_wrapper = false;
    obj_ptr<object_base> target;

    {
        std::lock_guard<std::mutex> lock(m_lock);
        if (m_released)
            return;
        m_released = true;
        m_release_scheduled = false;
        unregister = m_registered;
        m_registered = false;
        had_wrapper = !m_wrapper.IsEmpty();
        // Drop the strong native reference as well: the owner object normally
        // holds the EventScope (m_scope), so keeping m_target here would form
        // an owner -> scope -> owner cycle and leak the closed object.
        target = m_target;
        m_target.Release();
    }

    if (had_wrapper)
        m_wrapper.Reset();

    if (unregister)
        isolate->unregister_event_scope(this);

    // Releasing the last native reference outside m_lock avoids re-entering
    // the scope lock from the target destructor.
    target.Release();
}

void EventScope::cancel_on_isolate_stop()
{
    obj_ptr<EventScope> self = this;
    bool had_wrapper = false;
    obj_ptr<object_base> target;
    std::deque<QueuedEvent> dropped;

    {
        std::lock_guard<std::mutex> lock(m_lock);
        if (m_released)
            return;

        m_cancelled = true;
        m_finished = true;
        m_released = true;
        m_release_scheduled = true;
        m_pending = 0;
        m_registered = false;
        m_pumping = false;
        m_pump_scheduled = false;
        m_idle_scheduled = false;
        discard_queued_locked(dropped);
        m_pending = 0;
        had_wrapper = !m_wrapper.IsEmpty();
        target = m_target;
        m_target.Release();
        m_idle_callbacks.clear();
    }

    dropped.clear();

    if (had_wrapper && m_isolate && m_isolate->m_isolate && !m_isolate->is_v8_disposed())
        m_wrapper.Reset();

    // Releasing the last native reference outside m_lock breaks the
    // object_base <-> EventScope cycle at isolate teardown without re-entering
    // the scope lock from a possible target destructor.
    target.Release();
}

} // namespace fibjs
