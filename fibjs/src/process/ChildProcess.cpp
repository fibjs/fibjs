/*
 * ChildProcess.cpp
 *
 *  Created on: Aug 1, 2020
 *      Author: lion
 */

#include "object.h"
#include "ifs/process.h"
#include "ifs/util.h"
#include "ChildProcess.h"
#include "UVStream.h"
#include "AbortController.h"
#include "process_signal.h"
#include <signal.h>
#include <mutex>

#ifndef _WIN32
#include <sys/ioctl.h>
#include <termios.h>
#include "errhelp.h"
#endif

namespace fibjs {

// Timer that kills a child process after a timeout
struct KillTimer {
    uv_timer_t timer;
    obj_ptr<ChildProcess> cp;
    exlib::string killSignal;

    KillTimer(ChildProcess* _cp, const exlib::string& _killSignal)
        : cp(_cp)
        , killSignal(_killSignal)
    {
        timer.data = this;
    }

    static void on_timer(uv_timer_t* handle)
    {
        KillTimer* self = (KillTimer*)handle->data;
        self->cp->m_timedOut = true;
        self->cp->kill(self->killSignal);
        // Close stdout/stderr so copyTo() unblocks even if grandchildren still
        // hold the write end of the pipe (e.g. "sh -c sleep 10" on Linux).
        if (self->cp->m_stdio.size() > 1) {
            obj_ptr<UVStream> stream = self->cp->m_stdio[1].load();
            if (stream)
                stream->close(nullptr);
        }
        if (self->cp->m_stdio.size() > 2) {
            obj_ptr<UVStream> stream = self->cp->m_stdio[2].load();
            if (stream)
                stream->close(nullptr);
        }
    }
};

// Children that are still running: pids are registered right after a
// successful spawn (uv loop thread) and removed in OnExit (PTY children
// funnel through the same uv_process_t exit_cb). killAliveChildren() only
// snapshots under the lock and then SIGKILLs, so it can run on any thread
// (the test watchdog does not depend on the uv loop being responsive).
static std::vector<int32_t> s_aliveChildren;
static exlib::spinlock s_aliveLock;

void ChildProcess::registerChild(int32_t pid)
{
    std::lock_guard<exlib::spinlock> l(s_aliveLock);
    s_aliveChildren.push_back(pid);
}

void ChildProcess::unregisterChild(int32_t pid)
{
    std::lock_guard<exlib::spinlock> l(s_aliveLock);
    for (auto it = s_aliveChildren.begin(); it != s_aliveChildren.end(); it++)
        if (*it == pid) {
            s_aliveChildren.erase(it);
            break;
        }
}

int32_t ChildProcess::signalAliveChildren(int32_t signum)
{
    std::vector<int32_t> pids;

    {
        std::lock_guard<exlib::spinlock> l(s_aliveLock);
        pids = s_aliveChildren;
    }

    int32_t n = 0;

    for (int32_t pid : pids) {
#ifdef _WIN32
        if (uv_kill(pid, signum) == 0)
            n++;
#else
        // A child that leads its own process group (the command runner starts
        // its shell detached) has to take its whole tree down with it: dash
        // and busybox ash fork for `sh -c "sleep 25"` instead of exec'ing the
        // sleep, so signalling the shell alone would leave the sleep behind.
        // kill(-pid) only reaches a group when the child really is its leader;
        // a plain child falls back to the single pid.
        if (uv_kill(-pid, signum) == 0 || uv_kill(pid, signum) == 0)
            n++;
#endif
    }

    return n;
}

int32_t ChildProcess::killAliveChildren()
{
#ifdef SIGKILL
    return signalAliveChildren(SIGKILL);
#else
    return signalAliveChildren(9);
#endif
}

// Bridge for the test watchdog (src/test/test.cpp), which cannot include
// ChildProcess.h because that header #undef's stdout/stderr.
int32_t child_process_kill_alive_children()
{
    return ChildProcess::killAliveChildren();
}

// Bridge for the signal handler (src/process/process_signal.cpp, see
// process_signal.h): hand a signal to every living child, so Ctrl-C / SIGTERM
// sent to fibjs also reaches the shell script the command runner started.
int32_t child_process_signal_alive(int32_t signum)
{
    return ChildProcess::signalAliveChildren(signum);
}

void ChildProcess::on_uv_close(uv_handle_t* handle)
{
    ChildProcess* cp = container_of(handle, ChildProcess, m_process);

    // If no stdout pipe exists, trigger close event on process close
    obj_ptr<UVStream> stdoutStream = cp->stdio_stream(1);
    if (!stdoutStream) {
        cp->m_stdoutClosed = true;
        cp->try_emit_close();
    }

    cp->release_abort();
    cp->m_livenessDone = 1;
    cp->isolate_unref();
}

void ChildProcess::try_emit_close()
{
    // Only emit close when both process has exited AND stdout is closed
    if (m_exited && m_stdoutClosed && m_closeEmitted.CompareAndSwap(0, 1) == 0)
        emit_close();
}

void ChildProcess::emit_close()
{
    Variant args[2];

    if (m_exitCode < 0) {
        // Killed by a signal: report null code and the signal name,
        // matching Node's close event semantics.
        args[0].setNull();
        args[1] = signo_string(-m_exitCode);
    } else {
        args[0] = m_exitCode;
        args[1].setNull();
    }

    // Clean up PTY resources on Windows
#ifdef _WIN32
    if (m_pty) {
        pty_cleanup(m_pty_data);
        m_pty_data = nullptr;
    }
#endif

    postEvent("close", args, 2);
    finishEventScope();
}

result_t childProcessAbortError()
{
    return result_t::make(CALL_E_ABORT)
        .with_type_name(errtype::kAbortError)
        .with_code("ABORT_ERR")
        .with_message("The operation was aborted");
}

void ChildProcess::schedule_on_js(std::function<void(Isolate*)> fn)
{
    Isolate* isolate = holder();
    if (!isolate)
        return;

    Ref();
    isolate->sync([this, fn = std::move(fn)]() {
        Isolate* isolate = holder();
        JSFiber::EnterJsScope s;

        if (!isolate->is_terminating() && !isolate->m_isolate->IsExecutionTerminating())
            fn(isolate);

        Unref();
    });
}

void ChildProcess::mark_spawn_failed(result_t hr)
{
    m_spawnFailed = true;
    m_process.pid = -1;
    m_exitCode = hr.is_system_error() ? hr.code() : -1;
    // The child never started: it must not keep the parent alive while the
    // uv handle close is still pending. The activity entry itself is released
    // by on_uv_close(), which stop() can also reach.
    m_livenessDone = 1;
    isolate_keepalive_unref();
    m_ev.set();
}

void ChildProcess::schedule_spawn_error(result_t hr, bool with_close, bool only_if_listened)
{
    mark_spawn_failed(hr);

    postError(hr, only_if_listened);

    if (with_close) {
        Variant args[2];
        args[0] = m_exitCode;
        args[1].setNull();
        postEvent("close", args, 2);
    }

    finishEventScope();
}

void ChildProcess::schedule_abort_error()
{
    postError(childProcessAbortError(), m_abortOnlyIfListened);
}

void ChildProcess::postEvent(exlib::string ev, Variant* args, int32_t argCount)
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->post(std::move(ev), args, argCount);
}

