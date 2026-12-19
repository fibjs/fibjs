/*
 * Worker.cpp
 *
 *  Created on: Apr 18, 2017
 *      Author: lion
 */

#include "object.h"
#include "Worker.h"
#include "SandBox.h"
#include "Fiber.h"
#include "file_path.h"
#include "path.h"
#include "ifs/worker_threads.h"
#include "ifs/process.h"
#include "ifs/v8.h"
#include "Buffer.h"
#include "MessagePort.h"
#include "SimpleObject.h"
#include "EventScope.h"
#include <uv/include/uv.h>
#include <map>

namespace fibjs {

DECLARE_MODULE(worker_threads);

// ---------------------------------------------------------------------------
// Live worker registry, the data behind worker_threads.getWorkers()
//
// The snapshot must not ask a worker thread for anything: a cross-isolate
// request can sit behind the worker's own JavaScript (a busy loop, a blocking
// native call) and deadlock the caller. The registry therefore keeps only
// immutable scalars plus the Isolate* of the worker (a worker shell is never
// freed, see Isolate::dispose_v8), and the counters are read from the shell's
// atomics and its resource registry. An entry lives from the Worker
// constructor until the worker's V8 isolate is released, so a worker stuck in
// teardown stays visible on purpose.
// ---------------------------------------------------------------------------
namespace {

struct WorkerRecord {
    int32_t threadId = 0;
    int32_t parentThreadId = 0;
    int64_t startedAt = 0;
    Isolate* isolate = nullptr;
    bool referenced = true;
    exlib::string script;
};

exlib::spinlock s_workerLock;
std::map<int32_t, WorkerRecord> s_workerRecords;

}

static int32_t thread_id_of(Isolate* isolate)
{
    // The same convention as worker_threads.threadId: the main thread is 0,
    // every other isolate is identified by its own id.
    if (!isolate || !isolate->m_parent_worker)
        return 0;

    return isolate->m_id;
}

static void register_worker(Isolate* isolate, const exlib::string& script)
{
    WorkerRecord rec;

    rec.threadId = isolate->m_id;
    rec.parentThreadId = thread_id_of(Isolate::current());
    rec.startedAt = uv_hrtime();
    rec.isolate = isolate;
    rec.script = script;

    std::lock_guard<exlib::spinlock> lock(s_workerLock);
    s_workerRecords[rec.threadId] = rec;
}

static void set_worker_referenced(int32_t threadId, bool referenced)
{
    std::lock_guard<exlib::spinlock> lock(s_workerLock);

    auto it = s_workerRecords.find(threadId);
    if (it != s_workerRecords.end())
        it->second.referenced = referenced;
}

static void unregister_worker(int32_t threadId)
{
    std::lock_guard<exlib::spinlock> lock(s_workerLock);
    s_workerRecords.erase(threadId);
}

static const char* worker_state_name(Isolate::State state)
{
    switch (state) {
    case Isolate::State::Running:
        return "running";
    case Isolate::State::Quiescing:
        return "quiescing";
    case Isolate::State::Stopping:
        return "stopping";
    case Isolate::State::V8Disposed:
        return "disposed";
    }

    return "unknown";
}

result_t worker_threads_base::getWorkers(std::vector<obj_ptr<WorkerInfo>>& retVal)
{
    // Copy the records out first: the map lock must not be held while the
    // counters of another isolate are read, and the caller iterates a stable
    // snapshot even if a worker registers or unregisters meanwhile.
    std::vector<WorkerRecord> records;

    {
        std::lock_guard<exlib::spinlock> lock(s_workerLock);
        records.reserve(s_workerRecords.size());
        for (auto& item : s_workerRecords)
            records.push_back(item.second);
    }

    int64_t now = uv_hrtime();

    for (auto& rec : records) {
        obj_ptr<WorkerInfo> info = new WorkerInfo();

        info->threadId = rec.threadId;
        info->parentThreadId = rec.parentThreadId;
        info->script = rec.script;
        info->age = (double)(now - rec.startedAt) / 1000000;
        info->state = worker_state_name(rec.isolate->state());
        info->activity = rec.isolate->activity_count();
        info->resources = rec.isolate->holding_object_count();
        info->waiters = rec.isolate->wait_count();
        info->disposeBlocked = Isolate::dispose_blocked_name(rec.isolate->dispose_blocked());
        info->referenced = rec.referenced;

        retVal.emplace_back(info);
    }

    return result_t();
}

void append_worker_report(exlib::string& out)
{
    // Same snapshot discipline as getWorkers(): copy the records, then read the
    // shells. Nothing here asks a worker thread for anything, so the report can
    // be produced while a worker is stuck in a busy loop or in teardown.
    std::vector<WorkerRecord> records;

    {
        std::lock_guard<exlib::spinlock> lock(s_workerLock);
        records.reserve(s_workerRecords.size());
        for (auto& item : s_workerRecords)
            records.push_back(item.second);
    }

    char buf[256];

    snprintf(buf, sizeof(buf), "workers (total=%d):\n", (int32_t)records.size());
    out.append(buf);

    if (records.empty()) {
        out.append("  (none)\n");
        return;
    }

    int64_t now = uv_hrtime();

    for (auto& rec : records) {
        Isolate* isolate = rec.isolate;
        const char* blocked = Isolate::dispose_blocked_name(isolate->dispose_blocked());

        if (!blocked[0])
            blocked = "-";

        snprintf(buf, sizeof(buf),
            "  #%d parent=%d state=%s activity=%d resources=%d waiters=%d"
            " referenced=%s age=%dms disposeBlocked=%s script=",
            rec.threadId, rec.parentThreadId, worker_state_name(isolate->state()),
            isolate->activity_count(), isolate->holding_object_count(),
            isolate->wait_count(), rec.referenced ? "true" : "false",
            (int32_t)((now - rec.startedAt) / 1000000), blocked);
        out.append(buf);
        out.append(rec.script);
        out.append(1, '\n');
    }
}

// D1 rollout flag. On by default; FIBJS_DISPOSE_WORKER_ISOLATE=0 opts out
// (e.g. to bisect a worker teardown problem). Parsed once through env_flag(),
// which accepts 0/false/off/no as the opt-out.
static bool dispose_worker_isolate_enabled()
{
    static bool s = env_flag("FIBJS_DISPOSE_WORKER_ISOLATE", true);

    return s;
}

static bool starts_with(const exlib::string& value, const char* prefix)
{
    size_t prefix_len = strlen(prefix);
    return value.length() >= prefix_len && !strncmp(value.c_str(), prefix, prefix_len);
}

static result_t throw_worker_path_error(Isolate* isolate)
{
    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Value> err = v8::Exception::TypeError(isolate->NewString(
        "The worker script or module filename must be an absolute path or a relative path starting with './' or '../'."));
    err.As<v8::Object>()->Set(context, isolate->NewString("code"), isolate->NewString("ERR_WORKER_PATH")).IsJust();
    isolate->m_isolate->ThrowException(err);
    return result_t(CALL_E_JAVASCRIPT);
}

result_t worker_threads_base::get_isMainThread(bool& retVal)
{
    Isolate* isolate = Isolate::current();
    retVal = (isolate == NULL || isolate->m_parent_worker == NULL);
    return result_t();
}

result_t worker_threads_base::get_threadId(int32_t& retVal)
{
    Isolate* isolate = Isolate::current();
    if (isolate == NULL || isolate->m_parent_worker == NULL)
        retVal = 0;
    else
        retVal = isolate->m_id;

    return result_t();
}

result_t worker_threads_base::get_parentPort(obj_ptr<MessagePort_base>& retVal)
{
    Isolate* isolate = Isolate::current();

    if (isolate->m_parent_port == NULL)
        return result_t::return_null();

    retVal = isolate->m_parent_port;

    return result_t();
}

result_t worker_threads_base::get_workerData(v8::Local<v8::Value>& retVal)
{
    Isolate* isolate = Isolate::current();

    if (isolate->m_parent_worker == NULL)
        return result_t::return_null();

    obj_ptr<Worker> worker = isolate->m_parent_worker.As<Worker>();
    if (!worker->m_has_worker_data || worker->m_workerData == NULL)
        return result_t::return_null();

    return v8_base::deserialize(worker->m_workerData, retVal);
}

result_t worker_threads_base::receiveMessageOnPort(MessagePort_base* port, v8::Local<v8::Value>& retVal)
{
    MessagePort* messagePort = static_cast<MessagePort*>(port);
    if (messagePort == NULL)
        return result_t::type_mismatch();

    if (!messagePort->receiveMessage(retVal)) {
        retVal = v8::Undefined(Isolate::current()->m_isolate);
        return result_t();
    }

    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> ctx = isolate->context();
    v8::Local<v8::Object> message = v8::Object::New(isolate->m_isolate);
    message->Set(ctx, isolate->NewString("message"), retVal).IsJust();
    retVal = message;

    return result_t();
}

// Mark an object as not cloneable. No-op in fibjs: fibjs uses V8's
// ValueSerializer for postMessage, which does not honor Node.js's
// transfer_mode_private_symbol. The API is provided for compatibility
// with packages (e.g. undici) that call it in Web API constructors.
result_t worker_threads_base::markAsUncloneable(v8::Local<v8::Value> object)
{
    return result_t();
}

// Mark an object as not transferable. No-op in fibjs.
result_t worker_threads_base::markAsUntransferable(v8::Local<v8::Value> object)
{
    return result_t();
}

// Check if an object is marked as not transferable. Always returns false
// in fibjs since markAsUntransferable is a no-op.
result_t worker_threads_base::isMarkedAsUntransferable(v8::Local<v8::Value> object, bool& retVal)
{
    retVal = false;
    return result_t();
}

result_t Worker_base::_new(exlib::string path, WorkerOptions* opts,
    obj_ptr<Worker_base>& retVal, v8::Local<v8::Object> This)
{
    bool isEval = opts && opts->eval.value_or(false);
    result_t hr;

    if (!isEval) {
        bool isAbs = false;
        path_base::isAbsolute(path, isAbs);
        bool isRelativeWorkerPath = starts_with(path, "./") || starts_with(path, "../");
        bool isFileUrl = starts_with(path, "file://");

        if (!isAbs && !isRelativeWorkerPath && !isFileUrl)
            return throw_worker_path_error(Isolate::current());

        hr = absolute_file_path_like(path, path);
        if (hr.failed())
            return hr;

        path_base::isAbsolute(path, isAbs);
        if (!isAbs)
            return throw_worker_path_error(Isolate::current());
    }

    obj_ptr<Worker> worker = isEval ? new Worker(path, opts, true) : new Worker(path, opts);

    if (opts) {
        if (opts->file_system.has_value())
            worker->m_isolate->m_enable_FileSystem = opts->file_system.value();

        if (opts->safe_buffer.has_value())
            worker->m_isolate->m_safe_buffer = opts->safe_buffer.value();

        if (opts->workerData.has_value()) {
            obj_ptr<Buffer_base> workerData;
            hr = v8_base::serialize(opts->workerData.value(), workerData);
            if (hr.failed())
                return hr;

            worker->m_peer_worker->m_workerData = workerData;
            worker->m_peer_worker->m_has_worker_data = true;
        }
    }

    worker->wrap(This);
    obj_ptr<EventScope> scope = EventScope::start(worker.get());
    if (!scope)
        return result_t::invalid_call();
    worker->m_scope = scope;
    worker->isolate_ref();
    worker->start();

    retVal = worker;
    return result_t();
}

void Worker::start()
{
    m_isolate->sync([this]() {
        _main();
    });
}

void Worker::_main()
{
    JSFiber::EnterJsScope s;

    // 启动前就已被 terminate（或已进入终止流程）：不执行脚本、不发 online，
    // 直接按 terminated 语义结束（与 Node 一致：terminate 在 online 前的 worker 不会 online）。
    if (m_isolate->is_terminating()) {
        emitExit(1);
        return;
    }

    m_isolate->start_profiler();
    m_peer_worker->wrap();
    postEvent("online");

    m_isolate->m_topSandbox = new SandBox();
    m_isolate->m_topSandbox->addBuiltinModules();
    m_isolate->m_topSandbox->installBuffer();

    if (!m_isolate->m_jsCode.empty())
        s.m_hr = m_isolate->m_topSandbox->run_worker_source(m_isolate->m_fname, m_isolate->m_jsCode, m_peer_worker);
    else
        s.m_hr = m_isolate->m_topSandbox->run_worker(m_isolate->m_fname, m_peer_worker);
    if (s.m_hr.failed()) {
        // 终止已生效且 JS 已解栈回到这里：清掉粘性终止标志，避免毒化收尾期 JS。
        // 父侧收尾任务可能在本线程还没观察到中断时就先跑过了（见 requestTerminate
        // 里的说明），那种情况下标志一直留到现在，必须在这里清。
        if (m_isolate->is_terminating())
            m_isolate->m_isolate->CancelTerminateExecution();

        // isolate 已处于终止中（worker.terminate() 中断了 JS）时，中断异常不作为错误上报，
        // 与 Node.js 一致：terminate 不产生 error 事件；退出码仍按 terminated 的 1 处理。
        if (!m_isolate->is_terminating()) {
            // 与 Node 对齐：error 载荷是「原始错误」语义 —— message 为异常自身的 message，
            // 位置/调用栈放在 stack；而不是把整段格式化报告塞进 message。
            v8::Local<v8::Context> ctx = m_isolate->context();
            v8::Local<v8::Value> ex = s.try_catch.Exception();
            exlib::string message, stack;

            if (!ex.IsEmpty() && ex->IsObject()) {
                v8::Local<v8::Object> o = ex.As<v8::Object>();
                v8::Local<v8::Value> v;

                if (o->Get(ctx, m_isolate->NewString("message")).ToLocal(&v) && !v->IsUndefined())
                    message = m_isolate->toString(v);
                if (o->Get(ctx, m_isolate->NewString("stack")).ToLocal(&v) && !v->IsUndefined())
                    stack = m_isolate->toString(v);
            }

            if (message.empty())
                message = GetException(s.try_catch, s.m_hr, false, false);

            obj_ptr<NError> err = new NError(message);
            if (!stack.empty())
                err->setStack(stack);

            Variant errArg = err;
            postEvent("error", &errArg, 1);
        }

        emitExit(1);
        return;
    }

    return;
}

Worker::Worker(exlib::string path, WorkerOptions* opts)
{
    m_isolate = new Isolate(path);
    m_threadId = m_isolate->m_id;
    m_exited = false;
    m_terminating = false;
    m_has_worker_data = false;
    register_worker(m_isolate, path);
    m_isolate->m_parent_worker = m_peer_worker = new Worker(this);
    m_peer_worker->holder(m_isolate);

    obj_ptr<MessagePort> parentPort = new MessagePort();
    obj_ptr<MessagePort> childPort = new MessagePort();
    parentPort->setPeer(childPort);
    childPort->setPeer(parentPort);
    parentPort->holder(Isolate::current());
    childPort->holder(m_isolate);

    parentPort->setCanDeliverInline(true);
    childPort->setCanDeliverInline(true);

    parentPort->setRawMessageMode(true);
    parentPort->setMessageTarget(this);
    childPort->setRawMessageMode(true);

    m_port = parentPort;
    m_peer_worker->m_port = childPort;
    m_isolate->m_parent_port = childPort;
}

Worker::Worker(exlib::string source, WorkerOptions* opts, bool isEval)
{
    exlib::string cwd;
    process_base::cwd(cwd);
    if (!cwd.empty() && cwd[cwd.length() - 1] != PATH_SLASH)
        cwd.append(1, PATH_SLASH);

    exlib::string workerPath = cwd + "[worker eval].js";
    m_isolate = new Isolate(workerPath, source);

    m_threadId = m_isolate->m_id;
    m_exited = false;
    m_terminating = false;
    m_has_worker_data = false;
    register_worker(m_isolate, workerPath);
    m_isolate->m_parent_worker = m_peer_worker = new Worker(this);
    m_peer_worker->holder(m_isolate);

    obj_ptr<MessagePort> parentPort = new MessagePort();
    obj_ptr<MessagePort> childPort = new MessagePort();
    parentPort->setPeer(childPort);
    childPort->setPeer(parentPort);
    parentPort->holder(Isolate::current());
    childPort->holder(m_isolate);

    parentPort->setCanDeliverInline(true);
    childPort->setCanDeliverInline(true);

    parentPort->setRawMessageMode(true);
    parentPort->setMessageTarget(this);
    childPort->setRawMessageMode(true);

    m_port = parentPort;
    m_peer_worker->m_port = childPort;
    m_isolate->m_parent_port = childPort;
}

Worker::~Worker()
{
    cancelEventScope();
}

result_t Worker::get_threadId(int32_t& retVal)
{
    retVal = m_threadId;
    return result_t();
}

bool Worker::canEmit(exlib::string ev)
{
    return !(ev == "online" && m_isolate && m_isolate->is_terminating());
}

// V8 中断回调：在**目标 isolate 自己的线程**上、正在执行的 JS 的下一个 interrupt
// check 点被调用。它不依赖目标 isolate 的事件循环，所以能打断纯 JS 死循环
// —— 这正是下面 sync() 收尾任务做不到的（busy loop 下那个任务队列永远不被消费）。
static void worker_terminate_interrupt(v8::Isolate* isolate, void* data)
{
    isolate->TerminateExecution();
}

// 终止 worker（同步发起，不等待退出）
//
// 硬中断（G2-b，始终开启）：worker.terminate() 把终止请求投递到 worker isolate 的 V8 中断队列，
// 由 V8 在正在执行的 JS 的下一个 interrupt check 点回调 —— **不依赖 worker 的事件循环**，
// 所以纯 JS 死循环、Atomics.wait 这类场景也能被终止；软中断（只在 fibjs 可控的
// JS/native 边界生效）做不到这一点（实测 terminate() 永不返回）。
//
// 代价与约束：TerminateExecution 是 V8 的**粘性**标志，会溢出到中断点之后的 JS。
// 因此有两处必须遵守：
//   1) 清标志要排在**任何 V8 调用之前** —— 见下面收尾任务里的 CancelTerminateExecution()
//      （JSFiber::EnterJsScope 的构造内部会 wrap() 创建 V8 对象，标志未清时会拿到空句柄）。
//   2) 被打断路径上的代码不得把「可能为空的句柄」交给 V8。已修：Buffer::load_module()
//      （require 被中断时 _buffer 是空句柄却传给了 Object::Set，崩溃栈为
//      Object::Set → PropertySetterCallback → Handle<Object>::operator*）。
//
// 该行为始终开启，不再提供环境变量开关。
void Worker::requestTerminate()
{
    if (m_exited || m_terminating)
        return;

    m_terminating = true;
    m_isolate->m_exitCode = 1;
    m_isolate->m_terminating = true;
    // Re-arm the JS termination at every native boundary as well: the interrupt
    // below can be lost when the teardown closure cancels it.
    m_isolate->require_termination();

    // 粘性终止标志由收尾任务「借用后还原」/ _main 的解栈路径负责处理。
    if (m_isolate->m_isolate)
        m_isolate->m_isolate->RequestInterrupt(worker_terminate_interrupt, nullptr);

    obj_ptr<MessagePort> mainPort = m_port;
    obj_ptr<MessagePort> peerPort = m_peer_worker ? m_peer_worker->m_port : nullptr;

    if (mainPort)
        mainPort->close();

    Isolate* peerIsolate = peerPort ? peerPort->get_holder() : nullptr;
    if (!peerIsolate)
        return;

    // 收尾任务（在 worker 的 JS 线程上执行）：停 holder、关端口。
    //
    // 顺序很关键：CancelTerminateExecution() 必须排在**任何 V8 调用之前** ——
    // JSFiber::EnterJsScope 的构造会 wrap() 创建 V8 对象，粘性终止标志未清时会
    // 拿到空句柄而崩溃。
    // 但它只能是**借用**，不能是“清掉”：若终止请求还没被 JS 消费（JS 可能正卡在
    // 会让出事件循环的 sync 型 native 调用里，实测 zlib.deflateSync 走 AsyncCall
    // 就是如此，timer 能在它返回前触发），清完不还原就等于取消了这次终止 ——
    // JS 会接着跑，terminate() 永不收敛。故先记下原状态，做完 V8 收尾立即还原。
    peerIsolate->sync([peerIsolate, peerPort]() {
        v8::Isolate* v8_isolate = peerIsolate->m_isolate;
        bool was_terminating = v8_isolate->IsExecutionTerminating();
        v8_isolate->CancelTerminateExecution();

        {
            JSFiber::EnterJsScope s;

            // Stop the resources and complete the waits teardown owns: a fiber
            // parked in coroutine.sleep executes no JavaScript, so the
            // interrupt posted above is never delivered to it and the worker
            // would keep sleeping until the deadline.
            peerIsolate->quiesce();
            peerPort->close();
        }

        // 还原：若 JS 还没真正观察到终止，让它在下个检查点被终止；
        // 此时置上的粘性标志由 _main 的解栈路径负责清掉。
        //
        // 不在这里补投中断：`quiesce()` 唤醒的 fiber 恢复执行时会经过
        // native→JS 边界，`SnapshotJsScope` 看到 require_termination() 的
        // 标志就会重新 TerminateExecution()，重挂起的循环因此每轮都会被打断。
        if (was_terminating)
            v8_isolate->TerminateExecution();

    });
}

// worker isolate 内部（process.exit()）触发的自我退出：只结束本 worker 线程。
// 复用 terminate 的收敛语义，但全部在**当前（worker）线程**上直接执行：与 requestTerminate 同理，
// 不能靠投递任务 —— JS 正在执行时那个队列不会被消费。
// 注意：不置父侧对象的 m_terminating，退出码保持传入值（Node：worker 内 process.exit(N) → exit code N）。
void Worker::exitFromInside(int32_t code)
{
    Isolate* isolate = holder();

    isolate->m_exitCode = code;
    isolate->m_terminating = true;
    // Every fiber has to stop at its next native boundary, not only the one
    // that called process.exit().
    isolate->require_termination();

    // 关闭本 isolate 的 parentPort（两端都关，父侧收尾路径与 terminate 一致）
    if (m_port)
        m_port->close();
    if (m_peer_worker && m_peer_worker->m_port)
        m_peer_worker->m_port->close();

    // 停掉本 isolate 的 holding 对象，并完成收尾能完成的等待（sleep 等 deadline）
    isolate->quiesce();

    // 中断本 isolate 的 JS：process.exit() 之后的语句不再执行。
    // 用**软中断**（每 fiber 的 m_termed + 既有的 SnapshotJsScope 钩子，与 TimeoutScope 同一套机制），
    // 只在 fibjs 可控的 JS/native 边界上生效；不用硬 TerminateExecution —— 后者会把
    // V8 粘性终止标志溢出中断点，毒化收尾期 JS（实测为 worker 线程空 handle 崩溃）。
    //
    // 先投递「让出后取消」：软中断在边界上升级为 V8 终止后，这里把标志清掉，
    // 避免它跨过中断点影响收尾期的 JS。
    isolate->sync([isolate]() {
        isolate->m_isolate->CancelTerminateExecution();
    });

    JSFiber* fb = JSFiber::current();
    if (fb)
        fb->m_termed = true;
}

// 供 process.cpp 调用的轻量入口（避免其依赖 Worker 的内部布局）
void worker_exit_from_inside(Isolate* isolate, int32_t code)
{
    obj_ptr<Worker> worker = isolate->m_parent_worker.As<Worker>();
    if (worker)
        worker->exitFromInside(code);
}

// 与 Node.js 对齐：terminate() 返回 Promise，在 worker 退出（exit 事件）时以退出码 resolve。
// 终止动作仍然是在本次调用中同步发起的（不等下一 tick），等待退出码则是异步完成的。
result_t Worker::terminate(int32_t& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        // 同步阶段就发起终止。promise/callback 形态的方法在同步阶段持有
        // object_base 的任务锁，异步阶段要等锁释放后才在池线程上执行
        // （AsyncCallBack::check_result -> enterTask），若把 requestTerminate()
        // 留给异步阶段，terminate() 调用返回到异步阶段真正运行之间，同一 JS
        // tick 里已排队的 message 事件仍会被投递、worker 也还在调度新 fiber。
        requestTerminate();
        return result_t::nosync();
    }

