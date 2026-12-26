/*
 * EventQueueBase.cpp
 *
 * Shared FIFO event-queue core for EventScope and Http2EventQueue.
 */

#include "object.h"
#include "Fiber.h"
#include "EventQueueBase.h"
#include "Isolate.h"
#include "utils.h"

namespace fibjs {

// One-shot FIFO pump task. It runs on the owning isolate's JS thread and
// delegates each item to the adapter's dispatch_item().
class EventQueueBase::PumpTask : public AsyncEvent {
public:
    explicit PumpTask(EventQueueBase* queue)
        : AsyncEvent(queue->m_isolate)
        , m_queue(queue)
    {
    }

    virtual result_t js_invoke() override
    {
        JSFiber::EnterJsScope s;
        if (m_queue)
            m_queue->drain_on_js();

        delete this;
        return result_t();
    }

private:
    obj_ptr<EventQueueBase> m_queue;
};

// One-shot root release task used when finish()/cancel() is called from a
// non-JS thread with no pending events left.
class EventQueueBase::ReleaseTask : public AsyncEvent {
public:
    explicit ReleaseTask(EventQueueBase* queue)
        : AsyncEvent(queue->m_isolate)
        , m_queue(queue)
    {
    }

    virtual result_t js_invoke() override
    {
        JSFiber::EnterJsScope s;
        if (m_queue)
            m_queue->release_roots_on_js();

        delete this;
        return result_t();
    }

private:
    obj_ptr<EventQueueBase> m_queue;
};

EventQueueBase::EventQueueBase(Isolate* isolate, bool drop_on_schedule_failure,
    bool require_owning_for_pending_items)
    : m_isolate(isolate)
    , m_drop_on_schedule_failure(drop_on_schedule_failure)
    , m_require_owning_for_pending_items(require_owning_for_pending_items)
{
}

EventQueueBase::~EventQueueBase()
{
    bool owning = is_owning_js_thread();
    bool v8_ok = v8_alive();

    bool registered;
    std::deque<Item> items;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        registered = m_registered;
        m_registered = false;
        m_cancelled = true;
        items.swap(m_queue);
        m_pending = 0;
    }

    bool need_items_guard = m_require_owning_for_pending_items;
    if (!need_items_guard) {
        for (auto& item : items) {
            if (item.js_error) {
                need_items_guard = true;
                break;
            }
        }
    }
    if (!items.empty() && need_items_guard) {
        bool can_reset = owning && v8_ok;
        ex_assert(can_reset);
        ex_report(can_reset,
            "EventQueueBase queued event released off the owning JS thread");
        if (can_reset) {
            for (auto& item : items) {
                if (item.js_error)
                    item.js_error->Reset();
            }
        }
    }
    items.clear();

    std::map<object_base*, std::unique_ptr<Root>> roots;
    {
        std::lock_guard<exlib::spinlock> lock(m_root_lock);
        roots.swap(m_roots);
    }
    if (!roots.empty()) {
        bool can_reset = owning && v8_ok;
        ex_assert(can_reset);
        ex_report(can_reset,
            "EventQueueBase wrapper root released off the owning JS thread");
        if (can_reset) {
            for (auto& kv : roots) {
                if (kv.second && !kv.second->wrapper.IsEmpty())
                    kv.second->wrapper.Reset();
            }
        }
        roots.clear();
    }

    if (registered && m_isolate)
        m_isolate->unregister_event_scope(this);
}

bool EventQueueBase::is_owning_js_thread() const
{
    return m_isolate && m_isolate->m_isolate
        && Isolate::safe_current() == m_isolate;
}

bool EventQueueBase::v8_alive() const
{
    return m_isolate && m_isolate->m_isolate
        && !m_isolate->is_v8_disposed();
}

bool EventQueueBase::register_sink()
{
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (m_registered)
            return true;
        if (m_cancelled || m_released)
            return false;
        m_registered = true;
    }

    if (!m_isolate || !m_isolate->try_register_event_scope(this)) {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (m_registered)
            m_registered = false;
        return false;
    }
    return true;
}

