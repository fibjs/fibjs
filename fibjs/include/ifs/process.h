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
#include <boost/preprocessor.hpp>
#include "ifs/EventEmitter.h"

namespace fibjs {

class EventEmitter_base;
class ProcessReport_base;
class Stream_base;
class EmitWarningOptions;
class Options_process_cpuUsage_previousValue;

class process_base : public EventEmitter_base {
    DECLARE_CLASS(process_base);
    EVENT_SUPPORT();

public:
    using Union_umask_mask = std::variant<exlib::string, int32_t>;
    using Union_kill_signal = std::variant<exlib::string, int32_t>;

public:
    class VersionsType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("fibjs"), GetReturnValue(isolate, fibjs)).Check();
            retVal->Set(context, isolate->NewStringLiteral("node"), GetReturnValue(isolate, node)).Check();
            retVal->Set(context, isolate->NewStringLiteral("platform"), GetReturnValue(isolate, platform)).Check();
            retVal->Set(context, isolate->NewStringLiteral("arch"), GetReturnValue(isolate, arch)).Check();
            retVal->Set(context, isolate->NewStringLiteral("date"), GetReturnValue(isolate, date)).Check();
            retVal->Set(context, isolate->NewStringLiteral("modules"), GetReturnValue(isolate, modules)).Check();
            retVal->Set(context, isolate->NewStringLiteral("napi"), GetReturnValue(isolate, napi)).Check();
            retVal->Set(context, isolate->NewStringLiteral("vender"), GetReturnValue(isolate, vender)).Check();
            retVal->Set(context, isolate->NewStringLiteral("builtins"), GetReturnValue(isolate, builtins)).Check();
            if (git.has_value())
                retVal->Set(context, isolate->NewStringLiteral("git"), GetReturnValue(isolate, *git)).Check();
            if (clang.has_value())
                retVal->Set(context, isolate->NewStringLiteral("clang"), GetReturnValue(isolate, *clang)).Check();
            if (gcc.has_value())
                retVal->Set(context, isolate->NewStringLiteral("gcc"), GetReturnValue(isolate, *gcc)).Check();
            if (msvc.has_value())
                retVal->Set(context, isolate->NewStringLiteral("msvc"), GetReturnValue(isolate, *msvc)).Check();
            if (musl.has_value())
                retVal->Set(context, isolate->NewStringLiteral("musl"), GetReturnValue(isolate, *musl)).Check();
            if (debug.has_value())
                retVal->Set(context, isolate->NewStringLiteral("debug"), GetReturnValue(isolate, *debug)).Check();
            retVal->Set(context, isolate->NewStringLiteral("v8"), GetReturnValue(isolate, v8)).Check();
            retVal->Set(context, isolate->NewStringLiteral("uv"), GetReturnValue(isolate, uv)).Check();
            retVal->Set(context, isolate->NewStringLiteral("openssl"), GetReturnValue(isolate, openssl)).Check();
            retVal->Set(context, isolate->NewStringLiteral("zlib"), GetReturnValue(isolate, zlib)).Check();
            retVal->Set(context, isolate->NewStringLiteral("icu"), GetReturnValue(isolate, icu)).Check();
            retVal->Set(context, isolate->NewStringLiteral("sqlite"), GetReturnValue(isolate, sqlite)).Check();
            retVal->Set(context, isolate->NewStringLiteral("unicode"), GetReturnValue(isolate, unicode)).Check();
            retVal->Set(context, isolate->NewStringLiteral("expat"), GetReturnValue(isolate, expat)).Check();
            retVal->Set(context, isolate->NewStringLiteral("msgpack"), GetReturnValue(isolate, msgpack)).Check();
            retVal->Set(context, isolate->NewStringLiteral("pcre2"), GetReturnValue(isolate, pcre2)).Check();
            retVal->Set(context, isolate->NewStringLiteral("ev"), GetReturnValue(isolate, ev)).Check();
            if (electron.has_value())
                retVal->Set(context, isolate->NewStringLiteral("electron"), GetReturnValue(isolate, *electron)).Check();
            if (bun.has_value())
                retVal->Set(context, isolate->NewStringLiteral("bun"), GetReturnValue(isolate, *bun)).Check();
            if (deno.has_value())
                retVal->Set(context, isolate->NewStringLiteral("deno"), GetReturnValue(isolate, *deno)).Check();
            if (chrome.has_value())
                retVal->Set(context, isolate->NewStringLiteral("chrome"), GetReturnValue(isolate, *chrome)).Check();
            if (nw.has_value())
                retVal->Set(context, isolate->NewStringLiteral("nw"), GetReturnValue(isolate, *nw)).Check();
            if (ares.has_value())
                retVal->Set(context, isolate->NewStringLiteral("ares"), GetReturnValue(isolate, *ares)).Check();
            if (llhttp.has_value())
                retVal->Set(context, isolate->NewStringLiteral("llhttp"), GetReturnValue(isolate, *llhttp)).Check();
            if (undici.has_value())
                retVal->Set(context, isolate->NewStringLiteral("undici"), GetReturnValue(isolate, *undici)).Check();
            if (nghttp2.has_value())
                retVal->Set(context, isolate->NewStringLiteral("nghttp2"), GetReturnValue(isolate, *nghttp2)).Check();
            if (zstd.has_value())
                retVal->Set(context, isolate->NewStringLiteral("zstd"), GetReturnValue(isolate, *zstd)).Check();
            if (brotli.has_value())
                retVal->Set(context, isolate->NewStringLiteral("brotli"), GetReturnValue(isolate, *brotli)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, fibjs));
            args.push_back(GetReturnValue(isolate, node));
            args.push_back(GetReturnValue(isolate, platform));
            args.push_back(GetReturnValue(isolate, arch));
            args.push_back(GetReturnValue(isolate, date));
            args.push_back(GetReturnValue(isolate, modules));
            args.push_back(GetReturnValue(isolate, napi));
            args.push_back(GetReturnValue(isolate, vender));
            args.push_back(GetReturnValue(isolate, builtins));
            args.push_back(git.has_value() ? GetReturnValue(isolate, *git) : v8::Undefined(isolate->m_isolate));
            args.push_back(clang.has_value() ? GetReturnValue(isolate, *clang) : v8::Undefined(isolate->m_isolate));
            args.push_back(gcc.has_value() ? GetReturnValue(isolate, *gcc) : v8::Undefined(isolate->m_isolate));
            args.push_back(msvc.has_value() ? GetReturnValue(isolate, *msvc) : v8::Undefined(isolate->m_isolate));
            args.push_back(musl.has_value() ? GetReturnValue(isolate, *musl) : v8::Undefined(isolate->m_isolate));
            args.push_back(debug.has_value() ? GetReturnValue(isolate, *debug) : v8::Undefined(isolate->m_isolate));
            args.push_back(GetReturnValue(isolate, v8));
            args.push_back(GetReturnValue(isolate, uv));
            args.push_back(GetReturnValue(isolate, openssl));
            args.push_back(GetReturnValue(isolate, zlib));
            args.push_back(GetReturnValue(isolate, icu));
            args.push_back(GetReturnValue(isolate, sqlite));
            args.push_back(GetReturnValue(isolate, unicode));
            args.push_back(GetReturnValue(isolate, expat));
            args.push_back(GetReturnValue(isolate, msgpack));
            args.push_back(GetReturnValue(isolate, pcre2));
            args.push_back(GetReturnValue(isolate, ev));
            args.push_back(electron.has_value() ? GetReturnValue(isolate, *electron) : v8::Undefined(isolate->m_isolate));
            args.push_back(bun.has_value() ? GetReturnValue(isolate, *bun) : v8::Undefined(isolate->m_isolate));
            args.push_back(deno.has_value() ? GetReturnValue(isolate, *deno) : v8::Undefined(isolate->m_isolate));
            args.push_back(chrome.has_value() ? GetReturnValue(isolate, *chrome) : v8::Undefined(isolate->m_isolate));
            args.push_back(nw.has_value() ? GetReturnValue(isolate, *nw) : v8::Undefined(isolate->m_isolate));
            args.push_back(ares.has_value() ? GetReturnValue(isolate, *ares) : v8::Undefined(isolate->m_isolate));
            args.push_back(llhttp.has_value() ? GetReturnValue(isolate, *llhttp) : v8::Undefined(isolate->m_isolate));
            args.push_back(undici.has_value() ? GetReturnValue(isolate, *undici) : v8::Undefined(isolate->m_isolate));
            args.push_back(nghttp2.has_value() ? GetReturnValue(isolate, *nghttp2) : v8::Undefined(isolate->m_isolate));
            args.push_back(zstd.has_value() ? GetReturnValue(isolate, *zstd) : v8::Undefined(isolate->m_isolate));
            args.push_back(brotli.has_value() ? GetReturnValue(isolate, *brotli) : v8::Undefined(isolate->m_isolate));
        }

    public:
        exlib::string fibjs;
        exlib::string node;
        exlib::string platform;
        exlib::string arch;
        exlib::string date;
        exlib::string modules;
        int32_t napi;
        v8::Local<v8::Object> vender;
        std::vector<exlib::string> builtins;
        std::optional<exlib::string> git;
        std::optional<exlib::string> clang;
        std::optional<exlib::string> gcc;
        std::optional<exlib::string> msvc;
        std::optional<bool> musl;
        std::optional<bool> debug;
        exlib::string v8;
        exlib::string uv;
        exlib::string openssl;
        exlib::string zlib;
        exlib::string icu;
        exlib::string sqlite;
        exlib::string unicode;
        exlib::string expat;
        exlib::string msgpack;
        exlib::string pcre2;
        exlib::string ev;
        std::optional<exlib::string> electron;
        std::optional<exlib::string> bun;
        std::optional<exlib::string> deno;
        std::optional<exlib::string> chrome;
        std::optional<exlib::string> nw;
        std::optional<exlib::string> ares;
        std::optional<exlib::string> llhttp;
        std::optional<exlib::string> undici;
        std::optional<exlib::string> nghttp2;
        std::optional<exlib::string> zstd;
        std::optional<exlib::string> brotli;
    };
    class ReleaseType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("name"), GetReturnValue(isolate, name)).Check();
            retVal->Set(context, isolate->NewStringLiteral("sourceUrl"), GetReturnValue(isolate, sourceUrl)).Check();
            retVal->Set(context, isolate->NewStringLiteral("venderUrl"), GetReturnValue(isolate, venderUrl)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, name));
            args.push_back(GetReturnValue(isolate, sourceUrl));
            args.push_back(GetReturnValue(isolate, venderUrl));
        }

    public:
        exlib::string name;
        exlib::string sourceUrl;
        exlib::string venderUrl;
    };
    class CpuUsageType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("user"), GetReturnValue(isolate, user)).Check();
            retVal->Set(context, isolate->NewStringLiteral("system"), GetReturnValue(isolate, system)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, user));
            args.push_back(GetReturnValue(isolate, system));
        }

    public:
        double user;
        double system;
    };
    class MemoryUsageType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("rss"), GetReturnValue(isolate, rss)).Check();
            retVal->Set(context, isolate->NewStringLiteral("heapTotal"), GetReturnValue(isolate, heapTotal)).Check();
            retVal->Set(context, isolate->NewStringLiteral("heapUsed"), GetReturnValue(isolate, heapUsed)).Check();
            retVal->Set(context, isolate->NewStringLiteral("external"), GetReturnValue(isolate, external)).Check();
            retVal->Set(context, isolate->NewStringLiteral("nativeObjects"), GetReturnValue(isolate, nativeObjects)).Check();
            retVal->Set(context, isolate->NewStringLiteral("ExtStrings"), GetReturnValue(isolate, ExtStrings)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, rss));
            args.push_back(GetReturnValue(isolate, heapTotal));
            args.push_back(GetReturnValue(isolate, heapUsed));
            args.push_back(GetReturnValue(isolate, external));
            args.push_back(GetReturnValue(isolate, nativeObjects));
            args.push_back(GetReturnValue(isolate, ExtStrings));
        }

    public:
        double rss;
        double heapTotal;
        double heapUsed;
        double external;
        v8::Local<v8::Object> nativeObjects;
        double ExtStrings;
    };
    class ResourceUsageType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("userCPUTime"), GetReturnValue(isolate, userCPUTime)).Check();
            retVal->Set(context, isolate->NewStringLiteral("systemCPUTime"), GetReturnValue(isolate, systemCPUTime)).Check();
            retVal->Set(context, isolate->NewStringLiteral("maxRSS"), GetReturnValue(isolate, maxRSS)).Check();
            retVal->Set(context, isolate->NewStringLiteral("sharedMemorySize"), GetReturnValue(isolate, sharedMemorySize)).Check();
            retVal->Set(context, isolate->NewStringLiteral("unsharedDataSize"), GetReturnValue(isolate, unsharedDataSize)).Check();
            retVal->Set(context, isolate->NewStringLiteral("unsharedStackSize"), GetReturnValue(isolate, unsharedStackSize)).Check();
            retVal->Set(context, isolate->NewStringLiteral("minorPageFault"), GetReturnValue(isolate, minorPageFault)).Check();
            retVal->Set(context, isolate->NewStringLiteral("majorPageFault"), GetReturnValue(isolate, majorPageFault)).Check();
            retVal->Set(context, isolate->NewStringLiteral("swappedOut"), GetReturnValue(isolate, swappedOut)).Check();
            retVal->Set(context, isolate->NewStringLiteral("fsRead"), GetReturnValue(isolate, fsRead)).Check();
            retVal->Set(context, isolate->NewStringLiteral("fsWrite"), GetReturnValue(isolate, fsWrite)).Check();
            retVal->Set(context, isolate->NewStringLiteral("ipcSent"), GetReturnValue(isolate, ipcSent)).Check();
            retVal->Set(context, isolate->NewStringLiteral("ipcReceived"), GetReturnValue(isolate, ipcReceived)).Check();
            retVal->Set(context, isolate->NewStringLiteral("signalsCount"), GetReturnValue(isolate, signalsCount)).Check();
            retVal->Set(context, isolate->NewStringLiteral("voluntaryContextSwitches"), GetReturnValue(isolate, voluntaryContextSwitches)).Check();
            retVal->Set(context, isolate->NewStringLiteral("involuntaryContextSwitches"), GetReturnValue(isolate, involuntaryContextSwitches)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, userCPUTime));
            args.push_back(GetReturnValue(isolate, systemCPUTime));
            args.push_back(GetReturnValue(isolate, maxRSS));
            args.push_back(GetReturnValue(isolate, sharedMemorySize));
            args.push_back(GetReturnValue(isolate, unsharedDataSize));
            args.push_back(GetReturnValue(isolate, unsharedStackSize));
            args.push_back(GetReturnValue(isolate, minorPageFault));
            args.push_back(GetReturnValue(isolate, majorPageFault));
            args.push_back(GetReturnValue(isolate, swappedOut));
            args.push_back(GetReturnValue(isolate, fsRead));
            args.push_back(GetReturnValue(isolate, fsWrite));
            args.push_back(GetReturnValue(isolate, ipcSent));
            args.push_back(GetReturnValue(isolate, ipcReceived));
            args.push_back(GetReturnValue(isolate, signalsCount));
            args.push_back(GetReturnValue(isolate, voluntaryContextSwitches));
            args.push_back(GetReturnValue(isolate, involuntaryContextSwitches));
        }

    public:
        double userCPUTime;
        double systemCPUTime;
        double maxRSS;
        double sharedMemorySize;
        double unsharedDataSize;
        double unsharedStackSize;
        double minorPageFault;
        double majorPageFault;
        double swappedOut;
        double fsRead;
        double fsWrite;
        double ipcSent;
        double ipcReceived;
        double signalsCount;
        double voluntaryContextSwitches;
        double involuntaryContextSwitches;
    };

