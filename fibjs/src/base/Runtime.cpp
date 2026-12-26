/*
 * Runtime.cpp
 *
 *  Created on: Jul 23, 2012
 *      Author: lion
 */

#include "object.h"
#include "ifs/os.h"
#include "ifs/fs.h"
#include "ifs/process.h"
#include "options.h"
#include "Runtime.h"
#include "fibjs.h"
#include "Buffer.h"
#include <locale.h>
#include <algorithm>
#include <chrono>
#include <condition_variable>
#include <cstdint>
#include <map>
#include <memory>
#include <mutex>
#include <unordered_map>
#include <vector>
#include "include/libplatform/libplatform.h"
#include "v8/src/base/sys-info.h"
#include "v8/src/libplatform/default-platform.h"
#include <exlib/include/thread.h>

#define POSTJECT_SENTINEL_FUSE "FIBJS_FUSE_fe21d3488eb4cdf267e5ea624f2006ce"
#include "postject-api.h"
#undef POSTJECT_SENTINEL_FUSE

namespace fibjs {

void InitializeDateUtils();
void InitializeAcPool();
void InitializeAsyncIOThread();
void initializeUVAsyncThread();
void init_signal();
void init_sym();
void init_binding();

void init_argv(int32_t argc, char** argv);
void init_start_argv(int32_t argc, char** argv);
void options(int32_t& pos, char* argv[]);
result_t ifZipFile(exlib::string filename, bool& retVal);

void init_tls();

exlib::string s_root;
v8::Platform* g_default_platform;

namespace {

static void wake_isolate_for_foreground_tasks(Isolate* isolate);

class ForegroundTaskState;

struct ForegroundWakeToken {
    std::weak_ptr<ForegroundTaskState> state;
    int64_t task_deadline = INT64_MAX;
    std::atomic<bool> cancelled { false };
    uint64_t id = 0; // Guarded by ForegroundWakeScheduler::m_mutex.
};

class ForegroundTaskState : public std::enable_shared_from_this<ForegroundTaskState> {
public:
    std::atomic<Isolate*> isolate { nullptr };

    ~ForegroundTaskState();

    void set_isolate(Isolate* iso)
    {
        {
            std::lock_guard<exlib::spinlock> lock(m_wakeLock);
            isolate.store(iso, std::memory_order_release);
        }
        reschedule_wake();
    }

    void clear_isolate();

    // Registers a delayed task before it is posted to the inner runner.  The
    // entry stays dormant (INT64_MAX) until activate_delayed() stamps the
    // deadline computed after the inner post returned, so the wake can never
    // be scheduled ahead of the runner's own deadline check.
    uint64_t add_delayed()
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        uint64_t id = m_nextId++;
        m_delayed[id] = INT64_MAX;
        return id;
    }

    void activate_delayed(uint64_t id, int64_t deadline_us)
    {
        {
            std::lock_guard<exlib::spinlock> lock(m_lock);
            auto it = m_delayed.find(id);
            if (it == m_delayed.end())
                return;
            it->second = deadline_us;
            update_next_locked();
        }
        reschedule_wake();
    }

    void remove_delayed(uint64_t id)
    {
        {
            std::lock_guard<exlib::spinlock> lock(m_lock);
            if (m_delayed.erase(id) == 0)
                return;
            update_next_locked();
        }
        reschedule_wake();
    }

    int64_t next_delayed() const
    {
        return m_next_delayed.load(std::memory_order_acquire);
    }

    void wake_from_timer(const std::shared_ptr<ForegroundWakeToken>& token)
    {
        Isolate* iso = nullptr;

        {
            std::lock_guard<exlib::spinlock> lock(m_wakeLock);
            if (m_wakeToken != token)
                return;

            m_wakeToken.reset();
            iso = isolate.load(std::memory_order_acquire);
        }

        if (iso)
            wake_isolate_for_foreground_tasks(iso);
    }

private:
    void update_next_locked()
    {
        int64_t next = INT64_MAX;
        for (const auto& item : m_delayed) {
            if (item.second < next)
                next = item.second;
        }
        m_next_delayed.store(next, std::memory_order_release);
    }

