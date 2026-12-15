/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "process.h"


namespace fibjs {
class Options_process_cpuUsage_previousValue : public obj_base {
public:
    LOAD_OPTIONS(Options_process_cpuUsage_previousValue, (user)(system));

public:
    std::optional<double> user = 0;
    std::optional<double> system = 0;
};

inline ClassInfo& process_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "umask", s_static_umask, true, ClassData::ASYNC_SYNC },
        { "hrtime", s_static_hrtime, true, ClassData::ASYNC_SYNC },
        { "exit", s_static_exit, true, ClassData::ASYNC_SYNC },
        { "cwd", s_static_cwd, true, ClassData::ASYNC_SYNC },
        { "dlopen", s_static_dlopen, true, ClassData::ASYNC_SYNC },
        { "chdir", s_static_chdir, true, ClassData::ASYNC_SYNC },
        { "loadEnvFile", s_static_loadEnvFile, true, ClassData::ASYNC_SYNC },
        { "uptime", s_static_uptime, true, ClassData::ASYNC_SYNC },
        { "cpuUsage", s_static_cpuUsage, true, ClassData::ASYNC_SYNC },
        { "memoryUsage", s_static_memoryUsage, true, ClassData::ASYNC_SYNC },
        { "constrainedMemory", s_static_constrainedMemory, true, ClassData::ASYNC_SYNC },
        { "resourceUsage", s_static_resourceUsage, true, ClassData::ASYNC_SYNC },
        { "getActiveResourcesInfo", s_static_getActiveResourcesInfo, true, ClassData::ASYNC_SYNC },
        { "nextTick", s_static_nextTick, true, ClassData::ASYNC_SYNC },
        { "binding", s_static_binding, true, ClassData::ASYNC_SYNC },
        { "getBuiltinModule", s_static_getBuiltinModule, true, ClassData::ASYNC_SYNC },
        { "getgid", s_static_getgid, true, ClassData::ASYNC_SYNC },
        { "getuid", s_static_getuid, true, ClassData::ASYNC_SYNC },
        { "setgid", s_static_setgid, true, ClassData::ASYNC_SYNC },
        { "setuid", s_static_setuid, true, ClassData::ASYNC_SYNC },
        { "emitWarning", s_static_emitWarning, true, ClassData::ASYNC_SYNC },
        { "kill", s_static_kill, true, ClassData::ASYNC_SYNC },
        { "disconnect", s_static_disconnect, true, ClassData::ASYNC_SYNC },
        { "send", s_static_send, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "argv", s_static_get_argv, s_static_set_argv, true },
        { "execArgv", s_static_get_execArgv, block_set, true },
        { "version", s_static_get_version, block_set, true },
        { "versions", s_static_get_versions, block_set, true },
        { "features", s_static_get_features, block_set, true },
        { "report", s_static_get_report, block_set, true },
        { "execPath", s_static_get_execPath, block_set, true },
        { "env", s_static_get_env, block_set, true },
        { "arch", s_static_get_arch, block_set, true },
        { "platform", s_static_get_platform, block_set, true },
        { "release", s_static_get_release, block_set, true },
        { "pid", s_static_get_pid, block_set, true },
        { "ppid", s_static_get_ppid, block_set, true },
        { "stdin", s_static_get_stdin, block_set, true },
        { "stdout", s_static_get_stdout, block_set, true },
        { "stderr", s_static_get_stderr, block_set, true },
        { "exitCode", s_static_get_exitCode, s_static_set_exitCode, true },
        { "connected", s_static_get_connected, block_set, true }
    };

    static ClassData::ClassConst s_const[] = {
        { "title", ClassData::CONST_String, { .stringValue = "fibjs" } }
    };

    static ClassData s_cd = {
        "process", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, ARRAYSIZE(s_const), s_const, NULL, NULL,
        &EventEmitter_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void process_base::s_static_get_argv(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Array> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_argv(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_set_argv(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Array>, 0, "argv");

    hr = set_argv(v0);

    METHOD_VOID();
}

inline void process_base::s_static_get_execArgv(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_execArgv(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_version(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_version(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_versions(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<VersionsType> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_versions(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_features(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_features(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_report(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ProcessReport_base> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_report(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_execPath(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_execPath(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_env(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_env(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_arch(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_arch(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_platform(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_platform(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_release(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ReleaseType> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_release(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_pid(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_pid(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_ppid(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_ppid(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_stdin(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_stdin(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_stdout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_stdout(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_stderr(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_stderr(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_get_exitCode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_exitCode(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_set_exitCode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "exitCode");

    hr = set_exitCode(v0);

    METHOD_VOID();
}

inline void process_base::s_static_umask(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "mask");

    ARG(Union_umask_mask, 0);

    hr = umask(v0, vr);

    METHOD_OVER(0, 0);

    hr = umask(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_hrtime(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<int64_t> vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(std::vector<int64_t>, 0, std::vector<int64_t>(), "diff");

    hr = hrtime(v0, vr);

    METHOD_RETURN();
}

inline void process_base::s_static_exit(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = exit();

    METHOD_OVER_NAMED(1, 1, "code");

    ARG_NAMED(int32_t, 0, "code");

    hr = exit(v0);

    METHOD_VOID();
}

inline void process_base::s_static_cwd(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = cwd(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_dlopen(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "filename");

    ARG_NAMED(v8::Local<v8::Object>, 0, "module");
    ARG_NAMED(exlib::string, 1, "filename");
    OPT_ARG_NAMED(int32_t, 2, 1, "flags");

    hr = dlopen(v0, v1, v2);

    METHOD_VOID();
}

inline void process_base::s_static_chdir(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "directory");

    ARG_NAMED(exlib::string, 0, "directory");

    hr = chdir(v0);

    METHOD_VOID();
}

inline void process_base::s_static_loadEnvFile(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "path");

    hr = loadEnvFile(v0);

    METHOD_VOID();
}

inline void process_base::s_static_uptime(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = uptime(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_cpuUsage(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<CpuUsageType> vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<Options_process_cpuUsage_previousValue>, 0, new Options_process_cpuUsage_previousValue(), "previousValue");

    hr = cpuUsage((Options_process_cpuUsage_previousValue*)v0, vr);

    METHOD_RETURN();
}

inline void process_base::s_static_memoryUsage(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<MemoryUsageType> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = memoryUsage(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_constrainedMemory(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = constrainedMemory(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_resourceUsage(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ResourceUsageType> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = resourceUsage(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_getActiveResourcesInfo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = getActiveResourcesInfo(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_nextTick(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(-1, 1, "func");

    ARG_NAMED(v8::Local<v8::Function>, 0, "func");
    ARG_LIST(1);

    hr = nextTick(v0, v1);

    METHOD_VOID();
}

inline void process_base::s_static_binding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = binding(v0, vr);

    METHOD_RETURN();
}

inline void process_base::s_static_getBuiltinModule(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "id");

    ARG_NAMED(exlib::string, 0, "id");

    hr = getBuiltinModule(v0, vr);

    METHOD_RETURN();
}

inline void process_base::s_static_getgid(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = getgid(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_getuid(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = getuid(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_setgid(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "id");

    ARG_NAMED(int32_t, 0, "id");

    hr = setgid(v0);

    METHOD_VOID();
}

inline void process_base::s_static_setuid(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "id");

    ARG_NAMED(int32_t, 0, "id");

    hr = setuid(v0);

    METHOD_VOID();
}

inline void process_base::s_static_emitWarning(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "options");

    ARG_NAMED(v8::Local<v8::Value>, 0, "warning");
    ARG_NAMED(obj_ptr<EmitWarningOptions>, 1, "options");

    hr = emitWarning(v0, (EmitWarningOptions*)v1);

    METHOD_OVER_NAMED(3, 1, "warning");

    ARG_NAMED(v8::Local<v8::Value>, 0, "warning");
    OPT_ARG_NAMED(exlib::string, 1, "Warning", "type");
    OPT_ARG_NAMED(exlib::string, 2, "", "code");

    hr = emitWarning(v0, v1, v2);

    METHOD_VOID();
}

inline void process_base::s_static_kill(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "pid");

    ARG_NAMED(int32_t, 0, "pid");
    OPT_ARG_NAMED(Union_kill_signal, 1, exlib::string("SIGTERM"), "signal");

    hr = kill(v0, v1);

    METHOD_VOID();
}

inline void process_base::s_static_get_connected(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_connected(vr);

    METHOD_RETURN();
}

inline void process_base::s_static_disconnect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = disconnect();

    METHOD_VOID();
}

inline void process_base::s_static_send(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "msg");

    ARG_NAMED(v8::Local<v8::Value>, 0, "msg");

    hr = send(v0);

    METHOD_VOID();
}

}
