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
    Stream_base::Union_readAll_ret all;
    result_t hr = stream->cc_readAll(all);
    if (!hr.is_return_null())
        buf = std::get<obj_ptr<Buffer_base>>(all);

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

static void throwExecSyncError(const exlib::string& command, int32_t exitCode,
    OutputValue& stdout_val, OutputValue& stderr_val)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    exlib::string error_msg = "Command failed: " + command;
    v8::Local<v8::Object> error_obj;
    if (!v8::Exception::Error(isolate->NewString(error_msg))
             ->ToObject(context)
             .ToLocal(&error_obj))
        return;

    // Set error properties to match Node.js behavior
    v8::Local<v8::Value> stdout_value = GetReturnValue(isolate, stdout_val);
    v8::Local<v8::Value> stderr_value = GetReturnValue(isolate, stderr_val);

    error_obj->Set(context, isolate->NewString("status"),
                 v8::Integer::New(isolate->m_isolate, exitCode))
        .IsJust();
    error_obj->Set(context, isolate->NewString("signal"), v8::Null(isolate->m_isolate)).IsJust();
    error_obj->Set(context, isolate->NewString("stdout"), stdout_value).IsJust();
    error_obj->Set(context, isolate->NewString("stderr"), stderr_value).IsJust();

    // Create output array [null, stdout, stderr]
    v8::Local<v8::Array> output = v8::Array::New(isolate->m_isolate, 3);
    output->Set(context, 0, v8::Null(isolate->m_isolate)).IsJust();
    output->Set(context, 1, stdout_value).IsJust();
    output->Set(context, 2, stderr_value).IsJust();
    error_obj->Set(context, isolate->NewString("output"), output).IsJust();

    // Throw the error
    isolate->m_isolate->ThrowException(error_obj);
}

result_t child_process_base::spawn(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, obj_ptr<ChildProcess_base>& retVal)
{
    obj_ptr<ChildProcess> cp = new ChildProcess();
    retVal = cp;

    return cp->spawn(command, args, options, false);
}

result_t child_process_base::spawn(exlib::string command, ChildProcessOptions* options,
    obj_ptr<ChildProcess_base>& retVal)
{
    return spawn(command, v8::Local<v8::Array>(), options, retVal);
}

// execFile's sync phase, factored out so exec/sh can share it while *borrowing*
// the continuation: those callers keep using the same context right after the
// call (sh appends its command string to the context), so the handle must not
// be consumed here.
static result_t execFile_prepare(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, const char* default_codec,
    obj_ptr<child_process_base::ExecFileType>& retVal, AsyncHandle& ac)
{
    obj_ptr<ChildProcess_base> cp;

    exlib::string codec = options->encoding.value_or(default_codec);
    // Node.js rejects an unknown label before spawning, so the child is never
    // started for a call that can only fail.
    {
        result_t _e = errhelp::check_encoding(codec);
        if (_e.failed())
            return _e;
    }

    // the record holds the input as a Buffer or a string
    obj_ptr<Buffer_base> input_buf;
    if (options->input.has_value()) {
        if (std::holds_alternative<exlib::string>(*options->input)) {
            exlib::string input_str = std::get<exlib::string>(*options->input);
            Buffer_base::from(input_str, "utf8", input_buf);
        } else
            input_buf = std::get<obj_ptr<Buffer_base>>(*options->input);
    }

    result_t hr = child_process_base::spawn(command, args, options, cp);
    if (hr.failed())
        return hr;

    ac.ctxo() = cp;
    ac.ctxv().resize(input_buf ? 2 : 1);
    ac.ctxv()[0] = codec;
    if (input_buf)
        ac.ctxv()[1] = input_buf;

    return result_t::nosync();
}