    m_terminate_lock.lock();
    if (m_exited) {
        // 已经退出：立即以记录到的退出码完成（与 Node 一致）
        int32_t exitCode = m_exitCode;
        m_terminate_lock.unlock();
        retVal = exitCode;
        return result_t();
    }
    m_terminate_waiters.push_back({ std::move(ac), &retVal });
    m_terminate_lock.unlock();

    requestTerminate();

    return result_t::pending();
}

result_t Worker::postMessage(v8::Local<v8::Value> data)
{
    if (m_port == NULL)
        return result_t::invalid_call();

    return m_port->postMessage(data);
}

result_t Worker::postMessage(v8::Local<v8::Value> data, v8::Local<v8::Array> transfer)
{
    if (m_port == NULL)
        return result_t::invalid_call();

    return m_port->postMessage(data, transfer);
}

result_t Worker::ref()
{
    // A worker that already exited is no longer a live handle; .ref() must
    // not resurrect it and keep the process waiting forever.
    if (!m_exited) {
        isolate_keepalive_ref();
        set_worker_referenced(m_threadId, true);
    }

    return result_t();
}

result_t Worker::unref()
{
    isolate_keepalive_unref();
    set_worker_referenced(m_threadId, false);

    return result_t();
}

result_t Worker::onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func)
{
    if (type == "newListener") {
        if (m_port && ev == "message")
            m_port->start();
    }

    return result_t();
}

