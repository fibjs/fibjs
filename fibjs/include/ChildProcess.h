/*
 * ChildProcess.h
 *
 *  Created on: Aug 1, 2020
 *      Author: lion
 */

#pragma once

#include "ifs/ChildProcess.h"
#include "AsyncUV.h"
#include "UVStream.h"
#include "EventScope.h"
#include <functional>
#include <memory>
#include <mutex>

#undef stdout
#undef stderr
#include "ifs/child_process.h"

// PTY function declarations
// pty_spawn() returns the platform PTY state through pty_data (opaque, owned by
// the implementation and released by pty_cleanup). POSIX uses no state and puts
// NULL there; Windows returns the ConPTY data. The state must not be stored in
// libuv structures: uv_process_t's scratch fields are private to libuv.
extern "C" {
int pty_spawn(uv_loop_t* loop, uv_process_t* process, const uv_process_options_t* options,
    int* stdinfd, int* stdoutfd, int cols, int rows, void** pty_data);
int pty_resize(void* pty_data, int cols, int rows);
void pty_cleanup(void* pty_data);
}

namespace fibjs {

constexpr uint32_t kChildProcessArrayLimit = 65536;

inline result_t child_array_too_many(const char* what)
{
    return result_t::make(CALL_E_OVERFLOW)
        .with_type_name(errtype::kRangeError)
        .with_code("ERR_OUT_OF_RANGE")
        .with_format("ChildProcess: too many %s.", what);
}

inline result_t check_child_array_limit(v8::Local<v8::Array> arr, const char* what)
{
    if (!arr.IsEmpty() && arr->Length() > kChildProcessArrayLimit)
        return child_array_too_many(what);
    return result_t();
}

// Narrow reads for internal callers that hold the IDL base pointer. Each slot
// is written only when the member reported a value, which is what the pre-union
// code (that ignored the result code) observed.
void childProcessStdio(ChildProcess_base* cp, obj_ptr<Stream_base>& in,
    obj_ptr<Stream_base>& out, obj_ptr<Stream_base>& err);
void childProcessExitCode(ChildProcess_base* cp, int32_t& retVal);

// Buffered output of a child process collected by the child_process module.
// stdout_val/stderr_val follow the encoding contract (decoded string, Buffer,
// or null for a descriptor that is not piped); exitCode keeps the negative
// signal value for a signal death.
struct ExecOutcome {
    Variant stdout_val;
    Variant stderr_val;
    // One captured value per configured descriptor (at least three entries:
    // [null, stdout, stderr]); extra piped descriptors appear at their fd.
    std::vector<Variant> stdio_outputs;
    int32_t exitCode = 0;
    int32_t pid = 0;
    bool killed = false;
    bool spawnFailed = false;
    result_t spawnError;
    bool copyFailed = false;
    result_t copyError;
    bool timedOut = false;
    bool aborted = false;
    exlib::string signal;
    exlib::string spawnfile;
    std::vector<exlib::string> spawnargs;
};

// Internal blocking collectors shared by the public *Sync methods, the sh/ssh
// helpers and the script runner. They fill `out`; a spawn failure is reported
// through out.spawnFailed/out.spawnError (not thrown) so callers can build the
// per-API result object, while a copy failure is recorded in out.copyFailed.
result_t childProcessCollectExec(exlib::string command, ChildProcessOptions* options,
    ExecOutcome& out);
result_t childProcessCollectExecFile(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, ExecOutcome& out);

// Async collector used by async-only helpers (sh callback form). Spawns the
// child, captures every piped descriptor and invokes finish(out) on completion;
// finish returns the result posted to the continuation.
result_t childProcessCollectExecAsync(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, bool force_shell,
    std::function<result_t(ExecOutcome&)> finish, AsyncHandle ac);

// Shared AbortError payload (ABORT_ERR) for the child_process helpers and
// ChildProcess event delivery.
result_t childProcessAbortError();

struct KillTimer;

class ChildProcess : public ChildProcess_base {
public:
    struct AbortState {
        exlib::spinlock lock;
        ChildProcess* cp = nullptr;
    };

    class Ipc {
    public:
        Ipc(Isolate* _isolate, v8::Local<v8::Object> _o, Stream_base* stream, bool advanced = false, std::function<bool(Stream_base*)> releaseChannel = nullptr, std::function<void()> onDisconnect = nullptr);

        static result_t send(Stream_base* stream, v8::Local<v8::Value> msg, bool advanced = false);
        static result_t sync_delete(Ipc* pThis);

