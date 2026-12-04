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
#include "StringBuffer.h"

namespace fibjs {

// exec's sync phase (child_process.cpp): borrows the continuation so the caller
// keeps using the same context right after the call.
result_t exec_prepare(exlib::string command, ChildProcessOptions* options, const char* default_codec,
    obj_ptr<child_process_base::ExecFileType>& retVal, AsyncHandle& ac);

class AsyncShell : public AsyncEvent {
public:
    AsyncShell(exlib::string& retVal, AsyncHandle ac)
        : m_retVal(retVal)
    {
        m_ctx.resize(1);
        m_ctx[0] = ac.ctxv()[0];
        m_ctxo = ac.ctxo();

        // ticket taken last: the ctx reads above must precede the move
        m_ac = std::move(ac);

        setAsync();
    }

    // The sh helpers decode stdout/stderr as utf8, so a captured stream is its
    // string; a Buffer or an uncaptured null reads as empty, which is what the
    // shared Variant field gave before it was typed `Buffer|String|Null`.
    template <typename T>
    static exlib::string process_output(const T& v, bool win32 = false)
    {
        exlib::string s;

        if (auto p = std::get_if<exlib::string>(&v))
            s = *p;

        const char* c_s = s.c_str();
        size_t sz = s.length();

        if (win32) {
            if (sz > 1 && c_s[sz - 2] == '\r' && c_s[sz - 1] == '\n')
                s.resize(sz - 2);
        } else {
            if (sz > 0 && c_s[sz - 1] == '\n')
                s.resize(sz - 1);
        }

        return s;
    }

    virtual result_t post(result_t v)
    {
        if (m_exec_retVal->exitCode) {
            m_ac.post(result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_CHILD_PROCESS_STDIO").with_message(process_output(m_exec_retVal->stderr, is_win32)));
        } else {
            m_retVal = process_output(m_exec_retVal->stdout, is_win32);
            m_ac.post(v);
        }
        delete this;
        return result_t();
    }

    static exlib::string process_command(v8::Local<v8::Array> strings, OptArgs args)
    {
        Isolate* isolate = Isolate::current(strings);
        v8::Local<v8::Context> context = isolate->context();
        StringBuffer sbuf;
        int32_t argc = strings->Length();
        size_t strcnt = strings->Length();

        for (int32_t i = 0; i < strcnt; i++) {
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

private:
#ifdef _WIN32
    const bool is_win32 = true;
#else
    const bool is_win32 = false;
#endif

public:
    obj_ptr<child_process_base::ExecType> m_exec_retVal;

private:
    exlib::string& m_retVal;
    AsyncHandle m_ac;
};

result_t child_process_base::sh(v8::Local<v8::Array> strings, OptArgs args, exlib::string& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        Isolate* isolate = Isolate::current(strings);
        exlib::string cmd = AsyncShell::process_command(strings, args);

        obj_ptr<ChildProcessOptions> opts = new ChildProcessOptions();
        result_t hr = exec_prepare(cmd, opts, "utf8", *(obj_ptr<ExecFileType>*)nullptr, ac);
        if (!hr.is_nosync())
            return hr;

        // exec/execFile 与本函数共享同一个 ac，而 execFile 的 sync 相位会重建
        // m_ctx（[0]=codec、[1]=input）：命令串必须在调用之后放入 exec 家族
        // 不使用的 m_ctx[2] 跨相位携带。（真正的 spawn 已在 execFile 的 sync
        // 相位完成，async 相位只做 stdout/stderr 抽取。）
        ac.ctxv().resize(3);
        ac.ctxv()[2] = cmd;

        return result_t::nosync();
    }

    result_t ctx_hr = ac.ctx(2);
    if (ctx_hr.failed())
        return ctx_hr;

    exlib::string cmd = ac.ctxv()[2].string();

    AsyncShell* as = new AsyncShell(retVal, std::move(ac));

    obj_ptr<ChildProcessOptions> opts = new ChildProcessOptions();
    return exec(cmd, opts, as->m_exec_retVal, as);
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

    exlib::string command = AsyncShell::process_command(strings, optargs);
    _args->Set(isolate->context(), 3, isolate->NewString(command)).IsJust();

    obj_ptr<child_process_base::ExecFileType> retVal;
    obj_ptr<ChildProcessOptions> opts = new ChildProcessOptions();
    hr = child_process_base::ac_execFile("ssh", _args, opts, retVal);
    if (hr.failed()) {
        ThrowResult(hr);
        return;
    }

    if (retVal->exitCode) {
        ThrowResult(result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_CHILD_PROCESS_STDIO").with_message(AsyncShell::process_output(retVal->stderr, false)));
    } else {
        args.GetReturnValue().Set(isolate->NewString(AsyncShell::process_output(retVal->stdout, false)));
    }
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