result_t child_process_base::execFile(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, obj_ptr<ExecFileType>& retVal, AsyncHandle ac)
{
    class ReadStdout : public AsyncEvent {
    public:
        class WriteStdin : public AsyncEvent {
        public:
            WriteStdin(obj_ptr<Stream_base> stdin_stream, obj_ptr<Buffer_base> buf, ReadStdout* parent)
                : m_stdin(stdin_stream)
                , m_buf(buf)
                , m_parent(parent)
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
                    m_parent->post(result_t());
                    delete this;
                }
                return result_t();
            }

        private:
            obj_ptr<Stream_base> m_stdin;
            obj_ptr<Buffer_base> m_buf;
            ReadStdout* m_parent;
            int32_t m_phase;
        };

        ReadStdout(obj_ptr<ExecFileType>& retVal, AsyncHandle ac)
            : m_codec(ac.ctxv()[0].string())
            , m_retVal(retVal)
            , m_closeStdinOnFinish(false)
        {
            setAsync();
            m_cp = ac.ctxo().As<ChildProcess_base>();

            childProcessStdio(m_cp, m_stdin, m_stdout, m_stderr);
            if (m_stdout) {
                m_cnt.inc();
                m_bufout = new MemoryStream();
            }

            if (m_stderr) {
                m_cnt.inc();
                m_buferr = new MemoryStream();
            }

            if (m_stdin)
                m_closeStdinOnFinish = true;

            if (ac.ctxv().size() > 1) {
                obj_ptr<Buffer_base> input_buf = (Buffer_base*)ac.ctxv()[1].object();
                if (input_buf && m_stdin) {
                    m_closeStdinOnFinish = false;
                    m_cnt.inc();
                    new WriteStdin(m_stdin, input_buf, this);
                }
            }

            // ticket taken last: every ctx read above must precede the move
            m_ac = std::move(ac);

            m_cnt.inc();
            m_cp->join(m_status, this);

            if (m_stdout)
                m_stdout->copyTo(m_bufout, -1, m_szout, this);

            if (m_stderr)
                m_stderr->copyTo(m_buferr, -1, m_szerr, this);
        }

        static Variant getBuffer(obj_ptr<MemoryStream>& stream, exlib::string codec)
        {
            return get_output_buffer(stream, codec);
        }

        virtual result_t post(result_t v)
        {
            if (m_cnt.dec() == 0) {
                if (m_closeStdinOnFinish && m_stdin)
                    m_stdin->close(nullptr);

                if (m_stdout)
                    m_stdout->close(nullptr);

                if (m_stderr)
                    m_stderr->close(nullptr);

                m_retVal = new ExecFileType();

                m_retVal->stdout = to_output_value(getBuffer(m_bufout, m_codec));
                m_retVal->stderr = to_output_value(getBuffer(m_buferr, m_codec));
                childProcessExitCode(m_cp, m_retVal->exitCode);

                m_ac.post(result_t());
                delete this;
            }

            return result_t();
        }

    private:
        exlib::string m_codec;
        obj_ptr<ExecFileType>& m_retVal;
        AsyncHandle m_ac;

        ChildProcess_base* m_cp;

        exlib::atomic m_cnt;

        obj_ptr<Stream_base> m_stdin;
        bool m_closeStdinOnFinish;

        obj_ptr<Stream_base> m_stdout;
        obj_ptr<MemoryStream> m_bufout;
        int64_t m_szout;

        obj_ptr<Stream_base> m_stderr;
        obj_ptr<MemoryStream> m_buferr;
        int64_t m_szerr;

        // the child's exit code (negative for a signal death), not a result_t
        int32_t m_status;
    };

    if (ac.isSync())
        return execFile_prepare(command, args, options, "utf8", retVal, ac);

    new ReadStdout(retVal, std::move(ac));
    return result_t::pending();
}

