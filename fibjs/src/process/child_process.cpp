/*
 * child_process.cpp
 *
 *  Created on: Aug 1, 2020
 *      Author: lion
 */

#include "object.h"
#include "ifs/util.h"
#include "ChildProcess.h"
#include "MemoryStream.h"
#include "encoding.h"
#include "errhelp.h"
#include "ifs/process.h"

// The DYLD_ROOT_PATH workaround in exec() is an iOS simulator only concern:
// SIMULATOR_ROOT is exported by the simulator runtime and does not exist on
// macOS, Linux or a real device.  Gate it at compile time so that no other
// platform even reads the variable - otherwise a SIMULATOR_ROOT inherited from
// a simulator shell (or set by the user) would rewrite the command line of
// every exec() on that platform.
#ifdef __APPLE__
#include <TargetConditionals.h>
#endif

#if defined(TARGET_OS_SIMULATOR) && TARGET_OS_SIMULATOR
#define FIBJS_IOS_SIMULATOR 1
#endif

namespace fibjs {

DECLARE_MODULE(child_process);

#ifdef FIBJS_IOS_SIMULATOR
static exlib::string wrap_shell_command(exlib::string command);
#endif

// Node: a piped stream that produced no bytes is "" (or an empty Buffer with
// encoding:"buffer"), not null. null is only for a descriptor that was not
// piped at all. Both execFile and spawnSync read their output this way.
static Variant get_output_buffer(obj_ptr<MemoryStream>& stream, const exlib::string& codec)
{
    Variant v;

    if (!stream) {
        v.setNull();
        return v;
    }

    obj_ptr<Buffer_base> buf = nullptr;

    stream->rewind();
    obj_ptr<Buffer_base> all;
    result_t hr = stream->cc_readAll(all);
    if (hr.has_value())
        buf = all;

    if (hr.is_return_null()) {
        if (codec == "buffer")
            v = new Buffer();
        else
            v = exlib::string("");
    } else if (codec == "buffer")
        v = buf;
    else {
        exlib::string s;

        if (buf->toString(codec, 0, s).failed())
            v = buf;
        else
            v = s;
    }

    return v;
}

// The value of a captured stream: a Buffer, a string decoded with the codec, or
// null when the descriptor was not piped. The IDL spells it `Buffer|String|Null`
// for the stdout and stderr fields and for the entries of spawnSync's output
// table, so the type is taken from the generated record rather than spelled
// here, and the two cannot drift apart.
using OutputValue = decltype(child_process_base::SpawnSyncType::output)::value_type;

static OutputValue to_output_value(const Variant& v)
{
    if (v.type() == Variant::VT_String)
        return v.string();

    if (v.type() == Variant::VT_Object) {
        obj_ptr<Buffer_base> buf = Buffer_base::getInstance(v.object());
        if (buf)
            return buf;
    }

    return nullptr;
}

// spawnSync reports the descriptors as [null, stdout, stderr]: the same values
// the stdout and stderr fields of the same record carry.
static void fill_output(std::vector<OutputValue>& output, const OutputValue& stdout_val, const OutputValue& stderr_val)
{
    output.clear();
    output.reserve(3);
    output.push_back(nullptr);
    output.push_back(stdout_val);
    output.push_back(stderr_val);
}

static void fill_output_from_outcome(std::vector<OutputValue>& output, const ExecOutcome& out)
{
    if (out.stdio_outputs.empty()) {
        fill_output(output, to_output_value(out.stdout_val), to_output_value(out.stderr_val));
        return;
    }

    output.clear();
    output.reserve(out.stdio_outputs.size());
    for (const Variant& v : out.stdio_outputs)
        output.push_back(to_output_value(v));
}

static void set_error_prop(Isolate* isolate, v8::Local<v8::Object>& obj,
    const char* name, v8::Local<v8::Value> val)
{
    obj->Set(isolate->context(), isolate->NewString(name), val).IsJust();
}

static v8::Local<v8::Object> new_error_object(Isolate* isolate, const exlib::string& msg)
{
    v8::Local<v8::Value> v = v8::Exception::Error(isolate->NewString(msg));
    return v.As<v8::Object>();
}

static v8::Local<v8::Value> output_to_v8(Isolate* isolate, Variant& v)
{
    return GetReturnValue(isolate, v);
}

static v8::Local<v8::Value> output_array(Isolate* isolate, ExecOutcome& out)
{
    v8::Local<v8::Context> context = isolate->context();
    if (!out.stdio_outputs.empty()) {
        v8::Local<v8::Array> arr = v8::Array::New(isolate->m_isolate, (int32_t)out.stdio_outputs.size());
        for (size_t i = 0; i < out.stdio_outputs.size(); i++)
            arr->Set(context, (uint32_t)i, output_to_v8(isolate, out.stdio_outputs[i])).IsJust();
        return arr;
    }

    v8::Local<v8::Array> arr = v8::Array::New(isolate->m_isolate, 3);
    arr->Set(context, 0, v8::Null(isolate->m_isolate)).IsJust();
    arr->Set(context, 1, output_to_v8(isolate, out.stdout_val)).IsJust();
    arr->Set(context, 2, output_to_v8(isolate, out.stderr_val)).IsJust();
    return arr;
}

static exlib::string variant_text(const Variant& v)
{
    if (v.type() == Variant::VT_String)
        return v.string();
    if (v.type() == Variant::VT_Object) {
        obj_ptr<Buffer_base> buf = Buffer_base::getInstance(v.object());
        if (buf) {
            exlib::string s;
            if (buf->toString("utf8", 0, s).ok())
                return s;
        }
    }
    return exlib::string();
}

static v8::Local<v8::Value> build_command_error(Isolate* isolate, const exlib::string& command,
    ExecOutcome& out, bool sync_shape)
{
    bool signaled = !out.signal.empty();
    exlib::string msg = "Command failed: " + command;
    exlib::string err_text = variant_text(out.stderr_val);
    if (!err_text.empty())
        msg.append(1, '\n').append(err_text);

    v8::Local<v8::Object> err = new_error_object(isolate, msg);
    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Value> stdout_value = output_to_v8(isolate, out.stdout_val);
    v8::Local<v8::Value> stderr_value = output_to_v8(isolate, out.stderr_val);

    set_error_prop(isolate, err, "cmd", isolate->NewString(command));
    set_error_prop(isolate, err, "killed", v8::Boolean::New(isolate->m_isolate, out.killed));
    set_error_prop(isolate, err, "signal", signaled
            ? v8::Local<v8::Value>(isolate->NewString(out.signal))
            : v8::Local<v8::Value>(v8::Null(isolate->m_isolate)));
    set_error_prop(isolate, err, "stdout", stdout_value);
    set_error_prop(isolate, err, "stderr", stderr_value);

    if (sync_shape) {
        set_error_prop(isolate, err, "status", signaled
                ? v8::Local<v8::Value>(v8::Null(isolate->m_isolate))
                : v8::Local<v8::Value>(v8::Integer::New(isolate->m_isolate, out.exitCode)));
        set_error_prop(isolate, err, "output", output_array(isolate, out));
        set_error_prop(isolate, err, "pid", v8::Integer::New(isolate->m_isolate, out.pid));
    } else {
        set_error_prop(isolate, err, "code", signaled
                ? v8::Local<v8::Value>(v8::Null(isolate->m_isolate))
                : v8::Local<v8::Value>(v8::Integer::New(isolate->m_isolate, out.exitCode)));
    }

    return err;
}

static v8::Local<v8::Value> build_maxbuffer_error(Isolate* isolate, const exlib::string& command,
    ExecOutcome& out, bool sync_shape)
{
    v8::Local<v8::Object> err = new_error_object(isolate, "maxBuffer length exceeded");
    set_error_prop(isolate, err, "code", isolate->NewString("ERR_CHILD_PROCESS_STDIO_MAXBUFFER"));
    set_error_prop(isolate, err, "cmd", isolate->NewString(command));
    set_error_prop(isolate, err, "killed", v8::Boolean::New(isolate->m_isolate, out.killed));
    set_error_prop(isolate, err, "signal", v8::Null(isolate->m_isolate));
    set_error_prop(isolate, err, "stdout", output_to_v8(isolate, out.stdout_val));
    set_error_prop(isolate, err, "stderr", output_to_v8(isolate, out.stderr_val));

    if (sync_shape) {
        set_error_prop(isolate, err, "status", v8::Null(isolate->m_isolate));
        set_error_prop(isolate, err, "output", output_array(isolate, out));
        set_error_prop(isolate, err, "pid", v8::Integer::New(isolate->m_isolate, out.pid));
    }

    return err;
}

static v8::Local<v8::Value> build_spawn_error(Isolate* isolate, const exlib::string& command,
    result_t hr, bool sync_shape)
{
    v8::Local<v8::Value> v = FillError(hr);
    if (v->IsObject()) {
        v8::Local<v8::Object> o = v.As<v8::Object>();
        set_error_prop(isolate, o, "cmd", isolate->NewString(command));
        if (sync_shape) {
            set_error_prop(isolate, o, "status", v8::Null(isolate->m_isolate));
            set_error_prop(isolate, o, "signal", v8::Null(isolate->m_isolate));
            set_error_prop(isolate, o, "output", v8::Null(isolate->m_isolate));
            set_error_prop(isolate, o, "stdout", v8::Null(isolate->m_isolate));
            set_error_prop(isolate, o, "stderr", v8::Null(isolate->m_isolate));
            set_error_prop(isolate, o, "pid", v8::Integer::New(isolate->m_isolate, 0));
        }
    }
    return v;
}

static v8::Local<v8::Value> build_abort_error()
{
    return FillError(childProcessAbortError());
}

static v8::Local<v8::Value> build_timeout_error(Isolate* isolate, ExecOutcome& out, bool sync_fields)
{
    exlib::string file = out.spawnfile;

    v8::Local<v8::Object> err = new_error_object(isolate, "spawnSync " + file + " ETIMEDOUT");
    v8::Local<v8::Context> context = isolate->context();

    set_error_prop(isolate, err, "code", isolate->NewString("ETIMEDOUT"));
    set_error_prop(isolate, err, "errno", v8::Integer::New(isolate->m_isolate, UV_ETIMEDOUT));
    set_error_prop(isolate, err, "syscall", isolate->NewString("spawnSync " + file));
    set_error_prop(isolate, err, "path", isolate->NewString(file));

    v8::Local<v8::Array> spawnargs = v8::Array::New(isolate->m_isolate, (int32_t)out.spawnargs.size());
    for (size_t i = 0; i < out.spawnargs.size(); i++)
        spawnargs->Set(context, (uint32_t)i, isolate->NewString(out.spawnargs[i])).IsJust();
    set_error_prop(isolate, err, "spawnargs", spawnargs);

    if (sync_fields) {
        v8::Local<v8::Value> stdout_value = output_to_v8(isolate, out.stdout_val);
        v8::Local<v8::Value> stderr_value = output_to_v8(isolate, out.stderr_val);

        set_error_prop(isolate, err, "status", v8::Null(isolate->m_isolate));
        set_error_prop(isolate, err, "signal", out.signal.empty()
                ? v8::Local<v8::Value>(v8::Null(isolate->m_isolate))
                : v8::Local<v8::Value>(isolate->NewString(out.signal)));
        set_error_prop(isolate, err, "stdout", stdout_value);
        set_error_prop(isolate, err, "stderr", stderr_value);
        set_error_prop(isolate, err, "output", output_array(isolate, out));
        set_error_prop(isolate, err, "pid", v8::Integer::New(isolate->m_isolate, out.pid));
    }

    return err;
}

// A MemoryStream that refuses to retain more than maxBuffer bytes; when used
// as the destination of Stream.copyTo() the error stops the copy and is
// reported to the collector, which terminates the child.
class LimitedMemoryStream : public MemoryStream {
public:
    LimitedMemoryStream(int32_t maxBuffer)
        : m_maxBuffer(maxBuffer)
    {
    }

