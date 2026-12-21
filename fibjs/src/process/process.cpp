/*
 * process.cpp
 *
 *  Created on: Sep 19, 2012
 *      Author: lion
 */

#include "object.h"
#include "version.h"
#include "ifs/process.h"
#include "ifs/os.h"
#include "ifs/global.h"
#include "ifs/util.h"
#include "Fiber.h"
#include "EventEmitter.h"
#include "UVStream.h"
#include "BufferedStream.h"
#include "ChildProcess.h"
#include "SandBox.h"
#include "Worker.h"
#include "process_signal.h"
#include <algorithm>
#include <vector>
#include <signal.h>
#include "options.h"

#ifdef _WIN32
#include <psapi.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <io.h>

#include "utf8.h"
#else

#include <unistd.h>
#include <pthread.h>
#include "editline/include/editline.h"
#include "errhelp.h"

#define _fileno fileno
inline int32_t _umask(int32_t m)
{
    return ::umask(m);
}

#endif

namespace fibjs {

extern exlib::string s_root;

DECLARE_MODULE_WITH_CONSTRUCTOR_EX(process, process);

RootModule_process::RootModule_process()
{
    ClassData& cd = process_base::class_info().data();

    char buffer[16];
    size_t sz = sizeof(buffer);
    if (uv_os_getenv("NODE_CHANNEL_FD", buffer, &sz)) {
        cd.mc -= 2;
        cd.pc--;
    }
}

std::vector<char*> s_argv;
static std::vector<char*> s_start_argv;

void init_start_argv(int32_t argc, char** argv)
{
    int32_t i;

    s_start_argv.resize(argc);
    for (i = 0; i < argc; i++)
        s_start_argv[i] = argv[i];
}

void init_argv(int32_t argc, char** argv)
{
    int32_t i, j;

    s_argv.resize(argc);
    for (i = 0; i < argc; i++)
        s_argv[i] = argv[i];

    int32_t df = 0;

    for (i = 0; i < (int32_t)s_start_argv.size(); i++) {
        char* arg = s_start_argv[i];

        if (df)
            s_start_argv[i - df] = arg;

        for (j = 0; j < argc; j++)
            if (arg == argv[j]) {
                df++;
                break;
            }
    }

    if (df)
        s_start_argv.resize(s_start_argv.size() - df);
}

result_t process_base::get_argv(v8::Local<v8::Array>& retVal)
{
    Isolate* isolate = Isolate::current();

    if (isolate->m_argv.IsEmpty()) {
        v8::Local<v8::Context> context = isolate->context();
        v8::Local<v8::Array> args = v8::Array::New(isolate->m_isolate, (int32_t)s_argv.size());

        for (int32_t i = 0; i < (int32_t)s_argv.size(); i++)
            args->Set(context, i, isolate->NewString(s_argv[i])).IsJust();

        isolate->m_argv.Reset(isolate->m_isolate, args);
    }

    retVal = isolate->m_argv.Get(isolate->m_isolate);

    return result_t();
}

result_t process_base::set_argv(v8::Local<v8::Array> newVal)
{
    Isolate* isolate = Isolate::current();
    isolate->m_argv.Reset(isolate->m_isolate, newVal);
    return result_t();
}

result_t process_base::get_execArgv(std::vector<exlib::string>& retVal)
{
    int32_t i;

    for (i = 0; i < (int32_t)s_start_argv.size(); i++)
        retVal.push_back(s_start_argv[i]);

    return result_t();
}

result_t process_base::get_version(exlib::string& retVal)
{
    retVal.assign(1, 'v');
    retVal.append(fibjs_version);
    return result_t();
}

result_t process_base::get_versions(obj_ptr<VersionsType>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Object> info;

    // buildInfo owns the per-isolate cache and reports the embedded modules
    result_t hr = util_base::buildInfo(info);
    if (hr.failed())
        return hr;

    obj_ptr<VersionsType> o = new VersionsType();

    // A field this build does not report stays unset (git is release-only,
    // clang/gcc/msvc and musl depend on the toolchain, debug on the build
    // type): a defaulted record field is std::optional and to_value omits it.
    auto read_string = [&](const char* key, std::optional<exlib::string>& out) -> result_t {
        result_t r = GetConfigValue(info, key, out);
        return r.is_param_missing() ? result_t() : r;
    };
    auto read_bool = [&](const char* key, std::optional<bool>& out) -> result_t {
        result_t r = GetConfigValue(info, key, out);
        return r.is_param_missing() ? result_t() : r;
    };

    std::optional<exlib::string> str;

#define READ_VERSION_STRING(field)                                  \
    do {                                                            \
        str.reset();                                                \
        if ((hr = read_string(#field, str)).failed())               \
            return hr;                                              \
    } while (0)

    READ_VERSION_STRING(fibjs);
    o->fibjs = str.value_or("");
    READ_VERSION_STRING(node);
    o->node = str.value_or("");
    READ_VERSION_STRING(platform);
    o->platform = str.value_or("");
    READ_VERSION_STRING(arch);
    o->arch = str.value_or("");
    READ_VERSION_STRING(date);
    o->date = str.value_or("");
    READ_VERSION_STRING(modules);
    o->modules = str.value_or("");

    READ_VERSION_STRING(git);
    o->git = std::move(str);
    READ_VERSION_STRING(clang);
    o->clang = std::move(str);
    READ_VERSION_STRING(gcc);
    o->gcc = std::move(str);
    READ_VERSION_STRING(msvc);
    o->msvc = std::move(str);

#undef READ_VERSION_STRING

    if ((hr = read_bool("musl", o->musl)).failed()) return hr;
    if ((hr = read_bool("debug", o->debug)).failed()) return hr;

    int32_t napi = 0;
    hr = GetConfigValue(info, "napi", napi);
    if (hr.failed() && !hr.is_param_missing())
        return hr;
    o->napi = napi;

    v8::Local<v8::Value> vender;
    if ((hr = GetConfigValue(info, "vender", vender)).failed())
        return hr;
    o->vender = vender.As<v8::Object>();

    if (vender->IsObject()) {
        v8::Local<v8::Object> vender_obj = vender.As<v8::Object>();

        // vender is a plain object nested in buildInfo; read its string
        // fields directly instead of going through GetConfigValue's record
        // loader (the keys are flat and all optional).
        auto read_vender = [&](const char* key, std::optional<exlib::string>& out) -> result_t {
            v8::Local<v8::Value> value;
            if (!vender_obj->Get(isolate->context(), isolate->NewString(key)).ToLocal(&value))
                return result_t();
            if (!value->IsString())
                return result_t();
            out = isolate->toString(value);
            return result_t();
        };

        std::optional<exlib::string> v;
#define COPY_VENDER(field)                                    \
    do {                                                      \
        v.reset();                                            \
        if ((hr = read_vender(#field, v)).failed())           \
            return hr;                                        \
        if (v.has_value())                                    \
            o->field = std::move(v);                          \
    } while (0)

#define COPY_VENDER_REQUIRED(field)                           \
    do {                                                      \
        v.reset();                                            \
        if ((hr = read_vender(#field, v)).failed())           \
            return hr;                                        \
        o->field = v.value_or("");                            \
    } while (0)

        COPY_VENDER_REQUIRED(v8);
        COPY_VENDER_REQUIRED(uv);
        COPY_VENDER_REQUIRED(openssl);
        COPY_VENDER_REQUIRED(zlib);
        COPY_VENDER_REQUIRED(icu);
        COPY_VENDER_REQUIRED(sqlite);
        COPY_VENDER_REQUIRED(unicode);
        COPY_VENDER_REQUIRED(expat);
        COPY_VENDER_REQUIRED(msgpack);
        COPY_VENDER_REQUIRED(pcre2);
        COPY_VENDER_REQUIRED(ev);

        COPY_VENDER(electron);
        COPY_VENDER(bun);
        COPY_VENDER(deno);
        COPY_VENDER(chrome);
        COPY_VENDER(nw);
        COPY_VENDER(ares);
        COPY_VENDER(llhttp);
        COPY_VENDER(undici);
        COPY_VENDER(nghttp2);
        COPY_VENDER(zstd);
        COPY_VENDER(brotli);

#undef COPY_VENDER
#undef COPY_VENDER_REQUIRED
    }

    if ((hr = GetConfigValue(info, "builtins", o->builtins)).failed())
        return hr;

    retVal = o;
    return result_t();
}

// process.features: the capability probe Node.js exposes. The keys and their
// types follow Node.js's own test (test/parallel/test-process-features.js) so a
// probe written as `'x' in process.features` never throws; a capability this
// build does not offer reads false instead of being absent, which keeps the
// object shape stable across builds.
//
// Node.js hands out the same object on every read, so the result is built once
// per isolate and cached.
result_t process_base::get_features(v8::Local<v8::Object>& retVal)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    if (!isolate->m_features.IsEmpty()) {
        retVal = isolate->m_features.Get(isolate->m_isolate);
        return result_t();
    }

    if (retVal.IsEmpty())
        retVal = v8::Object::New(isolate->m_isolate);

    obj_ptr<NObject> features = new NObject();

    // fibjs has no inspector frontend and no --inspect switch, so nothing can
    // attach to the isolate.
    features->add("inspector", false);
    // build type, the same flag versions.debug reports
#ifdef NDEBUG
    features->add("debug", false);
#else
    features->add("debug", true);
#endif
    // the event loop is libuv's
    features->add("uv", true);
    // the bundled libuv is built with IPv6 support and the socket layer accepts
    // IPv6 addresses
    features->add("ipv6", true);
    // ALPN, SNI and TLS itself are implemented on top of the bundled OpenSSL,
    // which is OpenSSL proper rather than BoringSSL; OCSP stapling is not
    // exposed by the tls module yet.
    features->add("tls_alpn", true);
    features->add("tls_sni", true);
    features->add("tls_ocsp", false);
    features->add("tls", true);
    features->add("openssl_is_boringssl", false);
    // Datagram TLS and QUIC are not implemented
    features->add("dtls", false);
    features->add("quic", false);
    // the embedded modules are compiled once and cached by the sandbox
    features->add("cached_builtins", true);
    // require() loads an ES module too (cjs_Loader falls back to the ESM loader)
    features->add("require_module", true);
    // the loader compiles TypeScript sources up front: enums, namespaces and
    // parameter properties are transformed, not just stripped
    features->add("typescript", "transform");
    // a single executable application carries its payload as a postject
    // resource; Runtime::start records that decision in g_is_sea, so every
    // isolate of this process reports the same answer.
    features->add("sea", g_is_sea);

    result_t hr = features->valueOf(retVal);
    if (hr.failed())
        return hr;

    isolate->m_features.Reset(isolate->m_isolate, retVal);
    return result_t();
}

result_t process_base::get_exitCode(int32_t& retVal)
{
    retVal = Isolate::current()->m_exitCode;
    return result_t();
}

result_t process_base::set_exitCode(int32_t newVal)
{
    Isolate::current()->m_exitCode = newVal;
    return result_t();
}

result_t process_base::umask(Union_umask_mask mask, int32_t& retVal)
{
    // a string mask is an octal number (e.g. "0664"), a numeric mask is the
    // value itself
    if (std::holds_alternative<exlib::string>(mask)) {
        exlib::string str = std::get<exlib::string>(mask);
        int oct = 0;

        for (size_t i = 0; i < str.length(); i++) {
            char c = str[i];

            if (c > '7' || c < '0')
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("process: invalid octal string");

            oct *= 8;
            oct += c - '0';
        }

        retVal = _umask(oct);
        return result_t();
    }

    retVal = _umask(std::get<int32_t>(mask));
    return result_t();
}

result_t process_base::umask(int32_t& retVal)
{
    int32_t old = _umask(0);
    retVal = old;
    _umask(old);
    return result_t();
}

#define NANOS_PER_SEC 1000000000LL
#define MICROS_PER_SEC 1e6

result_t process_base::hrtime(std::vector<int64_t>& diff, std::vector<int64_t>& retVal)
{
    uint64_t t = uv_hrtime();

    if (diff.size() == 2) {
        uint64_t seconds = (uint64_t)diff[0];
        uint64_t nanos = (uint64_t)diff[1];
        t -= (seconds * NANOS_PER_SEC) + nanos;
    } else if (!diff.empty()) {
        // Node rejects a diff that is not a two-element tuple instead of
        // silently ignoring it, so a mistyped argument cannot turn into a
        // plausible-looking but wrong reading.
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError)
            .with_code("ERR_OUT_OF_RANGE")
            .with_message("The value of \"time\" is out of range. It must be an Array of two numbers.");
    }

    retVal.push_back((int64_t)(t / NANOS_PER_SEC));
    retVal.push_back((int64_t)(t % NANOS_PER_SEC));

    return result_t();
}

result_t process_base::get_execPath(exlib::string& retVal)
{
    char buf[1024] = "";
    size_t size = sizeof(buf);

    int32_t ret = uv_exepath(buf, &size);
    if (ret < 0)
        return result_t::from_system(ret);

    retVal = buf;

    return result_t();
}

result_t process_base::get_arch(exlib::string& retVal)
{
    return os_base::arch(retVal);
}

result_t process_base::get_platform(exlib::string& retVal)
{
    return os_base::platform(retVal);
}

result_t process_base::get_release(obj_ptr<ReleaseType>& retVal)
{
    retVal = new ReleaseType();
    retVal->name = "node";
    retVal->sourceUrl = "https://github.com/fibjs/fibjs";
    retVal->venderUrl = "https://github.com/fibjs/fibjs_vender";
    return result_t();
}

result_t process_base::get_pid(int32_t& retVal)
{
    retVal = uv_os_getpid();
    return result_t();
}

result_t process_base::get_ppid(int32_t& retVal)
{
    retVal = uv_os_getppid();
    return result_t();
}

result_t process_base::get_stdin(obj_ptr<Stream_base>& retVal)
{
    Isolate::current()->get_stdin(retVal);

    return result_t();
}

result_t process_base::get_stdout(obj_ptr<Stream_base>& retVal)
{
    Isolate::current()->get_stdout(retVal);

    return result_t();
}

result_t process_base::get_stderr(obj_ptr<Stream_base>& retVal)
{
    Isolate::current()->get_stderr(retVal);

    return result_t();
}

extern bool g_in_readline;

result_t process_base::exit()
{
    Isolate* isolate = Isolate::current();
    int32_t code = isolate->m_exitCode;

    // Node 语义：worker 内的 process.exit() 只结束该 worker 线程，不退出整个进程。
    // 交给 Worker 的自我退出路径：置终止态 → 关 parentPort → 停 holder → 中断本 isolate 的 JS，
    // 之后 isolate 自然 idle → onIsolateIdle(code) → 父侧收到 exit 事件（code 为传入值）。
    if (isolate->m_parent_worker) {
        worker_exit_from_inside(isolate, code);

        return result_t();
    }

    isolate->Ref();

    if (!isolate->is_terminating() && !isolate->m_isolate->IsExecutionTerminating()) {
        v8::Local<v8::Object> processModule = class_info().getModule(isolate);
        if (!processModule.IsEmpty()) {
            v8::Local<v8::Value> v = v8::Number::New(isolate->m_isolate, code);
            bool r;

            emit_js_object(isolate, processModule, "exit", &v, 1, r);
        }
    }

    flushLog();

    if (g_cov != nullptr && isolate->m_id == 1) {
        WriteLcovData(isolate->m_isolate, g_cov);
    }

#ifdef _WIN32
    TerminateProcess(GetCurrentProcess(), code);
#else
    if (g_in_readline && isatty(_fileno(stdin)))
        rl_deprep_terminal();
    ::_exit(code);
#endif

    return result_t();
}

result_t process_base::exit(int32_t code)
{
    Isolate* isolate = Isolate::current();
    isolate->m_exitCode = code;
    return process_base::exit();
}

result_t process_base::cpuUsage(Options_process_cpuUsage_previousValue* previousValue, obj_ptr<CpuUsageType>& retVal)
{
    uv_rusage_t rusage;
    double _user = 0, _system = 0;

    int err = uv_getrusage(&rusage);
    if (err)
        return result_t(err);

    _user = MICROS_PER_SEC * rusage.ru_utime.tv_sec + rusage.ru_utime.tv_usec - previousValue->user.value();
    _system = MICROS_PER_SEC * rusage.ru_stime.tv_sec + rusage.ru_stime.tv_usec - previousValue->system.value();

    retVal = new CpuUsageType();
    retVal->user = _user;
    retVal->system = _system;

    return result_t();
}

result_t process_base::resourceUsage(obj_ptr<ResourceUsageType>& retVal)
{
    uv_rusage_t rusage;

    int err = uv_getrusage(&rusage);
    if (err)
        return result_t(err);

    retVal = new ResourceUsageType();
    retVal->userCPUTime = (double)(MICROS_PER_SEC * rusage.ru_utime.tv_sec + rusage.ru_utime.tv_usec);
    retVal->systemCPUTime = (double)(MICROS_PER_SEC * rusage.ru_stime.tv_sec + rusage.ru_stime.tv_usec);
    retVal->maxRSS = (double)rusage.ru_maxrss;
    retVal->sharedMemorySize = (double)rusage.ru_ixrss;
    retVal->unsharedDataSize = (double)rusage.ru_idrss;
    retVal->unsharedStackSize = (double)rusage.ru_isrss;
    retVal->minorPageFault = (double)rusage.ru_minflt;
    retVal->majorPageFault = (double)rusage.ru_majflt;
    retVal->swappedOut = (double)rusage.ru_nswap;
    retVal->fsRead = (double)rusage.ru_inblock;
    retVal->fsWrite = (double)rusage.ru_oublock;
    retVal->ipcSent = (double)rusage.ru_msgsnd;
    retVal->ipcReceived = (double)rusage.ru_msgrcv;
    retVal->signalsCount = (double)rusage.ru_nsignals;
    retVal->voluntaryContextSwitches = (double)rusage.ru_nvcsw;
    retVal->involuntaryContextSwitches = (double)rusage.ru_nivcsw;

    return result_t();
}

extern exlib::atomic g_ExtStringCount;

result_t process_base::getActiveResourcesInfo(std::vector<exlib::string>& retVal)
{
    Isolate* isolate = Isolate::current();

    // Resources first, then the parked waits as `waiter:<type>`: a wait is not
    // a holder (it can keep the process alive without owning an isolate
    // reference), so leaving it out made the list disagree with the state the
    // teardown sees. Sorted as a whole so two snapshots can be diffed.
    isolate->snapshot_live_resources(retVal);
    isolate->snapshot_waits(retVal);
    std::sort(retVal.begin(), retVal.end());

    return result_t();
}

result_t process_base::memoryUsage(obj_ptr<MemoryUsageType>& retVal)
{
    Isolate* isolate = Isolate::current();

    size_t rss;
    int32_t ret = uv_resident_set_memory(&rss);
    if (ret < 0)
        return result_t::from_system(ret);

    v8::HeapStatistics v8_heap_stats;
    isolate->m_isolate->GetHeapStatistics(&v8_heap_stats);

    v8::Local<v8::Object> objs;
    object_base::class_info().dump(objs);
    if (objs.IsEmpty())
        objs = v8::Object::New(isolate->m_isolate);

    retVal = new MemoryUsageType();
    retVal->rss = (double)rss;
    retVal->heapTotal = (double)v8_heap_stats.total_heap_size();
    retVal->heapUsed = (double)v8_heap_stats.used_heap_size();
    retVal->external = (double)v8_heap_stats.external_memory();
    retVal->nativeObjects = objs;
    retVal->ExtStrings = (double)g_ExtStringCount.value();

    return result_t();
}

result_t process_base::uptime(double& retVal)
{
    int32_t ret = uv_uptime(&retVal);
    if (ret < 0)
        return result_t::from_system(ret);
    return result_t();
}

result_t process_base::constrainedMemory(double& retVal)
{
    uint64_t limit = uv_get_constrained_memory();

    // A cgroup with no limit configured holds the "unlimited" sentinel
    // (0x7FFFFFFFFFFFF000 on cgroup v1) and 0 means the limit could not be read
    // at all. Neither is a limit, so both report "no constraint" the way Node.js
    // does: 2^64, the largest value a double represents exactly. A finite limit
    // stays a whole number of bytes, which a double holds up to 2^53.
    if (limit == 0 || limit >= (uint64_t)0x7FFFFFFFFFFFF000ULL)
        retVal = 18446744073709551616.0;
    else
        retVal = (double)limit;

    return result_t();
}

static exlib::string s_cwd;
static exlib::spinlock s_cwd_lock;

result_t process_base::cwd(exlib::string& retVal)
{
    s_cwd_lock.lock();
    if (s_cwd.empty()) {
        char buf[1024] = "";
        size_t size = sizeof(buf);

        if (uv_cwd(buf, &size)) {
            s_cwd_lock.unlock();
            return LastError("uv_cwd");
        }

        s_cwd = buf;
    }
    retVal = s_cwd;
    s_cwd_lock.unlock();
    return result_t();
}

result_t process_base::chdir(exlib::string directory)
{
    if (uv_chdir(directory.c_str()))
        return LastError("chdir");

    s_cwd_lock.lock();
    s_cwd.clear();
    s_cwd_lock.unlock();

    return result_t();
}

result_t process_base::nextTick(v8::Local<v8::Function> func, OptArgs args)
{
    obj_ptr<Fiber_base> retVal;
    Isolate* isolate = Isolate::current(func);
    return JSFiber::New(func, args, retVal, isolate->m_microtaskDepth == 0);
}

result_t process_base::binding(exlib::string name, v8::Local<v8::Value>& retVal)
{
    Isolate* isolate = Isolate::current();

    if (name == "EventEmitter")
        retVal = EventEmitter_base::class_info().getModule(isolate);
    else if (name == "Buffer")
        retVal = Buffer_base::class_info().getModule(isolate);
    else {
        RootModule* pModule = RootModule::g_root;

        while (pModule)
            if (name == pModule->name()) {
                retVal = pModule->getModule(isolate);
                break;
            } else
                pModule = pModule->m_next;
    }

    return result_t();
}

static RootModule* findNativeModule(exlib::string name)
{
    RootModule* pModule = RootModule::g_root;

    while (pModule) {
        if (name == pModule->name())
            return pModule;
        pModule = pModule->m_next;
    }

    return NULL;
}

static bool isBuiltinModuleName(Isolate* isolate, exlib::string name)
{
    const char* q = name.c_str();
    size_t len = name.length();

    // Native builtin modules such as "path" or "fs", plus the "buffer" module
    if (findNativeModule(name) || name == "buffer")
        return true;

    // Modules created by the sandbox itself instead of a native module:
    // "module" is built by SandBox::initModule, the sub-path modules by
    // SandBox::addBuiltinModules
    if (name == "module" || name == "assert/strict" || name == "util/types" ||
        name == "path/posix" || name == "path/win32")
        return true;

    // "<native>/promises" sub-path modules. A native module exposing a promise
    // flavored module object, such as "fs/promises" or "dns/promises", qualifies.
    if (len > 9 && !qstrcmp(q + len - 9, "/promises")) {
        RootModule* pModule = findNativeModule(exlib::string(q, len - 9));
        if (pModule) {
            v8::Local<v8::Object> mod = pModule->getModule(isolate);
            v8::Local<v8::Context> context = isolate->context();
            v8::Local<v8::Value> promises = mod->Get(context, isolate->NewString("promises"))
                                                .FromMaybe(v8::Local<v8::Value>());
            if (!promises.IsEmpty() && promises->IsObject())
                return true;
        }
    }

    // Embedded JS builtin modules such as "stream", "readline/promises" or
    // "timers/promises", except internal ones
    for (intptr_t i = 0; opt_tools[i].name; i++)
        if (opt_tool_module_name_eq(opt_tools[i].name, q))
            return is_user_opt_tool(opt_tools[i].name);

    return false;
}

result_t process_base::getBuiltinModule(exlib::string id, v8::Local<v8::Value>& retVal)
{
    Isolate* isolate = Isolate::current();

    // Builtin module ids may be given with or without the "node:" prefix,
    // "fibjs:" is accepted as well for symmetry with require()
    // NOTE: must not assign from a pointer into the string itself (aliasing),
    // use substr() to build the stripped copy.
    exlib::string name = id;
    if (!qstrcmp(name.c_str(), "node:", 5))
        name = name.substr(5);
    else if (!qstrcmp(name.c_str(), "fibjs:", 6))
        name = name.substr(6);

    // Not a builtin module, return undefined instead of throwing
    if (!isBuiltinModuleName(isolate, name))
        return result_t();

    if (!isolate->m_topSandbox)
        return result_t();

    // Resolve through the top-level sandbox so that the returned module object
    // is identical to the one returned by require(id)
    return isolate->m_topSandbox->require(id, s_root, retVal, true);
}

result_t process_base::emitWarning(v8::Local<v8::Value> warning, EmitWarningOptions* options)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    if (warning->IsString() || warning->IsStringObject()) {
        v8::Local<v8::String> msg = warning->ToString(context).FromMaybe(v8::Local<v8::String>());
        if (msg.IsEmpty())
            return result_t::type_mismatch();
        warning = v8::Exception::Error(msg);
    } else if (!warning->IsNativeError())
        return result_t::bad_vartype();
    v8::Local<v8::Object> opts = warning.As<v8::Object>();
    if (opts.IsEmpty())
        return result_t::bad_vartype();

    exlib::string type("Warning");
    if (options != nullptr && options->type)
        type = *options->type;
    opts->Set(context, isolate->NewString("name"), isolate->NewString(type)).IsJust();

    if (options != nullptr && options->code)
        opts->Set(context, isolate->NewString("code"), isolate->NewString(*options->code)).IsJust();

    if (options != nullptr && options->detail)
        opts->Set(context, isolate->NewString("detail"), isolate->NewString(*options->detail)).IsJust();

    v8::Local<v8::Value> v = opts;
    post_js_object(isolate, class_info().getModule(isolate), "warning", &v, 1);

    return result_t();
}

result_t process_base::emitWarning(v8::Local<v8::Value> warning, exlib::string type, exlib::string code)
{
    Isolate* isolate = Isolate::current();
    v8::Local<v8::Context> context = isolate->context();

    if (warning->IsString() || warning->IsStringObject()) {
        v8::Local<v8::String> msg = warning->ToString(context).FromMaybe(v8::Local<v8::String>());
        if (msg.IsEmpty())
            return result_t::type_mismatch();
        warning = v8::Exception::Error(msg);
    } else if (!warning->IsNativeError())
        return result_t::bad_vartype();
    v8::Local<v8::Object> opts = warning.As<v8::Object>();
    if (opts.IsEmpty())
        return result_t::bad_vartype();

    opts->Set(context, isolate->NewString("name"), isolate->NewString(type)).IsJust();
    opts->Set(context, isolate->NewString("code"), isolate->NewString(code)).IsJust();

    v8::Local<v8::Value> v = opts;
    post_js_object(isolate, class_info().getModule(isolate), "warning", &v, 1);

    return result_t();
}

result_t process_base::getgid(int32_t& retVal)
{
#ifndef _WIN32
    retVal = ::getgid();
#else
    retVal = 0;
#endif
    return result_t();
}

result_t process_base::getuid(int32_t& retVal)
{
#ifndef _WIN32
    retVal = ::getuid();
#else
    retVal = 0;
#endif
    return result_t();
}

result_t process_base::setgid(int32_t id)
{
#ifndef _WIN32
    ::setgid(id);
#endif
    return result_t();
}

result_t process_base::setuid(int32_t id)
{
#ifndef _WIN32
    ::setuid(id);
#endif
    return result_t();
}

result_t process_base::get_connected(bool& retVal)
{
    Isolate* isolate = Isolate::current();

    retVal = !!isolate->m_channel;

    return result_t();
}

result_t process_base::disconnect()
{
    Isolate* isolate = Isolate::current();

    if (!isolate->m_channel)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_IPC_DISCONNECTED").with_message("process: IPC channel is already disconnected.");

    obj_ptr<Stream_base> _channel = isolate->m_channel;
    isolate->m_channel.Release();

    bool r;

    emit_js_object(isolate, process_base::class_info().getModule(isolate), "disconnect", NULL, 0, r);

    _channel->ac_close();

    return result_t();
}

result_t process_base::send(v8::Local<v8::Value> msg)
{
    Isolate* isolate = Isolate::current();

    if (!isolate->m_channel)
        return errhelp::closed("ERR_IPC_CHANNEL_CLOSED", "process.send: IPC channel is not available.");

    return ChildProcess::Ipc::send(isolate->m_channel, msg, isolate->m_ipc_serialization != 0);
}

static int32_t sig_name_to_number(exlib::string signal)
{
#ifdef SIGHUP
    if (signal == "SIGHUP")
        return SIGHUP;
#endif
#ifdef SIGINT
    if (signal == "SIGINT")
        return SIGINT;
#endif
#ifdef SIGQUIT
    if (signal == "SIGQUIT")
        return SIGQUIT;
#endif
#ifdef SIGILL
    if (signal == "SIGILL")
        return SIGILL;
#endif
#ifdef SIGTRAP
    if (signal == "SIGTRAP")
        return SIGTRAP;
#endif
#ifdef SIGABRT
    if (signal == "SIGABRT")
        return SIGABRT;
#endif
#ifdef SIGIOT
    if (signal == "SIGIOT")
        return SIGIOT;
#endif
#ifdef SIGFPE
    if (signal == "SIGFPE")
        return SIGFPE;
#endif
#ifdef SIGKILL
    if (signal == "SIGKILL")
        return SIGKILL;
#endif
#ifdef SIGBUS
    if (signal == "SIGBUS")
        return SIGBUS;
#endif
#ifdef SIGSEGV
    if (signal == "SIGSEGV")
        return SIGSEGV;
#endif
#ifdef SIGSYS
    if (signal == "SIGSYS")
        return SIGSYS;
#endif
#ifdef SIGPIPE
    if (signal == "SIGPIPE")
        return SIGPIPE;
#endif
#ifdef SIGALRM
    if (signal == "SIGALRM")
        return SIGALRM;
#endif
#ifdef SIGTERM
    if (signal == "SIGTERM")
        return SIGTERM;
#endif
#ifdef SIGURG
    if (signal == "SIGURG")
        return SIGURG;
#endif
#ifdef SIGSTOP
    if (signal == "SIGSTOP")
        return SIGSTOP;
#endif
#ifdef SIGTSTP
    if (signal == "SIGTSTP")
        return SIGTSTP;
#endif
#ifdef SIGCONT
    if (signal == "SIGCONT")
        return SIGCONT;
#endif
#ifdef SIGCHLD
    if (signal == "SIGCHLD")
        return SIGCHLD;
#endif
#ifdef SIGTTIN
    if (signal == "SIGTTIN")
        return SIGTTIN;
#endif
#ifdef SIGTTOU
    if (signal == "SIGTTOU")
        return SIGTTOU;
#endif
#ifdef SIGIO
    if (signal == "SIGIO")
        return SIGIO;
#endif
#ifdef SIGXCPU
    if (signal == "SIGXCPU")
        return SIGXCPU;
#endif
#ifdef SIGXFSZ
    if (signal == "SIGXFSZ")
        return SIGXFSZ;
#endif
#ifdef SIGVTALRM
    if (signal == "SIGVTALRM")
        return SIGVTALRM;
#endif
#ifdef SIGPROF
    if (signal == "SIGPROF")
        return SIGPROF;
#endif
#ifdef SIGWINCH
    if (signal == "SIGWINCH")
        return SIGWINCH;
#endif
#ifdef SIGINFO
    if (signal == "SIGINFO")
        return SIGINFO;
#endif
#ifdef SIGUSR1
    if (signal == "SIGUSR1")
        return SIGUSR1;
#endif
#ifdef SIGUSR2
    if (signal == "SIGUSR2")
        return SIGUSR2;
#endif
    return -1;
}

// the numeric form: the merged entry dispatches here, and so does the signal
// name form after parsing
static result_t kill_numeric(int32_t pid, int32_t signal)
{
    // A termination signal sent to ourselves is remembered before the syscall:
    // the kernel may deliver it to another thread, which races with the last
    // lines of the program (`process.kill(process.pid, "SIGTERM")` used to end
    // as a clean exit(0) most of the time).
    if ((pid == 0 || pid == uv_os_getpid()) && (signal == SIGINT || signal == SIGTERM))
        process_signal_note(signal);

#ifndef _WIN32
#ifdef SIGKILL
    // SIGKILL cannot be caught or blocked, but a process-directed kill() may
    // still select another thread for delivery: the JS thread then runs on to
    // the end of the script and exits(0) before the signal lands (observed on
    // the iOS simulator). Direct it at the calling thread and wait for the
    // kernel to act on it, so a self kill always ends by signal death.
    if (pid == uv_os_getpid() && signal == SIGKILL) {
        if (pthread_kill(pthread_self(), SIGKILL) == 0) {
            for (;;)
                pause();
        }
    }
#endif
#endif

    int err = uv_kill(pid, signal);
    if (err)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_PROCESS_KILL").with_message("process: kill failed with error: " + exlib::string(uv_strerror(err)));

    return result_t();
}

result_t process_base::kill(int32_t pid, Union_kill_signal signal)
{
    if (std::holds_alternative<int32_t>(signal))
        return kill_numeric(pid, std::get<int32_t>(signal));

    exlib::string name = std::get<exlib::string>(signal);
    int32_t signo = sig_name_to_number(name);
    if (signo < 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_UNKNOWN_SIGNAL").with_message("process: Unknown signal: " + name);

    return kill_numeric(pid, signo);
}

}
