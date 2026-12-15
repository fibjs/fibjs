/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "child_process.h"


namespace fibjs {
inline ClassInfo& child_process_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "spawn", s_static_spawn, true, ClassData::ASYNC_SYNC },
        { "exec", s_static_exec, true, ClassData::ASYNC_SYNC },
        { "execFile", s_static_execFile, true, ClassData::ASYNC_SYNC },
        { "spawnSync", s_static_spawnSync, true, ClassData::ASYNC_SYNC },
        { "execSync", s_static_execSync, true, ClassData::ASYNC_SYNC },
        { "execFileSync", s_static_execFileSync, true, ClassData::ASYNC_SYNC },
        { "fork", s_static_fork, true, ClassData::ASYNC_SYNC },
        { "run", s_static_run, true, ClassData::ASYNC_ASYNC },
        { "sh", s_static_sh, true, ClassData::ASYNC_ASYNC },
        { "ssh", s_static_ssh, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "ChildProcess", ChildProcess_base::class_info }
    };

    static ClassData s_cd = {
        "child_process", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, 0, NULL, 0, NULL, NULL, NULL,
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
    OPT_ARG_NAMED(obj_ptr<ChildProcessOptions>, 2, new ChildProcessOptions(), "options");

    hr = spawn(v0, v1, (ChildProcessOptions*)v2, vr);

    METHOD_OVER_NAMED(2, 1, "command");

    ARG_NAMED(exlib::string, 0, "command");
    OPT_ARG_NAMED(obj_ptr<ChildProcessOptions>, 1, new ChildProcessOptions(), "options");

    hr = spawn(v0, (ChildProcessOptions*)v1, vr);

    METHOD_RETURN();
}

inline void child_process_base::s_static_exec(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ChildProcess_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "command");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = exec(v0, v1, vr);

    METHOD_OVER_NAMED(3, 1, "command");

    ARG_NAMED(exlib::string, 0, "command");
    OPT_ARG_NAMED(obj_ptr<ChildProcessOptions>, 1, new ChildProcessOptions(), "options");
    OPT_ARG_NAMED(v8::Local<v8::Function>, 2, v8::Local<v8::Function>(), "callback");

    hr = exec(v0, (ChildProcessOptions*)v1, v2, vr);

    METHOD_RETURN();
}

inline void child_process_base::s_static_execFile(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ChildProcess_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 3, "callback");

    ARG_NAMED(exlib::string, 0, "command");
    ARG_NAMED(v8::Local<v8::Array>, 1, "args");
    ARG_NAMED(v8::Local<v8::Function>, 2, "callback");

    hr = execFile(v0, v1, v2, vr);

    METHOD_OVER_NAMED(4, 2, "args");

    ARG_NAMED(exlib::string, 0, "command");
    ARG_NAMED(v8::Local<v8::Array>, 1, "args");
    OPT_ARG_NAMED(obj_ptr<ChildProcessOptions>, 2, new ChildProcessOptions(), "options");
    OPT_ARG_NAMED(v8::Local<v8::Function>, 3, v8::Local<v8::Function>(), "callback");

    hr = execFile(v0, v1, (ChildProcessOptions*)v2, v3, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(exlib::string, 0, "command");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = execFile(v0, v1, vr);

    METHOD_OVER_NAMED(3, 1, "command");

    ARG_NAMED(exlib::string, 0, "command");
    OPT_ARG_NAMED(obj_ptr<ChildProcessOptions>, 1, new ChildProcessOptions(), "options");
    OPT_ARG_NAMED(v8::Local<v8::Function>, 2, v8::Local<v8::Function>(), "callback");

    hr = execFile(v0, (ChildProcessOptions*)v1, v2, vr);

    METHOD_RETURN();
}

inline void child_process_base::s_static_spawnSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SpawnSyncType> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "args");

    ARG_NAMED(exlib::string, 0, "command");
    ARG_NAMED(v8::Local<v8::Array>, 1, "args");
    OPT_ARG_NAMED(obj_ptr<ChildProcessOptions>, 2, new ChildProcessOptions(), "options");

    hr = spawnSync(v0, v1, (ChildProcessOptions*)v2, vr);

    METHOD_OVER_NAMED(2, 1, "command");

    ARG_NAMED(exlib::string, 0, "command");
    OPT_ARG_NAMED(obj_ptr<ChildProcessOptions>, 1, new ChildProcessOptions(), "options");

    hr = spawnSync(v0, (ChildProcessOptions*)v1, vr);

    METHOD_RETURN();
}

inline void child_process_base::s_static_execSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_execSync_ret vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "command");

    ARG_NAMED(exlib::string, 0, "command");
    OPT_ARG_NAMED(obj_ptr<ChildProcessOptions>, 1, new ChildProcessOptions(), "options");

    hr = execSync(v0, (ChildProcessOptions*)v1, vr);

    METHOD_RETURN();
}

inline void child_process_base::s_static_execFileSync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_execFileSync_ret vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "args");

    ARG_NAMED(exlib::string, 0, "command");
    ARG_NAMED(v8::Local<v8::Array>, 1, "args");
    OPT_ARG_NAMED(obj_ptr<ChildProcessOptions>, 2, new ChildProcessOptions(), "options");

    hr = execFileSync(v0, v1, (ChildProcessOptions*)v2, vr);

    METHOD_OVER_NAMED(2, 1, "command");

    ARG_NAMED(exlib::string, 0, "command");
    OPT_ARG_NAMED(obj_ptr<ChildProcessOptions>, 1, new ChildProcessOptions(), "options");

    hr = execFileSync(v0, (ChildProcessOptions*)v1, vr);

    METHOD_RETURN();
}

inline void child_process_base::s_static_fork(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ChildProcess_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "args");

    ARG_NAMED(exlib::string, 0, "module");
    ARG_NAMED(v8::Local<v8::Array>, 1, "args");
    OPT_ARG_NAMED(obj_ptr<ChildProcessOptions>, 2, new ChildProcessOptions(), "options");

    hr = fork(v0, v1, (ChildProcessOptions*)v2, vr);

    METHOD_OVER_NAMED(2, 1, "module");

    ARG_NAMED(exlib::string, 0, "module");
    OPT_ARG_NAMED(obj_ptr<ChildProcessOptions>, 1, new ChildProcessOptions(), "options");

    hr = fork(v0, (ChildProcessOptions*)v1, vr);

    METHOD_RETURN();
}

inline void child_process_base::s_static_run(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    ASYNC_METHOD_ENTER("child_process.run");

    METHOD_OVER_NAMED(3, 2, "args");

    ARG_NAMED(exlib::string, 0, "command");
    ARG_NAMED(v8::Local<v8::Array>, 1, "args");
    OPT_ARG_NAMED(obj_ptr<ChildProcessOptions>, 2, new ChildProcessOptions(), "options");

    if (!cb.IsEmpty())
        hr = acb_run(v0, v1, v2, cb, args);
    else
        hr = ac_run(v0, v1, v2, vr);

    METHOD_OVER_NAMED(2, 1, "command");

    ARG_NAMED(exlib::string, 0, "command");
    OPT_ARG_NAMED(obj_ptr<ChildProcessOptions>, 1, new ChildProcessOptions(), "options");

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
    OPT_ARG_NAMED(obj_ptr<SshOptions>, 1, new SshOptions(), "options");

    hr = ssh(v0, (SshOptions*)v1, vr);

    METHOD_RETURN();
}

}
