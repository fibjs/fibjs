/*
 * child_process_sh.cpp
 *
 *  Created on: Apr 30, 2025
 *      Author: lion
 */

#include "object.h"
#undef stdout
#undef stderr
#include "ifs/child_process.h"
#include "ChildProcess.h"
#include "StringBuffer.h"

namespace fibjs {

static bool is_win32_platform()
{
#ifdef _WIN32
    return true;
#else
    return false;
#endif
}

static exlib::string process_output_variant(const Variant& v, bool win32 = false)
{
    exlib::string s;
    if (v.type() == Variant::VT_String) {
        s = v.string();
        const char* c_s = s.c_str();
        size_t sz = s.length();
        if (win32) {
            if (sz > 1 && c_s[sz - 2] == '\r' && c_s[sz - 1] == '\n')
                s.resize(sz - 2);
        } else {
            if (sz > 0 && c_s[sz - 1] == '\n')
                s.resize(sz - 1);
        }
    }
    return s;
}

static exlib::string process_command(v8::Local<v8::Array> strings, OptArgs args)
{
    Isolate* isolate = Isolate::current(strings);
    v8::Local<v8::Context> context = isolate->context();
    StringBuffer sbuf;
    int32_t argc = strings->Length();

    for (int32_t i = 0; i < argc; i++) {
        v8::Local<v8::Value> v = strings->Get(context, i).FromMaybe(v8::Local<v8::Value>());
        v8::String::Utf8Value str(isolate->m_isolate, v);
        sbuf.append(*str, str.length());

        if (i < argc - 1) {
            v8::Local<v8::Value> v1 = args[i];

            if (v1->IsArray()) {
                v8::Local<v8::Array> arr = v8::Local<v8::Array>::Cast(v1);
                int32_t len = arr->Length();

                for (int32_t j = 0; j < len; j++) {
                    v8::Local<v8::Value> v2 = arr->Get(context, j).FromMaybe(v8::Local<v8::Value>());
                    v8::String::Utf8Value str2(isolate->m_isolate, v2);
                    if (*str2)
                        sbuf.append(*str2, str2.length());

                    if (j < len - 1)
                        sbuf.append(' ');
                }
            } else {
                v8::String::Utf8Value str1(isolate->m_isolate, v1);
                if (*str1)
                    sbuf.append(*str1, str1.length());
            }
        }
    }

    return sbuf.str();
}

static obj_ptr<ChildProcessOptions> make_shell_options()
{
    obj_ptr<ChildProcessOptions> opts = new ChildProcessOptions();
    opts->encoding = exlib::string("utf8");
    return opts;
}

static result_t finish_shell_outcome(ExecOutcome& out, exlib::string& retVal, bool win32)
{
    if (out.spawnFailed)
        return out.spawnError;
    if (out.copyFailed)
        return out.copyError;

    if (out.exitCode) {
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kError)
            .with_code("ERR_CHILD_PROCESS_STDIO")
            .with_message(process_output_variant(out.stderr_val, win32));
    }

    retVal = process_output_variant(out.stdout_val, win32);
    return result_t();
}

result_t child_process_base::sh(v8::Local<v8::Array> strings, OptArgs args, exlib::string& retVal, AsyncHandle ac)
{
    if (ac.callType() == AsyncEvent::kAsyncCallBack) {
        if (ac.isSync()) {
            exlib::string cmd = process_command(strings, args);
            return childProcessCollectExecAsync(cmd, v8::Local<v8::Array>(),
                make_shell_options(), true,
                [&retVal](ExecOutcome& out) {
                    return finish_shell_outcome(out, retVal, is_win32_platform());
                },
                std::move(ac));
        }

        // Async phase: the command and options were prepared in the sync phase
        // and are read back from the continuation context inside the helper.
        return childProcessCollectExecAsync(exlib::string(), v8::Local<v8::Array>(), nullptr, true,
            [&retVal](ExecOutcome& out) {
                return finish_shell_outcome(out, retVal, is_win32_platform());
            },
            std::move(ac));
    }

    ExecOutcome out;
    result_t hr = childProcessCollectExec(process_command(strings, args),
        make_shell_options(), out);
    if (hr.failed())
        return hr;

    return finish_shell_outcome(out, retVal, is_win32_platform());
}

static void js_ssh(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Isolate* isolate = Isolate::current(args);
    v8::Local<v8::Array> _args = args.Data().As<v8::Array>();

    v8::Local<v8::Array> strings;
    result_t hr = GetArgumentValue(isolate, args[0], strings, true);
    if (hr.failed()) {
        ThrowResult(hr);
        return;
    }

    OptArgs optargs(args, 1, args.Length() - 1);

    exlib::string command = process_command(strings, optargs);
    _args->Set(isolate->context(), 3, isolate->NewString(command)).IsJust();

    ExecOutcome out;
    hr = childProcessCollectExecFile("ssh", _args, make_shell_options(), out);
    if (hr.failed()) {
        ThrowResult(hr);
        return;
    }

    exlib::string retVal;
    hr = finish_shell_outcome(out, retVal, false);
    if (hr.failed()) {
        ThrowResult(hr);
        return;
    }
    args.GetReturnValue().Set(isolate->NewString(retVal));
}

result_t child_process_base::ssh(exlib::string host, SshOptions* options, v8::Local<v8::Function>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Array> args = v8::Array::New(isolate->m_isolate, 4);

    exlib::string user = options->user.value_or("");
    if (!user.empty())
        host = user + "@" + host;

    // The SSH port: silently keeping 22 would connect to the wrong endpoint
    // for a caller that configured another one (the record load rejects a
    // non-integer port).
    int32_t port = options->port.value_or(22);
    char port_str[16];
    snprintf(port_str, sizeof(port_str), "%d", port);

    args->Set(context, 0, isolate->NewString(host)).IsJust();
    args->Set(context, 1, isolate->NewString("-p")).IsJust();
    args->Set(context, 2, isolate->NewString(port_str)).IsJust();

    retVal = isolate->NewFunction("ssh", js_ssh, args);
    return result_t();
}

}