result_t EventQueueBase::enqueue_item(Item&& item)
{
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);

        if (m_finished || m_cancelled)
            return result_t::invalid_call();
        if (!m_isolate || !m_isolate->m_isolate
            || m_isolate->is_stopping() || m_isolate->is_terminating())
            return result_t::invalid_call();
        if (!item.target)
            return result_t::invalid_arg();

        m_queue.push_back(std::move(item));
        ++m_pending;
    }

    return schedule_pump();
}

void EventQueueBase::complete_item()
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    if (m_pending > 0)
        --m_pending;
}

bool EventQueueBase::set_finished()
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    if (m_finished)
        return false;
    m_finished = true;
    return true;
}

void EventQueueBase::discard_queued_locked(std::deque<Item>& dropped)
{
    dropped.swap(m_queue);
    int32_t n = (int32_t)dropped.size();
    m_pending -= n;
    if (m_pending < 0)
        m_pending = 0;
}

void EventQueueBase::cancel_and_take(std::deque<Item>& dropped)
{
    std::lock_guard<exlib::spinlock> lock(m_lock);
    m_cancelled = true;
    m_finished = true;
    discard_queued_locked(dropped);
}

result_t EventQueueBase::schedule_pump()
{
    Isolate* isolate = nullptr;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (m_cancelled || m_released || m_pump_scheduled || m_pumping)
            return result_t();
        if (m_queue.empty())
            return result_t();
        if (m_paused && !m_finished)
            return result_t();
        if (!m_isolate || !m_isolate->m_isolate
            || m_isolate->is_stopping() || m_isolate->is_terminating())
            return result_t();
        m_pump_scheduled = true;
        isolate = m_isolate;
    }

    PumpTask* task = new PumpTask(this);
    if (!isolate || !isolate->post_task(task)) {
        delete task;
        if (m_drop_on_schedule_failure) {
            std::deque<Item> dropped;
            {
                std::lock_guard<exlib::spinlock> lock(m_lock);
                m_pump_scheduled = false;
                discard_queued_locked(dropped);
            }
            dropped.clear();
            on_schedule_pump_failed(true);
        } else {
            {
                std::lock_guard<exlib::spinlock> lock(m_lock);
                if (m_pump_scheduled)
                    m_pump_scheduled = false;
            }
            on_schedule_pump_failed(false);
        }
        return result_t::invalid_call();
    }
    return result_t();
}

void EventQueueBase::drain_on_js()
{
    obj_ptr<EventQueueBase> self = this;

    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        m_pump_scheduled = false;
        m_pumping = true;
    }

    bool reschedule = false;
    for (;;) {
        Item item;
        bool has_item = false;

        {
            std::lock_guard<exlib::spinlock> lock(m_lock);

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

            item = std::move(m_queue.front());
            m_queue.pop_front();
            has_item = true;
        }

        if (!has_item)
            break;

        result_t hr = dispatch_item(item);
        if (hr.failed()) {
            // A listener threw or an unhandled error event set a V8
            // exception. Stop using V8 in this task and deliver remaining
            // events in a new one.
            {
                std::lock_guard<exlib::spinlock> lock(m_lock);
                m_pumping = false;
            }
            reschedule = true;
            break;
        }
    }

    on_pump_finished();
    if (reschedule)
        schedule_pump();
}

bool EventQueueBase::ensure_root_impl(object_base* target, bool require_wrapper)
{
    if (!target || !is_owning_js_thread() || !v8_alive())
        return false;
    if (m_isolate->is_stopping() || m_isolate->is_terminating())
        return false;

    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (m_cancelled || m_finished || m_released)
            return false;
    }

    if (!target->hasJSHandle())
        return !require_wrapper;

    {
        std::lock_guard<exlib::spinlock> lock(m_root_lock);
        if (m_roots.find(target) != m_roots.end())
            return true;
    }

    v8::Local<v8::Object> wrapper = target->wrap(m_isolate);
    if (wrapper.IsEmpty())
        return !require_wrapper;

    // Build the V8 Global before taking the locks; the local Root is released
    // after unlocking when another thread already registered the target.
    std::unique_ptr<Root> root(new Root());
    root->target = target;
    root->wrapper.Reset(m_isolate->m_isolate, wrapper);

    {
        std::lock_guard<exlib::spinlock> qlock(m_lock);
        if (m_cancelled || m_finished || m_released)
            return false;

        std::lock_guard<exlib::spinlock> rlock(m_root_lock);
        if (m_roots.find(target) == m_roots.end())
            m_roots.emplace(target, std::move(root));
    }

    return true;
}

