/**
 * @author richardo2016@gmail.com
 * @email richardo2016
 * @create date 2021-04-11 19:01:26
 * @modify date 2021-04-11 19:01:26
 *
 * @desc fibjs's Isolate implementation
 */

#include "object.h"
#include "options.h"
#include "ifs/v8.h"
#include "ifs/global.h"
#include "ifs/Event.h"
#include "ifs/HttpResponse.h"
#include "SecureContext.h"
#include "HttpClient.h"
#include "SandBox.h"
#include "TTYStream.h"
#include "EventEmitter.h"
#include "EventScope.h"
#include "PerformanceObserver.h"
#include "Fiber.h"
#include "MessagePort.h"
#include "Worker.h"
#include "process_signal.h"

#include "libplatform/libplatform.h"
#include "v8/src/execution/isolate.h"
#include <algorithm>
#include <cstdarg>
#include <ctype.h>
#include <map>
#include <uv/include/uv.h>

using namespace v8;

namespace fibjs {

static bool isolate_trace_enabled()
{
    static bool s = env_flag("FIBJS_ISOLATE_TRACE", false);

    return s;
}

// Case-insensitive whole-word compare. strcasecmp() is POSIX-only, and this has
// to build on Windows too.
static bool flag_is(const char* value, const char* word)
{
    while (*value && *word) {
        if (tolower((unsigned char)*value) != *word)
            return false;
        value++;
        word++;
    }

    return !*value && !*word;
}

bool env_flag(const char* name, bool default_value)
{
    exlib::string value;

    if (!get_env(name, value) || value.empty())
        return default_value;

    const char* s = value.c_str();

    if (flag_is(s, "1") || flag_is(s, "true")
        || flag_is(s, "yes") || flag_is(s, "on"))
        return true;

    if (flag_is(s, "0") || flag_is(s, "false")
        || flag_is(s, "off") || flag_is(s, "no"))
        return false;

    // A configuration warning, not trace output: isolate_trace_enabled() calls
    // this function, so warning through isolate_trace() would re-enter the
    // static it is initializing.
    fprintf(stderr, "[isolate] ignoring %s=%.64s: expected 1/true/yes/on or 0/false/off/no\n",
        name, s);
    fflush(stderr);

    return default_value;
}

void isolate_trace(const char* fmt, ...)
{
    if (!isolate_trace_enabled())
        return;

    va_list ap;
    va_start(ap, fmt);
    fprintf(stderr, "[isolate] ");
    vfprintf(stderr, fmt, ap);
    va_end(ap);
    fprintf(stderr, "\n");
    fflush(stderr);
}

void Isolate::begin_stop()
{
    int32_t expected = (int32_t)State::Running;

    if (m_state.compare_exchange_strong(expected, (int32_t)State::Quiescing)) {
        isolate_trace("begin_stop %p", this);
    }
}

void Isolate::wake_idle_fibers(int32_t count)
{
    if (count < 1)
        count = 1;
    if (count > 512)
        count = 512;

    for (int32_t i = 0; i < count; i++)
        m_sem.post();
}

// Defined in src/net/dns_cares.cpp: releases the per-isolate default resolver
// (and its c-ares channel) when the worker is torn down.
void dns_cares_cleanup_isolate(Isolate* isolate);

void Isolate::release_shell_resources()
{
    // Event scopes hold v8::Global wrapper roots. Reset them while V8 is still
    // alive; no job fiber can run anymore after the JS service stop handshake.
    cancel_active_event_scopes();

    // Cross-isolate strong references first: clearing them can delete the
    // child-side Worker/MessagePort objects, which may still need V8.
    m_parent_port = nullptr;
    m_parent_worker = nullptr;
    m_processIpcHolder = nullptr;
    m_topSandbox = nullptr;

    m_httpclient = nullptr;
    m_ctx = nullptr;
    m_info = nullptr;

    m_channel = nullptr;
    {
        obj_ptr<Stream_base> old_stdio[3];
        m_stdioLock.lock();
        for (int32_t i = 0; i < 3; i++) {
            old_stdio[i] = m_stdio[i].load();
            m_stdio[i] = nullptr;
        }
        m_stdioLock.unlock();
    }

    m_markEntries.clear();
    m_perfObservers.clear();

    m_file_cache.clear();
    m_realpath_cache.clear();
    m_stat_cache.clear();

    // Raw pointer table only; the SandBox objects are owned by their wrappers
    // (which are detached below) or by m_topSandbox (released above).
    m_sandboxes.clear();

    // The waiters keep their own entries alive; dropping the table only makes
    // sure the shell does not keep pointing at whoever was still parked.
    {
        std::lock_guard<exlib::spinlock> lock(m_waitLock);
        m_waits.clear();
    }

    // worker_threads.getWorkers() reads the size of this set from another
    // isolate, so the teardown has to clear it under the same lock.
    {
        std::lock_guard<exlib::spinlock> lock(m_holdingLock);
        m_holdingObjects.clear();
    }

    // The queues may still hold tasks that were posted during the stop
    // handshake. They are deliberately leaked (their closures may own V8
    // state); only unlink them so the shell does not keep stale pointers.
    {
        exlib::List<exlib::linkitem> pending;
        m_jobs.getList(pending);
    }
    {
        exlib::List<exlib::linkitem> pending;
        m_urgentJobs.getList(pending);
    }
}

void Isolate::reset_shell_globals()
{
    m_context.Reset();
    m_env.Reset();
    m_global_template.Reset();
    m_pipe_fn.Reset();
    m_features.Reset();
    m_asyncIterFn.Reset();
    m_async_context_symbol.Reset();
    m_handler_key.Reset();
    m_argv.Reset();
    m_promise_error.Reset();
}

bool Isolate::dispose_v8()
{
    if (!m_isolate)
        return false;

    if (m_has_addon) {
        set_dispose_blocked(DisposeBlocked::Addon);
        isolate_trace("dispose skipped: isolate %p loaded a napi addon", (void*)this);
        return false;
    }

    if (m_activity > 0) {
        // P1: an unref()ed transaction is still in flight. Cancelling it did
        // not converge, so keep V8 for the late callback (same safe fallback
        // as an entered isolate). The shell stays a tombstone.
        set_dispose_blocked(DisposeBlocked::Activity);
        isolate_trace("dispose skipped: isolate %p still has %d active object(s)",
            (void*)this, (int32_t)m_activity);
        return false;
    }

    if (is_stopping() && m_state.load(std::memory_order_acquire) < (int32_t)State::Stopping)
        set_state(State::Stopping);

    // v8::Isolate::Dispose() aborts the process when the isolate is still
    // entered by a thread. Refuse instead: the caller keeps the isolate alive
    // (the same leak as before D1) and the worker thread stays reclaimable.
    v8::internal::Isolate* i_isolate = reinterpret_cast<v8::internal::Isolate*>(m_isolate);
    if (i_isolate->IsInUse()) {
        set_dispose_blocked(DisposeBlocked::Entered);
        isolate_trace("dispose skipped: isolate %p is still entered", (void*)m_isolate);
        return false;
    }

    set_dispose_blocked(DisposeBlocked::None);

    isolate_trace("dispose v8 %p", (void*)m_isolate);

    if (isolate_trace_enabled()) {
        size_t class_info = 0;
        for (size_t i = 0; i < m_classInfo.size(); i++) {
            if (m_classInfo[i])
                class_info++;
        }

        size_t handles, holding;
        {
            std::lock_guard<exlib::spinlock> lock(m_handleLock);
            handles = m_handleObjects.count();
        }
        {
            std::lock_guard<exlib::spinlock> lock(m_holdingLock);
            holding = m_holdingObjects.size();
        }

        isolate_trace("shell %p: sizeof=%zu classInfo=%zu sandboxes=%zu handles=%zu holding=%zu",
            (void*)this, sizeof(Isolate), class_info, m_sandboxes.size(), handles, holding);
    }

    // Free the state that belongs to this isolate only while V8 can still
    // service the Globals it owns (module map of the top sandbox, IPC holder).
    dns_cares_cleanup_isolate(this);
    clear_class_caches(this);
    release_shell_resources();

    if (isolate_trace_enabled())
        isolate_trace("shell %p after cleanup: classInfo=%zu sandboxes=%zu",
            (void*)this, m_classInfo.size(), m_sandboxes.size());

    // Unlink the GC weak list first: its nodes belong to objects that can no
    // longer be reclaimed once V8 (and thus the GC epilogue callback) is gone.
    // They are deliberately leaked; detachHandleObjects() below still drops
    // their global handles while V8 is alive.
    {
        exlib::List<exlib::linkitem> leftover;
        std::lock_guard<exlib::spinlock> lock(m_weakLock);
        m_weak.getList(leftover);
    }

    // Every wrapper that outlives the isolate must lose its v8::Global before
    // Dispose(): a later ~object_base() would otherwise destroy a Global
    // against freed V8 state.
    detachHandleObjects();

    // The shell's own Globals are the last V8 references to drop.
    reset_shell_globals();

    // DefaultPlatform::NotifyIsolateShutdown() dereferences the foreground
    // task runner unconditionally; make sure the map entry exists first.
    g_default_platform->GetForegroundTaskRunner(m_isolate, v8::TaskPriority::kUserBlocking);
    unregister_v8_platform_isolate(m_isolate, this);
    v8::platform::NotifyIsolateShutdown(g_default_platform, m_isolate);

    m_isolate->Dispose();
    m_isolate = nullptr;
    set_state(State::V8Disposed);
    isolate_trace("v8 disposed %p", (void*)this);

    return true;
}

void init_process_ipc(Isolate* isolate);

static exlib::LockedList<Isolate> s_isolates;
static exlib::atomic s_iso_id;
static exlib::atomic s_iso_count;

exlib::Service* g_main_js_service = NULL;

Isolate::SnapshotJsScope::SnapshotJsScope(Isolate* cur, bool allow_microtasks)
    : m_isolate((cur ? cur : Isolate::current()))
{
    m_fb = JSFiber::current();

    // Save old stack pointers for nested SnapshotJsScope
    m_old_c_entry_fp_ = m_fb->m_c_entry_fp_;
    m_old_handler_ = m_fb->m_handler_;

    V8FrameInfo _fi = save_fi(m_isolate->m_isolate);
    m_fb->m_c_entry_fp_ = _fi.entry_fp;
    m_fb->m_handler_ = _fi.handle;

    // V8 module evaluation is a DFS over the module graph. fibjs sync-style
    // APIs can suspend the current fiber from inside a module body; running a
    // regular checkpoint at that exact suspend point may resume a TLA
    // dependency and finish its async-module execution while the importer is
    // still kEvaluating, which trips V8's GetCycleRoot status CHECK.
    //
    // Defer this pre-suspend checkpoint during module evaluation. Explicit
    // promise waits (Isolate::await) opt back in because their caller is
    // intentionally waiting for promise reactions to make progress, e.g.
    // sync require(esm) from fibjs -e code.
    if (allow_microtasks
        && (m_isolate->m_module_evaluating == 0 && m_isolate->m_eval_evaluating == 0
            || m_isolate->m_allow_module_evaluation_microtasks > 0))
        m_isolate->RunMicrotasks(Isolate::MicrotaskCheckpointReason::kRegularCheckpoint);
}

Isolate::SnapshotJsScope::~SnapshotJsScope()
{
    // Restore old stack pointers for nested SnapshotJsScope
    m_fb->m_c_entry_fp_ = m_old_c_entry_fp_;
    m_fb->m_handler_ = m_old_handler_;

    // The fiber's own term flag covers a timeout/exit request; the isolate
    // flag covers an external terminate() whose V8 interrupt was canceled (or
    // never delivered) by the teardown closure. Re-arming here, at the
    // native->JS boundary, is what stops a fiber that woke up and returned to
    // its JavaScript.
    if ((m_fb->m_termed || m_isolate->termination_required())
        && !m_isolate->m_isolate->IsExecutionTerminating())
        m_isolate->m_isolate->TerminateExecution();
}

bool Isolate::SnapshotJsScope::is_terminating()
{
    return m_fb->m_termed || m_isolate->termination_required();
}

static void fb_GCCallback(v8::Isolate* js_isolate, v8::GCType type, v8::GCCallbackFlags flags)
{
    Isolate* isolate = Isolate::current(js_isolate);
    // A major GC can post foreground tasks (FinalizationRegistry cleanup,
    // GC jobs, ...). Ask the JS event loop to pump them once the current job
    // and its microtask checkpoint are done.
    isolate->m_need_task_pump.store(true, std::memory_order_release);

    exlib::linkitem* p;
    exlib::List<exlib::linkitem> freelist;

    while (true) {
        isolate->m_weakLock.lock();
        isolate->m_weak.getList(freelist);
        isolate->m_weakLock.unlock();

        if (freelist.empty())
            break;

        while ((p = freelist.getHead()) != 0)
            object_base::gc_delete(p);
    }
}

static void FiberProcIsolate(void* p)
{
    Isolate* isolate = (Isolate*)p;
    Runtime rtForThread(isolate);

    isolate->init();
    JSFiber::FiberProcRunJavascript(p);
}

bool Isolate::post_job(exlib::linkitem* task, exlib::LockedList<exlib::linkitem>& queue)
{
    std::lock_guard<exlib::spinlock> lock(m_jsServiceLock);

    if (is_stopping() || m_jsServiceClosed) {
        // Tombstone policy: once the isolate entered the stop protocol no
        // fiber will execute newly queued work.  Dropping the task (and
        // whatever it closes over) leaks it deliberately -- the closure may
        // hold v8::Global / obj_ptr<object_base> and deleting it after the
        // V8 isolate is disposed would run those destructors against freed
        // V8 state.  Neither running nor deleting it is safe here.
        ex_report(false, "job posted to an isolate that is stopping or disposed");
        return false;
    }

    Ref();
    queue.putTail(task);
    m_sem.post();

    return true;
}

bool Isolate::sync(std::function<void(void)> func)
{
    class SyncFunc : public AsyncEvent {
    public:
        SyncFunc(std::function<void(void)> func)
            : m_func(func)
        {
        }

        // The task is a closure run on the JS thread; it has no result to
        // report (the aggregation callers decided that in P5): the event's own
        // completion code is always success, and callers see `void`.
        virtual result_t js_invoke()
        {
            m_func();
            delete this;
            return result_t();
        }

    private:
        std::function<void(void)> m_func;
    };

    return post_task(new SyncFunc(func));
}

void Isolate::sync_urgent(std::function<void(void)> func)
{
    class SyncFunc : public AsyncEvent {
    public:
        SyncFunc(std::function<void(void)> func)
            : m_func(func)
        {
        }

        virtual result_t js_invoke()
        {
            m_func();
            delete this;
            return result_t();
        }

    private:
        std::function<void(void)> m_func;
    };

    post_urgent_task(new SyncFunc(func));
}

void Isolate::register_event_scope(IsolateEventSink* scope)
{
    (void)try_register_event_scope(scope);
}

bool Isolate::try_register_event_scope(IsolateEventSink* scope)
{
    if (!scope)
        return false;

    std::lock_guard<exlib::spinlock> lock(m_eventScopeLock);
    if (m_eventScopesClosed || !m_isolate || is_stopping() || is_terminating()
        || is_v8_disposed())
        return false;
    m_eventScopes.insert(scope);
    return true;
}

void Isolate::unregister_event_scope(IsolateEventSink* scope)
{
    if (!scope)
        return;

    std::lock_guard<exlib::spinlock> lock(m_eventScopeLock);
    m_eventScopes.erase(scope);
}

void Isolate::cancel_active_event_scopes()
{
    std::vector<IsolateEventSink*> scopes;
    {
        std::lock_guard<exlib::spinlock> lock(m_eventScopeLock);
        m_eventScopesClosed = true;
        scopes.reserve(m_eventScopes.size());
        scopes.assign(m_eventScopes.begin(), m_eventScopes.end());
        m_eventScopes.clear();
    }

    for (IsolateEventSink* scope : scopes)
        scope->cancel_on_isolate_stop();
}

class ShellArrayBufferAllocator : public v8::ArrayBuffer::Allocator {
public:
    virtual void* Allocate(size_t length)
    {
        // V8 wants zero filled memory here; calloc() avoids the eager memset of
        // the large sizes (fresh kernel pages are already zeroed), so buffers
        // that the caller fills right away are cheap to create.
        return calloc(1, length);
    }

