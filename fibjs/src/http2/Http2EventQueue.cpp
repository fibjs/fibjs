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

obj_ptr<Http2EventQueue> Http2EventQueue::start(Isolate* isolate)
{
    obj_ptr<Http2EventQueue> queue = new Http2EventQueue(isolate);
    if (!queue->register_sink())
        return nullptr;
    return queue;
}

Http2EventQueue::Http2EventQueue(Isolate* isolate)
    : EventQueueBase(isolate, /*drop_on_schedule_failure=*/false,
          /*require_owning_for_pending_items=*/true)
{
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
    return enqueue_item(std::move(item));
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
    return enqueue_item(std::move(item));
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
    return enqueue_item(std::move(item));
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

result_t Http2EventQueue::dispatch_item(Item& item)
{
    bool is_close = !item.is_error && item.ev == "close";
    result_t hr = deliver(item);

    // A JS-error payload owns a v8::Global and must be released on the owning
    // JS thread after dispatch.
    if (item.js_error) {
        item.js_error->Reset();
        item.js_error.reset();
    }

    std::function<void()> done = std::move(item.on_done);
    if (done)
        done();

    complete_item();

    // The close event is the last event for a target: release its wrapper
    // root after close listeners have finished.
    if (is_close && item.target)
        release_root_impl(item.target);

    return hr;
}

void Http2EventQueue::on_pump_finished()
{
    maybe_release_all_roots(false);
}

void Http2EventQueue::finish()
{
    if (!set_finished())
        return;

    schedule_pump();
    maybe_release_all_roots(false);
}

bool Http2EventQueue::ensure_root(object_base* target)
{
    return ensure_root_impl(target, true);
}

} // namespace fibjs