    void reschedule_wake();

private:
    // Delayed-task map: every critical section is a short map operation.
    exlib::spinlock m_lock;
    std::map<uint64_t, int64_t> m_delayed;
    uint64_t m_nextId = 1;
    std::atomic<int64_t> m_next_delayed { INT64_MAX };

    // Short token pointer swap under a spinlock. Scheduler add/cancel calls are
    // made after unlocking; the scheduler owns the only std::mutex/cv.
    exlib::spinlock m_wakeLock;
    std::shared_ptr<ForegroundWakeToken> m_wakeToken;
};

class ForegroundWakeScheduler : public exlib::OSThread {
public:
    static ForegroundWakeScheduler* instance()
    {
        static ForegroundWakeScheduler* s_instance = new ForegroundWakeScheduler();
        return s_instance;
    }

    static void schedule(const std::shared_ptr<ForegroundWakeToken>& token)
    {
        instance()->add(token);
    }

    static void cancel(const std::shared_ptr<ForegroundWakeToken>& token)
    {
        instance()->remove(token);
    }

private:
    using SlotMap = std::multimap<int64_t, std::shared_ptr<ForegroundWakeToken>>;
    using SlotIter = SlotMap::iterator;

    ForegroundWakeScheduler()
    {
        // An exlib OSThread, not a raw std::thread: V8 in this tree uses
        // exlib::fiber_local for its TLS (current isolate, TimeTicks, ...),
        // which aborts on an unbound OS thread.  The singleton is leaked on
        // purpose so process exit never joins/destructs it.
        start();
    }

    void add(const std::shared_ptr<ForegroundWakeToken>& token)
    {
        std::lock_guard<std::mutex> lock(m_mutex);
        if (token->cancelled.load(std::memory_order_acquire))
            return;
        uint64_t id = m_nextId++;
        token->id = id;
        auto it = m_slots.emplace(token->task_deadline + 1000, token);
        m_byId[id] = it;
        m_cv.notify_one();
    }

    void remove(const std::shared_ptr<ForegroundWakeToken>& token)
    {
        if (!token)
            return;
        // Mark before taking the scheduler mutex: if add() runs later it sees
        // the flag and skips insertion; if add() already ran, remove() finds
        // and erases the entry below.
        token->cancelled.store(true, std::memory_order_release);
        std::lock_guard<std::mutex> lock(m_mutex);
        if (!token->id)
            return;
        auto i = m_byId.find(token->id);
        if (i == m_byId.end())
            return;
        m_slots.erase(i->second);
        m_byId.erase(i);
    }