    virtual result_t writeBuffer(Buffer_base* data, AsyncHandle ac) override
    {
        if (m_maxBuffer >= 0) {
            size_t len = Buffer::Cast(data)->length();
            if ((int64_t)len > (int64_t)m_maxBuffer - buffered_size())
                return result_t::make(CALL_E_INVALID_DATA)
                    .with_type_name(errtype::kError)
                    .with_code("ERR_CHILD_PROCESS_STDIO_MAXBUFFER")
                    .with_message("maxBuffer length exceeded");
        }
        return MemoryStream::writeBuffer(data, std::move(ac));
    }

private:
    int32_t m_maxBuffer;
};

// The collector only treats an overflow from LimitedMemoryStream as a
// maxBuffer failure. Other copy errors (for example the stream being closed
// when the timeout logic kills the child) are teardown noise and must not mask
// the real exit signal in the result.
static bool is_maxbuffer_error(result_t v)
{
    if (v.failed()) {
        const ErrorPayload* p = v.payload();
        if (p && p->code == "ERR_CHILD_PROCESS_STDIO_MAXBUFFER")
            return true;
    }
    return false;
}

static const char* exec_default_shell()
{
#ifdef _WIN32
    return "cmd.exe";
#elif defined(__ANDROID__)
    return "/system/bin/sh";
#else
    return "/bin/sh";
#endif
}

struct ShellSpec {
    bool use_shell;
    exlib::string shell;
};

static bool is_cmd_exe(const exlib::string& shell)
{
    const char* s = shell.c_str();
    size_t len = shell.length();
    if (len >= 7 && qstricmp(s + len - 7, "cmd.exe") == 0)
        return len == 7 || isPathSlash(s[len - 8]);
    if (len >= 3 && qstricmp(s + len - 3, "cmd") == 0)
        return len == 3 || isPathSlash(s[len - 4]);
    return false;
}

static ShellSpec resolve_shell(ChildProcessOptions* options, bool default_use)
{
    ShellSpec r = { default_use, exlib::string() };
    if (default_use)
        r.shell = exec_default_shell();

    if (!options || !options->shell.has_value())
        return r;

    auto& sh = *options->shell;
    if (std::holds_alternative<bool>(sh)) {
        bool use = std::get<bool>(sh);
        if (default_use) {
            // exec always uses a shell; an explicit false keeps the default.
            r.use_shell = true;
            r.shell = exec_default_shell();
        } else {
            r.use_shell = use;
            r.shell = use ? exec_default_shell() : exlib::string();
        }
        return r;
    }

    exlib::string s = std::get<exlib::string>(sh);
    if (s.empty()) {
        r.use_shell = false;
        r.shell.clear();
    } else {
        r.use_shell = true;
        r.shell = s;
    }
    return r;
}

static v8::Local<v8::Array> make_shell_args(Isolate* isolate, const exlib::string& shell,
    exlib::string command, ChildProcessOptions* options)
{
    v8::Local<v8::Array> args = v8::Array::New(isolate->m_isolate);
    v8::Local<v8::Context> context = isolate->context();

#ifdef FIBJS_IOS_SIMULATOR
    command = wrap_shell_command(command);
#endif

#ifdef _WIN32
    if (is_cmd_exe(shell)) {
        args->Set(context, 0, isolate->NewString("/d")).IsJust();
        args->Set(context, 1, isolate->NewString("/s")).IsJust();
        args->Set(context, 2, isolate->NewString("/c")).IsJust();
        args->Set(context, 3, isolate->NewString(command)).IsJust();
    } else {
        args->Set(context, 0, isolate->NewString("/c")).IsJust();
        args->Set(context, 1, isolate->NewString(command)).IsJust();
    }
    if (!options->windowsVerbatimArguments.has_value())
        options->windowsVerbatimArguments = is_cmd_exe(shell);
#else
    args->Set(context, 0, isolate->NewString("-c")).IsJust();
    args->Set(context, 1, isolate->NewString(command)).IsJust();
#endif
    return args;
}

static exlib::string join_command_args(Isolate* isolate, const exlib::string& command,
    v8::Local<v8::Array> args)
{
    exlib::string line = command;
    if (!args.IsEmpty()) {
        v8::Local<v8::Context> context = isolate->context();
        int32_t len = args->Length();
        for (int32_t i = 0; i < len; i++) {
            v8::Local<v8::Value> v = args->Get(context, i).FromMaybe(v8::Local<v8::Value>());
            line.append(1, ' ').append(isolate->toString(v));
        }
    }
    return line;
}

struct SpawnPlan {
    exlib::string file;
    v8::Local<v8::Array> args;
    exlib::string command;
    exlib::string codec;
    obj_ptr<Buffer_base> input_buf;
};

struct LaunchSpec {
    exlib::string command;
    exlib::string file;
    v8::Local<v8::Array> args;
};

static LaunchSpec build_launch(Isolate* isolate, exlib::string command,
    v8::Local<v8::Array> args, ChildProcessOptions* options, bool force_shell)
{
    LaunchSpec spec;
    ShellSpec sh = resolve_shell(options, force_shell);
    if (sh.use_shell) {
        exlib::string line = force_shell ? command : join_command_args(isolate, command, args);
        spec.command = line;
        spec.file = sh.shell;
        spec.args = make_shell_args(isolate, sh.shell, line, options);
    } else {
        spec.command = command;
        spec.file = command;
        spec.args = args;
    }
    return spec;
}

static result_t check_child_array_limits(v8::Local<v8::Array> args, ChildProcessOptions* options)
{
    result_t hr = check_child_array_limit(args, "arguments");
    if (hr.failed())
        return hr;

    if (options && options->stdio.has_value()
        && std::holds_alternative<v8::Local<v8::Array>>(*options->stdio))
        return check_child_array_limit(std::get<v8::Local<v8::Array>>(*options->stdio),
            "stdio entries");

    return result_t();
}

static result_t prepare_spawn_plan(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, bool force_shell, const char* default_codec,
    SpawnPlan& plan, Isolate* isolate)
{
    result_t e = check_child_array_limits(args, options);
    if (e.failed())
        return e;

    plan.codec = options->encoding.value_or(default_codec);
    e = errhelp::check_encoding(plan.codec);
    if (e.failed())
        return e;

    if (options->input.has_value()) {
        if (std::holds_alternative<exlib::string>(*options->input)) {
            exlib::string input_str = std::get<exlib::string>(*options->input);
            Buffer_base::from(input_str, "utf8", plan.input_buf);
        } else
            plan.input_buf = std::get<obj_ptr<Buffer_base>>(*options->input);
    }

    LaunchSpec launch = build_launch(isolate, command, args, options, force_shell);
    plan.command = launch.command;
    plan.file = launch.file;
    plan.args = launch.args;
    return result_t();
}

static bool is_spawn_system_error(result_t hr)
{
    const ErrorPayload* p = hr.payload();
    return p && p->syscall.length() >= 6
        && strncmp(p->syscall.c_str(), "spawn ", 6) == 0;
}

result_t child_process_base::spawn(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, obj_ptr<ChildProcess_base>& retVal)
{
    Isolate* isolate = Isolate::current();
    SpawnPlan plan;
    result_t hr = prepare_spawn_plan(command, args, options, false, "buffer", plan, isolate);
    if (hr.failed())
        return hr;

    obj_ptr<ChildProcess> cp = new ChildProcess();
    retVal = cp;
    hr = cp->spawn(plan.file, plan.args, options, false);
    if (hr.failed()) {
        if (is_spawn_system_error(hr)) {
            cp->schedule_spawn_error(hr, true);
            return result_t();
        }
        // option/dictionary validation (for example two ipc pipes) stays a
        // synchronous throw like Node; only a failed exec is an error event.
        retVal = nullptr;
        return hr;
    }
    return result_t();
}

result_t child_process_base::spawn(exlib::string command, ChildProcessOptions* options,
    obj_ptr<ChildProcess_base>& retVal)
{
    return spawn(command, v8::Local<v8::Array>(), options, retVal);
}

struct CallbackState {
    Isolate* isolate;
    v8::Global<v8::Function> callback;
    ExecOutcome out;
    exlib::string command;
    bool spawn_failed;

