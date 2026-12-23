/*
 * Isolate.h
 *
 *  Created on: May 2, 2015
 *      Author: lion
 */

#pragma once

#include <exlib/include/list.h>
#include <exlib/include/service.h>
#include "QuickArray.h"
#include "LruCache.h"
#include "utf8.h"
#include "result.h"
#include <unordered_map>
#include <unordered_set>
#include <vector>
#include <functional>

struct uv_loop_s;

namespace fibjs {

class Event_base;

extern v8::Platform* g_default_platform;

// FIBJS_ISOLATE_TRACE=1 diagnostic logging (stderr). No-op otherwise.
void isolate_trace(const char* fmt, ...);

// Read a boolean environment switch once per process. uv_os_getenv is used so a
// runtime process.env update is visible on Windows too (the C runtime's getenv
// reads a different environment block there). Accepts 1/true/yes/on and
// 0/false/off/no (case-insensitive); anything else keeps `default_value`, so a
// typo cannot silently flip a teardown switch.
bool env_flag(const char* name, bool default_value);

v8::Local<v8::String> NewString(v8::Isolate* isolate, const char* data, ssize_t length = -1);
v8::Local<v8::String> NewString(v8::Isolate* isolate, exlib::string str);
// 裸字节 → one-byte 字符串（每个字节 = 一个 U+0000..U+00FF code unit），对应 Node 的
// StringBytes::Encode(LATIN1)。与 NewString(exlib::string) 不同，这里**不把入参当 UTF-8**。
v8::Local<v8::String> NewStringOneByte(v8::Isolate* isolate, exlib::string str);
// UTF-16 code unit → two-byte 字符串，不经过 UTF-8。对应 Node 的 ucs2 Encode 分支。
v8::Local<v8::String> NewStringTwoByte(v8::Isolate* isolate, exlib::wstring str);
exlib::string ToString(v8::Isolate* isolate, v8::Local<v8::Value> v);

inline v8::Local<v8::String> OneByteString(v8::Isolate* isolate,
    const char* data, int length = -1)
{
    v8::Local<v8::String> result;
    if (!v8::String::NewFromOneByte(isolate,
            reinterpret_cast<const uint8_t*>(data),
            v8::NewStringType::kNormal, length)
            .ToLocal(&result))
        return v8::Local<v8::String>();
    return result;
}

class NObject;
class SandBox;
class JSFiber;
class HttpClient;
class Stream_base;
class ValueHolder;
class SecureContext_base;
class Buffer_base;
class Worker_base;
class MessagePort_base;
class PerformanceMark;
class PerformanceObserver;
class Timer_base;
class object_base;
class IsolateEventSink;

class Isolate : public exlib::linkitem {
public:
    class SnapshotJsScope {
    public:
        SnapshotJsScope(Isolate* cur = NULL, bool allow_microtasks = true);
        ~SnapshotJsScope();

    public:
        bool is_terminating();

    protected:
        Isolate* m_isolate;
        JSFiber* m_fb;
        void* m_old_c_entry_fp_;
        void* m_old_handler_;
    };

    class LeaveJsScope : public SnapshotJsScope {
    public:
        LeaveJsScope(Isolate* cur = NULL, bool allow_microtasks = true)
            : SnapshotJsScope(cur, allow_microtasks)
            , unlocker(m_isolate->m_isolate)
        {
        }

    private:
        v8::Unlocker unlocker;
    };

public:
    Isolate(exlib::string jsFilename, exlib::string jsCode = "");

public:
    void init();

    static Isolate* main();

    static Isolate* current();
    static Isolate* safe_current();

    static Isolate* current(v8::Isolate* v8_isolate)
    {
        return (Isolate*)v8_isolate->GetData(0);
    }

    static Isolate* current(v8::Local<v8::Context> context)
    {
        return current(context->GetIsolate());
    }

    template <typename T>
    static Isolate* current(v8::Local<T> object)
    {
        if (object.IsEmpty())
            return current();

        v8::Local<v8::Context> context;
        if (!object->GetCreationContext().ToLocal(&context) || context.IsEmpty())
            return current();

        return current(context);
    }