void Worker::postEvent(exlib::string ev, Variant* args, int32_t argCount)
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->post(std::move(ev), args, argCount);
}

void Worker::finishEventScope()
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->finish();
}

void Worker::cancelEventScope()
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->cancel();
}

void Worker::onIsolateIdle(int32_t exitCode)
{
    Isolate* isolate = m_isolate;
    bool dispose = isolate && dispose_worker_isolate_enabled();

    if (m_terminating)
        exitCode = 1;

    // emitExit() is idempotent: a terminated/errored worker reports it from
    // _main() on the child thread *before* the isolate becomes idle. Do not
    // return early here — the early return used to skip the service
    // shutdown/join for exactly those workers, leaking the thread as well.
    emitExit(exitCode);

    if (dispose) {
        // The JS thread is parked in FiberProcRunJavascript's job loop. Mark
        // the lifecycle stopping first: stop() implementations must not be
        // able to post new work (post_job rejects now), then stop the
        // unref()ed transactions that are still in flight and complete the
        // waits a stop() cannot reach (sleep deadlines).
        isolate->begin_stop();

        if (isolate->holding_object_count() > 0)
            isolate_trace("onIsolateIdle %p: stopping %d active object(s)",
                (void*)isolate, isolate->activity_count());

        isolate->quiesce();

        // Wake every parked fiber so they observe the Stopping state and
        // unwind their V8 scopes. Without this the thread exits with the
        // scopes still on the abandoned fiber stacks and v8::Isolate::
        // Dispose() would abort ("isolate that is entered by a thread").
        isolate->wake_idle_fibers(512);
        isolate_trace("onIsolateIdle %p: stop+wake", (void*)isolate);
    }

    if (isolate && isolate->m_jsService) {
        exlib::Service* svc = isolate->m_jsService;

        {
            // Stop new jobs before the queue consumer disappears: a
            // post_job() that slips through here would wake an idle job fiber
            // whose m_pService is the service released below (a
            // use-after-free of exlib::Service seen on ppc64 and loong64).
            std::lock_guard<exlib::spinlock> lock(isolate->m_jsServiceLock);
            isolate->m_jsService = NULL;
            isolate->m_jsServiceClosed = true;
        }

        // The service keeps draining what was queued before the detach; a job
        // that still touches the isolate runs on the JS thread while both the
        // isolate and the service are alive.
        svc->shutdown();
        svc->join();
        svc->Unref();
    }

    // P1: stop() is cooperative.  Timer cleanup runs on the exlib timer
    // thread and socket close callbacks on the shared uv loop; give them a
    // bounded window to call activity_end() before deciding whether V8 can be
    // freed.  Waiting here (after the JS thread joined) cannot run new JS, so
    // it is safe to yield the parent fiber.
    if (dispose && isolate->activity_count() > 0) {
        int32_t waited = 0;
        while (isolate->activity_count() > 0 && waited < 1000) {
            exlib::Fiber::sleep(1);
            waited++;
        }

        if (isolate->activity_count() > 0)
            isolate_trace("onIsolateIdle %p: %d active object(s) after %dms",
                (void*)isolate, isolate->activity_count(), waited);
    }

    // D1 (default-on): with all JS fibers unwound, release the V8 heap and
    // keep the fibjs::Isolate shell as a tombstone. Addon isolates and
    // isolates that V8 still considers entered keep their V8 isolate (leak,
    // safe fallback) and are reported under FIBJS_ISOLATE_TRACE.
    if (dispose) {
        if (isolate->dispose_v8()) {
            isolate->unlink_from_global_list();
            unregister_worker(isolate->m_id);
            isolate_trace("onIsolateIdle %p: v8 released, shell kept", (void*)isolate);
            m_isolate = nullptr;
        } else {
            isolate_trace("onIsolateIdle %p: v8 kept (not reclaimable safely)", (void*)isolate);
        }
    } else if (isolate) {
        // The isolate release is switched off: every worker keeps its V8 heap
        // by design, so a record per worker would only track the churn.
        unregister_worker(isolate->m_id);
    }
    // isolate == NULL: the second idle callback of an already disposed worker
    // (m_isolate is cleared above); its record was removed with the dispose.
}