result_t child_process_base::execFile(exlib::string command, ChildProcessOptions* options,
    obj_ptr<ExecFileType>& retVal, AsyncHandle ac)
{
    return execFile(command, v8::Local<v8::Array>(), options, retVal, std::move(ac));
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
    char root[4096];
    size_t sz = sizeof(root);

    // Treat a missing SIMULATOR_ROOT as "not running inside a simulator" and
    // leave the command untouched.
    if (uv_os_getenv("SIMULATOR_ROOT", root, &sz) != 0)
        return command;

    exlib::string cmd("export DYLD_ROOT_PATH=\"");
    cmd.append(root);
    cmd.append("\"; ");
    cmd.append(command);

    return cmd;
}
#endif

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

// exec's sync phase, factored out for the same borrow reason as
// execFile_prepare: the extraction is shared with child_process_sh.cpp (sh()).
result_t exec_prepare(exlib::string command, ChildProcessOptions* options, const char* default_codec,
    obj_ptr<child_process_base::ExecFileType>& retVal, AsyncHandle& ac)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Array> args = v8::Array::New(isolate->m_isolate);

#ifdef _WIN32
    const char* shell = exec_default_shell();
    static bool init = false;
    static bool is_cmd_exe = false;

    if (!init) {
        size_t sz = 4096;
        char* env_shell = (char*)malloc(sz);

        if (uv_os_getenv("ComSpec", env_shell, &sz) == 0)
            shell = env_shell;
        else
            free(env_shell);

        int32_t len = strlen(shell);
        if (len >= 7 && stricmp(shell + len - 7, "cmd.exe") == 0) {
            if (len == 7 || isPathSlash(shell[len - 8]))
                is_cmd_exe = true;
        } else if (len >= 3 && stricmp(shell + len - 3, "cmd") == 0) {
            if (len == 3 || isPathSlash(shell[len - 4]))
                is_cmd_exe = true;
        }

        init = true;
    }

    if (is_cmd_exe) {
        args->Set(context, 0, isolate->NewString("/d")).IsJust();
        args->Set(context, 1, isolate->NewString("/s")).IsJust();
        args->Set(context, 2, isolate->NewString("/c")).IsJust();
        args->Set(context, 3, isolate->NewString(command)).IsJust();
    } else {
        args->Set(context, 0, isolate->NewString("/c")).IsJust();
        args->Set(context, 1, isolate->NewString(command)).IsJust();
    }

    // cmd.exe reads the command line itself: a caller that did not set the
    // flag gets it, the ones that set it explicitly keep their value (this
    // used to be a clone of the options object, the record is per-call)
    if (!options->windowsVerbatimArguments.has_value())
        options->windowsVerbatimArguments = true;
#else
    const char* shell = exec_default_shell();
#ifdef FIBJS_IOS_SIMULATOR
    command = wrap_shell_command(command);
#endif

    args->Set(context, 0, isolate->NewString("-c")).IsJust();
    args->Set(context, 1, isolate->NewString(command)).IsJust();
#endif

    return execFile_prepare(shell, args, options, default_codec, retVal, ac);
}

result_t child_process_base::exec(exlib::string command, ChildProcessOptions* options,
    obj_ptr<ExecType>& retVal, AsyncHandle ac)
{
    obj_ptr<ExecFileType>& _retVal = *((obj_ptr<ExecFileType>*)&retVal);

    if (ac.isSync())
        return exec_prepare(command, options, "utf8", _retVal, ac);

    return execFile(exec_default_shell(), v8::Local<v8::Array>(), options, _retVal, std::move(ac));
}