    virtual void* AllocateUninitialized(size_t length)
    {
        return malloc(length);
    }

    virtual void Free(void* data, size_t)
    {
        free(data);
    }
};

Isolate::Isolate(exlib::string jsFilename, exlib::string jsCode)
    : m_id((int32_t)s_iso_id.inc())
    , m_hr(0)
    , m_ipc_mode(0)
    , m_ipc_serialization(0)
    , m_test(NULL)
    , m_ref(0)
    , m_currentFibers(0)
    , m_idleFibers(0)
    , m_fid(1)
    , m_flake_tm(0)
    , m_flake_host(0)
    , m_flake_count(0)
    , m_console_colored(true)
    , m_defaultMaxListeners(10)
    , m_exitCode(0)
    , m_enable_FileSystem(true)
    , m_safe_buffer(false)
    , m_file_cache(1024, 30, 30)
    , m_realpath_cache(1024, 30, 30)
{
    s_isolates.putTail(this);

    if (jsCode.empty())
        m_fname = jsFilename;
    else
        m_jsCode = jsCode;

    static v8::Isolate::CreateParams create_params;
    static ShellArrayBufferAllocator array_buffer_allocator;
    static v8::StartupData blob;

    if (blob.data == NULL) {
        v8::SnapshotCreator creator;
        v8::Isolate* isolate = creator.GetIsolate();
        {
            v8::HandleScope handle_scope(isolate);
            v8::Local<v8::Context> context = v8::Context::New(isolate);
            creator.SetDefaultContext(context);
        }
        blob = creator.CreateBlob(v8::SnapshotCreator::FunctionCodeHandling::kClear);
    }

    create_params.snapshot_blob = &blob;
    create_params.array_buffer_allocator = &array_buffer_allocator;

    m_isolate = v8::Isolate::New(create_params);
    m_isolate->SetData(0, this);
    register_v8_platform_isolate(m_isolate, this);
    m_isolate->AddGCEpilogueCallback(fb_GCCallback, v8::kGCTypeMarkSweepCompact);

    m_currentFibers++;
    m_idleFibers++;

    SecureContext* ctx = new SecureContext();
    result_t ctx_hr = ctx->SetRootCerts();
    if (ctx_hr.failed())
        errorLog("Isolate: failed to initialize the default TLS context: " + getResultMessage(ctx_hr));
    m_ctx = ctx;

    m_httpclient = new HttpClient(m_ctx);

    if (g_use_env_proxy)
        m_httpclient->setEnvProxy();

    // Pin all JS of this isolate to one OS thread, so N-API addons that keep
    // state in thread-local storage observe a stable thread (the contract
    // every addon written for Node.js assumes). The main isolate uses the
    // service the GUI host attached to the process main thread.
    if (m_id == 1 && g_main_js_service)
        m_jsService = g_main_js_service;
    else
        m_jsService = exlib::Service::createDedicated();

    m_ready.store(true, std::memory_order_release);

    exlib::Service::CreateFiber(m_jsService, FiberProcIsolate, this, stack_size * 1024, "JSFiber");
}

void Isolate::check_js_thread()
{
    static int32_t s_check = -1;

    if (s_check < 0) {
        const char* v = ::getenv("FIBJS_JS_THREAD_CHECK");
        s_check = (v && *v && *v != '0') ? 1 : 0;
    }

    if (s_check != 1)
        return;

    // The service is detached during worker teardown; no JS thread is left to
    // check.
    if (!m_jsService)
        return;

    if (exlib::OSThread::current() == m_jsService)
        return;

    fprintf(stderr, "\n");
    fprintf(stderr, "!!! JS THREAD VIOLATED !!!\n");
    fprintf(stderr, "  isolate %p entered a JS scope on %p, but its dedicated thread is %p\n",
        (void*)this, (void*)exlib::OSThread::current(), (void*)m_jsService);
    fprintf(stderr, "  This means some native path runs JS outside FiberProcRunJavascript.\n");
    fflush(stderr);

    exlib::string stack = traceInfo(m_isolate, 30);

    if (!stack.empty())
        fprintf(stderr, "%s\n", stack.c_str());

    fflush(stderr);
    abort();
}

Isolate* Isolate::current()
{
    Runtime* rt = Runtime::current();
    if (rt == NULL)
        return NULL;

    return rt->isolate();
}

Isolate* Isolate::safe_current()
{
    // Runtime::current() reads exlib::fiber_local, which aborts on an OS thread
    // with no bound exlib task (for example libdatachannel worker threads).
    // Thread_base::current() is a plain thread-local read and is safe there.
    if (!exlib::Thread_base::current())
        return NULL;

    Runtime* rt = Runtime::current();
    if (rt == NULL)
        return NULL;

    return rt->safe_isolate();
}

Isolate* Isolate::main()
{
    Isolate* isolate = s_isolates.head();

    if (isolate && !isolate->m_ready.load(std::memory_order_acquire))
        return NULL;

    return isolate;
}

static void _PromiseRejectCallback(v8::PromiseRejectMessage data)
{
    Runtime* rt = Runtime::current();
    Isolate* isolate = rt->isolate();
    v8::PromiseRejectEvent e = data.GetEvent();

    v8::Local<v8::Context> _context = isolate->context();
    v8::Local<v8::Array> _promise_error;

    if (isolate->m_promise_error.IsEmpty()) {
        _promise_error = v8::Array::New(isolate->m_isolate);
        isolate->m_promise_error.Reset(isolate->m_isolate, _promise_error);
    } else
        _promise_error = isolate->m_promise_error.Get(isolate->m_isolate);

    if (e == v8::kPromiseRejectWithNoHandler) {
        v8::Local<v8::Array> o = v8::Array::New(isolate->m_isolate);
        o->Set(_context, 0, data.GetPromise()).IsJust();
        o->Set(_context, 1, data.GetValue()).IsJust();
        _promise_error->Set(_context, isolate->m_promise_error_no++, o).IsJust();
    } else if (e == v8::kPromiseHandlerAddedAfterReject) {
        v8::Local<v8::Promise> _promise = data.GetPromise();
        if (!_promise.IsEmpty()) {
            JSArray ks = _promise_error->GetPropertyNames(_context);
            int32_t len = ks->Length();

            for (int32_t i = 0; i < len; i++) {
                JSValue k = ks->Get(_context, i);
                JSValue v = _promise_error->Get(_context, k);

                v8::Local<v8::Array> o = v8::Local<v8::Array>::Cast(v);
                v = o->Get(_context, 0);

                bool e = _promise->Equals(_context, v).FromMaybe(false);
                if (e) {
                    _promise_error->Delete(_context, k).IsJust();
                }
            }
        }
    }
}

// Promise Hook callback for AsyncLocalStorage context propagation
static void PromiseHookCallback(v8::PromiseHookType type, v8::Local<v8::Promise> promise,
    v8::Local<v8::Value> parent)
{
    Isolate* isolate = Isolate::current(promise->GetIsolate());
    if (!isolate || isolate->m_async_context_symbol.IsEmpty())
        return;

    v8::Local<v8::Context> context = isolate->m_isolate->GetCurrentContext();
    if (context.IsEmpty())
        return;

    v8::Local<v8::Private> symbol = isolate->m_async_context_symbol.Get(isolate->m_isolate);
    JSFiber* fb = JSFiber::current();

    switch (type) {
    case v8::PromiseHookType::kInit: {
        // When a new promise is created, capture the current async context from fiber.
        // We only capture from fiber, NOT from parent promise. Parent inheritance
        // causes issues with await: the internal promise created by V8 for await
        // inherits the awaited promise's context, which incorrectly restores that
        // context after await completes.
        if (fb && !fb->m_async_ctx.IsEmpty()) {
            v8::Local<v8::Value> ctx = fb->m_async_ctx.Get(isolate->m_isolate);
            if (!ctx.IsEmpty() && ctx->IsMap())
                promise->SetPrivate(context, symbol, ctx).FromMaybe(false);
        }
        break;
    }
    case v8::PromiseHookType::kBefore: {
        // Before promise callback executes, restore promise's context to fiber.
        // In fibjs, each microtask runs in an independent fiber, so we don't need
        // to save/restore prior context - the fiber will be destroyed after callback.
        if (fb) {
            v8::MaybeLocal<v8::Value> maybeCtx = promise->GetPrivate(context, symbol);
            v8::Local<v8::Value> ctx;
            if (maybeCtx.ToLocal(&ctx)) {
                if (!ctx.IsEmpty() && !ctx->IsUndefined() && ctx->IsMap())
                    fb->m_async_ctx.Reset(isolate->m_isolate, ctx);
                else
                    fb->m_async_ctx.Reset();
            } else {
                fb->m_async_ctx.Reset();
            }
        }
        break;
    }
    case v8::PromiseHookType::kAfter:
        // No action needed - fiber will be destroyed after callback
        break;
    case v8::PromiseHookType::kResolve:
        break;
    }
}

void Isolate::EnsurePromiseHook()
{
    if (!m_promise_hook_installed) {
        m_promise_hook_installed = true;
        m_isolate->SetPromiseHook(PromiseHookCallback);
    }
}

void Isolate::init()
{
    v8::Locker locker(m_isolate);
    v8::Isolate::Scope isolate_scope(m_isolate);
    v8::HandleScope handle_scope(m_isolate);

    init_global_template();

    v8::Local<v8::Context> _context = v8::Context::New(m_isolate, nullptr, m_global_template.Get(m_isolate));
    m_context.Reset(m_isolate, _context);

    v8::Context::Scope context_scope(_context);

    Fiber_base::class_info().getModule(this);

    JSFiber::EnterJsScope s;

    if (g_cov && m_id == 1)
        beginCoverage(m_isolate);

    _context->SetEmbedderData(kObjectPrototype, v8::Object::New(m_isolate)->GetPrototype());
    v8::Local<v8::Object> sandbox = global_base::class_info().getModule(this);
    _context->SetEmbedderData(kSandboxObject, sandbox);

    // Override global.Response with async constructor so instanceof works for fetch() results.
    sandbox->Set(_context, NewString("Response"),
        HttpResponse_base::class_info().getAsyncModule(this)).IsJust();

    // Copy sandbox properties to the real global object so that the kNonMasking
    // interceptor finds them as real properties, enabling TurboFan optimization
    // for global variable access (String, console, process, etc.).
    {
        v8::TryCatch try_catch(m_isolate);
        v8::Local<v8::Object> _global = _context->Global();
        v8::Local<v8::Array> keys;
        if (sandbox->GetOwnPropertyNames(_context).ToLocal(&keys)) {
            for (uint32_t i = 0; i < keys->Length(); i++) {
                v8::Local<v8::Value> key;
                if (!keys->Get(_context, i).ToLocal(&key)) {
                    try_catch.Reset();
                    continue;
                }

                v8::Local<v8::Value> val;
                if (!sandbox->Get(_context, key).ToLocal(&val)) {
                    try_catch.Reset();
                    continue;
                }

                if (val == sandbox)
                    val = _global;
                // Silently skip read-only built-in properties (Infinity, NaN, undefined)
                if (!_global->Set(_context, key, val).FromMaybe(false))
                    try_catch.Reset();
            }
        }
    }

    m_isolate->SetPromiseRejectCallback(_PromiseRejectCallback);
    m_isolate->SetHostImportModuleDynamicallyCallback(SandBox::ImportModuleDynamically);
    m_isolate->SetHostInitializeImportMetaObjectCallback(SandBox::ImportMetaObjectCallback);

    m_isolate->SetMicrotasksPolicy(v8::MicrotasksPolicy::kExplicit);

    // Initialize symbol for AsyncLocalStorage context propagation.
    // PromiseHook is installed lazily on first AsyncLocalStorage usage.
    m_async_context_symbol.Reset(m_isolate, v8::Private::New(m_isolate, NewString("asyncContext")));

    // One interning key for every JS handler's target function (see JSHandler).
    m_handler_key.Reset(m_isolate, v8::Private::ForApi(m_isolate, NewString("handler")));

    init_process_ipc(this);
}

void Isolate::Ref()
{
    // Tombstone: the shell is intentionally leaked, but it no longer
    // participates in process liveness once its V8 isolate is gone.
    if (is_v8_disposed())
        return;

    if (m_ref.inc() == 1)
        s_iso_count.inc();
}

void Isolate::registerHoldingObject(object_base* obj)
{
    m_holdingLock.lock();
    m_holdingObjects.insert(obj);
    m_holdingLock.unlock();
}

void Isolate::unregisterHoldingObject(object_base* obj)
{
    m_holdingLock.lock();
    m_holdingObjects.erase(obj);
    m_holdingLock.unlock();
}

void Isolate::registerHandleObject(object_base* obj)
{
    std::lock_guard<exlib::spinlock> lock(m_handleLock);
    if (obj->m_handle_linked)
        return;
    m_handleObjects.putTail(&obj->m_handle_link);
    obj->m_handle_linked = true;
}

void Isolate::unregisterHandleObject(object_base* obj)
{
    std::lock_guard<exlib::spinlock> lock(m_handleLock);
    if (obj->m_handle_linked) {
        m_handleObjects.remove(&obj->m_handle_link);
        obj->m_handle_linked = false;
    }
}

void Isolate::unlink_from_global_list()
{
    // s_isolates only ever uses head() (the main isolate), so removing a
    // disposed worker shell is safe; the shell memory itself is a tombstone.
    if (s_isolates.has(this))
        s_isolates.remove(this);
}

void Isolate::detachHandleObjects()
{
    // Iterate by re-taking the head instead of snapshotting: detach_v8() may
    // Delete() an object, whose destructor can release (and delete) another
    // wrapper.  Every destructor unregisters itself, so an erased entry is
    // never revisited.
    for (;;) {
        object_base* obj = nullptr;

        {
            std::lock_guard<exlib::spinlock> lock(m_handleLock);
            exlib::linkitem* node = m_handleObjects.getHead();
            if (!node)
                break;

            obj = (object_base*)((char*)node
                - ((char*)&obj->m_handle_link - (char*)0));
            obj->m_handle_linked = false;
        }

        obj->detach_v8();
    }
}

bool Isolate::addWait(const WaitEntry& entry)
{
    std::lock_guard<exlib::spinlock> lock(m_waitLock);

    // Past the teardown: the wake round already happened (or the isolate is
    // going away and will not run another), so parking here would never be
    // completed. See the declaration.
    if (is_stopping() || is_terminating())
        return false;

    m_waits.push_back(entry);
    return true;
}

void Isolate::removeWait(const WaitEntry& entry)
{
    std::lock_guard<exlib::spinlock> lock(m_waitLock);

    for (auto it = m_waits.begin(); it != m_waits.end(); ++it)
        if (it->ctx == entry.ctx && it->wake == entry.wake) {
            m_waits.erase(it);
            return;
        }
}

void Isolate::wakeWaits()
{
    // Taken out under the lock and woken outside it: a wake completes a wait,
    // which can run the waiter and let it register a new wait (a condition
    // variable loop does), and that must not deadlock against this table.
    std::vector<WaitEntry> waits;

    {
        std::lock_guard<exlib::spinlock> lock(m_waitLock);
        waits.swap(m_waits);
    }

    for (auto& entry : waits)
        entry.wake(entry.ctx);
}

void Isolate::snapshot_waits(std::vector<exlib::string>& types)
{
    std::vector<WaitEntry> waits;

    {
        std::lock_guard<exlib::spinlock> lock(m_waitLock);
        waits = m_waits;
    }

    for (auto& entry : waits) {
        exlib::string name("waiter:");
        name.append(entry.type);
        types.emplace_back(name);
    }
}

int32_t Isolate::wait_count()
{
    std::lock_guard<exlib::spinlock> lock(m_waitLock);
    return (int32_t)m_waits.size();
}

int32_t Isolate::handle_object_count()
{
    std::lock_guard<exlib::spinlock> lock(m_handleLock);
    return m_handleObjects.count();
}

int32_t Isolate::weak_object_count()
{
    std::lock_guard<exlib::spinlock> lock(m_weakLock);

    // exlib::List has no size(): walk it under the lock. This runs on the hang
    // diagnostic path, where the cost does not matter.
    int32_t count = 0;
    for (exlib::linkitem* p = m_weak.head(); p; p = p->m_next)
        count++;

    return count;
}

const char* Isolate::dispose_blocked_name(DisposeBlocked reason)
{
    switch (reason) {
    case DisposeBlocked::Addon:
        return "addon";
    case DisposeBlocked::Entered:
        return "entered";
    case DisposeBlocked::Activity:
        return "activity";
    case DisposeBlocked::None:
        break;
    }

    return "";
}

// The wake functions are named statics, not lambdas written twice: removeWait()
// identifies an entry by (wake, ctx), so add and remove have to pass the very
// same function pointer. Two identical lambdas are two different functions, and
// the entry would never be found again.
static void wake_sync_waiter(void* ctx)
{
    ((Event_base*)ctx)->set();
}

static void wake_sleep_task(void* ctx)
{
    // cancel_sleep() only posts a cancel token: the timer thread fires the
    // task, which unregisters itself if it was not woken by its own deadline.
    // A target whose deadline already fired is not in the timer's index, so the
    // cancel is a no-op there.
    exlib::Fiber::cancel_sleep((exlib::Task_base*)ctx);
}

void Isolate::addSyncWaiter(Event_base* ev)
{
    addWait({ wake_sync_waiter, "sync", ev });
}

void Isolate::removeSyncWaiter(Event_base* ev)
{
    removeWait({ wake_sync_waiter, "sync", ev });
}

void Isolate::addSleepTask(exlib::Task_base* task)
{
    addWait({ wake_sleep_task, "sleep", task });
}

void Isolate::removeSleepTask(exlib::Task_base* task)
{
    removeWait({ wake_sleep_task, "sleep", task });
}

void Isolate::stopHoldingObjects()
{
    dns_cares_cleanup_isolate(this);

    std::vector<obj_ptr<object_base>> objects;
    snapshot_holding_objects(objects);

    for (auto& obj : objects)
        obj->stop();
}

void Isolate::quiesce()
{
    // Resources first: a stopped timer cancels its own deadline and ends its
    // activity, so what is left in the wait table is the set of waits that no
    // stop() could reach (the sync waiters and the remaining sleep deadlines).
    stopHoldingObjects();
    wakeWaits();
}

void Isolate::snapshot_holding_objects(std::vector<obj_ptr<object_base>>& objects)
{
    std::lock_guard<exlib::spinlock> lock(m_holdingLock);

    objects.reserve(m_holdingObjects.size());
    for (auto* obj : m_holdingObjects)
        objects.emplace_back(obj);
}

void Isolate::snapshot_live_resources(std::vector<exlib::string>& types)
{
    std::vector<obj_ptr<object_base>> objects;
    snapshot_holding_objects(objects);

    for (auto& obj : objects)
        if (obj->is_live())
            types.emplace_back(obj->typeName());

    // Sorted so two snapshots can be diffed directly.
    std::sort(types.begin(), types.end());
}

int32_t Isolate::holding_object_count()
{
    std::lock_guard<exlib::spinlock> lock(m_holdingLock);
    return (int32_t)m_holdingObjects.size();
}

void Isolate::snapshot_holders(std::vector<HolderInfo>& out)
{
    std::vector<obj_ptr<object_base>> objects;
    snapshot_holding_objects(objects);

    // std::map keeps the classes sorted by name, so two reports can be diffed.
    std::map<exlib::string, HolderInfo> byType;

    for (auto& obj : objects) {
        HolderInfo& info = byType[obj->typeName()];

        info.total++;

        if (obj->is_live())
            info.live++;
    }

    out.reserve(byType.size());
    for (auto& item : byType) {
        item.second.type = item.first;
        out.push_back(item.second);
    }
}

void Isolate::Unref(result_t hr)
{
    // See Ref(): a disposed tombstone must not run the idle/teardown path a
    // second time (the shell has no V8 isolate and its service is gone).
    if (is_v8_disposed())
        return;

    if (m_ref.dec() == 0) {
        if (m_parent_worker) {
            obj_ptr<Worker> peerWorker = m_parent_worker.As<Worker>();
            obj_ptr<Worker> mainWorker = peerWorker ? peerWorker->m_peer_worker : nullptr;

            if (mainWorker) {
                int32_t exitCode = hr.failed() ? 1 : m_exitCode;
                mainWorker->holder()->sync([mainWorker, exitCode]() {
                    JSFiber::EnterJsScope s;
                    mainWorker->onIsolateIdle(exitCode);
                });
            }

            s_iso_count.dec();
            return;
        }

        // 主 isolate 归零：是否退出只取决于「本 isolate 还有没有其它持有者」，
        // 不再要求所有 isolate 都归零 —— 仍存活的 worker 是否阻止进程退出，
        // 由它是否对主 isolate 持有 ref（worker.ref() / unref()）决定，与 Node 一致。
        s_iso_count.dec();

        Isolate* isolate = s_isolates.head();

        isolate->sync([isolate]() {
            v8::HandleScope handle_scope(isolate->m_isolate);
            JSFiber::EnterJsScope s;
            v8::Local<v8::Value> code = v8::Number::New(isolate->m_isolate, isolate->m_exitCode);

            if (!isolate->is_terminating() && !isolate->m_isolate->IsExecutionTerminating()) {
                v8::Local<v8::Object> processModule = process_base::class_info().getModule(isolate);
                if (!processModule.IsEmpty()) {
                    bool r;
                    emit_js_object(isolate, processModule, "beforeExit", &code, 1, r);
                }
            }

            // 本任务自身持有 1 个 ref：m_ref == 1 即「没有其它持有者」（含 ref'd worker）
            if (isolate->m_ref == 1) {
                if (isolate->m_hr.ok()) {
                    // A signal that arrived while the program was finishing wins over
                    // the ordinary exit(0): the caller has to see 128 + signum.
                    process_signal_reraise_pending();
                    process_base::exit();
                } else
                    process_base::exit(1);
            }
        });
    }
}

void Isolate::start_profiler()
{
    if (g_prof) {
        char name[32];
        obj_ptr<Timer_base> tm;
        snprintf(name, sizeof(name), "fibjs-%08x.log", (uint32_t)(intptr_t)this);
        v8_base::start(name, -1, g_prof_interval, tm);
    }
}
void InvokeApiInterruptCallbacks(v8::Isolate* isolate);
void Isolate::RequestInterrupt(v8::InterruptCallback callback, void* data)
{
    if (!m_isolate)
        return;

    m_isolate->RequestInterrupt(callback, data);
    if (m_has_timer.CompareAndSwap(0, 1) == 0)
        sync([this]() {
            JSFiber::EnterJsScope s;
            m_has_timer = 0;
            InvokeApiInterruptCallbacks(m_isolate);
        });
}

void Isolate::get_stdin(obj_ptr<Stream_base>& retVal)
{
    m_stdioLock.lock();

    obj_ptr<Stream_base> stream = m_stdio[0].load();
    if (!stream) {
        int32_t fd = _fileno(stdin);
        if (_is_ctx_atty(fd))
            stream = new TTYInputStream(fd);
        else
            stream = new UVStream(fd);
        m_stdio[0] = stream;
    }

    m_stdioLock.unlock();
    retVal = stream;
}

void Isolate::get_stdout(obj_ptr<Stream_base>& retVal)
{
    m_stdioLock.lock();

    obj_ptr<Stream_base> stream = m_stdio[1].load();
    if (!stream) {
        int32_t fd = _fileno(stdout);
        if (_is_ctx_atty(fd))
            stream = new TTYOutputStream(fd);
        else
            stream = new UVStream(fd);
        m_stdio[1] = stream;
    }

    m_stdioLock.unlock();
    retVal = stream;
}

void Isolate::get_stderr(obj_ptr<Stream_base>& retVal)
{
    m_stdioLock.lock();

    obj_ptr<Stream_base> stream = m_stdio[2].load();
    if (!stream) {
        int32_t fd = _fileno(stderr);
        if (_is_ctx_atty(fd))
            stream = new TTYOutputStream(fd);
        else
            stream = new UVStream(fd);
        m_stdio[2] = stream;
    }

    m_stdioLock.unlock();
    retVal = stream;
}

void Isolate::set_stdio(int32_t fd, Stream_base* stream)
{
    if (fd < 0 || fd >= 3)
        return;

    obj_ptr<Stream_base> old;
    m_stdioLock.lock();
    old = m_stdio[fd].load();
    m_stdio[fd] = stream;
    m_stdioLock.unlock();
}

result_t Isolate::call_pipe(v8::Local<v8::Value> src, v8::Local<v8::Value> destination,
    bool end, v8::Local<v8::Value>& retVal)
{
    if (m_pipe_fn.IsEmpty())
        return result_t::invalid_call();

    v8::Local<v8::Object> options = v8::Object::New(m_isolate);
    options->Set(context(), NewString("end"), v8::Boolean::New(m_isolate, end)).IsJust();

    v8::Local<v8::Function> pipe_fn = v8::Local<v8::Function>::New(m_isolate, m_pipe_fn);
    v8::Local<v8::Value> argv[] = { src, destination, options };
    v8::Local<v8::Value> result;
    if (!pipe_fn->Call(context(), v8::Undefined(m_isolate), 3, argv).ToLocal(&result))
        return result_t(CALL_E_JAVASCRIPT);

    retVal = result;
    return result_t();
}

} // namespace fibjs