    template <typename T>
    static Isolate* current(const v8::FunctionCallbackInfo<T>& args)
    {
        return current(args.GetIsolate());
    }

    template <typename T>
    static Isolate* current(const v8::PropertyCallbackInfo<T>& args)
    {
        return current(args.GetIsolate());
    }

    template <typename T>
    static Isolate* GetCurrent(T v)
    {
        return current(v);
    }

    inline bool can_call_into_js() const
    {
        return !m_terminating;
    }

    inline bool is_terminating() const
    {
        return m_terminating;
    }

    // Set once an external terminate() asked this isolate to stop executing
    // JavaScript. The V8 interrupt posted with the request can be lost: the
    // teardown closure has to CancelTerminateExecution() before its own V8
    // calls, and that also cancels an interrupt that was still pending (the
    // worker was idle when it was posted). Every native->JS boundary checks
    // this flag and re-arms the termination, so a fiber that wakes from a wait
    // and loops cannot keep running JS.
    void require_termination()
    {
        m_terminationRequired.store(true, std::memory_order_release);
    }

    bool termination_required() const
    {
        return m_terminationRequired.load(std::memory_order_acquire);
    }

    // Worker isolate teardown lifecycle. The worker thread moves the state
    // forward; the parent may only read it after the service join. Kept
    // separate from m_terminating: "JS execution was interrupted" and
    // "the isolate is being torn down" are different contracts.
    enum class State : int32_t {
        Running = 0,
        Quiescing = 1,
        Stopping = 2,
        V8Disposed = 3
    };

    // True for every state after Running: no new external work may be
    // accepted, and JS fibers must unwind.
    inline bool is_stopping() const
    {
        return m_state.load(std::memory_order_acquire) >= (int32_t)State::Quiescing;
    }

    inline bool is_v8_disposed() const
    {
        return m_state.load(std::memory_order_acquire) >= (int32_t)State::V8Disposed;
    }

    void begin_stop();
    void set_state(State state)
    {
        m_state.store((int32_t)state, std::memory_order_release);
    }

    // D1: release the V8 isolate. Must only be called after the JS thread has
    // fully unwound its V8 scopes; returns false and keeps the isolate when
    // V8 still considers it entered or when the worker loaded a NAPI addon.
    bool dispose_v8();

    // D2 prep: drop the shell's strong resources (cross-isolate references,
    // sandboxes, stdio, caches) while V8 is still alive. Their destructors may
    // need the isolate context, so this runs before the V8 Globals are reset.
    void release_shell_resources();

    // D2 prep: reset the shell's own V8 Globals. Called after the wrapped
    // objects' handles are detached and immediately before Dispose().
    void reset_shell_globals();

    // Wake parked job-consumer fibers so FiberProcRunJavascript can observe
    // the Stopping state and unwind. Extra posts are harmless.
    void wake_idle_fibers(int32_t count);

    // Drop the disposed worker shell from the global isolate list. The shell
    // itself stays allocated (tombstone); this only stops the list from
    // growing with every worker churn. Safe to call more than once.
    void unlink_from_global_list();

public:
    // Run func on the JS thread. Returns true when the job was queued,
    // false when the isolate/service is stopping and the job was dropped.
    bool sync(std::function<void(void)> func);
    void sync_urgent(std::function<void(void)> func);
    bool post_task(exlib::linkitem* task)
    {
        return post_job(task, m_jobs);
    }

    void post_urgent_task(exlib::linkitem* task)
    {
        post_job(task, m_urgentJobs);
    }

    // Returns false when the job was dropped: m_sem belongs to the dedicated
    // JS service (see m_jsService), and once that service was detached there
    // is no fiber left to run the job.  Waking an idle job fiber at that point
    // resumes a fiber created on a freed service; see Worker::onIsolateIdle.
    bool post_job(exlib::linkitem* task, exlib::LockedList<exlib::linkitem>& queue);

