/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

/**
 @author Leo Hoo <lion@9465.net>
 */

#include "../object.h"

namespace fibjs {

class ChildProcess_base;

class child_process_base : public object_base {
    DECLARE_CLASS(child_process_base);

public:
    class ExecType : public NType {
    public:
        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("stdout"), GetReturnValue(isolate, stdout)).Check();
            retVal->Set(context, isolate->NewStringLiteral("stderr"), GetReturnValue(isolate, stderr)).Check();
            retVal->Set(context, isolate->NewStringLiteral("exitCode"), GetReturnValue(isolate, exitCode)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, stdout));
            args.push_back(GetReturnValue(isolate, stderr));
            args.push_back(GetReturnValue(isolate, exitCode));
        }

    public:
        Variant stdout;
        Variant stderr;
        int32_t exitCode;
    };
    class ExecFileType : public NType {
    public:
        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("stdout"), GetReturnValue(isolate, stdout)).Check();
            retVal->Set(context, isolate->NewStringLiteral("stderr"), GetReturnValue(isolate, stderr)).Check();
            retVal->Set(context, isolate->NewStringLiteral("exitCode"), GetReturnValue(isolate, exitCode)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, stdout));
            args.push_back(GetReturnValue(isolate, stderr));
            args.push_back(GetReturnValue(isolate, exitCode));
        }

    public:
        Variant stdout;
        Variant stderr;
        int32_t exitCode;
    };
    class SpawnSyncType : public NType {
    public:
        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("pid"), GetReturnValue(isolate, pid)).Check();
            retVal->Set(context, isolate->NewStringLiteral("output"), GetReturnValue(isolate, output)).Check();
            retVal->Set(context, isolate->NewStringLiteral("stdout"), GetReturnValue(isolate, stdout)).Check();
            retVal->Set(context, isolate->NewStringLiteral("stderr"), GetReturnValue(isolate, stderr)).Check();
            retVal->Set(context, isolate->NewStringLiteral("status"), GetReturnValue(isolate, status)).Check();
            retVal->Set(context, isolate->NewStringLiteral("signal"), GetReturnValue(isolate, signal)).Check();
            retVal->Set(context, isolate->NewStringLiteral("error"), GetReturnValue(isolate, error)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, pid));
            args.push_back(GetReturnValue(isolate, output));
            args.push_back(GetReturnValue(isolate, stdout));
            args.push_back(GetReturnValue(isolate, stderr));
            args.push_back(GetReturnValue(isolate, status));
            args.push_back(GetReturnValue(isolate, signal));
            args.push_back(GetReturnValue(isolate, error));
        }

    public:
        int32_t pid;
        obj_ptr<NArray> output;
        Variant stdout;
        Variant stderr;
        int32_t status;
        Variant signal;
        Variant error;
    };