    void loop();
    virtual void Run() override
    {
        loop();
    }

private:
    // Must stay std::mutex: loop() waits on m_cv with wait_for().
    std::mutex m_mutex;
    std::condition_variable m_cv;
    SlotMap m_slots;
    std::unordered_map<uint64_t, SlotIter> m_byId;
    uint64_t m_nextId = 1;
};

exlib::spinlock s_foreground_states_lock;
std::unordered_map<v8::Isolate*, std::shared_ptr<ForegroundTaskState>> s_foreground_states;
std::unordered_map<Isolate*, std::shared_ptr<ForegroundTaskState>> s_foreground_states_by_isolate;

std::shared_ptr<ForegroundTaskState> foreground_state_for(v8::Isolate* v8_isolate)
{
    if (!v8_isolate)
        return nullptr;

    std::lock_guard<exlib::spinlock> lock(s_foreground_states_lock);
    auto it = s_foreground_states.find(v8_isolate);
    if (it != s_foreground_states.end())
        return it->second;

    auto state = std::make_shared<ForegroundTaskState>();
    s_foreground_states.emplace(v8_isolate, state);
    return state;
}

int64_t foreground_now_us()
{
    return static_cast<int64_t>(g_default_platform->MonotonicallyIncreasingTime() * 1000000.0);
}

static void wake_isolate_for_foreground_tasks(Isolate* isolate)
{
    if (!isolate)
        return;

    if (isolate->is_stopping() || isolate->is_v8_disposed())
        return;

    isolate->m_need_task_pump.store(true, std::memory_order_release);

    // Foreground tasks can be posted from V8 background threads (for
    // example an Atomics.waitAsync waiter) or the delayed-task scheduler.
    // If the isolate is idle there may be no JS job to wake its fiber loop,
    // so post one wakeup job when we are not already on the isolate's JS
    // thread.  v8::Isolate::TryGetCurrent() is safe on plain threads, unlike
    // Runtime::current() (fiber_local) which requires a bound exlib unit.
    if (isolate->m_ready.load(std::memory_order_acquire)) {
        v8::Isolate* target = isolate->m_isolate;
        if (target && v8::Isolate::TryGetCurrent() != target
            && !isolate->is_stopping() && !isolate->is_v8_disposed()
            && !isolate->m_wake_message_loop.exchange(true, std::memory_order_acq_rel)) {
            isolate->sync([isolate]() {
                isolate->m_wake_message_loop.store(false, std::memory_order_release);
                isolate->RunMessageLoopTasks();
            });
        }
    }
}

ForegroundTaskState::~ForegroundTaskState()
{
    std::shared_ptr<ForegroundWakeToken> token = std::move(m_wakeToken);
    if (token)
        ForegroundWakeScheduler::cancel(token);
}

void ForegroundTaskState::clear_isolate()
{
    std::shared_ptr<ForegroundWakeToken> old_token;
    {
        std::lock_guard<exlib::spinlock> lock(m_wakeLock);
        isolate.store(nullptr, std::memory_order_release);
        old_token = std::move(m_wakeToken);
    }
    if (old_token)
        ForegroundWakeScheduler::cancel(old_token);
}

void ForegroundTaskState::reschedule_wake()
{
    std::shared_ptr<ForegroundWakeToken> old_token;
    std::shared_ptr<ForegroundWakeToken> new_token;
    {
        std::lock_guard<exlib::spinlock> lock(m_wakeLock);
        Isolate* iso = isolate.load(std::memory_order_acquire);
        int64_t next = m_next_delayed.load(std::memory_order_acquire);

        if (!iso || next == INT64_MAX) {
            old_token = std::move(m_wakeToken);
        } else if (m_wakeToken && m_wakeToken->task_deadline == next) {
            return;
        } else {
            old_token = std::move(m_wakeToken);
            new_token = std::make_shared<ForegroundWakeToken>();
            new_token->state = shared_from_this();
            new_token->task_deadline = next;
            m_wakeToken = new_token;
        }
    }

    // Publish the new token before cancelling the old one: the scheduler may
    // fire it immediately, and wake_from_timer() must find it as current.
    // Both scheduler calls run outside m_wakeLock.
    if (new_token)
        ForegroundWakeScheduler::schedule(new_token);
    if (old_token)
        ForegroundWakeScheduler::cancel(old_token);
}

void ForegroundWakeScheduler::loop()
{
    for (;;) {
        std::unique_lock<std::mutex> lock(m_mutex);

        if (m_slots.empty()) {
            m_cv.wait(lock);
            continue;
        }

        int64_t now = foreground_now_us();
        int64_t deadline = m_slots.begin()->first;

        if (deadline > now) {
            m_cv.wait_for(lock, std::chrono::microseconds(deadline - now));
            continue;
        }

        std::vector<std::shared_ptr<ForegroundWakeToken>> due;
        while (!m_slots.empty() && m_slots.begin()->first <= now) {
            auto it = m_slots.begin();
            auto token = it->second;
            m_byId.erase(token->id);
            due.push_back(std::move(token));
            m_slots.erase(it);
        }

        lock.unlock();

        for (auto& token : due) {
            if (token->cancelled.load(std::memory_order_acquire))
                continue;
            std::shared_ptr<ForegroundTaskState> state = token->state.lock();
            if (state)
                state->wake_from_timer(token);
        }
    }
}

// Shared between the wrapper task and the posting frame: the wrapper can be
// run and destroyed on the isolate thread before PostDelayedTask returns on a
// background posting thread, so the id and state must outlive the wrapper.
struct DelayedTaskHandle {
    std::shared_ptr<ForegroundTaskState> state;
    uint64_t id = 0;
};

class TrackedDelayedTask : public v8::Task {
public:
    TrackedDelayedTask(std::unique_ptr<v8::Task> task, std::shared_ptr<DelayedTaskHandle> handle)
        : m_task(std::move(task))
        , m_handle(std::move(handle))
    {
        if (m_handle && m_handle->state)
            m_handle->id = m_handle->state->add_delayed();
    }