void ChildProcess::postError(result_t hr, bool only_if_listened)
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->post_error(std::move(hr), only_if_listened);
}

void ChildProcess::finishEventScope()
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->finish();
}

void ChildProcess::cancelEventScope()
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->cancel();
}

void ChildProcess::schedule_send_result(result_t hr, bool has_callback, v8::Local<v8::Function> callback, v8::Local<v8::Value> error)
{
    Isolate* isolate = holder();
    if (!isolate)
        return;

    struct State {
        Isolate* isolate;
        v8::Global<v8::Function> callback;
        v8::Global<v8::Value> error;
        bool has_callback;
        bool has_error_value;
        result_t hr;

        State(Isolate* iso, bool has_cb, v8::Local<v8::Function> cb, result_t _hr, v8::Local<v8::Value> err)
            : isolate(iso)
            , has_callback(has_cb)
            , has_error_value(!err.IsEmpty())
            , hr(_hr)
        {
            isolate->Ref();
            if (has_cb)
                callback.Reset(isolate->m_isolate, cb);
            if (has_error_value)
                error.Reset(isolate->m_isolate, err);
        }

        ~State()
        {
            callback.Reset();
            error.Reset();
            isolate->Unref();
        }
    };

    std::shared_ptr<State> st = std::make_shared<State>(isolate, has_callback, callback, hr, error);
    schedule_on_js([this, st](Isolate* isolate) {
        v8::Local<v8::Value> err;
        if (st->has_error_value)
            err = st->error.Get(isolate->m_isolate);
        else if (st->hr.failed())
            err = FillError(st->hr);
        else
            err = v8::Null(isolate->m_isolate);

        if (st->has_callback) {
            v8::Local<v8::Function> fn = st->callback.Get(isolate->m_isolate);
            v8::Local<v8::Context> context;
            if (!fn->GetCreationContext().ToLocal(&context))
                context = isolate->context();
            fn->Call(context, v8::Undefined(isolate->m_isolate), 1, &err).IsEmpty();
        }

        if (st->has_error_value || st->hr.failed())
            post_js("error", &err, 1);
    });
}

void ChildProcess::on_abort()
{
    m_aborted = true;
    schedule_abort_error();
    exlib::string sig = m_killSignal.empty() ? exlib::string("SIGTERM") : m_killSignal;
    kill(sig);
}

void ChildProcess::release_abort()
{
    std::shared_ptr<AbortState> state = take_abort_state();
    if (state) {
        std::lock_guard<exlib::spinlock> l(state->lock);
        state->cp = nullptr;
    }
}

std::shared_ptr<ChildProcess::AbortState> ChildProcess::take_abort_state()
{
    std::shared_ptr<AbortState> state;
    {
        std::lock_guard<exlib::spinlock> l(m_abortLock);
        state.swap(m_abortState);
    }
    return state;
}

void ChildProcess::publish_abort_state(std::shared_ptr<AbortState> state)
{
    std::shared_ptr<AbortState> old;
    {
        std::lock_guard<exlib::spinlock> l(m_abortLock);
        old.swap(m_abortState);
        m_abortState.swap(state);
    }

    if (old) {
        std::lock_guard<exlib::spinlock> l(old->lock);
        old->cp = nullptr;
    }
}

void ChildProcess::OnExit(uv_process_t* handle, int64_t exit_status, int term_signal)
{
    ChildProcess* cp = container_of(handle, ChildProcess, m_process);

    unregisterChild(handle->pid);

    // Stop the kill timer if active (both OnExit and timer run in uv loop)
    if (cp->m_killTimer) {
        uv_timer_stop(&cp->m_killTimer->timer);
        uv_close((uv_handle_t*)&cp->m_killTimer->timer, [](uv_handle_t* h) {
            delete (KillTimer*)h->data;
        });
        cp->m_killTimer = nullptr;
    }

    Variant args[2];

    if (term_signal) {
        exit_status = -term_signal;
        // Killed by a signal: report null code and the signal name,
        // matching Node's exit event semantics. The negative signal code is
        // kept in m_exitCode for join()/spawnSync() internal use.
        args[0].setNull();
        args[1] = signo_string(term_signal);
    } else {
        args[0] = (double)exit_status;
        args[1].setNull();
    }

    cp->m_exitCode = (int32_t)exit_status;
    cp->m_termSignal = (int32_t)term_signal;
    cp->release_channel();

    // The exit ends the child's liveness even though uv_close() only runs
    // on_uv_close on a later loop turn. Releasing the keepalive before waking
    // join() lets getActiveResourcesInfo() see the exit immediately (the
    // activity entry stays registered for teardown until on_uv_close()).
    cp->m_livenessDone = 1;
    cp->isolate_keepalive_unref();
    cp->m_ev.set();

    cp->postEvent("exit", args, 2);
    cp->m_exited = true;
    cp->try_emit_close();

    uv_close((uv_handle_t*)handle, on_uv_close);
}