    CallbackState(Isolate* iso, v8::Local<v8::Function> cb, const exlib::string& cmd, bool failed)
        : isolate(iso)
        , command(cmd)
        , spawn_failed(failed)
    {
        isolate->Ref();
        callback.Reset(isolate->m_isolate, cb);
    }

    ~CallbackState()
    {
        callback.Reset();
        isolate->Unref();
    }
};

static void schedule_callback(Isolate* isolate, v8::Local<v8::Function> callback,
    const exlib::string& command, ExecOutcome& out, bool spawn_failed)
{
    std::shared_ptr<CallbackState> st = std::make_shared<CallbackState>(isolate, callback, command, spawn_failed);
    st->out = out;

    isolate->sync([st]() {
        if (!st->isolate->is_terminating() && !st->isolate->m_isolate->IsExecutionTerminating()) {
            JSFiber::EnterJsScope s;
            Isolate* isolate = st->isolate;
            v8::Local<v8::Function> fn = st->callback.Get(isolate->m_isolate);
            v8::Local<v8::Context> context;
            if (!fn->GetCreationContext().ToLocal(&context))
                context = isolate->context();

            v8::Local<v8::Value> argv[3];
            if (st->spawn_failed) {
                argv[0] = build_spawn_error(isolate, st->command, st->out.spawnError, false);
                if (argv[0]->IsObject()) {
                    v8::Local<v8::Object> err = argv[0].As<v8::Object>();
                    set_error_prop(isolate, err, "killed", v8::Boolean::New(isolate->m_isolate, false));
                    set_error_prop(isolate, err, "signal", v8::Null(isolate->m_isolate));
                    set_error_prop(isolate, err, "stdout", output_to_v8(isolate, st->out.stdout_val));
                    set_error_prop(isolate, err, "stderr", output_to_v8(isolate, st->out.stderr_val));
                }
            } else if (st->out.copyFailed)
                argv[0] = build_maxbuffer_error(isolate, st->command, st->out, false);
            else if (st->out.exitCode != 0)
                argv[0] = build_command_error(isolate, st->command, st->out, false);
            else
                argv[0] = v8::Null(isolate->m_isolate);

            argv[1] = output_to_v8(isolate, st->out.stdout_val);
            argv[2] = output_to_v8(isolate, st->out.stderr_val);
            fn->Call(context, v8::Undefined(isolate->m_isolate), 3, argv).IsEmpty();
        }
    });
}

static Variant empty_output_value(const exlib::string& codec)
{
    Variant v;
    if (codec == "buffer")
        v = new Buffer();
    else
        v = exlib::string("");
    return v;
}

// Collects stdout/stderr and the exit status of a spawned child. The result
// mode reports through an AsyncHandle (the public *Sync methods and the
// internal script runner); the callback mode invokes the JS callback on the
// isolate thread and releases its handles there.
class ProcessCollector : public AsyncEvent {
public:
    enum Mode { kResult, kCallback };
    enum SubKind { kJoin, kCapture, kInput };