    ~TrackedDelayedTask() override
    {
        release();
    }

    void Run() override
    {
        release();
        m_task->Run();
    }

private:
    void release()
    {
        if (m_handle && m_handle->state && m_handle->id
            && !m_released.exchange(true, std::memory_order_acq_rel))
            m_handle->state->remove_delayed(m_handle->id);
    }

    std::unique_ptr<v8::Task> m_task;
    std::shared_ptr<DelayedTaskHandle> m_handle;
    std::atomic_bool m_released { false };
};

// V8 posts foreground tasks (FinalizationRegistry cleanup, async GC,
// Atomics.waitAsync notifications, GC jobs, ...) through the isolate's
// TaskRunner.  The default platform's runner has no event-loop integration in
// fibjs, so wrap it to flag the owning isolate whenever work is posted.
class FibjsTaskRunner : public v8::TaskRunner {
public:
    FibjsTaskRunner(std::shared_ptr<v8::TaskRunner> inner,
        std::shared_ptr<ForegroundTaskState> state)
        : m_inner(std::move(inner))
        , m_state(std::move(state))
    {
    }

    bool IdleTasksEnabled() override
    {
        return m_inner->IdleTasksEnabled();
    }

    bool NonNestableTasksEnabled() const override
    {
        return m_inner->NonNestableTasksEnabled();
    }

    bool NonNestableDelayedTasksEnabled() const override
    {
        return m_inner->NonNestableDelayedTasksEnabled();
    }

protected:
    void PostTaskImpl(std::unique_ptr<v8::Task> task, const v8::SourceLocation& location) override
    {
        // Enqueue before waking the isolate: a wake job that runs between the
        // two calls must observe the task already in the runner queue.
        m_inner->PostTask(std::move(task), location);
        notify();
    }

    void PostNonNestableTaskImpl(std::unique_ptr<v8::Task> task, const v8::SourceLocation& location) override
    {
        m_inner->PostNonNestableTask(std::move(task), location);
        notify();
    }

    void PostDelayedTaskImpl(std::unique_ptr<v8::Task> task, double delay_in_seconds,
        const v8::SourceLocation& location) override
    {
        std::shared_ptr<DelayedTaskHandle> handle;
        task = track_delayed(std::move(task), handle);
        m_inner->PostDelayedTask(std::move(task), delay_in_seconds, location);
        activate_delayed(handle, delay_in_seconds);
        notify();
    }

    void PostNonNestableDelayedTaskImpl(std::unique_ptr<v8::Task> task, double delay_in_seconds,
        const v8::SourceLocation& location) override
    {
        std::shared_ptr<DelayedTaskHandle> handle;
        task = track_delayed(std::move(task), handle);
        m_inner->PostNonNestableDelayedTask(std::move(task), delay_in_seconds, location);
        activate_delayed(handle, delay_in_seconds);
        notify();
    }

    void PostIdleTaskImpl(std::unique_ptr<v8::IdleTask> task, const v8::SourceLocation& location) override
    {
        m_inner->PostIdleTask(std::move(task), location);
        notify();
    }

private:
    std::unique_ptr<v8::Task> track_delayed(std::unique_ptr<v8::Task> task,
        std::shared_ptr<DelayedTaskHandle>& handle)
    {
        if (!m_state)
            return task;

        handle = std::make_shared<DelayedTaskHandle>();
        handle->state = m_state;
        return std::make_unique<TrackedDelayedTask>(std::move(task), handle);
    }

    void activate_delayed(const std::shared_ptr<DelayedTaskHandle>& handle,
        double delay_in_seconds)
    {
        if (!handle || !handle->state)
            return;

        // Compute the wake deadline only after the inner runner accepted the
        // task.  The runner stamps its own deadline (MonotonicallyIncreasingTime
        // + delay) inside the post call, so timing the wake from a timestamp
        // taken before it can leave the wake firing a little too early, e.g.
        // when the posting thread is preempted in between.  The pump would then
        // see no expired task, clear its flag and never wake again until an
        // unrelated event happens to pump the loop.
        handle->state->activate_delayed(handle->id,
            foreground_now_us() + static_cast<int64_t>(delay_in_seconds * 1000000.0));
    }