public:
    // child_process_base
    static result_t spawn(exlib::string command, v8::Local<v8::Array> args, v8::Local<v8::Object> options, obj_ptr<ChildProcess_base>& retVal);
    static result_t spawn(exlib::string command, v8::Local<v8::Object> options, obj_ptr<ChildProcess_base>& retVal);
    static result_t exec(exlib::string command, v8::Local<v8::Object> options, obj_ptr<ExecType>& retVal, AsyncHandle ac);
    static result_t execFile(exlib::string command, v8::Local<v8::Array> args, v8::Local<v8::Object> options, obj_ptr<ExecFileType>& retVal, AsyncHandle ac);
    static result_t execFile(exlib::string command, v8::Local<v8::Object> options, obj_ptr<ExecFileType>& retVal, AsyncHandle ac);
    static result_t spawnSync(exlib::string command, v8::Local<v8::Array> args, v8::Local<v8::Object> options, obj_ptr<SpawnSyncType>& retVal);
    static result_t spawnSync(exlib::string command, v8::Local<v8::Object> options, obj_ptr<SpawnSyncType>& retVal);
    static result_t execSync(exlib::string command, v8::Local<v8::Object> options, Variant& retVal);
    static result_t execFileSync(exlib::string command, v8::Local<v8::Array> args, v8::Local<v8::Object> options, Variant& retVal);
    static result_t execFileSync(exlib::string command, v8::Local<v8::Object> options, Variant& retVal);
    static result_t fork(exlib::string module, v8::Local<v8::Array> args, v8::Local<v8::Object> options, obj_ptr<ChildProcess_base>& retVal);
    static result_t fork(exlib::string module, v8::Local<v8::Object> options, obj_ptr<ChildProcess_base>& retVal);
    static result_t run(exlib::string command, v8::Local<v8::Array> args, v8::Local<v8::Object> options, int32_t& retVal, AsyncHandle ac);
    static result_t run(exlib::string command, v8::Local<v8::Object> options, int32_t& retVal, AsyncHandle ac);
    static result_t sh(v8::Local<v8::Array> strings, OptArgs args, exlib::string& retVal, AsyncHandle ac);
    static result_t ssh(exlib::string host, v8::Local<v8::Object> options, v8::Local<v8::Function>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<child_process_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_spawn(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_exec(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_execFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_spawnSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_execSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_execFileSync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_fork(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_run(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_sh(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_ssh(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE3(child_process_base, exec, exlib::string, v8::Local<v8::Object>, obj_ptr<ExecType>);
    ASYNC_STATICVALUE4(child_process_base, execFile, exlib::string, v8::Local<v8::Array>, v8::Local<v8::Object>, obj_ptr<ExecFileType>);
    ASYNC_STATICVALUE3(child_process_base, execFile, exlib::string, v8::Local<v8::Object>, obj_ptr<ExecFileType>);
    ASYNC_STATICVALUE4(child_process_base, run, exlib::string, v8::Local<v8::Array>, v8::Local<v8::Object>, int32_t);
    ASYNC_STATICVALUE3(child_process_base, run, exlib::string, v8::Local<v8::Object>, int32_t);
    ASYNC_STATICVALUE3(child_process_base, sh, v8::Local<v8::Array>, OptArgs, exlib::string);
};
}

#include "ifs/ChildProcess.h"

namespace fibjs {
inline ClassInfo& child_process_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "spawn", s_static_spawn, true, ClassData::ASYNC_SYNC },
        { "exec", s_static_exec, true, ClassData::ASYNC_ASYNC },
        { "execFile", s_static_execFile, true, ClassData::ASYNC_ASYNC },
        { "spawnSync", s_static_spawnSync, true, ClassData::ASYNC_SYNC },
        { "execSync", s_static_execSync, true, ClassData::ASYNC_SYNC },
        { "execFileSync", s_static_execFileSync, true, ClassData::ASYNC_SYNC },
        { "fork", s_static_fork, true, ClassData::ASYNC_SYNC },
        { "run", s_static_run, true, ClassData::ASYNC_ASYNC },
        { "sh", s_static_sh, true, ClassData::ASYNC_ASYNC },
        { "ssh", s_static_ssh, true, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "child_process", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void child_process_base::s_static_spawn(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ChildProcess_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "args");

    ARG_NAMED(exlib::string, 0, "command");
    ARG_NAMED(v8::Local<v8::Array>, 1, "args");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 2, v8::Object::New(isolate->m_isolate), "options");

    hr = spawn(v0, v1, v2, vr);

    METHOD_OVER_NAMED(2, 1, "command");

    ARG_NAMED(exlib::string, 0, "command");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "options");

    hr = spawn(v0, v1, vr);

    METHOD_RETURN();
}

inline void child_process_base::s_static_exec(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ExecType> vr;

    ASYNC_METHOD_ENTER("child_process.exec");

    METHOD_OVER_NAMED(2, 1, "command");

    ARG_NAMED(exlib::string, 0, "command");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "options");

    if (!cb.IsEmpty())
        hr = acb_exec(v0, v1, cb, args);
    else
        hr = ac_exec(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void child_process_base::s_static_execFile(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ExecFileType> vr;

    ASYNC_METHOD_ENTER("child_process.execFile");

    METHOD_OVER_NAMED(3, 2, "args");

    ARG_NAMED(exlib::string, 0, "command");
    ARG_NAMED(v8::Local<v8::Array>, 1, "args");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 2, v8::Object::New(isolate->m_isolate), "options");

    if (!cb.IsEmpty())
        hr = acb_execFile(v0, v1, v2, cb, args);
    else
        hr = ac_execFile(v0, v1, v2, vr);

    METHOD_OVER_NAMED(2, 1, "command");

    ARG_NAMED(exlib::string, 0, "command");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "options");

    if (!cb.IsEmpty())
        hr = acb_execFile(v0, v1, cb, args);
    else
        hr = ac_execFile(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void child_process_base::s_static_spawnSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SpawnSyncType> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "args");

    ARG_NAMED(exlib::string, 0, "command");
    ARG_NAMED(v8::Local<v8::Array>, 1, "args");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 2, v8::Object::New(isolate->m_isolate), "options");

    hr = spawnSync(v0, v1, v2, vr);

    METHOD_OVER_NAMED(2, 1, "command");

    ARG_NAMED(exlib::string, 0, "command");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "options");

    hr = spawnSync(v0, v1, vr);

    METHOD_RETURN();
}

