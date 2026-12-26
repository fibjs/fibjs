/*
 * microtask-queue.cpp
 *
 *  Created on: Sep 16, 2024
 *      Author: lion
 */

#include "v8-internal.h"
#include "v8-microtask-queue.h"
#include "v8/src/base/macros.h"

#define private public
#include "v8/src/execution/microtask-queue.h"
#undef private

#include "v8.h"
#include "libplatform/libplatform.h"
#include "exlib/include/qstring.h"
#include "v8/src/api/api-inl.h"
#include "v8/src/objects/contexts-inl.h"
#include "v8/src/objects/js-function-inl.h"
#include "v8/src/objects/js-generator-inl.h"
#include "v8/src/objects/promise-inl.h"
#include "v8/src/objects/source-text-module-inl.h"
#include "v8_api.h"
#include "ModuleEvalState.h"

#include "AsyncCall.h"
#include "Isolate.h"
#include "Fiber.h"
#include "Runtime.h"

#include <mutex>
#include <unordered_map>

using namespace v8;

namespace fibjs {

namespace {

// The map is global across isolates, but every critical section is a short
// in-memory lookup/move (V8 Global destructors run after unlocking).
exlib::spinlock s_eval_module_scopes_lock;
std::unordered_map<Isolate*, std::vector<std::vector<v8::Global<v8::Module>>>> s_eval_module_scopes;

class MicrotaskPendingGuard {
public:
    explicit MicrotaskPendingGuard(std::atomic<int32_t>& pending)
        : m_pending(pending)
    {
    }