    void notify()
    {
        Isolate* isolate = m_state ? m_state->isolate.load(std::memory_order_acquire) : nullptr;
        wake_isolate_for_foreground_tasks(isolate);
    }

    std::shared_ptr<v8::TaskRunner> m_inner;
    std::shared_ptr<ForegroundTaskState> m_state;
};

class FibjsPlatform : public v8::platform::DefaultPlatform {
public:
    FibjsPlatform()
        : DefaultPlatform(default_thread_pool_size(),
            v8::platform::IdleTaskSupport::kDisabled, nullptr,
            v8::platform::PriorityMode::kDontApply)
    {
    }

    std::shared_ptr<v8::TaskRunner> GetForegroundTaskRunner(v8::Isolate* isolate,
        v8::TaskPriority priority) override
    {
        return std::make_shared<FibjsTaskRunner>(
            DefaultPlatform::GetForegroundTaskRunner(isolate, priority),
            foreground_state_for(isolate));
    }

private:
    static int default_thread_pool_size()
    {
        int32_t n = static_cast<int32_t>(v8::base::SysInfo::NumberOfProcessors()) - 1;
        return std::max(std::min(n, 16), 1);
    }
};

}

void register_v8_platform_isolate(v8::Isolate* v8_isolate, Isolate* isolate)
{
    auto state = foreground_state_for(v8_isolate);
    if (!state)
        return;

    {
        std::lock_guard<exlib::spinlock> lock(s_foreground_states_lock);
        s_foreground_states_by_isolate[isolate] = state;
    }
    state->set_isolate(isolate);
    // Pick up any foreground task posted while the isolate was being built.
    isolate->m_need_task_pump.store(true, std::memory_order_release);
}

void unregister_v8_platform_isolate(v8::Isolate* v8_isolate, Isolate* isolate)
{
    std::shared_ptr<ForegroundTaskState> state;
    {
        std::lock_guard<exlib::spinlock> lock(s_foreground_states_lock);
        auto it = s_foreground_states.find(v8_isolate);
        if (it != s_foreground_states.end()) {
            state = it->second;
            s_foreground_states.erase(it);
        }
        s_foreground_states_by_isolate.erase(isolate);
    }
    if (state)
        state->clear_isolate();
}

bool has_due_v8_foreground_tasks(Isolate* isolate)
{
    thread_local Isolate* cached_isolate = nullptr;
    thread_local int32_t cached_isolate_id = 0;
    thread_local std::shared_ptr<ForegroundTaskState> cached_state;

    // Isolate shells are address-stable tombstones; match m_id so a new
    // isolate reusing an old address never sees the previous state (empty
    // delayed set) forever.
    if (cached_isolate != isolate || cached_isolate_id != isolate->m_id) {
        std::lock_guard<exlib::spinlock> lock(s_foreground_states_lock);
        auto it = s_foreground_states_by_isolate.find(isolate);
        cached_isolate = isolate;
        cached_isolate_id = isolate->m_id;
        cached_state = it != s_foreground_states_by_isolate.end() ? it->second : nullptr;
        if (!cached_state)
            return false;
    }

    if (!cached_state)
        return false;

    int64_t next = cached_state->next_delayed();
    if (next == INT64_MAX)
        return false;

    // Give the platform runner's own deadline check a small margin so a pump
    // triggered here cannot run just before V8 considers the task expired.
    // The tracked deadline is stamped after the inner post, so it is never
    // earlier than the runner's own deadline.
    return foreground_now_us() >= next + 1000;
}

static void createBasisForFiberLoop(Isolate::platform_creator get_platform)
{
    int32_t cpus = 0;

    process_base::cwd(s_root);

    os_base::cpuNumbers(cpus);
    if (cpus < 2)
        cpus = 2;

    init_binding();
    exlib::Service::init(cpus + 1);

    InitializeDateUtils();
    InitializeAcPool();
    InitializeAsyncIOThread();
    initializeUVAsyncThread();
    init_tls();

#ifdef Linux
    init_sym();
#endif

    srand((unsigned int)time(0));

    g_default_platform = get_platform ? get_platform() : new FibjsPlatform();
    v8::V8::InitializePlatform(g_default_platform);
    v8::V8::Initialize();
}