    // Native async event sink registry and teardown hooks. The registry does
    // not own the sink: EventScope/Http2EventQueue unregister on the owning JS
    // thread, and cancel_active_event_scopes() runs during teardown while V8 is
    // alive.
    void register_event_scope(IsolateEventSink* scope);
    // Register only while the isolate still accepts event scopes. Returns
    // false once cancel_active_event_scopes() has started teardown, or when
    // the isolate is not running. Linearized with cancel_active_event_scopes().
    bool try_register_event_scope(IsolateEventSink* scope);
    void unregister_event_scope(IsolateEventSink* scope);
    void cancel_active_event_scopes();

    enum class MicrotaskCheckpointReason {
        kRegularCheckpoint,
        kJsScopeLeave
    };

public:
    void RequestInterrupt(v8::InterruptCallback callback, void* data);
    void RunMicrotasks(MicrotaskCheckpointReason reason);
    void RunMessageLoopTasks();
    void PerformMicrotaskCheckpoint();
    void EnsurePromiseHook();

    v8::Local<v8::String> NewString(const char* data, int length = -1)
    {
        return fibjs::NewString(m_isolate, data, length);
    }

    // 字面量属性名直接由 V8 内部化，省掉 exlib::string 的构造和 ASCII 扫描：
    // 生成代码里的属性名实测 38 ns -> 26 ns，而且 kInternalized 的属性名
    // 在 Set/Get 时也更快。
    //
    // 必须单独命名：`NewString(const char*, int = -1)` 是非模板重载，字符串
    // 字面量在两者之间做重载决议时非模板优先，模板版本永远不会被选中。
    template <int N>
    v8::Local<v8::String> NewStringLiteral(const char (&data)[N])
    {
        return v8::String::NewFromUtf8Literal(m_isolate, data,
            v8::NewStringType::kInternalized);
    }

    v8::Local<v8::String> NewString(exlib::string str)
    {
        return fibjs::NewString(m_isolate, str);
    }

    v8::Local<v8::Function> NewFunction(const char* funcName, v8::FunctionCallback callback,
        v8::Local<v8::Value> data = v8::Local<v8::Value>())
    {
        v8::Local<v8::Function> func = v8::Function::New(context(), callback, data).FromMaybe(v8::Local<v8::Function>());
        if (!func.IsEmpty())
            func->SetName(NewString(funcName));
        return func;
    }

    v8::Local<v8::Context> context()
    {
        return m_isolate->GetCurrentContext();
    }

    v8::Local<v8::String> toLocalString(v8::Local<v8::Value> v)
    {
        return v->ToString(context()).FromMaybe(v8::Local<v8::String>());
    }

    exlib::string toString(v8::Local<v8::Value> v)
    {
        return ToString(m_isolate, v);
    }

    bool toBoolean(v8::Local<v8::Value> v)
    {
        if (v->IsBooleanObject())
            return v8::Local<v8::BooleanObject>::Cast(v)->ValueOf();
        return v->BooleanValue(m_isolate);
    }

    int64_t toInteger(v8::Local<v8::Value> v)
    {
        return v->IntegerValue(context()).FromMaybe(0);
    }

    int32_t toInt32Value(v8::Local<v8::Value> v)
    {
        return v->Int32Value(context()).FromMaybe(0);
    }

    uint32_t toUint32Value(v8::Local<v8::Value> v)
    {
        return v->Uint32Value(context()).FromMaybe(0);
    }

    double toNumber(v8::Local<v8::Value> v)
    {
        return v->NumberValue(context()).FromMaybe(0);
    }

    v8::Local<v8::Value> await(v8::Local<v8::Value> promise);

    template <typename Fn>
    void SetImmediate(Fn&& cb, int32_t flags = 1)
    {
        sync([this, cb]() {
            cb(this);
        });
    }

    void ThrowError(const char* errmsg)
    {
        ThrowError(v8::Exception::Error, errmsg);
    }

    void ThrowTypeError(const char* errmsg)
    {
        ThrowError(v8::Exception::TypeError, errmsg);
    }

    void ThrowRangeError(const char* errmsg)
    {
        ThrowError(v8::Exception::RangeError, errmsg);
    }