inline void child_process_base::s_static_execSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Variant vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "command");

    ARG_NAMED(exlib::string, 0, "command");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "options");

    hr = execSync(v0, v1, vr);

    METHOD_RETURN();
}

inline void child_process_base::s_static_execFileSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Variant vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "args");

    ARG_NAMED(exlib::string, 0, "command");
    ARG_NAMED(v8::Local<v8::Array>, 1, "args");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 2, v8::Object::New(isolate->m_isolate), "options");

    hr = execFileSync(v0, v1, v2, vr);

    METHOD_OVER_NAMED(2, 1, "command");

    ARG_NAMED(exlib::string, 0, "command");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "options");

    hr = execFileSync(v0, v1, vr);

    METHOD_RETURN();
}

inline void child_process_base::s_static_fork(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ChildProcess_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "args");

    ARG_NAMED(exlib::string, 0, "module");
    ARG_NAMED(v8::Local<v8::Array>, 1, "args");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 2, v8::Object::New(isolate->m_isolate), "options");

    hr = fork(v0, v1, v2, vr);

    METHOD_OVER_NAMED(2, 1, "module");

    ARG_NAMED(exlib::string, 0, "module");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "options");

    hr = fork(v0, v1, vr);

    METHOD_RETURN();
}

inline void child_process_base::s_static_run(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    ASYNC_METHOD_ENTER("child_process.run");

    METHOD_OVER_NAMED(3, 2, "args");

    ARG_NAMED(exlib::string, 0, "command");
    ARG_NAMED(v8::Local<v8::Array>, 1, "args");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 2, v8::Object::New(isolate->m_isolate), "options");

    if (!cb.IsEmpty())
        hr = acb_run(v0, v1, v2, cb, args);
    else
        hr = ac_run(v0, v1, v2, vr);

    METHOD_OVER_NAMED(2, 1, "command");

    ARG_NAMED(exlib::string, 0, "command");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "options");

    if (!cb.IsEmpty())
        hr = acb_run(v0, v1, cb, args);
    else
        hr = ac_run(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void child_process_base::s_static_sh(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    ASYNC_METHOD_ENTER("child_process.sh");

    METHOD_OVER_NAMED(-1, 1, "strings");

    ARG_NAMED(v8::Local<v8::Array>, 0, "strings");
    ARG_LIST(1);

    if (!cb.IsEmpty())
        hr = acb_sh(v0, v1, cb, args);
    else
        hr = ac_sh(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void child_process_base::s_static_ssh(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "host");

    ARG_NAMED(exlib::string, 0, "host");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "options");

    hr = ssh(v0, v1, vr);

    METHOD_RETURN();
}
}