result_t ChildProcess::async_spawn(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, obj_ptr<child_process_base::SpawnSyncType>& retVal, AsyncHandle ac)
{
    class ReadStdout : public AsyncEvent {
    public:
        class WriteStdin : public AsyncEvent {
        public:
            WriteStdin(obj_ptr<Stream_base> stdin_stream, obj_ptr<Buffer_base> buf, ReadStdout* parent)
                : m_stdin(stdin_stream)
                , m_buf(buf)
                , m_parent(parent)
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
                    m_parent->post(result_t());
                    delete this;
                }
                return result_t();
            }

        private:
            obj_ptr<Stream_base> m_stdin;
            obj_ptr<Buffer_base> m_buf;
            ReadStdout* m_parent;
            int32_t m_phase;
        };

        ReadStdout(obj_ptr<child_process_base::SpawnSyncType>& retVal, AsyncHandle ac)
            : m_codec(ac.ctxv()[0].string())
            , m_retVal(retVal)
            , m_closeStdinOnFinish(false)
        {
            setAsync();
            ChildProcess_base* cp = ac.ctxo().As<ChildProcess_base>();

            childProcessStdio(cp, m_stdin, m_stdout, m_stderr);
            if (m_stdout) {
                m_cnt.inc();
                m_bufout = new MemoryStream();
            }

            if (m_stderr) {
                m_cnt.inc();
                m_buferr = new MemoryStream();
            }

            if (m_stdin)
                m_closeStdinOnFinish = true;

            if (ac.ctxv().size() > 1) {
                obj_ptr<Buffer_base> input_buf = (Buffer_base*)ac.ctxv()[1].object();
                if (input_buf && m_stdin) {
                    m_closeStdinOnFinish = false;
                    m_cnt.inc();
                    new WriteStdin(m_stdin, input_buf, this);
                }
            }

            // ticket taken last: every ctx read above must precede the move
            m_ac = std::move(ac);

            m_cnt.inc();
            cp->join(m_status, this);

            if (m_stdout)
                m_stdout->copyTo(m_bufout, -1, m_szout, this);

            if (m_stderr)
                m_stderr->copyTo(m_buferr, -1, m_szerr, this);
        }

        static Variant getBuffer(obj_ptr<MemoryStream>& stream, exlib::string codec)
        {
            return get_output_buffer(stream, codec);
        }

        virtual result_t post(result_t v)
        {
            if (m_cnt.dec() == 0) {
                if (m_closeStdinOnFinish && m_stdin)
                    m_stdin->close(nullptr);

                if (m_stdout)
                    m_stdout->close(nullptr);

                if (m_stderr)
                    m_stderr->close(nullptr);

                m_retVal = new child_process_base::SpawnSyncType();

                ChildProcess_base* cp = m_ac.ctxo().As<ChildProcess_base>();

                cp->get_pid(m_retVal->pid);
                childProcessExitCode(cp, m_retVal->status);

                if (m_retVal->status < 0) {
                    m_retVal->signal = signo_string(-m_retVal->status);
                    m_retVal->status = 0;
                } else {
                    m_retVal->signal = nullptr;
                }

                m_retVal->stdout = to_output_value(getBuffer(m_bufout, m_codec));
                m_retVal->stderr = to_output_value(getBuffer(m_buferr, m_codec));

                fill_output(m_retVal->output, m_retVal->stdout, m_retVal->stderr);

                m_ac.post(result_t());
                delete this;
            }

            return result_t();
        }

    private:
        exlib::string m_codec;
        obj_ptr<child_process_base::SpawnSyncType>& m_retVal;
        AsyncHandle m_ac;
        exlib::atomic m_cnt;

        obj_ptr<Stream_base> m_stdin;
        bool m_closeStdinOnFinish;

        obj_ptr<Stream_base> m_stdout;
        obj_ptr<MemoryStream> m_bufout;
        int64_t m_szout;

        obj_ptr<Stream_base> m_stderr;
        obj_ptr<MemoryStream> m_buferr;
        int64_t m_szerr;

        // the child's exit code (negative for a signal death), not a result_t
        int32_t m_status;
    };

    if (ac.isSync()) {
        obj_ptr<ChildProcess_base> cp;

        exlib::string codec = options->encoding.value_or("buffer");
        // Same rule as the exec form above: the label is checked before the
        // child is created.
        {
            result_t _e = errhelp::check_encoding(codec);
            if (_e.failed())
                return _e;
        }

        // the record holds the input as a Buffer or a string
        obj_ptr<Buffer_base> input_buf;
        if (options->input.has_value()) {
            if (std::holds_alternative<exlib::string>(*options->input)) {
                exlib::string input_str = std::get<exlib::string>(*options->input);
                Buffer_base::from(input_str, "utf8", input_buf);
            } else
                input_buf = std::get<obj_ptr<Buffer_base>>(*options->input);
        }

        result_t hr = child_process_base::spawn(command, args, options, cp);
        if (hr.failed()) {
            retVal = new child_process_base::SpawnSyncType();

            retVal->pid = 0;
            retVal->status = 0;

            retVal->stdout = nullptr;
            retVal->stderr = nullptr;
            retVal->signal = nullptr;

            fill_output(retVal->output, retVal->stdout, retVal->stderr);

            // Node.js compatible spawn error: code/errno/syscall/path plus the
            // command and argv summaries attached by ChildProcess::spawn, not a
            // message-only Error.
            retVal->error = FillError(hr);

            return result_t();
        }

        ac.ctxo() = cp;
        ac.ctxv().resize(input_buf ? 2 : 1);
        ac.ctxv()[0] = codec;
        if (input_buf)
            ac.ctxv()[1] = input_buf;

        return result_t::nosync();
    }

    new ReadStdout(retVal, std::move(ac));
    return result_t::pending();
}