    ~MicrotaskPendingGuard()
    {
        m_pending.fetch_sub(1, std::memory_order_acq_rel);
    }

private:
    std::atomic<int32_t>& m_pending;
};

// A microtask that would resume or finish a top-level-await module belonging
// to an evaluation graph currently inside v8::Module::Evaluate().
bool IsModuleEvaluationMicrotask(Isolate* fib_isolate, v8::Isolate* v8_isolate,
    i::Isolate* isolate, i::Address raw_task)
{
    i::Tagged<i::Object> task_obj(raw_task);
    if (!i::IsPromiseReactionJobTask(task_obj))
        return false;

    i::Tagged<i::PromiseReactionJobTask> job = i::Cast<i::PromiseReactionJobTask>(task_obj);
    i::Tagged<i::HeapObject> handler_obj = job->handler();
    if (!i::IsJSFunction(handler_obj))
        return false;

    i::Tagged<i::JSFunction> handler = i::Cast<i::JSFunction>(handler_obj);
    i::Tagged<i::SharedFunctionInfo> sfi = handler->shared();

    auto is_sfi = [isolate, sfi](i::RootIndex root_index) {
        return sfi == i::Cast<i::SharedFunctionInfo>(isolate->root(root_index));
    };
    bool is_module_done = is_sfi(i::RootIndex::kSourceTextModuleExecuteAsyncModuleFulfilledSFI)
        || is_sfi(i::RootIndex::kSourceTextModuleExecuteAsyncModuleRejectedSFI);
    bool is_await_resume = !is_module_done
        && (is_sfi(i::RootIndex::kAsyncFunctionAwaitResolveClosureSharedFun)
            || is_sfi(i::RootIndex::kAsyncFunctionAwaitRejectClosureSharedFun));

    if (!is_module_done && !is_await_resume)
        return false;

    i::Tagged<i::Context> context = handler->context();
    i::Address target_ptr;

    if (is_module_done) {
        i::Tagged<i::Object> module_obj = context->GetNoCell(
            i::SourceTextModule::ExecuteAsyncModuleContextSlots::kModule);
        if (!i::IsSourceTextModule(module_obj))
            return false;
        target_ptr = module_obj.ptr();
    } else {
        // AsyncFunctionAwait* closures carry the async function object in the
        // context extension; for a module it is the module's code object.
        i::Tagged<i::Object> extension = context->extension();
        if (!i::IsJSAsyncFunctionObject(extension))
            return false;
        target_ptr = extension.ptr();
    }

    std::lock_guard<exlib::spinlock> guard(s_eval_module_scopes_lock);
    auto it = s_eval_module_scopes.find(fib_isolate);
    if (it == s_eval_module_scopes.end())
        return false;

    for (auto& scope : it->second) {
        for (auto& global : scope) {
            v8::Local<v8::Module> module = global.Get(v8_isolate);
            if (module.IsEmpty())
                continue;

            i::DirectHandle<i::Module> mod_handle = v8::Utils::OpenDirectHandle(*module);
            if (is_module_done) {
                if ((*mod_handle).ptr() == target_ptr)
                    return true;
            } else if (i::IsSourceTextModule(*mod_handle)
                && i::Cast<i::SourceTextModule>(*mod_handle)->code().ptr() == target_ptr) {
                return true;
            }
        }
    }

    return false;
}

}

void PushEvalModuleScope(Isolate* isolate,
    std::vector<v8::Global<v8::Module>>&& modules)
{
    std::lock_guard<exlib::spinlock> guard(s_eval_module_scopes_lock);
    s_eval_module_scopes[isolate].emplace_back(std::move(modules));
}

void PopEvalModuleScope(Isolate* isolate)
{
    std::vector<v8::Global<v8::Module>> popped;
    {
        std::lock_guard<exlib::spinlock> guard(s_eval_module_scopes_lock);
        auto it = s_eval_module_scopes.find(isolate);
        if (it == s_eval_module_scopes.end())
            return;
        auto& scopes = it->second;
        if (scopes.empty())
            return;
        popped = std::move(scopes.back());
        scopes.pop_back();
        if (scopes.empty())
            s_eval_module_scopes.erase(it);
    }
}

void Isolate::RunMicrotasks(MicrotaskCheckpointReason reason)
{
    bool allow_same_turn_reentry = (reason == MicrotaskCheckpointReason::kJsScopeLeave);
    i::Isolate* _isolate = reinterpret_cast<i::Isolate*>(m_isolate);
    i::MicrotaskQueue* queue = _isolate->default_microtask_queue();

    if (is_stopping() || is_terminating() || m_isolate->IsExecutionTerminating()) {
        queue->size_ = 0;
        return;
    }

    // V8's InnerModuleEvaluation() is a synchronous DFS: no job may resume or
    // complete a top-level-await module until Evaluate() returns and every
    // ancestor module has been transitioned to kEvaluatingAsync.  Defer all
    // microtasks while a module graph is being evaluated, except explicit
    // promise waits (Isolate::await).  Those waits still need their own
    // reactions to run, so the dispatch below keeps only module-evaluation
    // jobs queued and runs everything else.
    bool eval_active = (m_module_evaluating > 0 || m_eval_evaluating > 0);
    if (eval_active && m_allow_module_evaluation_microtasks == 0)
        return;

    bool dispatched = false;
    auto dispatch_task = [this, _isolate](i::Address _task) {
        m_pending_microtasks.fetch_add(1, std::memory_order_acq_rel);
        sync_urgent([addr = api_internal::GlobalizeReference(_isolate, _task), this, _isolate]() {
            JSFiber::EnterJsScope s;
            MicrotaskPendingGuard pending_guard(m_pending_microtasks);

            if (is_terminating() || m_isolate->IsExecutionTerminating()) {
                api_internal::DisposeGlobal(addr);
                return;
            }

            std::unique_ptr<i::MicrotaskQueue> queue = i::MicrotaskQueue::New(_isolate);
            queue->EnqueueMicrotask(i::Cast<i::Microtask>(i::Tagged<i::Object>(*addr)));

            std::optional<v8::MicrotasksScope> microtasks_scope;
            m_microtaskDepth++;
            queue->RunMicrotasks(_isolate);
            m_microtaskDepth--;

            api_internal::DisposeGlobal(addr);

        });
    };
    do {
        if (eval_active) {
            intptr_t size = queue->size_;
            intptr_t start = queue->start_;
            intptr_t capacity = queue->capacity_;
            intptr_t kept = 0;

            for (intptr_t i = 0; i < size; i++) {
                i::Address _task = queue->ring_buffer_[(i + start) % capacity];

                if (IsModuleEvaluationMicrotask(this, m_isolate, _isolate, _task)) {
                    queue->ring_buffer_[(kept + start) % capacity] = _task;
                    kept++;
                    continue;
                }

                dispatched = true;
                dispatch_task(_task);
            }

            queue->size_ = kept;
            break;
        }

        bool inline_first_task = allow_same_turn_reentry && queue->size_ == 1 && m_urgentJobs.empty() && m_jobs.empty();

        // Dispatch tasks that cannot be run immediately to fibers first. The
        // fast inline path is only used while the JS job queues are empty;
        // otherwise it can let a promise chain overtake already queued events.
        for (intptr_t i = inline_first_task ? 1 : 0; i < queue->size_; i++) {
            dispatched = true;
            i::Address _task = queue->ring_buffer_[(i + queue->start_) % queue->capacity_];
            dispatch_task(_task);
        }

        if (inline_first_task) {
            // Run the first microtask directly in the current context
            if (queue->size_ > 0) {
                if (is_terminating() || m_isolate->IsExecutionTerminating()) {
                    queue->size_ = 0;
                    return;
                }

                queue->size_ = 1;
                m_microtaskDepth++;
                queue->RunMicrotasks(_isolate);
                m_microtaskDepth--;
            }
        } else
            queue->size_ = 0;

    } while (m_isolate->HasPendingBackgroundTasks()
        && v8::platform::PumpMessageLoop(g_default_platform, m_isolate, v8::platform::MessageLoopBehavior::kWaitForWork));

    // V8's MicrotaskQueue::PerformCheckpointInternal clears the kept-objects
    // list unconditionally after every microtask checkpoint, including one
    // with an empty queue.  Without this, the target of every WeakRef (the
    // constructor itself calls AddToKeptObjects) stays strongly rooted until
    // an unrelated microtask happens to be dispatched through the sync_urgent
    // path above.  When microtasks are dispatched to fibers,
    // m_pending_microtasks tracks the whole checkout; each fiber's EnterJsScope
    // destructor runs its checkpoint after the guard has decremented the
    // counter, so the last microtask clears the kept objects once the batch is
    // complete.  Clear for kRegularCheckpoint as well: fibers suspend and wait
    // (for example on a sync await) after running this checkpoint, and the
    // Node-equivalent turn must release WeakRef targets before the fiber
    // resumes.
    if (!dispatched && m_pending_microtasks.load(std::memory_order_acquire) == 0
        && queue->size_ == 0)
        _isolate->ClearKeptObjects();
}

void Isolate::RunMessageLoopTasks()
{
    bool need_pump = m_need_task_pump.load(std::memory_order_acquire);
    if (!need_pump && !has_due_v8_foreground_tasks(this))
        return;

    if (is_stopping() || m_isolate->IsExecutionTerminating())
        return;

    // Microtasks are dispatched to urgent jobs; let them run before pumping
    // foreground tasks so a task never overtakes the pending checkpoint.
    if (!m_urgentJobs.empty())
        return;

    // Clear before pumping so a task posted concurrently (or by one of the
    // tasks below) sets the flag again and is not lost.
    m_need_task_pump.store(false, std::memory_order_release);

    JSFiber::EnterJsScope s;
    i::Isolate* _isolate = reinterpret_cast<i::Isolate*>(m_isolate);

    while (!is_stopping() && !m_isolate->IsExecutionTerminating()
        && v8::platform::PumpMessageLoop(g_default_platform, m_isolate,
            v8::platform::MessageLoopBehavior::kDoNotWait)) {
        bool has_microtasks = _isolate->default_microtask_queue()->size_ > 0;
        RunMicrotasks(MicrotaskCheckpointReason::kRegularCheckpoint);

        if (has_microtasks) {
            // The microtasks were handed off to urgent jobs.  Stop pumping and
            // let the event loop drain them before running further tasks.
            m_need_task_pump.store(true, std::memory_order_release);
            break;
        }
    }
}
}