    struct Capture {
        int32_t fd;
        obj_ptr<Stream_base> stream;
        obj_ptr<MemoryStream> buf;
        int64_t size;
        bool done;
    };

    class SubEvent : public AsyncEvent {
    public:
        SubEvent(ProcessCollector* parent, int kind, int32_t index = -1)
            : m_parent(parent)
            , m_kind(kind)
            , m_index(index)
        {
            setAsync();
        }

        virtual result_t post(result_t v)
        {
            m_parent->on_sub(m_kind, m_index, v);
            delete this;
            return result_t();
        }

    private:
        ProcessCollector* m_parent;
        int m_kind;
        int32_t m_index;
    };

    class WriteInput : public AsyncEvent {
    public:
        WriteInput(ProcessCollector* parent, obj_ptr<Stream_base> stdin_stream, obj_ptr<Buffer_base> buf)
            : m_parent(parent)
            , m_stdin(stdin_stream)
            , m_buf(buf)
            , m_phase(0)
        {
            setAsync();
            m_stdin->writeBuffer(m_buf, this);
        }

        virtual result_t post(result_t v)
        {
            if (m_phase == 0) {
                m_phase = 1;
                m_stdin->close(this);
            } else {
                m_parent->on_sub(kInput, -1, result_t());
                delete this;
            }
            return result_t();
        }

    private:
        ProcessCollector* m_parent;
        obj_ptr<Stream_base> m_stdin;
        obj_ptr<Buffer_base> m_buf;
        int32_t m_phase;
    };