void start(int32_t argc, char** argv, result_t (*jsEntryFiber)(Isolate*), Isolate::platform_creator get_platform)
{
    class EntryThread : public exlib::OSThread {
    public:
        EntryThread(int32_t argc, char** argv, result_t (*jsFiber)(Isolate*), Isolate::platform_creator get_platform)
            : m_argc(argc)
            , m_jsFiber(jsFiber)
            , m_get_platform(get_platform)
        {
            for (int32_t i = 0; i < argc; i++)
                m_argv.push_back(argv[i]);
        }

    public:
        static void FirstFiber(void* p)
        {
            EntryThread* th = (EntryThread*)p;
            Isolate* isolate = new Isolate(th->m_fibjsEntry, g_exec_code);
            isolate->sync([th, isolate]() {
                th->m_jsFiber(isolate);
            });
        }

        virtual void Run()
        {
            int32_t argc = m_argc;
            char** argv = m_argv.data();

            const void* sea_data = nullptr;
            size_t sea_size = 0;
            char marker = postject_resource_marker();

            if (marker == '1')
                sea_data = postject_find_resource("APP", &sea_size, nullptr);

            // process.features.sea reads this flag rather than the marker: the
            // bundle is only a usable SEA when the resource is actually there.
            g_is_sea = sea_size > 0;

            exlib::string exePath;
            std::vector<char*> ptrArg;
            if (sea_size > 0 || marker == '2') {
                process_base::get_execPath(exePath);

                exePath.append(1, '$');
                ptrArg.resize(argc + 1);

                ptrArg[0] = argv[0];
                ptrArg[1] = exePath.data();

                int32_t i;
                for (i = 1; i < argc; i++)
                    ptrArg[i + 1] = argv[i];

                argv = &ptrArg[0];
                argc++;
            }

            init_start_argv(argc, argv);

            int32_t pos = argc;
            options(pos, argv);

            m_sem.Post();

            createBasisForFiberLoop(m_get_platform);

            if (pos < argc) {
                m_fibjsEntry = argv[pos];

                if (pos != 1) {
                    int32_t p = 1;
                    for (; pos < argc; pos++)
                        argv[p++] = argv[pos];
                    argc = p;
                }
            }

            init_argv(argc, argv);

            if (sea_size > 0) {
                exlib::string exePath;
                process_base::get_execPath(exePath);

                obj_ptr<Buffer> data = new Buffer((const uint8_t*)sea_data, (int32_t)sea_size);
                fs_base::setZipFS(exePath, data);
            }

            exlib::Service::CreateFiber(FirstFiber, this, 256 * 1024, "start");

            exlib::Service::dispatch();
        }

    public:
        exlib::OSSemaphore m_sem;

    private:
        int32_t m_argc;
        std::vector<char*> m_argv;
        exlib::string m_fibjsEntry;
        result_t (*m_jsFiber)(Isolate*);
        Isolate::platform_creator m_get_platform;
    };

    init_signal();
    EntryThread* entryThread = new EntryThread(argc, argv, jsEntryFiber, get_platform);
    entryThread->start();

    entryThread->m_sem.Wait();
}

static exlib::fiber_local<Runtime*> s_rt;

void Runtime::RegInThread()
{
    s_rt = this;
}

Runtime* Runtime::current()
{
    return s_rt;
}

// The strict-option failure: the property name rides the value as the rendered
// message (the thread-state channel is retired; getResultMessage reads the
// payload). Without a name the bare code keeps its canned table message.
// The name is also exposed as args.name: an options record load owns the call
// even when a required field is missing, so errhelp::from_options_record can
// stop the overload retry instead of letting a looser variant claim it.
result_t setRuntimeError(int32_t code, const char* err)
{
    if (err)
        return result_t::make(code)
            .with_message(exlib::string("property ") + err + " is not optional.")
            .arg("name", err);

    return result_t(code);
}

} /* namespace fibjs */