    void ThrowError(
        v8::Local<v8::Value> (*fun)(v8::Local<v8::String>, v8::Local<v8::Value>),
        const char* errmsg)
    {
        v8::HandleScope handle_scope(m_isolate);
        m_isolate->ThrowException(fun(OneByteString(m_isolate, errmsg), {}));
    }

    v8::Isolate* isolate() const
    {
        return m_isolate;
    }

    typedef void (*CleanupCallback)(void*);
    void AddCleanupHook(CleanupCallback fn, void* arg)
    {
    }

    void RemoveCleanupHook(CleanupCallback fn, void* arg)
    {
    }

    static uv_loop_s* event_loop();

    void start_profiler();
    void init_global_template();

    typedef v8::Platform* (*platform_creator)();

    void Ref();
    // The job-result release: a fiber finishes a task and reports the task's
    // value. The isolate's own m_hr is NOT rewritten -- m_hr belongs to the JS
    // entry (FiberProcJsEntry stores it), and it is what the exit code reads.
    void Unref(result_t hr = result_t());

    // P1: activity is independent of keepalive.  An object with an in-flight
    // async transaction (socket read, timer, IPC loop, ...) registers here;
    // .unref() only removes it from liveness, it does not cancel the work.
    // Teardown stops the registry and only disposes V8 once this reaches 0.
    void activity_begin()
    {
        m_activity.inc();
    }

    void activity_end()
    {
        m_activity.dec();
    }

    int32_t activity_count() const
    {
        return m_activity;
    }

    void registerHoldingObject(object_base* obj);
    void unregisterHoldingObject(object_base* obj);

    // Copy the teardown registry under its lock, taking a temporary reference on
    // every entry: the snapshot keeps each object alive while it is read, even
    // if another thread closes it in between, and the caller never touches the
    // set itself. stopHoldingObjects() and the diagnostics both start here.
    void snapshot_holding_objects(std::vector<obj_ptr<object_base>>& objects);

    // Diagnostics (process.getActiveResourcesInfo): the class names of the
    // objects that currently hold an isolate ref, one entry per object, sorted
    // by name. A snapshot only: it takes the registry lock for the copy and
    // then reads each object's state, it never calls into V8. Calling it from
    // the isolate's own thread while JavaScript runs is safe; the returned
    // names come from the process-wide class metadata, so they stay valid.
    void snapshot_live_resources(std::vector<exlib::string>& types);

    // Diagnostics: number of resources registered for teardown cancellation
    // (an in-flight transaction or an explicit keepalive). Read under the
    // registry lock, no V8 involved.
    int32_t holding_object_count();

    // One class of the teardown registry: how many objects of it are registered
    // (`total`, the ones a teardown would call stop() on) and how many of them
    // still hold an isolate ref (`live`, i.e. what keeps the process alive).
    struct HolderInfo {
        exlib::string type;
        int32_t total = 0;
        int32_t live = 0;
    };

    // Diagnostics (test watchdog): the teardown registry aggregated by class
    // name, sorted. Same snapshot discipline as snapshot_live_resources().
    void snapshot_holders(std::vector<HolderInfo>& out);

    // Diagnostics: current teardown state, see State above.
    State state() const
    {
        return (State)m_state.load(std::memory_order_acquire);
    }

    // Why dispose_v8() kept V8. Recorded by the worker thread when a teardown
    // decides it cannot release the isolate, and read by the parent through the
    // worker snapshot: a worker stuck in the list is exactly one whose V8 is
    // still held, so the parent needs the reason without the trace switch.
    enum class DisposeBlocked : int32_t {
        None = 0,
        Addon = 1,
        Entered = 2,
        Activity = 3
    };

    void set_dispose_blocked(DisposeBlocked reason)
    {
        m_disposeBlocked.store((int32_t)reason, std::memory_order_release);
    }

    DisposeBlocked dispose_blocked() const
    {
        return (DisposeBlocked)m_disposeBlocked.load(std::memory_order_acquire);
    }

    // `addon`, `entered`, `activity`, or empty for None: the string form the
    // worker snapshot reports.
    static const char* dispose_blocked_name(DisposeBlocked reason);