    ProcessCollector(obj_ptr<ChildProcess_base> cp, const exlib::string& codec,
        int32_t maxBuffer, obj_ptr<Buffer_base> input, const exlib::string& killSignal,
        const exlib::string& command, Mode mode, ExecOutcome* out, AsyncHandle ac,
        v8::Local<v8::Function> callback = v8::Local<v8::Function>(),
        std::function<result_t(ExecOutcome&)> finish = nullptr)
        : m_cp(cp)
        , m_codec(codec)
        , m_maxBuffer(maxBuffer)
        , m_killSignal(killSignal)
        , m_command(command)
        , m_mode(mode)
        , m_out(out ? out : &m_selfOut)
        , m_ac(std::move(ac))
        , m_finish(std::move(finish))
        , m_isolate(nullptr)
        , m_stdioCount(3)
        , m_closeStdinOnFinish(false)
        , m_copyFailed(false)
        , m_status(0)
    {
        setAsync();

        if (mode == kCallback) {
            m_isolate = Isolate::current();
            m_isolate->Ref();
            m_callback.Reset(m_isolate->m_isolate, callback);
        }

        if (ChildProcess* raw = dynamic_cast<ChildProcess*>(m_cp.get()))
            raw->set_collected(true);

        std::vector<obj_ptr<Stream_base>> stdio_streams;
        if (m_cp->get_stdio(stdio_streams).failed())
            stdio_streams.clear();
        m_stdioCount = std::max((int32_t)stdio_streams.size(), 3);
        if (!stdio_streams.empty())
            m_stdin = stdio_streams[0];

        for (int32_t fd = 1; fd < (int32_t)stdio_streams.size(); fd++) {
            if (!stdio_streams[fd])
                continue;
            Capture cap;
            cap.fd = fd;
            cap.stream = stdio_streams[fd];
            cap.buf = new LimitedMemoryStream(m_maxBuffer);
            cap.size = 0;
            cap.done = false;
            m_captures.push_back(cap);
            m_cnt.inc();
        }

        if (m_stdin) {
            if (input) {
                m_closeStdinOnFinish = false;
                m_cnt.inc();
                new WriteInput(this, m_stdin, input);
            } else if (m_mode == kResult) {
                // The sync helpers give the child EOF on stdin when no input is
                // provided; keeping the write end open would deadlock a child
                // that reads stdin until EOF.
                m_stdin->close(nullptr);
                m_stdin.Release();
            } else
                m_closeStdinOnFinish = true;
        }

        m_cnt.inc();
        m_cp->join(m_status, new SubEvent(this, kJoin));

        for (int32_t i = 0; i < (int32_t)m_captures.size(); i++)
            m_captures[i].stream->copyTo(m_captures[i].buf, -1, m_captures[i].size,
                new SubEvent(this, kCapture, i));
    }

    void on_sub(int kind, int32_t index, result_t v)
    {
        if (kind == kCapture) {
            if (index >= 0 && index < (int32_t)m_captures.size())
                m_captures[index].done = true;

            if (v.failed() && is_maxbuffer_error(v) && !m_copyFailed) {
                m_copyFailed = true;
                m_copyError = v;

                if (m_cp) {
                    exlib::string ks = m_killSignal.empty() ? exlib::string("SIGTERM") : m_killSignal;
                    if (ChildProcess* raw = dynamic_cast<ChildProcess*>(m_cp.get()))
                        raw->kill(ks);
                }

                for (int32_t i = 0; i < (int32_t)m_captures.size(); i++)
                    if (i != index && !m_captures[i].done && m_captures[i].stream)
                        m_captures[i].stream->close(nullptr);
            }
        }

        if (m_cnt.dec() == 0) {
            fill_outcome();
            if (m_mode == kResult) {
                result_t hr = m_finish ? m_finish(*m_out) : result_t();
                m_ac.post(hr);
                delete this;
            } else {
                Isolate* isolate = m_isolate;
                isolate->sync([this]() {
                    JSFiber::EnterJsScope s;
                    deliver_callback();
                });
            }
        }
    }

private:
    void fill_outcome()
    {
        if (m_closeStdinOnFinish && m_stdin)
            m_stdin->close(nullptr);
        for (auto& cap : m_captures)
            if (cap.stream)
                cap.stream->close(nullptr);

        m_out->stdout_val.setNull();
        m_out->stderr_val.setNull();
        m_out->stdio_outputs.clear();
        m_out->stdio_outputs.resize(m_stdioCount);
        for (auto& v : m_out->stdio_outputs)
            v.setNull();

        for (auto& cap : m_captures) {
            Variant val = get_output_buffer(cap.buf, m_codec);
            if (cap.fd == 1)
                m_out->stdout_val = val;
            else if (cap.fd == 2)
                m_out->stderr_val = val;
            if (cap.fd >= 0 && cap.fd < m_stdioCount)
                m_out->stdio_outputs[cap.fd] = val;
        }

        m_out->exitCode = 0;
        childProcessExitCode(m_cp, m_out->exitCode);
        m_cp->get_killed(m_out->killed);
        // The overflow can be observed after the child already exited (for
        // example on Windows, where the exit notification is processed before
        // the buffered pipe data). kill() then fails with ESRCH and leaves the
        // flag clear, but the maxBuffer error still records that a kill was
        // requested, matching Node's execFile behaviour.
        if (m_copyFailed)
            m_out->killed = true;
        m_out->pid = 0;
        m_cp->get_pid(m_out->pid);
        if (ChildProcess* cp = dynamic_cast<ChildProcess*>(m_cp.get())) {
            m_out->timedOut = cp->was_timed_out();
            m_out->aborted = cp->was_aborted();
        }
        if (m_out->exitCode < 0)
            m_out->signal = signo_string(-m_out->exitCode);
        if (m_copyFailed) {
            m_out->copyFailed = true;
            m_out->copyError = m_copyError;
        }
    }

    void deliver_callback()
    {
        if (!m_isolate->is_terminating() && !m_isolate->m_isolate->IsExecutionTerminating()) {
            Isolate* isolate = m_isolate;
            if (!m_callback.IsEmpty()) {
                v8::Local<v8::Function> fn = m_callback.Get(isolate->m_isolate);
                v8::Local<v8::Context> context;
                if (!fn->GetCreationContext().ToLocal(&context))
                    context = isolate->context();

                v8::Local<v8::Value> argv[3];
                if (m_out->aborted)
                    argv[0] = build_abort_error();
                else if (m_out->copyFailed)
                    argv[0] = build_maxbuffer_error(isolate, m_command, *m_out, false);
                else if (m_out->exitCode != 0)
                    argv[0] = build_command_error(isolate, m_command, *m_out, false);
                else
                    argv[0] = v8::Null(isolate->m_isolate);

                argv[1] = output_to_v8(isolate, m_out->stdout_val);
                argv[2] = output_to_v8(isolate, m_out->stderr_val);
                fn->Call(context, v8::Undefined(isolate->m_isolate), 3, argv).IsEmpty();
            }
        }
        delete this;
    }

public:
    ~ProcessCollector()
    {
        if (m_mode == kCallback)
            m_isolate->Unref();
    }

private:
    obj_ptr<ChildProcess_base> m_cp;
    exlib::string m_codec;
    int32_t m_maxBuffer;
    exlib::string m_killSignal;
    exlib::string m_command;
    Mode m_mode;
    ExecOutcome* m_out;
    ExecOutcome m_selfOut;
    AsyncHandle m_ac;
    std::function<result_t(ExecOutcome&)> m_finish;
    Isolate* m_isolate;
    v8::Global<v8::Function> m_callback;