public:
    // process_base
    static result_t get_argv(v8::Local<v8::Array>& retVal);
    static result_t set_argv(v8::Local<v8::Array> newVal);
    static result_t get_execArgv(std::vector<exlib::string>& retVal);
    static result_t get_version(exlib::string& retVal);
    static result_t get_versions(obj_ptr<VersionsType>& retVal);
    static result_t get_features(v8::Local<v8::Object>& retVal);
    static result_t get_report(obj_ptr<ProcessReport_base>& retVal);
    static result_t get_execPath(exlib::string& retVal);
    static result_t get_env(v8::Local<v8::Object>& retVal);
    static result_t get_arch(exlib::string& retVal);
    static result_t get_platform(exlib::string& retVal);
    static result_t get_release(obj_ptr<ReleaseType>& retVal);
    static result_t get_pid(int32_t& retVal);
    static result_t get_ppid(int32_t& retVal);
    static result_t get_stdin(obj_ptr<Stream_base>& retVal);
    static result_t get_stdout(obj_ptr<Stream_base>& retVal);
    static result_t get_stderr(obj_ptr<Stream_base>& retVal);
    static result_t get_exitCode(int32_t& retVal);
    static result_t set_exitCode(int32_t newVal);
    static result_t umask(Union_umask_mask mask, int32_t& retVal);
    static result_t umask(int32_t& retVal);
    static result_t hrtime(std::vector<int64_t>& diff, std::vector<int64_t>& retVal);
    static result_t exit();
    static result_t exit(int32_t code);
    static result_t cwd(exlib::string& retVal);
    static result_t dlopen(v8::Local<v8::Object> module, exlib::string filename, int32_t flags);
    static result_t chdir(exlib::string directory);
    static result_t loadEnvFile(exlib::string path);
    static result_t uptime(double& retVal);
    static result_t cpuUsage(Options_process_cpuUsage_previousValue* previousValue, obj_ptr<CpuUsageType>& retVal);
    static result_t memoryUsage(obj_ptr<MemoryUsageType>& retVal);
    static result_t constrainedMemory(double& retVal);
    static result_t resourceUsage(obj_ptr<ResourceUsageType>& retVal);
    static result_t getActiveResourcesInfo(std::vector<exlib::string>& retVal);
    static result_t nextTick(v8::Local<v8::Function> func, OptArgs args);
    static result_t binding(exlib::string name, v8::Local<v8::Value>& retVal);
    static result_t getBuiltinModule(exlib::string id, v8::Local<v8::Value>& retVal);
    static result_t getgid(int32_t& retVal);
    static result_t getuid(int32_t& retVal);
    static result_t setgid(int32_t id);
    static result_t setuid(int32_t id);
    static result_t emitWarning(v8::Local<v8::Value> warning, EmitWarningOptions* options);
    static result_t emitWarning(v8::Local<v8::Value> warning, exlib::string type, exlib::string code);
    static result_t kill(int32_t pid, Union_kill_signal signal);
    static result_t get_connected(bool& retVal);
    static result_t disconnect();
    static result_t send(v8::Local<v8::Value> msg);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<process_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_get_argv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_argv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_execArgv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_version(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_versions(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_features(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_report(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_execPath(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_env(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_arch(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_platform(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_release(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_pid(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_ppid(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_stdin(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_stdout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_stderr(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_exitCode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_exitCode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_umask(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_hrtime(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_exit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_cwd(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_dlopen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_chdir(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_loadEnvFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_uptime(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_cpuUsage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_memoryUsage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_constrainedMemory(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_resourceUsage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getActiveResourcesInfo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_nextTick(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_binding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getBuiltinModule(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getgid(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getuid(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_setgid(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_setuid(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_emitWarning(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_kill(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_connected(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_disconnect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_send(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/ProcessReport.h"
#include "ifs/Stream.h"
#include "ifs/EmitWarningOptions.h"
#include "process.inl.h"