        void release_channel();

    public:
        Isolate* m_isolate;
        v8::Global<v8::Object> m_o;
        obj_ptr<Stream_base> m_stream;
        bool m_advanced;
        std::function<bool(Stream_base*)> m_releaseChannel;
        std::function<void()> m_onDisconnect;
    };

public:
    ChildProcess()
        : m_ipc(-1)
        , m_serialization(0)
        , m_pty(false)
        , m_cols(80)
        , m_rows(24)
        , m_pty_data(nullptr)
        , m_stdinfd(-1)
        , m_stdoutfd(-1)
        , m_killed(false)
        , m_aborted(false)
        , m_abortOnlyIfListened(false)
        , m_exitCode(0)
        , m_termSignal(0)
        , m_timedOut(false)
        , m_exited(false)
        , m_spawnFailed(false)
        , m_stdoutClosed(false)
        , m_collected(false)
        , m_closeEmitted(0)
        , m_livenessDone(0)
        , m_killTimer(nullptr)
    {
        memset(&uv_options, 0, sizeof(uv_process_options_t));
        uv_options.exit_cb = OnExit;
        m_stdio.resize(3);
    }

    ~ChildProcess()
    {
        release_abort();
        cancelEventScope();
    }

    FIBER_FREE();

public:
    // ChildProcess_base
    virtual result_t kill(Union_kill_signal signal, bool& retVal);
    // internal helper: a string is a signal name (SIGTERM), a number the
    // signal number; the status is returned through the bool overload
    result_t kill(int32_t signal, bool& retVal);
    result_t kill(exlib::string signal, bool& retVal);
    result_t kill(exlib::string signal);
    virtual result_t join(int32_t& retVal, AsyncHandle ac);
    virtual result_t get_connected(bool& retVal);
    virtual result_t disconnect();
    virtual result_t send(v8::Local<v8::Value> msg, bool& retVal);
    virtual result_t send(v8::Local<v8::Value> msg, v8::Local<v8::Function> callback, bool& retVal);
    virtual result_t usage(obj_ptr<UsageType>& retVal);
    virtual result_t get_pid(int32_t& retVal);
    virtual result_t get_killed(bool& retVal);
    virtual result_t get_exitCode(int32_t& retVal);
    virtual result_t get_signalCode(exlib::string& retVal);
    virtual result_t get_spawnfile(exlib::string& retVal);
    virtual result_t get_spawnargs(std::vector<exlib::string>& retVal);
    virtual result_t get_channel(obj_ptr<Stream_base>& retVal);
    virtual result_t get_stdin(obj_ptr<Stream_base>& retVal);
    virtual result_t get_stdout(obj_ptr<Stream_base>& retVal);
    virtual result_t get_stderr(obj_ptr<Stream_base>& retVal);
    virtual result_t get_stdio(std::vector<obj_ptr<Stream_base>>& retVal);
    virtual result_t resize(int32_t cols, int32_t rows);
    virtual result_t get_cols(int32_t& retVal);
    virtual result_t get_rows(int32_t& retVal);
    virtual result_t ref(obj_ptr<ChildProcess_base>& retVal);
    virtual result_t unref(obj_ptr<ChildProcess_base>& retVal);

public:
    // object_base
    virtual result_t stop();
    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func);

public:
    static int32_t spawn(uv_process_t* process, const uv_process_options_t* options);
    result_t spawn(exlib::string command, v8::Local<v8::Array> args, ChildProcessOptions* options, bool fork, bool handle_abort = true);

    // Deliver a failed start asynchronously: emit the structured error on the
    // next JS turn (optionally followed by close), matching the Node contract.
    void schedule_spawn_error(result_t hr, bool with_close, bool only_if_listened = false);
    void schedule_abort_error();
    void on_abort();
    void release_abort();
    bool was_timed_out() const { return m_timedOut; }
    bool was_aborted() const { return m_aborted; }
    void set_collected(bool v) { m_collected = v; }
    void set_abort_only_if_listened(bool v) { m_abortOnlyIfListened = v; }

    // Registry of children that are still running (spawned ok, not exited yet):
    // pids are registered after a successful spawn and removed in OnExit.
    // killAliveChildren() snapshots the pids under a lock and SIGKILLs them, so
    // it can be called from any thread (used by the test watchdog right before
    // a force exit, so leaked children do not survive the parent).
    static void registerChild(int32_t pid);
    static void unregisterChild(int32_t pid);