    obj_ptr<Stream_base> m_stdin;
    std::vector<Capture> m_captures;
    int32_t m_stdioCount;
    bool m_closeStdinOnFinish;
    bool m_copyFailed;
    result_t m_copyError;
    int32_t m_status;
    exlib::atomic m_cnt;
};

static result_t start_callback_exec(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, v8::Local<v8::Function> callback, bool force_shell,
    obj_ptr<ChildProcess_base>& retVal)
{
    Isolate* isolate = Isolate::current();
    SpawnPlan plan;
    result_t hr = prepare_spawn_plan(command, args, options, force_shell, "utf8", plan, isolate);
    if (hr.failed())
        return hr;

    obj_ptr<ChildProcess> cp = new ChildProcess();
    retVal = cp;
    cp->set_abort_only_if_listened(!callback.IsEmpty());
    hr = cp->spawn(plan.file, plan.args, options, false);
    if (hr.failed()) {
        if (!is_spawn_system_error(hr)) {
            // validation errors (invalid stdio/options) are thrown to the
            // caller; only an exec failure becomes an async error/callback
            retVal = nullptr;
            return hr;
        }
        if (!callback.IsEmpty()) {
            ExecOutcome out;
            out.spawnFailed = true;
            out.spawnError = hr;
            out.stdout_val = empty_output_value(plan.codec);
            out.stderr_val = empty_output_value(plan.codec);
            schedule_callback(isolate, callback, plan.command, out, true);
            cp->schedule_spawn_error(hr, true, true);
        } else {
            cp->schedule_spawn_error(hr, true);
        }
        return result_t();
    }

    if (!callback.IsEmpty()) {
        int32_t maxBuffer = options->maxBuffer.value_or(1024 * 1024);
        exlib::string killSignal = options->killSignal.value_or("SIGTERM");
        new ProcessCollector(cp, plan.codec, maxBuffer, plan.input_buf, killSignal,
            plan.command, ProcessCollector::kCallback, nullptr, AsyncHandle(), callback);
    }

    return result_t();
}

// Spawns in the sync phase (where V8 is locked) and builds the collector in the
// async phase from the continuation context.
result_t childProcessCollectExecAsync(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, bool force_shell,
    std::function<result_t(ExecOutcome&)> finish, AsyncHandle ac)
{
    if (ac.isSync()) {
        Isolate* isolate = Isolate::current();
        SpawnPlan plan;
        result_t hr = prepare_spawn_plan(command, args, options, force_shell, "utf8", plan, isolate);
        if (hr.failed())
            return hr;

        obj_ptr<ChildProcess> cp = new ChildProcess();
        hr = cp->spawn(plan.file, plan.args, options, false, false);
        if (hr.failed())
            return hr;

        ac.ctxo() = cp;
        ac.ctxv().resize(5);
        ac.ctxv()[0] = plan.codec;
        if (plan.input_buf)
            ac.ctxv()[1] = plan.input_buf;
        ac.ctxv()[2] = plan.command;
        ac.ctxv()[3] = options->maxBuffer.value_or(1024 * 1024);
        ac.ctxv()[4] = options->killSignal.value_or("SIGTERM");
        return result_t::nosync();
    }

    result_t ctx_hr = ac.ctx(4);
    if (ctx_hr.failed())
        return ctx_hr;

    obj_ptr<ChildProcess_base> cp = ac.ctxo().As<ChildProcess_base>();
    exlib::string codec = ac.ctxv()[0].string();
    obj_ptr<Buffer_base> input_buf;
    if (ac.ctxv()[1].type() == Variant::VT_Object)
        input_buf = (Buffer_base*)ac.ctxv()[1].object();
    exlib::string cmd = ac.ctxv()[2].string();
    int32_t maxBuffer = ac.ctxv()[3].intVal();
    exlib::string killSignal = ac.ctxv()[4].string();

    new ProcessCollector(cp, codec, maxBuffer, input_buf, killSignal, cmd,
        ProcessCollector::kResult, nullptr, std::move(ac),
        v8::Local<v8::Function>(), std::move(finish));
    return result_t::pending();
}

result_t child_process_base::exec(exlib::string command, v8::Local<v8::Function> callback,
    obj_ptr<ChildProcess_base>& retVal)
{
    obj_ptr<ChildProcessOptions> options = new ChildProcessOptions();
    return start_callback_exec(command, v8::Local<v8::Array>(), options, callback, true, retVal);
}

result_t child_process_base::exec(exlib::string command, ChildProcessOptions* options,
    v8::Local<v8::Function> callback, obj_ptr<ChildProcess_base>& retVal)
{
    return start_callback_exec(command, v8::Local<v8::Array>(), options, callback, true, retVal);
}

result_t child_process_base::execFile(exlib::string command, v8::Local<v8::Array> args,
    v8::Local<v8::Function> callback, obj_ptr<ChildProcess_base>& retVal)
{
    obj_ptr<ChildProcessOptions> options = new ChildProcessOptions();
    return start_callback_exec(command, args, options, callback, false, retVal);
}

result_t child_process_base::execFile(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, v8::Local<v8::Function> callback,
    obj_ptr<ChildProcess_base>& retVal)
{
    return start_callback_exec(command, args, options, callback, false, retVal);
}

result_t child_process_base::execFile(exlib::string command, v8::Local<v8::Function> callback,
    obj_ptr<ChildProcess_base>& retVal)
{
    obj_ptr<ChildProcessOptions> options = new ChildProcessOptions();
    return start_callback_exec(command, v8::Local<v8::Array>(), options, callback, false, retVal);
}

result_t child_process_base::execFile(exlib::string command, ChildProcessOptions* options,
    v8::Local<v8::Function> callback, obj_ptr<ChildProcess_base>& retVal)
{
    return start_callback_exec(command, v8::Local<v8::Array>(), options, callback, false, retVal);
}

#ifdef FIBJS_IOS_SIMULATOR
// iOS simulator binaries refuse to start unless DYLD_ROOT_PATH points at the
// simulator runtime ("DYLD_ROOT_PATH not set for simulator program").  The
// host /bin/sh used to run shell commands is a macOS binary, and the host
// loader drops DYLD_* variables, so nothing it starts inherits the variable.
// Commands such as `fibjs script.js` (including the `node` -> fibjs rewrite of
// the scripts runner) would therefore abort before reaching main().
// Re-export it inside the shell command so the whole command line (pipes,
// &&, ||) sees it.
static exlib::string wrap_shell_command(exlib::string command)
{
    exlib::string root;

    // Treat a missing SIMULATOR_ROOT as "not running inside a simulator" and
    // leave the command untouched.
    if (!get_env("SIMULATOR_ROOT", root))
        return command;

    exlib::string cmd("export DYLD_ROOT_PATH=\"");
    cmd.append(root);
    cmd.append("\"; ");
    cmd.append(command);

    return cmd;
}
#endif

static bool has_ipc_stdio(Isolate* isolate, ChildProcessOptions* options)
{
    if (!options || !options->stdio.has_value())
        return false;

    if (std::holds_alternative<exlib::string>(*options->stdio))
        return std::get<exlib::string>(*options->stdio) == "ipc";

    v8::Local<v8::Array> a = std::get<v8::Local<v8::Array>>(*options->stdio);
    if (a->Length() > kChildProcessArrayLimit)
        return false;
    v8::Local<v8::Context> context = isolate->context();
    uint32_t len = a->Length();
    for (uint32_t i = 0; i < len; i++) {
        v8::Local<v8::Value> v = a->Get(context, i).FromMaybe(v8::Local<v8::Value>());
        if (!v.IsEmpty() && v->IsString() && isolate->toString(v) == "ipc")
            return true;
    }
    return false;
}

static result_t collect_sync_exec(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, bool force_shell, ExecOutcome& out)
{
    Isolate* isolate = Isolate::current();

    if (has_ipc_stdio(isolate, options))
        return result_t::make(CALL_E_INVALID_CALL)
            .with_type_name(errtype::kError)
            .with_code("ERR_IPC_SYNC_FORK")
            .with_message("IPC cannot be used with synchronous forks");

    SpawnPlan plan;
    result_t hr = prepare_spawn_plan(command, args, options, force_shell, "buffer", plan, isolate);
    if (hr.failed())
        return hr;

    out.spawnfile = plan.file;
    out.spawnargs.clear();
    if (!plan.args.IsEmpty()) {
        v8::Local<v8::Context> context = isolate->context();
        int32_t len = plan.args->Length();
        for (int32_t i = 0; i < len; i++) {
            v8::Local<v8::Value> v = plan.args->Get(context, i).FromMaybe(v8::Local<v8::Value>());
            out.spawnargs.push_back(isolate->toString(v));
        }
    }

    obj_ptr<ChildProcess> cp = new ChildProcess();
    hr = cp->spawn(plan.file, plan.args, options, false, false);
    if (hr.failed()) {
        if (!is_spawn_system_error(hr))
            return hr;

        out.spawnFailed = true;
        out.spawnError = hr;
        out.pid = 0;
        out.stdout_val.setNull();
        out.stderr_val.setNull();
        return result_t();
    }

    int32_t maxBuffer = options->maxBuffer.value_or(1024 * 1024);
    exlib::string killSignal = options->killSignal.value_or("SIGTERM");

    class SyncCall : public AsyncCall {
    public:
        SyncCall(void** a, Isolate* iso, obj_ptr<ChildProcess_base> cp, const exlib::string& codec,
            int32_t maxBuffer, obj_ptr<Buffer_base> input, const exlib::string& killSignal,
            const exlib::string& command, ExecOutcome* out)
            : AsyncCall(a, iso)
            , m_cp(cp)
            , m_codec(codec)
            , m_maxBuffer(maxBuffer)
            , m_input(input)
            , m_killSignal(killSignal)
            , m_command(command)
            , m_out(out)
        {
        }

        virtual void invoke() override
        {
            setAsync();
            new ProcessCollector(m_cp, m_codec, m_maxBuffer, m_input, m_killSignal,
                m_command, ProcessCollector::kResult, m_out, this);
        }

    private:
        obj_ptr<ChildProcess_base> m_cp;
        exlib::string m_codec;
        int32_t m_maxBuffer;
        obj_ptr<Buffer_base> m_input;
        exlib::string m_killSignal;
        exlib::string m_command;
        ExecOutcome* m_out;
    };

    void* call_args[] = {};
    SyncCall ac(call_args, isolate, cp, plan.codec, maxBuffer, plan.input_buf, killSignal,
        plan.command, &out);
    return ac.check_result(result_t::nosync());
}

result_t childProcessCollectExec(exlib::string command, ChildProcessOptions* options,
    ExecOutcome& out)
{
    return collect_sync_exec(command, v8::Local<v8::Array>(), options, true, out);
}

result_t childProcessCollectExecFile(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, ExecOutcome& out)
{
    return collect_sync_exec(command, args, options, false, out);
}

result_t child_process_base::spawnSync(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, obj_ptr<SpawnSyncType>& retVal)
{
    if (!options->encoding.has_value())
        options->encoding = exlib::string("buffer");

    ExecOutcome out;
    result_t hr = childProcessCollectExecFile(command, args, options, out);
    if (hr.failed())
        return hr;

    retVal = new SpawnSyncType();
    if (out.spawnFailed) {
        Isolate* isolate = Isolate::current();
        retVal->pid = 0;
        retVal->status = std::nullptr_t();
        retVal->signal = std::nullptr_t();
        retVal->stdout = nullptr;
        retVal->stderr = nullptr;
        fill_output(retVal->output, retVal->stdout, retVal->stderr);
        retVal->error = build_spawn_error(isolate, command, out.spawnError, true);
        return result_t();
    }

    retVal->pid = out.pid;
    retVal->stdout = to_output_value(out.stdout_val);
    retVal->stderr = to_output_value(out.stderr_val);
    fill_output_from_outcome(retVal->output, out);

    if (out.exitCode < 0) {
        retVal->status = std::nullptr_t();
        retVal->signal = signo_string(-out.exitCode);
    } else {
        retVal->status = out.exitCode;
        retVal->signal = std::nullptr_t();
    }

    if (out.copyFailed) {
        Isolate* isolate = Isolate::current();
        retVal->error = build_maxbuffer_error(isolate, command, out, true);
    }

    if (out.timedOut) {
        Isolate* isolate = Isolate::current();
        retVal->error = build_timeout_error(isolate, out, false);
    }

    return result_t();
}

result_t child_process_base::spawnSync(exlib::string command, ChildProcessOptions* options,
    obj_ptr<SpawnSyncType>& retVal)
{
    return spawnSync(command, v8::Local<v8::Array>(), options, retVal);
}

// The stdout of a sync helper: the encoding decides between a Buffer and a
// String, and a stdio entry that is not a pipe (inherit/ignore) has no stream
// at all, which is reported as null.
template <typename U>
static result_t stdout_to_union(const OutputValue& v, U& retVal)
{
    if (std::holds_alternative<std::nullptr_t>(v))
        return result_t::return_null();

    if (auto s = std::get_if<exlib::string>(&v)) {
        retVal = *s;
        return result_t();
    }

    retVal = std::get<obj_ptr<Buffer_base>>(v);
    return result_t();
}

static result_t check_sync_outcome(Isolate* isolate, const exlib::string& command, ExecOutcome& out)
{
    if (out.spawnFailed) {
        isolate->m_isolate->ThrowException(build_spawn_error(isolate, command, out.spawnError, true));
        return result_t(CALL_E_JAVASCRIPT);
    }
    if (out.timedOut) {
        isolate->m_isolate->ThrowException(build_timeout_error(isolate, out, true));
        return result_t(CALL_E_JAVASCRIPT);
    }
    if (out.copyFailed) {
        isolate->m_isolate->ThrowException(build_maxbuffer_error(isolate, command, out, true));
        return result_t(CALL_E_JAVASCRIPT);
    }
    if (out.exitCode != 0) {
        isolate->m_isolate->ThrowException(build_command_error(isolate, command, out, true));
        return result_t(CALL_E_JAVASCRIPT);
    }
    return result_t();
}

result_t child_process_base::execSync(exlib::string command, ChildProcessOptions* options, Union_execSync_ret& retVal)
{
    // the sync helpers default to a Buffer, the exec/execFile default is utf8
    if (!options->encoding.has_value())
        options->encoding = exlib::string("buffer");

    ExecOutcome out;
    result_t hr = childProcessCollectExec(command, options, out);
    if (hr.failed())
        return hr;

    Isolate* isolate = Isolate::current();
    hr = check_sync_outcome(isolate, command, out);
    if (hr.failed())
        return hr;

    return stdout_to_union(to_output_value(out.stdout_val), retVal);
}

result_t child_process_base::execFileSync(exlib::string command, v8::Local<v8::Array> args, ChildProcessOptions* options, Union_execFileSync_ret& retVal)
{
    // the sync helpers default to a Buffer, the exec/execFile default is utf8
    if (!options->encoding.has_value())
        options->encoding = exlib::string("buffer");

    ExecOutcome out;
    result_t hr = childProcessCollectExecFile(command, args, options, out);
    if (hr.failed())
        return hr;

    Isolate* isolate = Isolate::current();
    hr = check_sync_outcome(isolate, command, out);
    if (hr.failed())
        return hr;

    return stdout_to_union(to_output_value(out.stdout_val), retVal);
}

result_t child_process_base::execFileSync(exlib::string command, ChildProcessOptions* options, Union_execFileSync_ret& retVal)
{
    return execFileSync(command, v8::Local<v8::Array>(), options, retVal);
}

result_t child_process_base::fork(exlib::string module, v8::Local<v8::Array> args, ChildProcessOptions* options, obj_ptr<ChildProcess_base>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();
    exlib::string exePath;
    std::vector<exlib::string> execArgv;

    if (options->execPath.has_value() && !options->execPath->empty())
        exePath = *options->execPath;
    else
        process_base::get_execPath(exePath);

    if (options->execArgv.has_value())
        execArgv = *options->execArgv;
    else
        process_base::get_execArgv(execArgv);

    int32_t total = (int32_t)execArgv.size() + 1 + (args.IsEmpty() ? 0 : args->Length());
    v8::Local<v8::Array> args1 = v8::Array::New(isolate->m_isolate, total);
    int32_t idx = 0;

    for (size_t i = 0; i < execArgv.size(); i++)
        args1->Set(context, idx++, isolate->NewString(execArgv[i])).IsJust();
    args1->Set(context, idx++, isolate->NewString(module)).IsJust();
    if (!args.IsEmpty()) {
        int32_t len = args->Length();
        for (int32_t i = 0; i < len; i++)
            args1->Set(context, idx++, JSValue(args->Get(context, i))).IsJust();
    }

    obj_ptr<ChildProcess> cp = new ChildProcess();
    retVal = cp;

    result_t hr = cp->spawn(exePath, args1, options, true, true);
    if (hr.failed()) {
        if (is_spawn_system_error(hr)) {
            cp->schedule_spawn_error(hr, true);
            return result_t();
        }
        retVal = nullptr;
        return hr;
    }
    return result_t();
}

result_t child_process_base::fork(exlib::string module, ChildProcessOptions* options, obj_ptr<ChildProcess_base>& retVal)
{
    return fork(module, v8::Local<v8::Array>(), options, retVal);
}

result_t child_process_base::run(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, int32_t& retVal, AsyncHandle ac)
{
    class WaitJoin : public AsyncEvent {
    public:
        WaitJoin(int32_t& retVal, AsyncHandle ac)
            : m_retVal(retVal)
        {
            setAsync();
            m_cp = ac.ctxo().As<ChildProcess_base>();

            // ticket taken last: the ctxo read above must precede the move
            m_ac = std::move(ac);

            m_cp->join(m_status, this);
        }

        virtual result_t post(result_t v)
        {
            childProcessExitCode(m_cp, m_retVal);

            ChildProcess* cp = dynamic_cast<ChildProcess*>(m_cp.get());
            m_ac.post(cp && cp->was_aborted() ? childProcessAbortError() : result_t());
            delete this;

            return result_t();
        }

    private:
        obj_ptr<ChildProcess_base> m_cp;
        // the child's exit code (negative for a signal death), not a result_t
        int32_t m_status;
        int32_t& m_retVal;
        AsyncHandle m_ac;
    };

    if (ac.isSync()) {
        obj_ptr<ChildProcess> cp = new ChildProcess();
        Isolate* isolate = Isolate::current();
        bool callback_mode = ac.callType() == AsyncEvent::kAsyncCallBack;

        // run inherits the parent's stdio; the record is per-call, so setting
        // the field is the old clone-and-override without the clone
        options->stdio = exlib::string("inherit");

        LaunchSpec launch = build_launch(isolate, command, args, options, false);

        cp->set_abort_only_if_listened(callback_mode);
        result_t hr = cp->spawn(launch.file, launch.args, options, false, callback_mode);
        if (hr.failed()) {
            if (callback_mode && is_spawn_system_error(hr)) {
                ac.ctxo() = cp;
                cp->schedule_spawn_error(hr, true, true);
            }
            return hr;
        }

        ac.ctxo() = cp;

        return result_t::nosync();
    }

    new WaitJoin(retVal, std::move(ac));
    return result_t::pending();
}

result_t child_process_base::run(exlib::string command, ChildProcessOptions* options,
    int32_t& retVal, AsyncHandle ac)
{
    return run(command, v8::Local<v8::Array>(), options, retVal, std::move(ac));
}
}