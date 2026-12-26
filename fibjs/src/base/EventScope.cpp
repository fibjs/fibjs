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
    if (!scope->ensure_root_impl(target, delivery == DeliveryMode::Emit)) {
        if (delivery == DeliveryMode::Emit) {
            ex_assert(false);
            ex_report(false,
                "EventScope::start emit mode requires an existing JS wrapper");
        }
        return nullptr;
    }

    if (!scope->register_sink())
        return nullptr;

    return scope;
}

EventScope::EventScope(Isolate* isolate, object_base* target, DeliveryMode delivery)
    : EventQueueBase(isolate, /*drop_on_schedule_failure=*/true)
    , m_target(target)
    , m_delivery(delivery)
{
}

result_t EventScope::post(exlib::string ev, Variant* args, int32_t argCount)
{
    if (!validate_native_event_args(args, argCount))
        return result_t::invalid_arg();
    if (!m_target)
        return result_t::invalid_call();

    Item item;
    item.target = m_target;
    item.ev = std::move(ev);
    item.args.resize(argCount);
    for (int32_t i = 0; i < argCount; i++)
        item.args[i] = args[i];

    return enqueue_item(std::move(item));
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
    if (!m_target)
        return result_t::invalid_call();

    Item item;
    item.target = m_target;
    item.is_error = true;
    item.ev = "error";
    item.error = err;
    item.before = std::move(before);
    item.only_if_listened = only_if_listened;

    return enqueue_item(std::move(item));
}

void EventScope::on_idle(std::function<void()> callback)
{
    if (!callback)
        return;

    bool schedule = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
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
        std::lock_guard<exlib::spinlock> lock(m_lock);
        m_idle_scheduled = false;
        if (m_queue.empty() && m_pending == 0)
            m_idle_callbacks.clear();
    }
}

void EventScope::trigger_idle()
{
    bool schedule = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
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
        std::lock_guard<exlib::spinlock> lock(m_lock);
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
    std::lock_guard<exlib::spinlock> lock(m_lock);
    m_paused = true;
}

void EventScope::resume()
{
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (m_cancelled)
            return;
        m_paused = false;
    }

    schedule_pump();
}

bool EventScope::paused() const
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    return m_paused;
}

void EventScope::finish()
{
    set_finished();

    schedule_pump();
    maybe_finish_release();
    trigger_idle();
}

void EventScope::cancel()
{
    std::deque<Item> dropped;
    cancel_and_take(dropped);

    // Queued native payloads are released outside the scope lock; already
    // posted jobs skip dispatch through their cancelled hook.
    dropped.clear();
    maybe_finish_release();
    trigger_idle();
}

bool EventScope::closed() const
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    return m_finished;
}

bool EventScope::cancelled() const
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    return m_cancelled;
}

int32_t EventScope::pending() const
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    return m_pending;
}

void EventScope::on_event_done()
{
    complete_item();
    maybe_finish_release();
    trigger_idle();
}

result_t EventScope::dispatch_item(Item& item)
{
    obj_ptr<object_base> target = item.target;
    if (m_delivery == DeliveryMode::Emit) {
        result_t hr = deliver_emit_queued(item, target);
        on_event_done();
        return hr;
    }

    deliver_queued(item, target);
    return result_t();
}

void EventScope::on_pump_finished()
{
    maybe_finish_release();
}

void EventScope::on_schedule_pump_failed(bool dropped)
{
    if (dropped)
        maybe_finish_release();
}

void EventScope::on_roots_released()
{
    // Break the owner -> scope -> owner cycle: release the strong native
    // target reference after the wrapper root has been cleared/unregistered.
    m_target.Release();
}

void EventScope::on_isolate_stop_cleanup()
{
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        m_idle_callbacks.clear();
        m_idle_scheduled = false;
    }

    obj_ptr<object_base> target = m_target;
    m_target.Release();
}

void EventScope::deliver_queued(Item& item, obj_ptr<object_base>& target)
{
    obj_ptr<EventScope> self = this;
    std::function<void()> done = [self]() {
        self->on_event_done();
    };
    std::function<bool()> is_cancelled = [self]() {
        return self->cancelled();
    };

    result_t hr;
    if (!target) {
        hr = result_t::invalid_call();
    } else if (item.is_error) {
        hr = target->post_error(item.error, std::move(item.before),
            item.only_if_listened, std::move(done), std::move(is_cancelled));
    } else {
        hr = target->post(std::move(item.ev), item.args.data(),
            (int32_t)item.args.size(), std::move(done), std::move(is_cancelled));
    }

    if (hr.failed())
        on_event_done();
}

result_t EventScope::deliver_emit_queued(Item& item, obj_ptr<object_base>& target)
{
    Isolate* isolate = m_isolate;
    if (!isolate || !isolate->m_isolate || isolate->is_stopping()
        || isolate->is_terminating() || isolate->m_isolate->IsExecutionTerminating())
        return result_t();

    exlib::string ev_name = item.is_error ? "error" : item.ev;
    if (!target || !target->canEmit(ev_name))
        return result_t();

    if (item.is_error && item.only_if_listened) {
        int32_t count = 0;
        result_t hr = target->listenerCount(isolate->NewString(ev_name), count);
        if (hr.failed() || count == 0)
            return result_t();
    }

    v8::HandleScope handle_scope(isolate->m_isolate);
    std::vector<v8::Local<v8::Value>> argv;

    if (item.is_error) {
        if (item.before) {
            item.before(target.get());
            if (isolate->is_terminating()
                || isolate->m_isolate->IsExecutionTerminating()
                || cancelled())
                return result_t();
        }
        argv.push_back(FillError(item.error));
    } else {
        argv.resize(item.args.size());
        for (size_t i = 0; i < item.args.size(); i++)
            argv[i] = item.args[i];
    }

    bool retVal = false;
    return target->emit(ev_name, argv.data(), (int32_t)argv.size(), retVal);
}

void EventScope::maybe_finish_release()
{
    maybe_release_all_roots(true);
}

} // namespace fibjs