result_t ChildProcess::create_pipe(int32_t idx)
{
    // Only stdout (idx=1) triggers close event when closed
    std::function<void(int32_t)> onClose = nullptr;
    if (idx == 1) {
        // prevent GC from releasing this before the callback is called
        Ref();
        onClose = [this](int32_t fd) -> void {
            m_stdoutClosed = true;
            try_emit_close();
            Unref();
        };
    }

    obj_ptr<UVStream> stream;
    result_t hr = UVStream::create_pipe(stream, m_ipc == idx, onClose);
    if (hr.failed())
        return hr;

    m_stdio[idx] = stream;
    stdios[idx].flags = (uv_stdio_flags)(UV_CREATE_PIPE | UV_READABLE_PIPE | UV_WRITABLE_PIPE);
    stdios[idx].data.stream = (uv_stream_t*)&stream->m_pipe;

    if (idx + 1 > (int32_t)uv_options.stdio_count)
        uv_options.stdio_count = idx + 1;

    return result_t();
}

obj_ptr<UVStream> ChildProcess::stdio_stream(size_t idx)
{
    if (idx >= m_stdio.size())
        return obj_ptr<UVStream>();
    return m_stdio[idx].load();
}

result_t ChildProcess::fill_stdio(ChildProcessOptions* options, bool fork)
{
    result_t hr;
    Isolate* isolate = holder();
    v8::Local<v8::Context> context = isolate->context();
    int32_t i;

    auto make_str = [&](const char* s) -> v8::Local<v8::Value> {
        return v8::String::NewFromUtf8(isolate->m_isolate, s, v8::NewStringType::kNormal).ToLocalChecked();
    };
    auto is_nullish = [](v8::Local<v8::Value> v) {
        return v.IsEmpty() || v->IsNullOrUndefined();
    };

    bool auto_ipc = false;
    int32_t baseCount = 3;
    v8::Local<v8::Array> a;

    if (options->stdio.has_value() && std::holds_alternative<exlib::string>(*options->stdio)
        && std::get<exlib::string>(*options->stdio) == "ipc")
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("The argument 'stdio' is invalid. Received 'ipc'");

    if (options->stdio.has_value() && std::holds_alternative<v8::Local<v8::Array>>(*options->stdio)) {
        a = std::get<v8::Local<v8::Array>>(*options->stdio);
        hr = check_child_array_limit(a, "stdio entries");
        if (hr.failed())
            return hr;
        baseCount = (int32_t)a->Length();
        if (baseCount < 3)
            baseCount = 3;

        if (fork) {
            bool has_ipc = false;
            int32_t len = baseCount;
            for (i = 0; i < len; i++) {
                v8::Local<v8::Value> v = a->Get(context, i).FromMaybe(v8::Local<v8::Value>());
                if (!v.IsEmpty() && v->IsString() && isolate->toString(v) == "ipc") {
                    has_ipc = true;
                    break;
                }
            }
            if (!has_ipc)
                return result_t::make(CALL_E_INVALID_CALL)
                    .with_type_name(errtype::kError)
                    .with_code("ERR_CHILD_PROCESS_IPC_REQUIRED")
                    .with_message("Forked processes must have an IPC channel, missing value 'ipc' in options.stdio");
        }
    } else if (fork) {
        auto_ipc = true;
        m_ipc = 3;
    }

    int32_t total = baseCount;
    if (auto_ipc && total < 4)
        total = 4;

    m_stdio.resize(total);
    stdios.assign(total, uv_stdio_container_t {});
    uv_options.stdio = stdios.data();
    uv_options.stdio_count = total;

    std::vector<v8::Local<v8::Value>> stddefs(baseCount);
    if (!options->stdio.has_value()) {
        // fork 默认 stdio 为 inherit；silent:true 时改为 pipe。
        bool silent = options->silent.value_or(false);
        v8::Local<v8::Value> def = make_str(fork ? (silent ? "pipe" : "inherit") : "pipe");
        for (i = 0; i < baseCount; i++)
            stddefs[i] = def;
    } else if (std::holds_alternative<exlib::string>(*options->stdio)) {
        v8::Local<v8::Value> def = make_str(std::get<exlib::string>(*options->stdio).c_str());
        for (i = 0; i < baseCount; i++)
            stddefs[i] = def;
    } else {
        int32_t len = a->Length();
        for (i = 0; i < baseCount; i++) {
            v8::Local<v8::Value> v = i < len ? a->Get(context, i).FromMaybe(v8::Local<v8::Value>()) : v8::Local<v8::Value>();
            if (is_nullish(v))
                v = make_str(i < 3 ? "pipe" : "ignore");
            stddefs[i] = v;
        }
    }

    int32_t pty_cnt = 0;
    for (i = 0; i < baseCount; i++)
        if (stddefs[i]->IsString() && isolate->toString(stddefs[i]) == "pty")
            pty_cnt++;

    if (pty_cnt == baseCount) {
        m_pty = true;

        for (i = 0; i < baseCount; i++) {
            stdios[i].flags = UV_INHERIT_FD;
            stdios[i].data.fd = i;
        }

        if (auto_ipc) {
            hr = create_pipe(3);
            if (hr.failed())
                return hr;
        }

        return result_t();
    }

    if (pty_cnt > 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("ChildProcess: every element of stdio must be 'pty'.");

    auto parse_fd = [&](v8::Local<v8::Value> fd_val, int32_t& fd) -> result_t {
        double fd_num = fd_val->NumberValue(context).FromMaybe(-1);
        fd = fd_val->Int32Value(context).FromMaybe(-1);
        if (fd_num < 0 || fd_num != (double)fd)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("ChildProcess: stdio fd must be a non-negative integer.");
        return result_t();
    };

    for (i = 0; i < baseCount; i++) {
        v8::Local<v8::Value> v = stddefs[i];

        if (v->IsNumber()) {
            int32_t fd;
            hr = parse_fd(v, fd);
            if (hr.failed())
                return hr;

            stdios[i].flags = UV_INHERIT_FD;
            stdios[i].data.fd = fd;
        } else if (v->IsString()) {
            exlib::string s = isolate->toString(v);

            if (s == "ignore") {
                stdios[i].flags = UV_IGNORE;
            } else if (s == "pipe" || s == "overlapped") {
                hr = create_pipe(i);
                if (hr.failed())
                    return hr;
            } else if (s == "ipc") {
                if (m_ipc >= 0)
                    return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_IPC_ONE_PIPE").with_message("Child process can have only one IPC pipe");

                m_ipc = i;
                hr = create_pipe(i);
                if (hr.failed())
                    return hr;
            } else if (s == "inherit") {
                stdios[i].flags = UV_INHERIT_FD;
                stdios[i].data.fd = i;
            } else {
                return result_t::make(CALL_E_INVALID_DATA)
                    .with_type_name(errtype::kTypeError)
                    .with_code("ERR_INVALID_ARG_VALUE")
                    .with_message("ChildProcess: invalid stdio value '" + s + "'.");
            }
        } else if (v->IsObject()) {
            v8::Local<v8::Object> o = v.As<v8::Object>();
            v8::Local<v8::Value> fd_val;
            if (!o->Get(context, isolate->NewString("fd")).ToLocal(&fd_val)) {
                return result_t(CALL_E_JAVASCRIPT);
            }
            if (!fd_val->IsNumber())
                return result_t::make(CALL_E_INVALID_DATA)
                    .with_type_name(errtype::kTypeError)
                    .with_code("ERR_INVALID_ARG_VALUE")
                    .with_message("ChildProcess: stdio stream must expose a numeric fd.");
            int32_t fd;
            hr = parse_fd(fd_val, fd);
            if (hr.failed())
                return hr;

            stdios[i].flags = UV_INHERIT_FD;
            stdios[i].data.fd = fd;
        } else {
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("ChildProcess: invalid stdio entry.");
        }
    }

    if (auto_ipc) {
        hr = create_pipe(3);
        if (hr.failed())
            return hr;
    }

    return result_t();
}

result_t ChildProcess::fill_env(ChildProcessOptions* options)
{
    result_t hr;
    Isolate* isolate = holder();

    if (options->uid.has_value()) {
        uv_options.flags |= UV_PROCESS_SETUID;
        uv_options.uid = (uv_uid_t)*options->uid;
    }

    if (options->gid.has_value()) {
        uv_options.flags |= UV_PROCESS_SETGID;
        uv_options.gid = (uv_gid_t)*options->gid;
    }

    // an absent env inherits the parent environment; a provided one is the
    // whole environment (Node semantics), rendered with String() per value
    v8::Local<v8::Object> opt_envs;
    if (options->env.has_value()) {
        // the field is a Value because process.env is an exotic object (named
        // property handlers) that the plain-object converter rejects
        v8::Local<v8::Value> env_v = *options->env;
        if (!env_v->IsObject())
            return result_t::type_mismatch();
        if (!env_v->ToObject(isolate->context()).ToLocal(&opt_envs))
            return result_t(CALL_E_JAVASCRIPT);
    } else {
        hr = process_base::get_env(opt_envs);
        if (hr.failed())
            return hr;
    }

    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Context> env_context;
    if (!opt_envs->GetCreationContext().ToLocal(&env_context))
        env_context = context;

    JSArray keys = opt_envs->GetPropertyNames(env_context);
    int32_t len, sz, idx;

    result_t limit_hr = check_child_array_limit(keys, "environment variables");
    if (limit_hr.failed())
        return limit_hr;

    sz = len = (int32_t)keys->Length();

    if (m_ipc >= 0)
        sz += (m_serialization != 0) ? 2 : 1;

    envStr.resize(sz);
    _envs.resize(sz + 1);

    int32_t p = 0;
    for (idx = 0; idx < len; idx++) {
        JSValue k = keys->Get(context, idx);
        JSValue v = opt_envs->Get(context, k);
        exlib::string vs;
        exlib::string& ks = envStr[p];

        hr = GetArgumentValue(isolate, k, ks);
        if (hr.failed())
            return hr;

        if (ks == "NODE_CHANNEL_FD" || ks == "FIBJS_IPC_SERIALIZATION")
            continue;

        if (IsEmpty(v))
            continue;

        // node renders every environment value (and name) as its string form:
        // spawn(cmd, [], { env: { COUNT_LEN: 500 } }) passes "500"
        hr = GetDOMStringValue(v, vs);
        if (hr.failed())
            return hr;

        ks.append(1, '=');
        ks.append(vs);

        _envs[p] = (char*)envStr[p].c_str();
        p++;
    }

    if (m_ipc >= 0) {
        exlib::string& ks = envStr[p];

        ks = "NODE_CHANNEL_FD";
        ks.append(1, '=');
        ks.append(1, '0' + m_ipc);

        _envs[p] = (char*)envStr[p].c_str();
        p++;

        if (m_serialization != 0) {
            exlib::string& ks2 = envStr[p];
            ks2 = "FIBJS_IPC_SERIALIZATION=advanced";
            _envs[p] = (char*)envStr[p].c_str();
            p++;
        }
    }

    _envs[p] = NULL;
    uv_options.env = _envs.data();

    return result_t();
}

// Compact ["arg", ...] summary used for spawn diagnostics; ErrorPayload applies
// the shared length bound and truncation marker.
static exlib::string argv_summary(const std::vector<exlib::string>& args)
{
    exlib::string summary = "[";

    for (size_t i = 0; i < args.size(); i++) {
        if (i > 0)
            summary.append(", ");
        summary.append(1, '"').append(args[i]).append(1, '"');
    }

    summary.append(1, ']');
    return summary;
}

result_t ChildProcess::fill_arg(v8::Local<v8::Array> args, ChildProcessOptions* options)
{
    result_t hr;
    Isolate* isolate = holder();
    v8::Local<v8::Context> context = isolate->context();
    int32_t len, i;

    hr = check_child_array_limit(args, "arguments");
    if (hr.failed())
        return hr;

    len = args.IsEmpty() ? 0 : (int32_t)args->Length();
    argStr.resize(len);
    _args.resize(len + 2);

    if (options->argv0.has_value())
        m_argv0 = *options->argv0;
    else
        m_argv0 = m_command;

    _args[0] = (char*)m_argv0.c_str();
    for (i = 0; i < len; i++) {
        JSValue v = args->Get(context, i);
        if (v.IsEmpty())
            return result_t(CALL_E_JAVASCRIPT);

        // node renders every argument with String(): spawn(cmd, ['-e', 42])
        // passes "42", null passes "null"
        argStr[i] = isolate->toString(v);

        _args[i + 1] = (char*)argStr[i].c_str();
    }
    _args[i + 1] = NULL;

    m_spawnfile = m_command;
    m_spawnargs.clear();
    m_spawnargs.push_back(m_argv0);
    for (i = 0; i < len; i++)
        m_spawnargs.push_back(argStr[i]);

    uv_options.args = _args.data();
    uv_options.file = m_command.c_str();

    return result_t();
}

result_t ChildProcess::fill_opt(ChildProcessOptions* options)
{
    process_base::cwd(cwd);

    // Node validates these: a wrong type is ERR_INVALID_ARG_TYPE. Silently
    // keeping the default made `spawn(cmd, {cwd: 123})` run in the wrong
    // directory without a word (the record load does the same check).
    if (options->cwd.has_value())
        cwd = *options->cwd;
    uv_options.cwd = cwd.c_str();

    if (options->detached.value_or(false))
        uv_options.flags |= UV_PROCESS_DETACHED;

    if (options->windowsVerbatimArguments.value_or(false))
        uv_options.flags |= UV_PROCESS_WINDOWS_VERBATIM_ARGUMENTS;

    if (options->windowsHide.value_or(false))
        uv_options.flags |= UV_PROCESS_WINDOWS_HIDE;

    // PTY geometry. These two size the pseudo-terminal, so a wrong type would
    // silently give the child the default size; the record load rejects it.
    if (options->cols.has_value())
        m_cols = *options->cols;
    if (options->rows.has_value())
        m_rows = *options->rows;

    return result_t();
}
result_t ChildProcess::spawn(exlib::string command, v8::Local<v8::Array> args, ChildProcessOptions* options, bool fork, bool handle_abort)
{
    result_t hr;
    Isolate* isolate = holder();

    if (options->serialization.has_value()) {
        const exlib::string& ser = *options->serialization;
        if (ser == "advanced")
            m_serialization = 1;
        else if (ser == "json" || ser.empty())
            m_serialization = 0;
        else
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("The argument 'options.serialization' must be one of: 'json', 'advanced'. Received '" + ser + "'");
    }

    hr = fill_stdio(options, fork);
    if (hr.failed())
        return hr;

    hr = fill_env(options);
    if (hr.failed())
        return hr;

    m_command = command;
    hr = fill_arg(args, options);
    if (hr.failed())
        return hr;

    hr = fill_opt(options);
    if (hr.failed())
        return hr;

    // Node validates timeout (ERR_INVALID_ARG_TYPE); with it silently kept at
    // 0 the child would simply never be killed.
    int32_t timeout = options->timeout.value_or(0);

    exlib::string killSignal = m_killSignal = options->killSignal.value_or("SIGTERM");

    // The abort state is created before spawn but published from inside the UV
    // loop callback so on_uv_close cannot race an assignment made after
    // uv_call returns.
    std::shared_ptr<AbortState> abortState;
    obj_ptr<AbortSignal_base> abortSignal;
    AbortSignal* signal = nullptr;
    if (handle_abort && options->signal.has_value()) {
        abortSignal = *options->signal;
        if (abortSignal) {
            signal = abortSignal.As<AbortSignal>();
            if (!signal->is_aborted()) {
                abortState = std::make_shared<AbortState>();
                abortState->cp = this;
            }
        }
    }

    wrap();
    obj_ptr<EventScope> scope = EventScope::start(this);
    if (!scope)
        return result_t::invalid_call();
    m_scope = scope;

    isolate_ref();

    hr = uv_call([&] {
        int32_t err;

        if (m_pty) {
            int32_t stdinfd, stdoutfd;
            err = pty_spawn(s_uv_loop, &m_process, &uv_options, &stdinfd, &stdoutfd, m_cols, m_rows, &m_pty_data);
            if (err >= 0) {
                m_stdinfd = stdinfd;
                m_stdoutfd = stdoutfd;

                // Create separate streams for stdin (write-only) and stdout (read-only)
                // stdout (idx=1) triggers close event when closed
                obj_ptr<UVStream> stdinStream;
                obj_ptr<UVStream> stdoutStream;
                UVStream::uv_pipe(stdinStream, stdinfd, nullptr);

                UVStream::uv_pipe(stdoutStream, stdoutfd, [this](int32_t fd) -> void {
                    m_stdoutClosed = true;
                    try_emit_close();
                });
                m_stdio[0] = stdinStream;
                m_stdio[1] = stdoutStream;
            }
        } else
            err = uv_spawn(s_uv_loop, &m_process, &uv_options);

        if (err < 0)
            uv_close((uv_handle_t*)&m_process, on_uv_close);
        else {
            registerChild(m_process.pid);
            if (abortState)
                publish_abort_state(abortState);

            post("spawn");

            // Start kill timer in the same uv loop iteration as spawn,
            // so OnExit cannot fire before the timer is initialized.
            if (timeout > 0) {
                m_killTimer = new KillTimer(this, killSignal);
                uv_timer_init(s_uv_loop, &m_killTimer->timer);
                uv_timer_start(&m_killTimer->timer, KillTimer::on_timer, timeout, 0);
            }
        }

        return err;
    });
    if (hr.failed()) {
        // Node.js compatible shape (errno/code/syscall/path) plus the executed
        // command and its argv as bounded summaries, so a missing executable is
        // identifiable without parsing the message.
        exlib::string syscall = "spawn " + m_command;

        return result_t::from_system(hr)
            .with_syscall(syscall.c_str())
            .with_path(m_command)
            .arg("command", m_command)
            .arg("argv", argv_summary(argStr));
    }

    if (m_ipc >= 0) {
        obj_ptr<UVStream> ipcStream = m_stdio[m_ipc].load();
        m_stdio[m_ipc] = nullptr;
        Stream_base* rawChannel = ipcStream;
        if (rawChannel) {
            obj_ptr<Stream_base> oldChannel;
            {
                std::lock_guard<exlib::spinlock> lock(m_channelLock);
                oldChannel = m_channel.load();
                m_channel = rawChannel;
            }
            obj_ptr<ChildProcess> owner = this;
            new Ipc(isolate, wrap(), rawChannel, m_serialization != 0,
                [owner](Stream_base* expected) {
                    return owner->clear_channel(expected);
                },
                [owner]() {
                    owner->postEvent("disconnect");
                });
        }
    }

    if (handle_abort && abortSignal) {
        if (signal->is_aborted()) {
            // Abort won the race with spawn: drop the published state and take
            // the pre-spawn path (no callback registration).
            release_abort();
            m_aborted = true;
            schedule_abort_error();
            kill(m_killSignal);
        } else if (abortState) {
            signal->addAbortCallback([abortState]() {
                ChildProcess* cp = nullptr;
                {
                    std::lock_guard<exlib::spinlock> l(abortState->lock);
                    if (!abortState->cp)
                        return;
                    cp = abortState->cp;
                    cp->Ref();
                }
                cp->on_abort();
                cp->Unref();
            });
        }
    }

    return hr;
}

result_t ChildProcess::kill(Union_kill_signal signal, bool& retVal)
{
    if (std::holds_alternative<int32_t>(signal))
        return kill(std::get<int32_t>(signal), retVal);

    return kill(std::get<exlib::string>(signal), retVal);
}

result_t ChildProcess::kill(int32_t signal, bool& retVal)
{
    retVal = false;

    if (m_spawnFailed || m_process.pid <= 0)
        return result_t();

    // In-place framing: uv_call posts to the loop thread and waits, but kill()
    // also runs on the loop thread itself (KillTimer::on_timer); blocking there
    // would deadlock. The raw status crosses into the value here, once.
    int32_t err = uv_process_kill(&m_process, signal);
    if (err < 0)
        return result_t();

    m_killed = true;
    retVal = true;
    return result_t();
}

result_t ChildProcess::kill(exlib::string signal)
{
    bool retVal;
    return kill(signal, retVal);
}

result_t ChildProcess::kill(exlib::string signal, bool& retVal)
{
    int32_t signo;

    if (signal == "SIGHUP")
        signo = 1;
    else if (signal == "SIGINT")
        signo = 2;
    else if (signal == "SIGQUIT")
        signo = 3;
    else if (signal == "SIGILL")
        signo = 4;
    else if (signal == "SIGTRAP")
        signo = 5;
    else if (signal == "SIGABRT")
        signo = 6;
    else if (signal == "SIGIOT")
        signo = 6;
    else if (signal == "SIGFPE")
        signo = 8;
    else if (signal == "SIGKILL")
        signo = 9;
    else if (signal == "SIGBUS")
        signo = 10;
    else if (signal == "SIGSEGV")
        signo = 11;
    else if (signal == "SIGSYS")
        signo = 12;
    else if (signal == "SIGPIPE")
        signo = 13;
    else if (signal == "SIGALRM")
        signo = 14;
    else if (signal == "SIGTERM")
        signo = 15;
    else if (signal == "SIGURG")
        signo = 16;
    else if (signal == "SIGSTOP")
        signo = 17;
    else if (signal == "SIGTSTP")
        signo = 18;
    else if (signal == "SIGCONT")
        signo = 19;
    else if (signal == "SIGCHLD")
        signo = 20;
    else if (signal == "SIGTTIN")
        signo = 21;
    else if (signal == "SIGTTOU")
        signo = 22;
    else if (signal == "SIGIO")
        signo = 23;
    else if (signal == "SIGXCPU")
        signo = 24;
    else if (signal == "SIGXFSZ")
        signo = 25;
    else if (signal == "SIGVTALRM")
        signo = 26;
    else if (signal == "SIGPROF")
        signo = 27;
    else if (signal == "SIGWINCH")
        signo = 28;
    else if (signal == "SIGINFO")
        signo = 29;
    else if (signal == "SIGUSR1")
        signo = 30;
    else if (signal == "SIGUSR2")
        signo = 31;
    else
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_UNKNOWN_SIGNAL")
            .with_message("Unknown signal: " + signal);

    return kill(signo, retVal);
}

result_t ChildProcess::join(int32_t& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    class WaitExitCode : public AsyncEvent {
    public:
        WaitExitCode(ChildProcess_base* cp, int32_t& retVal, AsyncHandle ac)
            : m_this(cp)
            , m_retVal(retVal)
            , m_ac(std::move(ac))
        {
            setAsync();
        }

        virtual result_t post(result_t v)
        {
            childProcessExitCode(m_this, m_retVal);

            m_ac.post(v);
            delete this;

            return result_t();
        }

    private:
        obj_ptr<ChildProcess_base> m_this;
        int32_t& m_retVal;
        AsyncHandle m_ac;
    };

    WaitExitCode* waiter = new WaitExitCode(this, retVal, std::move(ac));
    if (m_ev.wait(waiter)) {
        // Borrowed delivery: the waiter disposes of itself in post().
        AsyncHandle h(waiter);
        h.apost(result_t());
    }

    return result_t::pending();
}

obj_ptr<Stream_base> ChildProcess::take_channel()
{
    obj_ptr<Stream_base> channel;
    {
        std::lock_guard<exlib::spinlock> lock(m_channelLock);
        channel = m_channel.load();
        m_channel = nullptr;
    }
    return channel;
}

bool ChildProcess::clear_channel(Stream_base* expected)
{
    obj_ptr<Stream_base> current;
    {
        std::lock_guard<exlib::spinlock> lock(m_channelLock);
        current = m_channel.load();
        if (!current || (expected && current.get() != expected))
            return false;
        m_channel = nullptr;
    }
    return true;
}

void ChildProcess::release_channel()
{
    obj_ptr<Stream_base> channel = take_channel();
    if (channel)
        postEvent("disconnect");
}

result_t ChildProcess::get_connected(bool& retVal)
{
    obj_ptr<Stream_base> channel = m_channel.load();
    retVal = !!channel;
    return result_t();
}

result_t ChildProcess::disconnect()
{
    obj_ptr<Stream_base> channel = take_channel();
    if (!channel)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_IPC_DISCONNECTED").with_message("ChildProcess: IPC channel is already disconnected.");

    postEvent("disconnect");
    channel->ac_close();

    return result_t();
}

result_t ChildProcess::stop()
{
    // isolate 终止时的中断：只负责「让事务走到结束点」，不做 isolate_unref()。
    // spawn() 时的 isolate_ref() 对应的释放点是 on_uv_close()（进程 uv handle 关闭）。

    // 1) 关闭 IPC channel：唤醒 Ipc 读循环
    obj_ptr<Stream_base> channel = take_channel();
    if (channel)
        channel->cc_close(holder());

    // 2) 结束子进程事务（D1：终止 worker 时一并终止其子进程）
    //    杀死子进程 → OnExit → uv_close(..., on_uv_close) → 释放 isolate hold
    //
    // The uv handle can only be touched on the uv loop thread: stop() may run
    // on the worker JS thread or during isolate teardown while OnExit() and
    // on_uv_close() run on the uv thread. Calling uv_close() concurrently (and
    // from a non-loop thread) races with libuv's closing_handles list and can
    // invoke on_uv_close twice; the first callback releases the isolate
    // activity, allowing the isolate to be torn down while the second callback
    // still runs against the freed ChildProcess/EventScope.
    obj_ptr<ChildProcess> keep = this;
    uv_post([keep]() {
        if (!uv_is_closing((uv_handle_t*)&keep->m_process)) {
            if (!keep->m_exited) {
                keep->m_killed = true;
                if (uv_process_kill(&keep->m_process, SIGKILL) != 0)
                    // 杀不掉（如权限不足）时退化为仅关闭句柄，保证 hold 一定被释放
                    uv_close((uv_handle_t*)&keep->m_process, on_uv_close);
            } else
                uv_close((uv_handle_t*)&keep->m_process, on_uv_close);
        }
    });

    return result_t();
}

result_t ChildProcess::send(v8::Local<v8::Value> msg, bool& retVal)
{
    return send(msg, v8::Local<v8::Function>(), retVal);
}

result_t ChildProcess::send(v8::Local<v8::Value> msg, v8::Local<v8::Function> callback, bool& retVal)
{
    retVal = false;
    bool has_callback = !callback.IsEmpty();

    obj_ptr<Stream_base> channel = m_channel.load();
    if (!channel) {
        schedule_send_result(errhelp::closed("ERR_IPC_CHANNEL_CLOSED", "Channel closed"), has_callback, callback);
        return result_t();
    }

    result_t hr = result_t();
    Isolate* isolate = holder();
    v8::TryCatch try_catch(isolate->m_isolate);
    hr = Ipc::send(channel, msg, m_serialization != 0);
    if (try_catch.HasCaught()) {
        v8::Local<v8::Value> exc = try_catch.Exception();
        try_catch.Reset();
        schedule_send_result(hr.failed() ? hr : result_t(CALL_E_JAVASCRIPT), has_callback, callback, exc);
        return result_t();
    }
    if (hr.failed()) {
        schedule_send_result(hr, has_callback, callback);
        return result_t();
    }

    retVal = true;
    if (has_callback)
        schedule_send_result(result_t(), true, callback);

    return result_t();
}

result_t ChildProcess::get_pid(int32_t& retVal)
{
    retVal = m_process.pid;
    return result_t();
}

result_t ChildProcess::get_killed(bool& retVal)
{
    retVal = m_killed;
    return result_t();
}

result_t ChildProcess::get_exitCode(int32_t& retVal)
{
    if (!m_ev.isSet())
        return result_t::return_null();

    if (m_termSignal != 0)
        return result_t::return_null();

    retVal = m_exitCode;
    return result_t();
}

result_t ChildProcess::get_signalCode(exlib::string& retVal)
{
    if (m_termSignal == 0)
        return result_t::return_null();

    retVal = signo_string(m_termSignal);
    return result_t();
}

result_t ChildProcess::get_spawnfile(exlib::string& retVal)
{
    retVal = m_spawnfile;
    return result_t();
}

result_t ChildProcess::get_spawnargs(std::vector<exlib::string>& retVal)
{
    retVal = m_spawnargs;
    return result_t();
}

result_t ChildProcess::get_channel(obj_ptr<Stream_base>& retVal)
{
    obj_ptr<Stream_base> channel = m_channel.load();
    if (!channel)
        return result_t::return_null();

    retVal = channel;
    return result_t();
}

void childProcessExitCode(ChildProcess_base* cp, int32_t& retVal)
{
    ChildProcess* p = dynamic_cast<ChildProcess*>(cp);
    if (p) {
        if (p->m_ev.isSet())
            retVal = p->m_exitCode;
        return;
    }

    int32_t value;
    if (!cp->get_exitCode(value).has_value())
        return;

    retVal = value;
}

void childProcessStdio(ChildProcess_base* cp, obj_ptr<Stream_base>& in,
    obj_ptr<Stream_base>& out, obj_ptr<Stream_base>& err)
{
    obj_ptr<Stream_base> value;

    if (cp->get_stdin(value).has_value())
        in = value;

    if (cp->get_stdout(value).has_value())
        out = value;

    if (cp->get_stderr(value).has_value())
        err = value;
}

result_t ChildProcess::get_stdin(obj_ptr<Stream_base>& retVal)
{
    obj_ptr<UVStream> stream = stdio_stream(0);
    if (!stream)
        return result_t::return_null();

    retVal = stream;

    return result_t();
}

result_t ChildProcess::get_stdout(obj_ptr<Stream_base>& retVal)
{
    obj_ptr<UVStream> stream = stdio_stream(1);
    if (!stream)
        return result_t::return_null();

    retVal = stream;

    return result_t();
}

result_t ChildProcess::get_stderr(obj_ptr<Stream_base>& retVal)
{
    obj_ptr<UVStream> stream = stdio_stream(2);
    if (!stream)
        return result_t::return_null();

    retVal = stream;

    return result_t();
}

result_t ChildProcess::get_stdio(std::vector<obj_ptr<Stream_base>>& retVal)
{
    // one entry per configured file descriptor: a pipe is its Stream, every
    // other kind (ignore, inherit, ipc) is null (see the IDL `(Stream|Null)[]`)
    retVal.resize(m_stdio.size());
    for (size_t i = 0; i < m_stdio.size(); i++) {
        obj_ptr<UVStream> stream = stdio_stream(i);
        if (stream)
            retVal[i] = stream;
    }

    return result_t();
}

result_t ChildProcess::resize(int32_t cols, int32_t rows)
{
    if (!m_pty)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("resize() only available in PTY mode");

    if (cols <= 0 || rows <= 0)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_format("resize: cols and rows must be positive, received %d x %d.", cols, rows);

    if (m_stdinfd == -1 && m_stdoutfd == -1)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("PTY not available");

    // Update stored cols and rows
    m_cols = cols;
    m_rows = rows;

#ifdef _WIN32
    // Call resize function with the ConPTY state on Windows
    int result = pty_resize(m_pty_data, cols, rows);
    return result == 0 ? result_t() : result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("resize failed");
#else
    // On POSIX systems, call ioctl directly
    struct winsize winsize;
    winsize.ws_col = cols;
    winsize.ws_row = rows;
    winsize.ws_xpixel = 0;
    winsize.ws_ypixel = 0;

    // Use whichever fd is available (both should point to the same pty)
    int fd_to_use = (m_stdinfd != -1) ? m_stdinfd : m_stdoutfd;
    int result = ioctl(fd_to_use, TIOCSWINSZ, &winsize);
    return result == 0 ? result_t() : result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("resize failed");
#endif
}

result_t ChildProcess::get_cols(int32_t& retVal)
{
    if (!m_pty)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("cols property only available in PTY mode");
    retVal = m_cols;
    return result_t();
}

result_t ChildProcess::get_rows(int32_t& retVal)
{
    if (!m_pty)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("rows property only available in PTY mode");
    retVal = m_rows;
    return result_t();
}

result_t ChildProcess::ref(obj_ptr<ChildProcess_base>& retVal)
{
    // An exited child has no handle left to keep alive (Node treats ref() on
    // a finished child as a no-op); taking the entry back would pin the
    // process forever since on_uv_close() has already released the activity.
    if (m_livenessDone == 0)
        object_base::isolate_keepalive_ref();
    retVal = this;
    return result_t();
}

result_t ChildProcess::unref(obj_ptr<ChildProcess_base>& retVal)
{
    object_base::isolate_keepalive_unref();
    retVal = this;
    return result_t();
}

result_t ChildProcess::onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func)
{
    // When "close" event is listened, start reading stdout to ensure close event is triggered.
    // A collector already drains stdout itself; starting the event reader too would
    // compete for the pipe and could surface EINVAL from a closing handle as a
    // spurious stream error.
    if (ev == "close" && !m_collected) {
        obj_ptr<UVStream> stdoutStream = stdio_stream(1);
        if (stdoutStream)
            stdoutStream->startRecvStream();
    }

    return result_t();
}

}