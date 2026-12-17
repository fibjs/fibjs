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
#include "v8/src/objects/promise-inl.h"
#include "v8_api.h"

#include "AsyncCall.h"
#include "Isolate.h"
#include "Fiber.h"
#include "Runtime.h"

using namespace v8;

namespace fibjs {

namespace {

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

    if ((m_module_evaluating > 0 || m_eval_evaluating > 0)
        && allow_same_turn_reentry
        && m_allow_module_evaluation_microtasks == 0)
        return;

    bool dispatched = false;
    do {
        bool inline_first_task = allow_same_turn_reentry && queue->size_ == 1 && m_urgentJobs.empty() && m_jobs.empty();

        // Dispatch tasks that cannot be run immediately to fibers first. The
        // fast inline path is only used while the JS job queues are empty;
        // otherwise it can let a promise chain overtake already queued events.
        for (intptr_t i = inline_first_task ? 1 : 0; i < queue->size_; i++) {
            dispatched = true;
            m_pending_microtasks.fetch_add(1, std::memory_order_acq_rel);
            i::Address _task = queue->ring_buffer_[(i + queue->start_) % queue->capacity_];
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
    if (!dispatched && m_pending_microtasks.load(std::memory_order_acquire) == 0)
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
