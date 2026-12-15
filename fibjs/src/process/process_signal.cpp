/*
 * process_signal.cpp
 *
 *  Created on: Oct 16, 2017
 *      Author: lion
 */

#include "object.h"
#include "ifs/process.h"
#include "process_signal.h"
#include "Fiber.h"
#include "EventEmitter.h"
#include <signal.h>
#include <string.h>
#include <uv.h>

#ifdef _WIN32
#include <DbgHelp.h>
#else
#include <errno.h>
#include <fcntl.h>
#include <pthread.h>
#include <pwd.h>
#include <sys/resource.h>
#include <unistd.h>
#endif

namespace fibjs {

static exlib::atomic s_check_callback;
// Signal that arrived but was not consumed by a JS listener yet: written by the
// signal handler, read by _InterruptCallback() and by the natural exit path of
// the main script (a signal must win over an ordinary exit(0)).
static exlib::atomic s_pending_signal;

// Set while the command runner waits for its child process.
static exlib::atomic s_forward_children;

// 1 while a signal emit is queued but has not started running on the JS thread
// yet (see _InterruptCallback). s_emit_token identifies the signal that armed
// it, so a fallback emit never runs twice for the same signal.
static exlib::atomic s_emit_pending;
static exlib::atomic s_emit_token;
static const char* s_pending_signal_name = NULL;

bool signal_reraise(int32_t signum)
{
#ifdef _WIN32
    // Windows has no signal deaths: the caller falls back to exit(128 + signum).
    (void)signum;
    return false;
#else
    if (signum <= 0)
        return false;

    struct sigaction sa;
    memset(&sa, 0, sizeof(sa));
    sa.sa_handler = SIG_DFL;
    sigemptyset(&sa.sa_mask);
    sa.sa_flags = 0;

    if (sigaction(signum, &sa, NULL) < 0)
        return false;

    raise(signum);
    return true;
#endif
}

void process_signal_clear()
{
    s_pending_signal = 0;
}

void process_signal_note(int32_t signum)
{
    s_pending_signal = signum;
}

void process_signal_forward_children(bool on)
{
    s_forward_children = on ? 1 : 0;
}

// End the process the way the signal says it ended: by re-raising it, or with
// 128 + signum when the platform cannot re-raise it.
static void exit_by_signal(int32_t signum)
{
    if (signum > 0 && signal_reraise(signum))
        return;

    int32_t code = signum > 0 ? 128 + signum : 1;

    // A signal can arrive before any JS isolate exists (runtime startup) or on
    // an unbound helper thread; process_base::exit() needs the current isolate
    // and would crash there.  fiber_local also cannot be touched before the
    // thread is bound to an exlib task.
    if (exlib::Thread_base::current() && Isolate::safe_current())
        process_base::exit(code);
    else
        _exit(code);
}

void process_signal_exit_pending()
{
    exit_by_signal((int32_t)s_pending_signal.xchg(0));
}

void process_signal_reraise_pending()
{
    int32_t signum = (int32_t)s_pending_signal.xchg(0);

    if (signum > 0)
        exit_by_signal(signum);
}

// Emit <name> on the process module and decide what the signal means for the
// process. Must only be called with a live JS scope (a normal fiber context or
// the inline fallback below).
static void emit_signal(Isolate* isolate, const char* name)
{
    bool r = false;
    result_t hr;

    {
        JSFiber::EnterJsScope s;
        JSTrigger t(isolate->m_isolate, process_base::class_info().getModule(isolate));

        hr = t._emit(name, NULL, 0, r);
    }

    if (!r || hr.failed())
        // no listener: leave like the signal says instead of exit(1)
        process_signal_exit_pending();
    else
        process_signal_clear();
}

// Fallback used when the JS thread never yields (a `while (true);` loop): the
// posted task below cannot run, so the emit happens from the interrupt itself —
// running JS re-entrantly is what used to segfault (~5%) and the reason the
// common path posts a task instead, but it is the only way to reach a listener
// (or to notice that there is none) while JS keeps running.
static void _InlineEmitCallback(v8::Isolate* v8_isolate, void* data)
{
    int32_t token = (int32_t)(intptr_t)data;

    if (s_emit_token != token)
        return; // the posted task already took care of this signal

    s_emit_pending = 0;
    s_check_callback = 0;

    Isolate* isolate = Isolate::current(v8_isolate);

    if (!isolate)
        process_signal_exit_pending();
    else
        emit_signal(isolate, (const char*)s_pending_signal_name);
}

// Runs *inside* a V8 interrupt, i.e. in the middle of whatever V8 is doing: JS
// must not be touched here. The emit is posted to the isolate so it runs as a
// normal task; see _InlineEmitCallback for the never-yielding fallback.
static void _InterruptCallback(v8::Isolate* v8_isolate, void* data)
{
    const char* name = (const char*)data;
    Isolate* isolate = Isolate::current(v8_isolate);

    if (!isolate) {
        s_check_callback = 0;
        process_signal_exit_pending();
        return;
    }

    int32_t token = (int32_t)s_emit_token.inc();

    s_pending_signal_name = name;
    s_emit_pending = 1;

    isolate->sync([isolate, name, token]() {
        if (s_emit_token != token)
            return; // a newer signal replaced this one

        // the listener is running now: a following signal may be handled again
        s_check_callback = 0;
        s_emit_pending = 0;

        emit_signal(isolate, name);
    });

    // A JS loop that never yields cannot run the task above: after a short
    // grace period fall back to the inline emit through another interrupt.
    async([isolate, token]() {
        for (int32_t i = 0; i < 50 && s_emit_pending && s_emit_token == token; i++)
            uv_sleep(10);

        // confirm once more: do not race with a task that just started
        if (s_emit_pending && s_emit_token == token) {
            uv_sleep(25);

            if (s_emit_pending && s_emit_token == token)
                isolate->RequestInterrupt(_InlineEmitCallback, (void*)(intptr_t)token);
        }
    });
}

static void on_signal(int32_t s)
{
    const char* name = NULL;

    switch (s) {
    case SIGINT:
        name = "SIGINT";
        break;
    case SIGTERM:
        name = "SIGTERM";
        break;
#ifdef SIGBREAK
    case SIGBREAK:
        name = "SIGINT";
        break;
#endif
#ifdef SIGPIPE
    case SIGPIPE:
        return;
#endif
    default:
        _exit(128 + s);
    }

    // Remember it: even when the interrupt cannot reach the JS thread before
    // the program ends, the exit path still reports 128 + signum.
    s_pending_signal = s;

    if (s_forward_children) {
        // The command runner owns the terminal here: hand the signal to the
        // children and let their exit status decide the exit code.
        child_process_signal_alive(s);
        return;
    }

    // Startup has not created the async pools yet: queueing the interrupt
    // would dereference them. No JS listener can exist at this point, so leave
    // by the signal right away instead of crashing with SIGSEGV.
    if (!is_async_ready()) {
        process_signal_exit_pending();
        return;
    }

    if (s_check_callback.CompareAndSwap(0, 1) != 0)
        _exit(128 + s);
    async([name]() {
        Isolate* isolate = Isolate::main();

        if (isolate)
            isolate->RequestInterrupt(_InterruptCallback, (void*)name);
        else
            process_signal_exit_pending();
    });
}

#ifdef _WIN32

typedef BOOL(WINAPI* MINIDUMPWRITEDUMP)(HANDLE hProcess, DWORD dwPid, HANDLE hFile, MINIDUMP_TYPE DumpType,
    CONST PMINIDUMP_EXCEPTION_INFORMATION ExceptionParam, CONST PMINIDUMP_USER_STREAM_INFORMATION UserStreamParam,
    CONST PMINIDUMP_CALLBACK_INFORMATION CallbackParam);

static MINIDUMPWRITEDUMP s_pDump;

static HANDLE CreateUniqueDumpFile()
{
    char fname[MAX_PATH];
    int32_t l, i;
    HANDLE hFile;
    exlib::string cwd;

    puts("core dump....");
    process_base::cwd(cwd);
    l = (int32_t)cwd.length();
    memcpy(fname, cwd.c_str(), l);
    memcpy(fname + l, "\\core.", 6);
    l += 6;

    for (i = 0; i < 104; i++) {
        _itoa_s(i, fname + l, 10, 10);
        memcpy(fname + l + (i > 999 ? 4 : (i > 99 ? 3 : (i > 9 ? 2 : 1))),
            ".dmp", 5);

        hFile = CreateFileA(fname, GENERIC_READ | GENERIC_WRITE, 0, NULL,
            CREATE_NEW, FILE_ATTRIBUTE_NORMAL, NULL);
        if (hFile != INVALID_HANDLE_VALUE)
            return hFile;

        if (GetLastError() != ERROR_FILE_EXISTS)
            return INVALID_HANDLE_VALUE;
    };

    return INVALID_HANDLE_VALUE;
}

static void CreateMiniDump(LPEXCEPTION_POINTERS lpExceptionInfo)
{
    HANDLE hFile = CreateUniqueDumpFile();

    if (hFile != NULL && hFile != INVALID_HANDLE_VALUE) {
        MINIDUMP_EXCEPTION_INFORMATION mdei;

        mdei.ThreadId = GetCurrentThreadId();
        mdei.ExceptionPointers = lpExceptionInfo;
        mdei.ClientPointers = FALSE;

#ifdef DEBUG
        DWORD mdt = MiniDumpWithFullMemory
            | MiniDumpWithFullMemoryInfo
            | MiniDumpWithHandleData
            | MiniDumpWithUnloadedModules
            | MiniDumpWithThreadInfo;
#else
        DWORD mdt = MiniDumpNormal;
#endif

        BOOL retv = s_pDump(GetCurrentProcess(), GetCurrentProcessId(), hFile,
            (MINIDUMP_TYPE)mdt, (lpExceptionInfo != 0) ? &mdei : 0, 0, 0);

        CloseHandle(hFile);
    }
}

static LONG WINAPI GPTUnhandledExceptionFilter(PEXCEPTION_POINTERS pExceptionInfo)
{
    CreateMiniDump(pExceptionInfo);
    _exit(pExceptionInfo->ExceptionRecord->ExceptionCode);
    return EXCEPTION_EXECUTE_HANDLER;
}

static BOOL WINAPI ConsoleCtrlHandler(DWORD ctrlType)
{
    switch (ctrlType) {
    case CTRL_C_EVENT:
    case CTRL_BREAK_EVENT:
    case CTRL_CLOSE_EVENT:
    case CTRL_LOGOFF_EVENT:
    case CTRL_SHUTDOWN_EVENT:
        on_signal(SIGBREAK);
        return TRUE;
    default:
        return FALSE;
    }
}

void init_signal()
{
    HMODULE hDll;
    if (hDll = ::LoadLibraryA("DBGHELP.DLL")) {
        s_pDump = (MINIDUMPWRITEDUMP)::GetProcAddress(hDll,
            "MiniDumpWriteDump");
        if (s_pDump)
            SetUnhandledExceptionFilter(GPTUnhandledExceptionFilter);
    }

    SetConsoleCtrlHandler(ConsoleCtrlHandler, TRUE);

    signal(SIGINT, on_signal);
    signal(SIGTERM, on_signal);
    signal(SIGBREAK, on_signal);
}

#else

// A signal handler may not allocate, take a lock, or touch V8.  The old
// handler called async(), whose `new AsyncFunc` can block on glibc's malloc
// arena when the signal interrupted a thread that already held it; the child
// then never ran its JS listener and `cp.join()` in the parent waited forever.
// Keep the handler to one async-signal-safe write() and do the real work in a
// normal thread.
static int s_signal_pipe[2] = { -1, -1 };

static void signal_forward(int32_t signum)
{
    // Remember it before the dispatcher gets a chance to run: the natural
    // exit path reads s_pending_signal, and a signal that arrived before an
    // ordinary exit(0) still has to win.  An atomic store is safe here.
    s_pending_signal = signum;

    int32_t v = signum;
    ssize_t r = ::write(s_signal_pipe[1], &v, sizeof(v));
    // A full pipe (EAGAIN) only happens in a signal flood; s_pending_signal
    // still remembers the last one, and the second-signal path below exits.
    (void)r;
}

static void* signal_dispatch(void*)
{
    for (;;) {
        int32_t v;
        ssize_t n = ::read(s_signal_pipe[0], &v, sizeof(v));

        if (n == (ssize_t)sizeof(v)) {
            on_signal(v);
            continue;
        }

        if (n < 0 && errno == EINTR)
            continue;

        // The write end was closed or the process is going away.
        return NULL;
    }
}

void init_signal()
{
    // **不要覆盖调用方的 core 限制**。
    //
    // 这里曾经无条件执行 `setrlimit(RLIMIT_CORE, {RLIM_INFINITY, RLIM_INFINITY})`，
    // 把 soft limit 从 shell 默认的 0 抬到硬上限（hard 通常是 unlimited，非 root
    // 也有权抬高 soft）。后果是：
    //
    //   $ ulimit -c            # 0     —— 用户/shell 明确表示"不要 core"
    //   $ fibjs app.js
    //   ... SIGSEGV ...
    //   $ ls core              # 生成了 core（journald 内核 core 可达数 GB）
    //
    // 也就是说 `ulimit -c 0`、systemd 的 `LimitCore=0`、容器里的默认
    // （docker/podman 默认 soft=0）全部被静默绕过。而 fibjs 自己并没有
    // 消费 core 的能力（Windows 侧是主动调 MiniDumpWriteDump，Linux 侧没有
    // 对应实现），这些文件只会白占磁盘、在 CI 里堆积。
    //
    // 正确做法：只在**用户已经把 soft limit 打开**时才把它提到 hard 上限
    // （让"我想拿到完整 core"的用户不被 soft 上限截断），soft 为 0 就保持 0。
    // 这样"默认不产生 core、显式开启才有"的通用约定得以保留。
    struct rlimit corelimit;
    if (getrlimit(RLIMIT_CORE, &corelimit) == 0
        && corelimit.rlim_cur != 0
        && corelimit.rlim_cur != corelimit.rlim_max) {
        corelimit.rlim_cur = corelimit.rlim_max;
        setrlimit(RLIMIT_CORE, &corelimit);
    }

    bool dispatched = false;

    if (::pipe(s_signal_pipe) == 0) {
        // Children must not inherit a descriptor that belongs to this
        // process's dispatcher; both ends are close-on-exec.
        ::fcntl(s_signal_pipe[0], F_SETFD, FD_CLOEXEC);
        ::fcntl(s_signal_pipe[1], F_SETFD, FD_CLOEXEC);
        // The writer runs inside a signal handler: a full pipe must not block
        // it.  64KB holds thousands of pending signals.
        ::fcntl(s_signal_pipe[1], F_SETFL, O_NONBLOCK);

        pthread_t thread;
        if (pthread_create(&thread, NULL, signal_dispatch, NULL) == 0) {
            pthread_detach(thread);
            dispatched = true;
        } else {
            ::close(s_signal_pipe[0]);
            ::close(s_signal_pipe[1]);
            s_signal_pipe[0] = s_signal_pipe[1] = -1;
        }
    }

    struct sigaction sigIntHandler;
    memset(&sigIntHandler, 0, sizeof(sigIntHandler));
    sigemptyset(&sigIntHandler.sa_mask);
    sigIntHandler.sa_flags = 0;

    // If the dispatcher could not be started, keep the old direct handler:
    // it is not async-signal-safe, but a blocked SIGTERM would be worse.
    sigIntHandler.sa_handler = dispatched ? signal_forward : on_signal;
    sigaction(SIGINT, &sigIntHandler, NULL);
    sigaction(SIGTERM, &sigIntHandler, NULL);

    // SIGPIPE is ignored, exactly like the old handler (which returned
    // without emitting anything): a write to a closed pipe reports EPIPE.
    sigIntHandler.sa_handler = on_signal;
    sigaction(SIGPIPE, &sigIntHandler, NULL);
}

#endif
}
