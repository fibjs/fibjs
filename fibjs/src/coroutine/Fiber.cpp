/*
 * Fiber.cpp
 *
 *  Created on: Jul 23, 2012
 *      Author: lion
 */

#include "object.h"
#include "Fiber.h"
#include "ifs/os.h"
#include "ifs/process.h"
#include "options.h"
#include "EventEmitter.h"

namespace fibjs {

// Cap on parked JS worker fibers kept per isolate after a concurrency burst.
// 256 was measured at ~146 MB VA / ~8 MB RSS / ~1000 VMAs left behind after
// a 400-fiber burst; 16 keeps the same burst at ~7 MB VA while a repeat burst
// only pays ~2 ms for creating the extra worker fibers.  Applications can
// still raise it at runtime through coroutine.spareFibers.
#define MAX_IDLE 16

int32_t g_spareFibers = MAX_IDLE;
static exlib::fiber_local<JSFiber*> s_current;

// Named, not a lambda at the call site: removeWait() matches an entry by
// (wake, ctx) and two identical lambda expressions are two different functions
// (see Isolate::WaitEntry).
static void wake_join(void* ctx)
{
    // Unblocks the joiner; join() reports the timeout itself by asking the
    // isolate whether it is terminating.
    ((JSFiber*)ctx)->m_quit.set();
}

void JSFiber::FiberProcRunJavascript(void* p)
{
    result_t hr;
    Isolate* isolate = (Isolate*)p;

    {
        Runtime rtForThread(isolate);
        v8::Locker locker(isolate->m_isolate);
        v8::Isolate::Scope isolate_scope(isolate->m_isolate);

        v8::HandleScope handle_scope(isolate->m_isolate);
        v8::Context::Scope context_scope(isolate->m_context.Get(isolate->m_isolate));

        isolate->m_idleFibers--;
        while (1) {
            // Shutdown request: no new work may be accepted. Unwind the V8
            // scopes so Isolate::dispose_v8() can see an unentered isolate.
            if (isolate->is_stopping())
                break;

            if (!isolate->m_sem.trywait()) {
                isolate->m_idleFibers++;
                if (isolate->m_idleFibers > g_spareFibers) {
                    isolate->m_idleFibers--;
                    break;
                }

                {
                    v8::Unlocker unlocker(isolate->m_isolate);
                    isolate->m_sem.wait();
                }

                isolate->m_idleFibers--;

                if (isolate->is_stopping())
                    break;
            }

            // Keep a spare worker fiber parked so a newly posted job always has
            // someone to run it. All these fibers live on the isolate's
            // dedicated service, so they share one OS thread.
            if (isolate->m_idleFibers == 0) {
                isolate->m_currentFibers++;
                isolate->m_idleFibers++;

                // The worker detaches m_jsService before joining its job
                // fibers; there is no service to create a spare fiber on once
                // teardown has started.
                if (isolate->m_jsService)
                    exlib::Service::CreateFiber(isolate->m_jsService, FiberProcRunJavascript, isolate, stack_size * 1024, "JSFiber");
            }

            {
                v8::HandleScope handle_scope(isolate->m_isolate);

                AsyncEvent* ae = (AsyncEvent*)isolate->m_urgentJobs.getHead();

                if (!ae) {
                    // Pump due V8 foreground tasks before dispatching the next
                    // JS job.  Their wake is delivered by a helper thread; when
                    // that thread is delayed (slow CI runners, VM stalls) a
                    // queued job with a later deadline must not overtake a
                    // foreground task that is already due.
                    isolate->RunMessageLoopTasks();

                    // The pump may have queued microtasks as urgent jobs; pick
                    // them ahead of the regular jobs below.
                    ae = (AsyncEvent*)isolate->m_urgentJobs.getHead();
                    if (!ae)
                        ae = (AsyncEvent*)isolate->m_jobs.getHead();
                }

                // A wakeup can arrive without a task (shutdown broadcast or a
                // spurious semaphore post). Never dereference a null task.
                if (!ae) {
                    if (isolate->is_stopping())
                        break;
                    continue;
                }

                hr = ae->js_invoke();
            }

            isolate->RunMessageLoopTasks();
            isolate->Unref(hr);
        }

        isolate->m_currentFibers--;
    }

    isolate->m_isolate->DiscardThreadSpecificMetadata();
}

void JSFiber::start(bool urgent)
{
    Isolate* isolate = holder();

    // terminate 后严格封死：不再创建/调度新的用户态 JSFiber。
    // 此时 JS 已不会被正常调度，安静放弃本次调度（释放 New() 捕获的 V8 引用，不抛异常、不打日志），
    // 避免 isolate 收尾期间再产生新的 JS 执行上下文、holder 登记与 isolate ref。
    // 注意：这里不封 Isolate::sync()/post_task()，那是收尾清理（释放 hold、关闭句柄）赖以执行的通道。
    // 这是结构性兜底：JS 侧的 fiber 创建入口（coroutine.start / new Fiber / process.nextTick /
    // EventEmitter 多监听器分派）已有各自的 is_terminating() 点状检查，因此本门闩没有独立的
    // JS 可观测用例（停用它后现有 terminate 用例仍全绿，已实测），仅与点状检查叠加生效。
    if (isolate->is_terminating()) {
        clear();
        return;
    }

    Ref();
    auto func = [this]() -> result_t {
        return js_invoke();
    };

    if (urgent)
        isolate->sync_urgent(func);
    else
        isolate->sync(func);
}

result_t JSFiber::join()
{
    if (!m_quit.isSet()) {
        Isolate::LeaveJsScope _rt(holder());

        // The joiner is parked until the target fiber finishes; a teardown has to
        // complete that wait, because the target will never finish once its
        // isolate stops (see Isolate::WaitEntry). The isolate is already cached
        // by the LeaveJsScope above (it resolved holder() on the way in), so this
        // still names the owning isolate.
        Isolate* isolate = holder();

        // A refused registration means the isolate is past its wake round: the
        // target will not finish either, so do not park (join() reports the
        // timeout below either way).
        if (isolate && isolate->addWait({ wake_join, "join", this })) {
            m_quit.wait();
            isolate->removeWait({ wake_join, "join", this });
        } else if (!isolate) {
            m_quit.wait();
        }

        return _rt.is_terminating() ? result_t::timeout() : result_t();
    }

    return result_t();
}

save_method_name::save_method_name(const char* name)
{
    m_fb = JSFiber::current();

    m_name = m_fb->m_native_name;
    m_fb->m_native_name = name;
}

save_method_name::~save_method_name()
{
    m_fb->m_native_name = m_name;
}

result_t JSFiber::get_id(int64_t& retVal)
{
    retVal = m_id;
    return result_t();
}

result_t JSFiber::get_stack(exlib::string& retVal)
{
    if (JSFiber::current() == this)
        retVal = traceInfo(holder()->m_isolate, 300);
    else {
        exlib::string str;

        if (m_native_name) {
            str = "    at ";
            str += m_native_name;
            str += " (native code)";
        }

        if (m_c_entry_fp_ && m_handler_) {
            exlib::string str1 = traceInfo(holder()->m_isolate, 300, m_c_entry_fp_, m_handler_);
            if (!str1.empty()) {
                if (m_native_name)
                    str += '\n';
                str += str1;
            }
        }

        retVal = str;
    }

    return result_t();
}

result_t JSFiber::get_stack_usage(int32_t& retVal)
{
    if (JSFiber::current() == this) {
        V8FrameInfo _fi = save_fi(holder()->m_isolate);
        if (_fi.entry_fp)
            retVal = (int32_t)(m_bind_thread->stack_start() - (intptr_t)_fi.entry_fp);
        else
            retVal = 0;
    } else if (m_bind_thread)
        retVal = (int32_t)(m_bind_thread->stack_start() - (intptr_t)m_c_entry_fp_);
    else
        retVal = 0;

    return result_t();
}

JSFiber* JSFiber::current()
{
    return s_current;
}

// Handle unhandled promise rejections left when the outermost JS scope exits.
// Aligns with node >= 15: when a promise has no handler and process has no
// 'unhandledRejection' listener, log the error and terminate the process with
// exit code 1 (skipping 'beforeExit'). When a listener exists, dispatch the
// event with (reason, promise) instead and keep running.
static void handleUnhandledPromiseRejections(Isolate* isolate,
    std::vector<std::pair<v8::Global<v8::Value>, v8::Global<v8::Value>>>&& errors)
{
    // std::function requires a copyable callable, so share the move-only
    // error list through a shared_ptr.
    auto pErrors = std::make_shared<std::vector<std::pair<v8::Global<v8::Value>, v8::Global<v8::Value>>>>(std::move(errors));

    isolate->sync([isolate, pErrors]() {
        if (isolate->is_terminating() || isolate->m_isolate->IsExecutionTerminating())
            return;

        JSFiber::EnterJsScope s;
        v8::Local<v8::Object> processModule = process_base::class_info().getModule(isolate);
        JSTrigger t(isolate->m_isolate, processModule);

        int32_t count = 0;
        t.listenerCount("unhandledRejection", count);

        if (count > 0) {
            for (auto& e : *pErrors) {
                v8::Local<v8::Value> args[2] = {
                    e.second.Get(isolate->m_isolate),
                    e.first.Get(isolate->m_isolate)
                };
                bool r;
                emit_js_object(isolate, processModule, "unhandledRejection", args, 2, r);
            }
            return;
        }

        for (auto& e : *pErrors) {
            v8::Local<v8::Value> reason = e.second.Get(isolate->m_isolate);
            if (reason->IsNativeError())
                errorLog(GetException(reason, false, true));
            else
                errorLog(isolate->toString(reason));
        }

        // Worker isolate crash semantics (propagating the error to the master)
        // belong to the deferred D2 work; here we keep the log-only behavior.
        if (!isolate->m_parent_worker)
            process_base::exit(1);

    });
}

result_t JSFiber::js_invoke()
{
    EnterJsScope s(this);
    v8::Local<v8::Value> retVal;

    size_t i;
    Isolate* isolate = holder();
    std::vector<v8::Local<v8::Value>> argv;
    v8::Local<v8::Function> func = m_func.Get(isolate->m_isolate);
    v8::Local<v8::Object> pThis = m_this.Get(isolate->m_isolate);

    argv.resize(m_argv.size());
    for (i = 0; i < m_argv.size(); i++)
        argv[i] = m_argv[i].Get(isolate->m_isolate);

    clear();

    if (isolate->is_terminating() || isolate->m_isolate->IsExecutionTerminating() || func.IsEmpty()) {
        Unref();
        return result_t();
    }

    if (pThis.IsEmpty())
        pThis = v8::Object::New(isolate->m_isolate);

    retVal = func->Call(isolate->context(), pThis, (int32_t)argv.size(), argv.data()).FromMaybe(v8::Local<v8::Value>());
    if (!IsEmpty(retVal))
        m_result.Reset(isolate->m_isolate, retVal);

    Unref();

    return result_t();
}

void JSFiber::pin_wrapper()
{
    // object_base keeps the wrapper in a weak handle, so a GC between two
    // coroutine.current() calls would drop it and recreate a *different* object
    // later (losing the properties JS stored on the fiber object).  Pinning the
    // wrapper once per fiber keeps its identity stable for the fiber's whole
    // lifetime; the previous implementation re-wrapped and re-pinned it on
    // every JS job (EnterJsScope), which showed up per job on the hot path.
    if (m_fiber_wrapper.IsEmpty()) {
        Isolate* isolate = holder();
        m_fiber_wrapper.Reset(isolate->m_isolate, wrap(isolate));
    }
}

JSFiber::EnterJsScope::EnterJsScope(JSFiber* fb)
    : m_hr(0)
    , m_pFiber(fb)
{
    if (fb == NULL)
        m_pFiber = new JSFiber();

    s_current = m_pFiber;
    m_pFiber->m_bind_thread = exlib::Thread_base::current();

    Isolate* isolate = m_pFiber->holder();

    if (isolate->m_jsService)
        isolate->check_js_thread();

    isolate->m_fibers.putTail(m_pFiber);
    isolate->m_js_scope_depth++;
}

JSFiber::EnterJsScope::~EnterJsScope()
{
    Isolate* isolate = m_pFiber->holder();

    isolate->RunMicrotasks(Isolate::MicrotaskCheckpointReason::kJsScopeLeave);

    // Terminate 竞态：worker.terminate() 的硬中断（TerminateExecution）会让 TryCatch
    // 捕获到 V8 的终止异常，但 isolate 已处于终止态，GetException 拿不到异常对象
    // （空句柄）会 fallback 成 "Unknown error." 并 errorLog 打印，属于噪音。
    // 终止态下 worker 本就按 exitCode 1 静默退出（不产生 error 事件），跳过上报；
    // 正常 JS 错误（非终止）路径保持不变。
    if (!isolate->is_terminating() && !isolate->m_isolate->IsExecutionTerminating())
        m_pFiber->m_message = ReportException(try_catch, m_hr, false);
    else
        m_pFiber->m_message.clear();

    // An exception that escaped a JS scope with nobody to observe it. While the
    // test tree is still running the runner's own TryCatch decides the outcome,
    // so the hook only reacts to errors raised after the summary was printed.
    if (!m_pFiber->m_message.empty())
        test_report_late_error();

    isolate->m_js_scope_depth--;

    // Only handle unhandled promise rejections when the outermost JS scope exits,
    // giving inner scopes' callers a chance to attach .catch() handlers.
    if (isolate->m_js_scope_depth == 0 && !isolate->m_promise_error.IsEmpty()) {
        v8::Local<v8::Context> _context = isolate->context();
        v8::Local<v8::Array> _promise_error = isolate->m_promise_error.Get(isolate->m_isolate);
        JSArray ks = _promise_error->GetPropertyNames(_context);
        int32_t len = ks->Length();

        std::vector<std::pair<v8::Global<v8::Value>, v8::Global<v8::Value>>> errors;
        for (int32_t i = 0; i < len; i++) {
            JSValue v = _promise_error->Get(_context, JSValue(ks->Get(_context, i)));
            if (v->IsArray()) {
                v8::Local<v8::Array> o = v.As<v8::Array>();
                v8::Local<v8::Value> promise = o->Get(_context, 0).FromMaybe(v8::Local<v8::Value>());
                v8::Local<v8::Value> reason = o->Get(_context, 1).FromMaybe(v8::Local<v8::Value>());
                if (!reason.IsEmpty())
                    errors.emplace_back(
                        v8::Global<v8::Value>(isolate->m_isolate, promise),
                        v8::Global<v8::Value>(isolate->m_isolate, reason));
            }
        }

        isolate->m_promise_error.Reset();
        isolate->m_promise_error_no = 0;

        if (!errors.empty())
            handleUnhandledPromiseRejections(isolate, std::move(errors));
    }

    m_pFiber->m_quit.set();

    m_pFiber->holder()->m_fibers.remove(m_pFiber);
    s_current = 0;
}

} /* namespace fibjs */