bool EventQueueBase::release_root_impl(object_base* target)
{
    if (!target)
        return false;
    if (!is_owning_js_thread()) {
        ex_assert(false);
        ex_report(false,
            "EventQueueBase::release_root must run on the owning JS thread");
        return false;
    }

    std::unique_ptr<Root> root;
    {
        std::lock_guard<exlib::spinlock> lock(m_root_lock);
        auto it = m_roots.find(target);
        if (it == m_roots.end())
            return false;
        root = std::move(it->second);
        m_roots.erase(it);
    }

    if (root && !root->wrapper.IsEmpty() && v8_alive())
        root->wrapper.Reset();
    return true;
}

void EventQueueBase::maybe_release_all_roots(bool allow_cancelled)
{
    Isolate* isolate = m_isolate;
    bool direct = false;
    bool schedule = false;

    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (m_pending != 0 || !m_finished || m_released || m_release_scheduled)
            return;
        if (m_cancelled && !allow_cancelled)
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
        release_roots_on_js();
        return;
    }

    if (schedule) {
        ReleaseTask* task = new ReleaseTask(this);
        if (!isolate->post_task(task)) {
            delete task;
            std::lock_guard<exlib::spinlock> lock(m_lock);
            if (!m_released)
                m_release_scheduled = false;
        }
    }
}

void EventQueueBase::release_roots_on_js()
{
    if (!is_owning_js_thread()) {
        ex_assert(false);
        ex_report(false,
            "EventQueueBase root release must run on the owning JS thread");
        return;
    }

    bool unregister = false;
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (m_released)
            return;
        m_released = true;
        m_release_scheduled = false;
        unregister = m_registered;
        m_registered = false;
    }

    std::map<object_base*, std::unique_ptr<Root>> roots;
    {
        std::lock_guard<exlib::spinlock> lock(m_root_lock);
        roots.swap(m_roots);
    }

    if (v8_alive()) {
        for (auto& kv : roots) {
            if (kv.second && !kv.second->wrapper.IsEmpty())
                kv.second->wrapper.Reset();
        }
    }
    roots.clear();

    if (unregister && m_isolate)
        m_isolate->unregister_event_scope(this);

    on_roots_released();
}

void EventQueueBase::cancel_on_isolate_stop()
{
    obj_ptr<EventQueueBase> self = this;
    std::deque<Item> dropped;
    std::map<object_base*, std::unique_ptr<Root>> roots;

    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        if (m_released)
            return;

        m_cancelled = true;
        m_finished = true;
        m_released = true;
        m_release_scheduled = true;
        m_registered = false;
        m_pumping = false;
        m_pump_scheduled = false;
        discard_queued_locked(dropped);
        m_pending = 0;
    }
    {
        std::lock_guard<exlib::spinlock> lock(m_root_lock);
        roots.swap(m_roots);
    }

    // Teardown may run on an ancestor/teardown JS thread (worker isolate
    // reclaim on the parent thread) while the target V8 is still alive. Reset
    // all V8 handles whenever target V8 is alive; do not require safe_current
    // to equal this isolate here.
    bool v8_ok = v8_alive();
    if (v8_ok) {
        for (auto& item : dropped) {
            if (item.js_error)
                item.js_error->Reset();
        }
        for (auto& kv : roots) {
            if (kv.second && !kv.second->wrapper.IsEmpty())
                kv.second->wrapper.Reset();
        }
    }
    dropped.clear();
    roots.clear();

    on_isolate_stop_cleanup();
}

} // namespace fibjs