result_t Worker::emitMessage(v8::Local<v8::Value> data)
{
    // terminate() 之后不再投递 message：终止请求置位 m_terminating 后，父侧
    // MessagePort 里已排队的消息（close 的 D2 语义会继续投递）以及线程间
    // 仍在途的 enqueue 任务都会陆续到达，但它们都是终止前产生的积压，不能
    // 在 terminate() 之后变成新的 message 事件（也不能再借事件调度 JS fiber）。
    if (m_terminating)
        return result_t();

    bool retVal;
    return emit("message", &data, 1, retVal);
}

void Worker::emitExit(int32_t exitCode)
{
    std::vector<TerminateWaiter> waiters;

    m_terminate_lock.lock();
    if (m_exited) {
        m_terminate_lock.unlock();
        return;
    }

    m_exited = true;
    m_exitCode = exitCode;
    waiters.swap(m_terminate_waiters);
    m_terminate_lock.unlock();

    set_worker_referenced(m_threadId, false);

    obj_ptr<MessagePort> mainPort = m_port;
    obj_ptr<MessagePort> peerPort = m_peer_worker ? m_peer_worker->m_port : nullptr;

    if (mainPort)
        mainPort->close();

    if (peerPort) {
        Isolate* peerIsolate = peerPort->get_holder();
        if (peerIsolate)
            peerIsolate->sync([peerPort]() {
                JSFiber::EnterJsScope s;
                peerPort->close();
            });
    }

    Variant exitValue = static_cast<int32_t>(exitCode);
    postEvent("exit", &exitValue, 1);
    finishEventScope();
    isolate_unref();

    // Node 语义：terminate() 的 Promise 在 exit 之后以退出码 resolve。
    // EventScope 的投递链比原来的直接 post 多一层 pump job；直接在这里投递
    // waiter 会让 Promise 回调先于 exit listener 执行。用两段 JS 队列任务把
    // waiter 完成排到 pump 和 AsyncEmitter 的 exit 任务之后（队列 FIFO）。
    if (!waiters.empty()) {
        Isolate* isolate = get_holder();
        if (isolate && isolate->m_isolate) {
            auto state = std::make_shared<std::vector<TerminateWaiter>>(std::move(waiters));
            isolate->sync([isolate, state, exitCode]() {
                isolate->sync([state, exitCode]() {
                    for (auto& waiter : *state) {
                        *waiter.retVal = exitCode;
                        waiter.ac.post(result_t());
                    }
                });
            });
        } else {
            for (auto& waiter : waiters) {
                *waiter.retVal = exitCode;
                waiter.ac.post(result_t());
            }
        }
    }
}

bool Worker::hasExitListeners()
{
    int32_t count = 0;
    listenerCount(holder()->NewString("exit"), count);
    return count > 0;
}
}
