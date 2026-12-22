/*
 * Http2EventQueue.cpp
 *
 * Single ordered event dispatcher for one Http2Session.
 */

#include "Http2EventQueue.h"
#include "EventEmitter.h"
#include "Fiber.h"
#include "Isolate.h"
#include "utils.h"

namespace fibjs {

// One-shot root release task used when finish() is called from a non-JS
// thread and no events remain to pump.
class Http2EventQueue::ReleaseTask : public AsyncEvent {
public:
    explicit ReleaseTask(Http2EventQueue* queue)
        : AsyncEvent(queue->m_isolate)
        , m_queue(queue)
    {
    }

    virtual result_t js_invoke() override
    {
        JSFiber::EnterJsScope s;
        if (m_queue)
            m_queue->release_all_roots_on_js();

        delete this;
        return result_t();
    }

private:
    obj_ptr<Http2EventQueue> m_queue;
};

// One-shot FIFO pump task. It runs on the owning isolate's JS thread and emits
// queued events synchronously one by one.
class Http2EventQueue::PumpTask : public AsyncEvent {
public:
    explicit PumpTask(Http2EventQueue* queue)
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
    obj_ptr<Http2EventQueue> m_queue;
};

obj_ptr<Http2EventQueue> Http2EventQueue::start(Isolate* isolate)
{
    if (!isolate || !isolate->m_isolate
        || isolate->is_stopping() || isolate->is_terminating())
        return nullptr;

    obj_ptr<Http2EventQueue> queue = new Http2EventQueue(isolate);
    isolate->register_event_scope(queue.get());
    return queue;
}

Http2EventQueue::Http2EventQueue(Isolate* isolate)
    : m_isolate(isolate)
    , m_registered(true)
{
}

Http2EventQueue::~Http2EventQueue()
{
    bool owning = is_owning_js_thread();
    bool v8_ok = m_isolate && m_isolate->m_isolate && !m_isolate->is_v8_disposed();

    bool registered;
    std::deque<Item> items;
    {
        std::lock_guard<std::mutex> lock(m_lock);
        registered = m_registered;
        m_registered = false;
        m_cancelled = true;
        items.swap(m_queue);
        m_pending = 0;
    }
    if (!items.empty()) {
        bool can_reset = owning && v8_ok;
        ex_assert(can_reset);
        ex_report(can_reset,
            "Http2EventQueue queued JS error released off the owning JS thread");
        if (can_reset) {
            for (auto& item : items) {
                if (item.js_error)
                    item.js_error->Reset();
            }
        }
        items.clear();
    }

    std::map<object_base*, std::unique_ptr<Root>> roots;
    {
        std::lock_guard<std::mutex> lock(m_root_lock);
        roots.swap(m_roots);
    }
    if (!roots.empty()) {
        bool can_reset = owning && v8_ok;
        ex_assert(can_reset);
        ex_report(can_reset,
            "Http2EventQueue wrapper root released off the owning JS thread");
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

bool Http2EventQueue::is_owning_js_thread() const
{
    return m_isolate && m_isolate->m_isolate
        && Isolate::safe_current() == m_isolate;
}

result_t Http2EventQueue::enqueue(Item&& item)
{
    {
        std::lock_guard<std::mutex> lock(m_lock);
        if (m_cancelled || m_finished)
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

result_t Http2EventQueue::post(object_base* target, exlib::string ev,
    Variant* args, int32_t argCount,
    const std::function<void()>& on_done)
{
    if (!validate_native_event_args(args, argCount))
        return result_t::invalid_arg();
    if (!target)
        return result_t::invalid_arg();

    Item item;
    item.target = target;
    item.ev = std::move(ev);
    item.args.resize(argCount);
    for (int32_t i = 0; i < argCount; i++)
        item.args[i] = args[i];
    item.on_done = on_done;
    return enqueue(std::move(item));
}

result_t Http2EventQueue::post_error(object_base* target, result_t err,
    bool only_if_listened)
{
    if (!target)
        return result_t::invalid_arg();
    if (!err.failed())
        return result_t::invalid_arg();

    Item item;
    item.target = target;
    item.ev = "error";
    item.is_error = true;
    item.error = err;
    item.only_if_listened = only_if_listened;
    return enqueue(std::move(item));
}

result_t Http2EventQueue::post_error_value(object_base* target,
    v8::Local<v8::Value> err, bool only_if_listened)
{
    if (!target || err.IsEmpty())
        return result_t::invalid_arg();
    if (!is_owning_js_thread()) {
        ex_assert(false);
        ex_report(false, "Http2EventQueue::post_error_value must run on the owning JS thread");
        return result_t::invalid_call();
    }
    if (!m_isolate || !m_isolate->m_isolate || m_isolate->is_v8_disposed())
        return result_t::invalid_call();

    Item item;
    item.target = target;
    item.ev = "error";
    item.is_error = true;
    item.only_if_listened = only_if_listened;
    item.js_error = std::make_unique<v8::Global<v8::Value>>();
    item.js_error->Reset(m_isolate->m_isolate, err);
    return enqueue(std::move(item));
}

result_t Http2EventQueue::schedule_pump()
{
    Isolate* isolate = nullptr;
    {
        std::lock_guard<std::mutex> lock(m_lock);
        if (m_cancelled || m_pumping || m_pump_scheduled || m_queue.empty())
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
        std::lock_guard<std::mutex> lock(m_lock);
        if (m_pump_scheduled)
            m_pump_scheduled = false;
        return result_t::invalid_call();
    }
    return result_t();
}

result_t Http2EventQueue::deliver(Item& item)
{
    Isolate* isolate = m_isolate;
    if (!isolate || !isolate->m_isolate
        || isolate->is_stopping() || isolate->is_terminating()
        || isolate->m_isolate->IsExecutionTerminating())
        return result_t();

    obj_ptr<object_base> target = item.target;
    if (!target || !target->hasJSHandle())
        return result_t();

    exlib::string ev_name = item.is_error ? "error" : item.ev;
    if (!target->canEmit(ev_name))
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
        if (item.js_error) {
            v8::Global<v8::Value>& g = *item.js_error;
            argv.push_back(v8::Local<v8::Value>::New(isolate->m_isolate, g));
        } else {
            argv.push_back(FillError(item.error));
        }
    } else {
        argv.resize(item.args.size());
        for (size_t i = 0; i < item.args.size(); i++)
            argv[i] = item.args[i];
    }

    bool retVal = false;
    return target->emit(ev_name, argv.data(), (int32_t)argv.size(), retVal);
}

void Http2EventQueue::drain_on_js()
{
    obj_ptr<Http2EventQueue> self = this;

    {
        std::lock_guard<std::mutex> lock(m_lock);
        m_pump_scheduled = false;
        m_pumping = true;
    }

    bool reschedule = false;
    for (;;) {
        Item item;
        obj_ptr<object_base> target;
        {
            std::lock_guard<std::mutex> lock(m_lock);
            if (m_cancelled) {
                m_pumping = false;
                break;
            }
            if (m_queue.empty()) {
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
            target = item.target;
        }

        bool is_close = !item.is_error && item.ev == "close";
        result_t hr = deliver(item);

        // A JS-error payload owns a v8::Global and must be released on the
        // owning JS thread after dispatch.
        if (item.js_error) {
            item.js_error->Reset();
            item.js_error.reset();
        }

        std::function<void()> done = std::move(item.on_done);
        if (done)
            done();

        {
            std::lock_guard<std::mutex> lock(m_lock);
            if (m_pending > 0)
                --m_pending;
        }

        // The close event is the last event for a target: release its wrapper
        // root after close listeners (and onCloseEmitted) have finished.
        if (is_close && target)
            release_root(target);

        if (hr.failed()) {
            // A listener threw or an unhandled error set a V8 exception. Stop
            // using V8 in this task and deliver remaining events in a new one.
            {
                std::lock_guard<std::mutex> lock(m_lock);
                m_pumping = false;
            }
            reschedule = true;
            break;
        }
    }

    maybe_release_all_roots();
    if (reschedule)
        schedule_pump();
}

void Http2EventQueue::finish()
{
    {
        std::lock_guard<std::mutex> lock(m_lock);
        if (m_finished)
            return;
        m_finished = true;
    }

    schedule_pump();
    maybe_release_all_roots();
}

bool Http2EventQueue::ensure_root(object_base* target)
{
    if (!target || !is_owning_js_thread())
        return false;
    if (!m_isolate || !m_isolate->m_isolate || m_isolate->is_v8_disposed())
        return false;
    if (m_isolate->is_stopping() || m_isolate->is_terminating())
        return false;

    {
        std::lock_guard<std::mutex> lock(m_lock);
        if (m_cancelled || m_finished)
            return false;
    }

    if (!target->hasJSHandle())
        return false;

    std::lock_guard<std::mutex> lock(m_root_lock);
    if (m_roots.find(target) != m_roots.end())
        return true;

    v8::Local<v8::Object> wrapper = target->wrap(m_isolate);
    if (wrapper.IsEmpty())
        return false;

    std::unique_ptr<Root> root(new Root());
    root->target = target;
    root->wrapper.Reset(m_isolate->m_isolate, wrapper);
    m_roots.emplace(target, std::move(root));
    return true;
}

void Http2EventQueue::release_root(object_base* target)
{
    if (!target)
        return;
    if (!is_owning_js_thread()) {
        ex_assert(false);
        ex_report(false, "Http2EventQueue::release_root must run on the owning JS thread");
        return;
    }

    std::unique_ptr<Root> root;
    {
        std::lock_guard<std::mutex> lock(m_root_lock);
        auto it = m_roots.find(target);
        if (it == m_roots.end())
            return;
        root = std::move(it->second);
        m_roots.erase(it);
    }

    if (root && !root->wrapper.IsEmpty() && m_isolate && m_isolate->m_isolate
        && !m_isolate->is_v8_disposed())
        root->wrapper.Reset();
}

void Http2EventQueue::maybe_release_all_roots()
{
    Isolate* isolate = m_isolate;
    bool direct = false;
    bool schedule = false;

    {
        std::lock_guard<std::mutex> lock(m_lock);
        if (!m_finished || m_cancelled || m_pending != 0 || m_release_scheduled)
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
        release_all_roots_on_js();
    } else if (schedule) {
        ReleaseTask* task = new ReleaseTask(this);
        if (!isolate->post_task(task)) {
            delete task;
            std::lock_guard<std::mutex> lock(m_lock);
            m_release_scheduled = false;
        }
    }
}

void Http2EventQueue::release_all_roots_on_js()
{
    if (!is_owning_js_thread()) {
        ex_assert(false);
        ex_report(false, "Http2EventQueue root release must run on the owning JS thread");
        return;
    }

    {
        std::lock_guard<std::mutex> lock(m_lock);
        m_release_scheduled = false;
    }

    std::map<object_base*, std::unique_ptr<Root>> roots;
    {
        std::lock_guard<std::mutex> lock(m_root_lock);
        roots.swap(m_roots);
    }

    if (m_isolate && m_isolate->m_isolate && !m_isolate->is_v8_disposed()) {
        for (auto& kv : roots) {
            if (kv.second && !kv.second->wrapper.IsEmpty())
                kv.second->wrapper.Reset();
        }
    }
    roots.clear();
}

void Http2EventQueue::cancel_on_isolate_stop()
{
    std::deque<Item> dropped;
    std::map<object_base*, std::unique_ptr<Root>> roots;

    {
        std::lock_guard<std::mutex> lock(m_lock);
        m_cancelled = true;
        m_finished = true;
        m_pump_scheduled = false;
        m_pumping = false;
        m_release_scheduled = false;
        m_registered = false;
        m_pending = 0;
        dropped.swap(m_queue);
    }
    {
        std::lock_guard<std::mutex> lock(m_root_lock);
        roots.swap(m_roots);
    }

    bool v8_ok = m_isolate && m_isolate->m_isolate && !m_isolate->is_v8_disposed();
    bool owning = is_owning_js_thread();
    ex_assert(owning || !v8_ok);
    ex_report(owning || !v8_ok,
        "Http2EventQueue cancel released JS handles off the owning JS thread");
    if (owning && v8_ok) {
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
}

} // namespace fibjs