result_t child_process_base::spawnSync(exlib::string command, v8::Local<v8::Array> args,
    ChildProcessOptions* options, obj_ptr<SpawnSyncType>& retVal)
{
    return ChildProcess::ac_async_spawn(command, args, options, retVal);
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

result_t child_process_base::execSync(exlib::string command, ChildProcessOptions* options, Union_execSync_ret& retVal)
{
    // the sync helpers default to a Buffer, the exec/execFile default is utf8
    if (!options->encoding.has_value())
        options->encoding = exlib::string("buffer");

    obj_ptr<ExecType> exec_retVal;
    result_t hr = ac_exec(command, options, exec_retVal);
    if (hr.failed())
        return hr;

    // Check if child process exited with non-zero code
    if (exec_retVal->exitCode != 0) {
        throwExecSyncError(command, exec_retVal->exitCode,
            exec_retVal->stdout, exec_retVal->stderr);
        return result_t(CALL_E_JAVASCRIPT);
    }

    return stdout_to_union(exec_retVal->stdout, retVal);
}

result_t child_process_base::execFileSync(exlib::string command, v8::Local<v8::Array> args, ChildProcessOptions* options, Union_execFileSync_ret& retVal)
{
    // the sync helpers default to a Buffer, the exec/execFile default is utf8
    if (!options->encoding.has_value())
        options->encoding = exlib::string("buffer");

    obj_ptr<ExecFileType> exec_retVal;
    result_t hr = ac_execFile(command, args, options, exec_retVal);
    if (hr.failed())
        return hr;

    // Check if child process exited with non-zero code
    if (exec_retVal->exitCode != 0) {
        throwExecSyncError(command, exec_retVal->exitCode,
            exec_retVal->stdout, exec_retVal->stderr);
        return result_t(CALL_E_JAVASCRIPT);
    }

    return stdout_to_union(exec_retVal->stdout, retVal);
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
    v8::Local<v8::Array> args1 = v8::Array::New(isolate->m_isolate);

    process_base::get_execPath(exePath);
    args1->Set(context, 0, isolate->NewString(module)).IsJust();
    if (!args.IsEmpty()) {
        int32_t len = args->Length();
        for (int32_t i = 0; i < len; i++)
            args1->Set(context, i + 1, JSValue(args->Get(context, i))).IsJust();
    }

    obj_ptr<ChildProcess> cp = new ChildProcess();
    retVal = cp;

    return cp->spawn(exePath, args1, options, true);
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

            m_ac.post(result_t());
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
        obj_ptr<ChildProcess_base> cp;

        // run inherits the parent's stdio; the record is per-call, so setting
        // the field is the old clone-and-override without the clone
        options->stdio = exlib::string("inherit");

        result_t hr = spawn(command, args, options, cp);
        if (hr.failed())
            return hr;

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