    // Diagnostics: JS wrappers that still own a v8::Global (detached before
    // Dispose) and nodes on the pending-delete list the GC callback drains.
    // Counts only, taken under their own locks.
    int32_t handle_object_count();
    int32_t weak_object_count();

    // Every object_base whose JS wrapper owns a v8::Global registers here.
    // dispose_v8() detaches all of them *before* v8::Isolate::Dispose(), so a
    // C++ object that outlives the isolate (parent-side ref, leaked task, ...)
    // can still be deleted later without running a Global destructor against
    // freed V8 state.
    void registerHandleObject(object_base* obj);
    void unregisterHandleObject(object_base* obj);
    void detachHandleObjects();
    void stopHoldingObjects();

    // Second half of every teardown: stop each registered resource and complete
    // the waits teardown owns (sync waiters are woken inside
    // stopHoldingObjects(), sleep deadlines here). The caller decides the
    // lifecycle state first - onIsolateIdle() marks stopping so a stop() cannot
    // post new work - and every stop() implementation is idempotent, so calling
    // this more than once is safe. It exists because the three teardown entries
    // used to spell these steps out differently, which is how exitFromInside()
    // and onIsolateIdle() ended up with no way to cancel a sleeping fiber.
    void quiesce();

    // One parked wait that a teardown has to complete. The registry holds the
    // waits in flight: a wait registers an entry before it parks and removes it
    // after it wakes, and it keeps `ctx` alive meanwhile (the registry never
    // takes ownership).
    //
    // wake() completes the wait - it sets the event the fiber parked on, cancels
    // the deadline, ... - and it may run on another thread, because quiesce()
    // runs wherever the last write to the isolate happens. Whether the waiter
    // should report a timeout is its own decision: it asks the isolate after it
    // wakes (JSFiber::join() does exactly that).
    struct WaitEntry {
        void (*wake)(void* ctx);
        const char* type;
        void* ctx;
    };

    // 阻塞等待中的 Event（util.sync 的 sync_stub、Isolate::await 的 promise 桥接）。
    // isolate 终止时必须唤醒它们：等待方的 fiber park 在 exlib::Event::wait() 上，
    // 而终止后对应的回调（sync_callback / promise_then / promise_catch）会提前
    // return、不再 set()，甚至根本不会被调用；没有唤醒源就会永久挂住 ——
    // worker 因此退不出去，terminate() 永不收敛（已确定性复现）。
    void addSyncWaiter(Event_base* ev);
    void removeSyncWaiter(Event_base* ev);

    // Deadlines of the waiting fibers of a synchronous async call
    // (coroutine.sleep and friends). Until the deadline fires the fiber runs no
    // JavaScript, so the V8 interrupt posted by terminate() has no delivery
    // point and the worker would sleep out the full timeout. Registering the
    // timer task lets the isolate cancel the deadline when it stops, so the
    // wait completes through its normal path.
    void addSleepTask(exlib::Task_base* task);
    void removeSleepTask(exlib::Task_base* task);

    // Parked waits, from whichever primitive registered them. One table for
    // every wait means one teardown action (quiesce → wakeWaits) and one place
    // that can report them (process.getActiveResourcesInfo), instead of a set
    // per primitive that each teardown entry has to remember to drain.
    //
    // addWait() refuses once the isolate is terminating or stopping: a teardown
    // wakes the table exactly once, so a wait registered after that round has no
    // wake source and would park the fiber - and the isolate reference its job
    // holds - forever. A false answer means "do not park".
    bool addWait(const WaitEntry& entry);
    void removeWait(const WaitEntry& entry);
    void wakeWaits();

    // Diagnostics: the registered waits, one `waiter:<type>` entry per wait, in
    // the same list as the live resources.
    void snapshot_waits(std::vector<exlib::string>& types);

    // Diagnostics: how many waits are parked right now. A count only, so the
    // worker snapshot can report it for another isolate without waking or
    // dereferencing any waiter.
    int32_t wait_count();

public:
    int32_t m_id;
    result_t m_hr;
    exlib::string m_fname;
    exlib::string m_jsCode;