    // Send SIGKILL to every still-running child. Returns the number of children
    // signalled.
    static int32_t killAliveChildren();

    // Forward `signum` to every still-running child. Used by the signal handler
    // while the command runner (`fibjs <script>`) waits for its shell script, so
    // Ctrl-C / SIGTERM sent to fibjs also reach the script. Returns the number
    // of children signalled.
    static int32_t signalAliveChildren(int32_t signum);

private:
    void mark_spawn_failed(result_t hr);
    std::shared_ptr<AbortState> take_abort_state();
    void publish_abort_state(std::shared_ptr<AbortState> state);
    void schedule_send_result(result_t hr, bool has_callback, v8::Local<v8::Function> callback, v8::Local<v8::Value> error = v8::Local<v8::Value>());
    void schedule_on_js(std::function<void(Isolate*)> fn);
    void postEvent(exlib::string ev, Variant* args = nullptr, int32_t argCount = 0);
    void postError(result_t hr, bool only_if_listened = false);
    void finishEventScope();
    void cancelEventScope();
    obj_ptr<Stream_base> take_channel();
    bool clear_channel(Stream_base* expected);
    obj_ptr<UVStream> stdio_stream(size_t idx);
    void release_channel();
    result_t create_pipe(int32_t idx);
    result_t fill_stdio(ChildProcessOptions* options, bool fork);
    result_t fill_env(ChildProcessOptions* options);
    result_t fill_arg(v8::Local<v8::Array> args, ChildProcessOptions* options);
    result_t fill_opt(ChildProcessOptions* options);

public:
    static void on_uv_close(uv_handle_t* handle);
    static void OnExit(uv_process_t* handle, int64_t exit_status, int term_signal);
    void emit_close();
    void try_emit_close();

public:
    exlib::Event m_ev;
    shared_ptr<EventScope> m_scope;

    // stdio slots: 0=stdin, 1=stdout, 2=stderr, 3+ extra descriptors; the
    // vector grows to the configured descriptor count. Elements are shared_ptr
    // so UV callbacks and JS getters take load() snapshots; resize/publish is
    // done only on the spawning JS thread before uv_spawn.
    std::vector<shared_ptr<UVStream>> m_stdio;

    std::vector<uv_stdio_container_t> stdios;
    uv_process_options_t uv_options;
    uv_process_t m_process;

    // Channel handoff between the spawning/JS thread, UV exit callbacks and the
    // Ipc read loop: reads take load() snapshots; publish/take/conditional clear
    // are serialized by m_channelLock.
    shared_ptr<Stream_base> m_channel;
    exlib::spinlock m_channelLock;

    int32_t m_ipc;
    int32_t m_serialization;

    bool m_pty;
    int32_t m_cols;
    int32_t m_rows;
    // Opaque per-process PTY state from pty_spawn(); Windows ConPTY data, NULL
    // elsewhere. Released in emit_close().
    void* m_pty_data;
    int32_t m_stdinfd;
    int32_t m_stdoutfd;

    bool m_killed;
    bool m_aborted;
    bool m_abortOnlyIfListened;
    int32_t m_exitCode;
    int32_t m_termSignal;
    bool m_timedOut;
    bool m_exited;
    bool m_spawnFailed;
    bool m_stdoutClosed;
    bool m_collected;
    // Guards the close event: OnExit, on_uv_close and the stdout pipe close
    // callback all funnel through try_emit_close().
    exlib::atomic m_closeEmitted;
    // Set once the child's liveness has been surrendered (exit or handle
    // close): a later ref() has nothing left to keep alive.
    exlib::atomic m_livenessDone;

    KillTimer* m_killTimer;

    exlib::string m_spawnfile;
    std::vector<exlib::string> m_spawnargs;
    exlib::string m_argv0;
    exlib::string m_killSignal;
    // m_abortState identity is protected by m_abortLock; AbortState::lock
    // protects its cp pointer. Publish only after spawn succeeds on the UV
    // loop, and never destroy a shared_ptr while holding m_abortLock.
    std::shared_ptr<AbortState> m_abortState;
    exlib::spinlock m_abortLock;

    std::vector<char*> envp;

    exlib::string m_command;

    std::vector<exlib::string> argStr;
    std::vector<char*> _args;

    std::vector<exlib::string> envStr;
    std::vector<char*> _envs;

    exlib::string cwd;
};
}