    QuickArray<void*> m_classInfo;
    obj_ptr<NObject> m_info;

    exlib::spinlock m_weakLock;
    exlib::List<exlib::linkitem> m_weak;

    v8::Isolate* m_isolate;
    v8::Global<v8::Context> m_context;
    v8::Global<v8::Object> m_env;

    v8::Global<v8::ObjectTemplate> m_global_template;

    // JS pipe function from internal/pipe.js, stored for C++ native objects to call
    v8::Global<v8::Function> m_pipe_fn;

    // process.features: Node.js hands out the same object on every read and a
    // package may compare or extend it, so the capabilities are built once per
    // isolate and handed back.
    v8::Global<v8::Object> m_features;

    // Wrapper function installed as Symbol.asyncIterator on promises returned by
    // async methods that yield iterator objects (so that for await (var row of
    // conn.iterate(...)) works with the promise-style API)
    v8::Global<v8::Function> m_asyncIterFn;

    result_t call_pipe(v8::Local<v8::Value> src, v8::Local<v8::Value> destination,
        bool end, v8::Local<v8::Value>& retVal);

    // Private symbol for storing async context on Promise objects
    v8::Global<v8::Private> m_async_context_symbol;
    // Interned key of the function a JS handler keeps on its own wrapper
    // object. The value stays in the V8 heap (a C++ Global would form a cycle
    // the GC cannot see), and building the key once per isolate keeps every
    // handler step free of string and Private construction.
    v8::Global<v8::Private> m_handler_key;
    bool m_promise_hook_installed = false;

    v8::Local<v8::Private> handler_key()
    {
        return m_handler_key.Get(m_isolate);
    }

    obj_ptr<SandBox> m_topSandbox;
    std::unordered_map<uint32_t, SandBox*> m_sandboxes;
    uint32_t m_sandboxId = 0;

    std::unordered_map<exlib::string, obj_ptr<PerformanceMark>> m_markEntries;
    std::unordered_map<exlib::string, std::vector<obj_ptr<PerformanceObserver>>> m_perfObservers;
    exlib::spinlock m_perfLock;

    obj_ptr<HttpClient> m_httpclient;

    v8::Global<v8::Array> m_argv;

    exlib::Locker m_stdioLock;
    shared_ptr<Stream_base> m_stdio[3];

    shared_ptr<Stream_base>& m_stdin = m_stdio[0];
    shared_ptr<Stream_base>& m_stdout = m_stdio[1];
    shared_ptr<Stream_base>& m_stderr = m_stdio[2];

    obj_ptr<Stream_base> m_channel;
    int32_t m_ipc_mode;
    int32_t m_ipc_serialization;
    obj_ptr<object_base> m_processIpcHolder;

    obj_ptr<Worker_base> m_parent_worker;
    obj_ptr<MessagePort_base> m_parent_port;

    exlib::List<exlib::linkitem> m_fibers;

    void* m_test;

    exlib::Semaphore m_sem;
    exlib::LockedList<exlib::linkitem> m_urgentJobs;
    exlib::LockedList<exlib::linkitem> m_jobs;
    exlib::spinlock m_eventScopeLock;
    std::unordered_set<IsolateEventSink*> m_eventScopes;
    bool m_eventScopesClosed = false;
    int32_t m_microtaskDepth = 0;
    std::atomic<int32_t> m_pending_microtasks { 0 };
    std::atomic_bool m_need_task_pump { false };
    std::atomic_bool m_wake_message_loop { false };
    exlib::atomic m_ref;
    int32_t m_currentFibers;
    int32_t m_idleFibers;

    exlib::atomic m_has_timer;

    int64_t m_fid;

    // All JS of this isolate runs inside fiber(s) created on m_jsService, a
    // dedicated single-thread service, so the OS thread that executes JS never
    // changes. Other (C++) fibers keep using the shared service pool.
    // Detached (set to NULL) when the worker service shuts down.
    exlib::Service* m_jsService = NULL;

    // Serializes post_job() against Worker::onIsolateIdle() detaching the
    // service.  A job posted before the detach is queued on a live service and
    // either runs during the shutdown drain or is stranded on a service that
    // still exists; after m_jsServiceClosed is set the job is dropped instead,
    // because m_sem would resume a fiber that points at the freed service.
    exlib::spinlock m_jsServiceLock;
    bool m_jsServiceClosed = false;

    bool m_terminating = false;

    // See require_termination(): kept apart from m_terminating so a boundary
    // check does not have to reload the plain bool written by another thread.
    std::atomic_bool m_terminationRequired { false };

    // Published by the constructor once every member its public entry points
    // (RequestInterrupt, sync, ...) rely on is initialized. Isolate::main()
    // hides a still-under-construction isolate from other threads, for example
    // a signal arriving during process startup.
    std::atomic_bool m_ready { false };

    // Set when the isolate loaded a NAPI addon through process.dlopen(). We do
    // not implement per-isolate NAPI environment cleanup yet, so D1 keeps the
    // V8 isolate for these workers instead of disposing it under the addon.
    bool m_has_addon = false;

    // Teardown lifecycle; see State above. Written by the worker thread (and
    // the parent during the final handshake), read by both.
    std::atomic<int32_t> m_state { 0 };

    // See DisposeBlocked: written once by the worker thread's teardown, read by
    // the parent's snapshot.
    std::atomic<int32_t> m_disposeBlocked { 0 };

    // Number of objects with an in-flight async transaction. Unlike m_ref
    // (liveness), .unref() does not clear this: teardown must cancel the work
    // and wait for it, not pretend it does not exist.
    exlib::atomic m_activity;

    exlib::spinlock m_holdingLock;
    std::unordered_set<object_base*> m_holdingObjects;

    exlib::spinlock m_handleLock;
    // Intrusive list of wrappers that own a v8::Global (m_handle_link).
    // Registration is on the native->JS wrap path, so it must stay allocation
    // free: a hash set allocates a node per wrapper.
    exlib::List<exlib::linkitem> m_handleObjects;

    // See addSleepTask: the timer thread erases concurrently, so every access
    // to the registry is under the lock. The same table holds every other
    // parked wait (see WaitEntry), which is why the lock is not sleep specific.
    exlib::spinlock m_waitLock;
    std::vector<WaitEntry> m_waits;

    // Development aid: abort when some native path enters a JS scope of this
    // isolate on a thread other than its dedicated one.
    void check_js_thread();

    int64_t m_flake_tm;
    int32_t m_flake_host;
    int32_t m_flake_count;

    bool m_console_colored;

    int32_t m_defaultMaxListeners;

    int32_t m_exitCode;

    bool m_enable_FileSystem;
    bool m_safe_buffer;

    // Module evaluation (via require()/import()) in progress: microtask
    // dispatch is deferred and global require is disabled while > 0.
    std::atomic<int32_t> m_module_evaluating { 0 };

    // Module evaluation via eval()/-e in progress: microtask dispatch is
    // deferred while > 0, but global require stays available inside the
    // evaluated module body (fibjs allows require in -e code).
    std::atomic<int32_t> m_eval_evaluating { 0 };
    int32_t m_allow_module_evaluation_microtasks = 0;

    // Promise error tracking (per-isolate, shared across fibers)
    v8::Global<v8::Array> m_promise_error;
    int32_t m_promise_error_no = 0;
    int32_t m_js_scope_depth = 0;

    obj_ptr<SecureContext_base> m_ctx;

    // 解析缓存族：只缓存成功结果（负结果不入库），
    // 详见 plans/sandbox-resolve-cache-remediation-plan.md
    LruCache<std::pair<result_t, obj_ptr<Buffer_base>>> m_file_cache;
    LruCache<std::pair<result_t, exlib::string>> m_realpath_cache;
    LruCache<int32_t> m_stat_cache; // 0 = file, 1 = directory; only successful results are cached

public:
    void get_stdin(obj_ptr<Stream_base>& retVal);
    void get_stdout(obj_ptr<Stream_base>& retVal);
    void get_stderr(obj_ptr<Stream_base>& retVal);
    void set_stdio(int32_t fd, Stream_base* stream);
};

} /* namespace fibjs */
