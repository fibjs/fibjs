/*
 * ProcessReport.cpp
 *
 * process.report implementation: configuration, report object generation and
 * JSON file output.
 */

#include "object.h"
#include "ProcessReport.h"
#include "ifs/process.h"
#include "version.h"
#include <uv.h>
#include <ctime>
#include <cstdio>
#include <cerrno>
#include <cstring>
#include <string>
#include <vector>

#ifdef _WIN32
#include <direct.h>
#else
#include <sys/stat.h>
#endif

namespace fibjs {

static void set_prop(Isolate* isolate, v8::Local<v8::Object> obj,
    const char* key, v8::Local<v8::Value> value)
{
    obj->Set(isolate->context(), isolate->NewString(key), value).IsJust();
}

static void set_prop_str(Isolate* isolate, v8::Local<v8::Object> obj,
    const char* key, const exlib::string& value)
{
    set_prop(isolate, obj, key, isolate->NewString(value));
}

static void set_prop_bool(Isolate* isolate, v8::Local<v8::Object> obj,
    const char* key, bool value)
{
    set_prop(isolate, obj, key, value ? v8::True(isolate->m_isolate)
                                      : v8::False(isolate->m_isolate));
}

static void set_prop_num(Isolate* isolate, v8::Local<v8::Object> obj,
    const char* key, double value)
{
    set_prop(isolate, obj, key, v8::Number::New(isolate->m_isolate, value));
}

static exlib::string current_cwd()
{
    std::vector<char> buf(4096);
    size_t size = buf.size();
    if (uv_cwd(buf.data(), &size) != 0)
        return "";
    return exlib::string(buf.data(), size);
}

static exlib::string iso_time(const uv_timeval64_t& tv)
{
    time_t secs = (time_t)tv.tv_sec;
    struct tm tmv;
#ifdef _WIN32
    gmtime_s(&tmv, &secs);
#else
    gmtime_r(&secs, &tmv);
#endif
    char buf[64];
    strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &tmv);
    return exlib::string(buf);
}

static void make_directory(const exlib::string& path)
{
    if (path.empty())
        return;
#ifdef _WIN32
    _mkdir(path.c_str());
#else
    mkdir(path.c_str(), 0755);
#endif
}

static bool is_absolute_path(const exlib::string& path)
{
    if (path.empty())
        return false;
#ifdef _WIN32
    if (path.length() >= 2 && path[1] == ':')
        return true;
#endif
    return path[0] == '/' || path[0] == '\\';
}

static exlib::string join_path(const exlib::string& dir, const exlib::string& name)
{
    if (dir.empty())
        return name;
    if (dir.back() == '/' || dir.back() == '\\')
        return dir + name;
#ifdef _WIN32
    return dir + "\\" + name;
#else
    return dir + "/" + name;
#endif
}

static v8::Local<v8::Object> build_javascript_stack(Isolate* isolate,
    v8::Local<v8::Value> err)
{
    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Object> stack = v8::Object::New(isolate->m_isolate);
    v8::Local<v8::Array> frames = v8::Array::New(isolate->m_isolate);

    exlib::string message;
    if (!err.IsEmpty() && err->IsObject()) {
        v8::Local<v8::Object> err_obj = err.As<v8::Object>();
        v8::Local<v8::Value> v;
        if (err_obj->Get(context, isolate->NewString("message")).ToLocal(&v)
            && !v->IsNullOrUndefined())
            message = isolate->toString(v);

        if (err_obj->Get(context, isolate->NewString("stack")).ToLocal(&v)
            && !v->IsNullOrUndefined()) {
            exlib::string stack_text = isolate->toString(v);
            size_t pos = 0;
            uint32_t index = 0;
            while (pos <= stack_text.length()) {
                size_t end = stack_text.find('\n', pos);
                if (end == exlib::string::npos)
                    end = stack_text.length();
                exlib::string line = stack_text.substr(pos, end - pos);
                if (!line.empty() && line.back() == '\r')
                    line.pop_back();
                frames->Set(context, index++, isolate->NewString(line)).IsJust();
                if (end == stack_text.length())
                    break;
                pos = end + 1;
            }
        }

        v8::Local<v8::Value> code;
        if (err_obj->Get(context, isolate->NewString("code")).ToLocal(&code)
            && code->IsString()) {
            v8::Local<v8::Object> props = v8::Object::New(isolate->m_isolate);
            set_prop(isolate, props, "code", code);
            set_prop(isolate, stack, "errorProperties", props);
        }
    }

    set_prop_str(isolate, stack, "message", message);
    set_prop(isolate, stack, "stack", frames);
    return stack;
}

static v8::Local<v8::Object> build_javascript_heap(Isolate* isolate)
{
    v8::HeapStatistics hs;
    isolate->m_isolate->GetHeapStatistics(&hs);

    v8::Local<v8::Object> heap = v8::Object::New(isolate->m_isolate);
    set_prop_num(isolate, heap, "totalMemory", (double)hs.total_heap_size());
    set_prop_num(isolate, heap, "executableMemory", (double)hs.total_heap_size_executable());
    set_prop_num(isolate, heap, "totalCommittedMemory", (double)hs.total_physical_size());
    set_prop_num(isolate, heap, "availableMemory", (double)hs.total_available_size());
    set_prop_num(isolate, heap, "totalGlobalHandlesMemory", 0);
    set_prop_num(isolate, heap, "usedGlobalHandlesMemory", 0);
    set_prop_num(isolate, heap, "usedMemory", (double)hs.used_heap_size());
    set_prop_num(isolate, heap, "memoryLimit", (double)hs.heap_size_limit());
    set_prop_num(isolate, heap, "mallocedMemory", (double)hs.malloced_memory());
    set_prop_num(isolate, heap, "externalMemory", (double)hs.external_memory());
    set_prop_num(isolate, heap, "peakMallocedMemory", (double)hs.peak_malloced_memory());
    set_prop_num(isolate, heap, "nativeContextCount", (double)hs.number_of_native_contexts());
    set_prop_num(isolate, heap, "detachedContextCount", (double)hs.number_of_detached_contexts());
    set_prop_bool(isolate, heap, "doesZapGarbage", false);
    set_prop(isolate, heap, "heapSpaces", v8::Array::New(isolate->m_isolate));
    return heap;
}

static v8::Local<v8::Object> build_report_object(Isolate* isolate,
    bool excludeEnv, const char* trigger, const exlib::string& filename,
    v8::Local<v8::Value> err)
{
    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Object> report = v8::Object::New(isolate->m_isolate);

    uv_timeval64_t tv;
    uv_gettimeofday(&tv);
    int64_t now_ms = (int64_t)tv.tv_sec * 1000 + tv.tv_usec / 1000;

    v8::Local<v8::Object> header = v8::Object::New(isolate->m_isolate);
    set_prop_num(isolate, header, "reportVersion", 5);
    set_prop_str(isolate, header, "event", "JavaScript API");
    set_prop_str(isolate, header, "trigger", trigger);
    if (filename.empty())
        set_prop(isolate, header, "filename", v8::Null(isolate->m_isolate));
    else
        set_prop_str(isolate, header, "filename", filename);
    set_prop_str(isolate, header, "dumpEventTime", iso_time(tv));
    set_prop_str(isolate, header, "dumpEventTimeStamp", std::to_string(now_ms));
    set_prop_num(isolate, header, "processId", (double)uv_os_getpid());
    set_prop_num(isolate, header, "threadId", 0);
    set_prop_str(isolate, header, "cwd", current_cwd());

    v8::Local<v8::Array> argv;
    if (process_base::get_argv(argv).ok() && !argv.IsEmpty())
        set_prop(isolate, header, "commandLine", argv);

    exlib::string version;
    if (process_base::get_version(version).ok())
        set_prop_str(isolate, header, "nodejsVersion", version);
    set_prop_str(isolate, header, "fibjsVersion", fibjs_version);
    set_prop_num(isolate, header, "wordSize", (double)(sizeof(void*) * 8));

    exlib::string arch, platform;
    process_base::get_arch(arch);
    process_base::get_platform(platform);
    set_prop_str(isolate, header, "arch", arch);
    set_prop_str(isolate, header, "platform", platform);

    v8::Local<v8::Object> component_versions = v8::Object::New(isolate->m_isolate);
    obj_ptr<process_base::VersionsType> versions;
    if (process_base::get_versions(versions).ok() && versions)
        versions->to_value(isolate, component_versions);
    set_prop(isolate, header, "componentVersions", component_versions);

    v8::Local<v8::Object> release = v8::Object::New(isolate->m_isolate);
    obj_ptr<process_base::ReleaseType> release_info;
    if (process_base::get_release(release_info).ok() && release_info)
        release_info->to_value(isolate, release);
    set_prop(isolate, header, "release", release);

    uv_utsname_t uname;
    if (uv_os_uname(&uname) == 0) {
        set_prop_str(isolate, header, "osName", uname.sysname);
        set_prop_str(isolate, header, "osRelease", uname.release);
        set_prop_str(isolate, header, "osVersion", uname.version);
        set_prop_str(isolate, header, "osMachine", uname.machine);
    } else {
        set_prop_str(isolate, header, "osName", platform);
        set_prop_str(isolate, header, "osMachine", arch);
    }

    char host[256];
    size_t host_size = sizeof(host);
    if (uv_os_gethostname(host, &host_size) == 0)
        set_prop_str(isolate, header, "host", host);

    set_prop(isolate, report, "header", header);
    set_prop(isolate, report, "javascriptStack", build_javascript_stack(isolate, err));
    set_prop(isolate, report, "javascriptHeap", build_javascript_heap(isolate));
    set_prop(isolate, report, "nativeStack", v8::Array::New(isolate->m_isolate));

    v8::Local<v8::Object> resource_usage = v8::Object::New(isolate->m_isolate);
    obj_ptr<process_base::ResourceUsageType> usage;
    if (process_base::resourceUsage(usage).ok() && usage)
        usage->to_value(isolate, resource_usage);
    set_prop(isolate, report, "resourceUsage", resource_usage);

    set_prop(isolate, report, "libuv", v8::Array::New(isolate->m_isolate));
    set_prop(isolate, report, "workers", v8::Array::New(isolate->m_isolate));

    if (!excludeEnv) {
        v8::Local<v8::Object> env = v8::Object::New(isolate->m_isolate);
        uv_env_item_t* items = nullptr;
        int count = 0;
        if (uv_os_environ(&items, &count) == 0) {
            for (int i = 0; i < count; i++) {
                if (items[i].name && items[i].value)
                    set_prop_str(isolate, env, items[i].name, items[i].value);
            }
            uv_os_free_environ(items, count);
        }
        set_prop(isolate, report, "environmentVariables", env);
    } else {
        set_prop(isolate, report, "environmentVariables",
            v8::Object::New(isolate->m_isolate));
    }

    set_prop(isolate, report, "sharedObjects", v8::Array::New(isolate->m_isolate));
    return report;
}

result_t process_base::get_report(obj_ptr<ProcessReport_base>& retVal)
{
    static auto data = std::make_shared<ProcessReportData>();
    retVal = new ProcessReport(data);
    return result_t();
}

result_t ProcessReport::get_directory(exlib::string& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    retVal = m_data->directory;
    return result_t();
}

result_t ProcessReport::set_directory(exlib::string newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    m_data->directory = std::move(newVal);
    return result_t();
}

result_t ProcessReport::get_filename(exlib::string& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    retVal = m_data->filename;
    return result_t();
}

result_t ProcessReport::set_filename(exlib::string newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    m_data->filename = std::move(newVal);
    return result_t();
}

result_t ProcessReport::get_compact(bool& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    retVal = m_data->compact;
    return result_t();
}

result_t ProcessReport::set_compact(bool newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    m_data->compact = newVal;
    return result_t();
}

result_t ProcessReport::get_signal(exlib::string& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    retVal = m_data->signal;
    return result_t();
}

result_t ProcessReport::set_signal(exlib::string newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    m_data->signal = std::move(newVal);
    return result_t();
}

result_t ProcessReport::get_reportOnFatalError(bool& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    retVal = m_data->reportOnFatalError;
    return result_t();
}

result_t ProcessReport::set_reportOnFatalError(bool newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    m_data->reportOnFatalError = newVal;
    return result_t();
}

result_t ProcessReport::get_reportOnSignal(bool& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    retVal = m_data->reportOnSignal;
    return result_t();
}

result_t ProcessReport::set_reportOnSignal(bool newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    m_data->reportOnSignal = newVal;
    return result_t();
}

result_t ProcessReport::get_reportOnUncaughtException(bool& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    retVal = m_data->reportOnUncaughtException;
    return result_t();
}

result_t ProcessReport::set_reportOnUncaughtException(bool newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    m_data->reportOnUncaughtException = newVal;
    return result_t();
}

result_t ProcessReport::get_excludeNetwork(bool& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    retVal = m_data->excludeNetwork;
    return result_t();
}

result_t ProcessReport::set_excludeNetwork(bool newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    m_data->excludeNetwork = newVal;
    return result_t();
}

result_t ProcessReport::get_excludeEnv(bool& retVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    retVal = m_data->excludeEnv;
    return result_t();
}

result_t ProcessReport::set_excludeEnv(bool newVal)
{
    std::lock_guard<exlib::spinlock> lock(m_data->mutex);
    m_data->excludeEnv = newVal;
    return result_t();
}

result_t ProcessReport::getReport(v8::Local<v8::Value> err, v8::Local<v8::Value>& retVal)
{
    Isolate* isolate = Isolate::current();
    bool excludeEnv;
    {
        std::lock_guard<exlib::spinlock> lock(m_data->mutex);
        excludeEnv = m_data->excludeEnv;
    }
    retVal = build_report_object(isolate, excludeEnv, "GetReport", "", err);
    return result_t();
}

result_t ProcessReport::writeReport(exlib::string filename, v8::Local<v8::Value> err,
    exlib::string& retVal)
{
    Isolate* isolate = Isolate::current();

    exlib::string directory;
    exlib::string configured_filename;
    bool compact;
    bool excludeEnv;
    {
        std::lock_guard<exlib::spinlock> lock(m_data->mutex);
        directory = m_data->directory;
        configured_filename = m_data->filename;
        compact = m_data->compact;
        excludeEnv = m_data->excludeEnv;
    }

    if (filename.empty())
        filename = configured_filename;

    if (directory.empty())
        directory = current_cwd();

    if (filename.empty()) {
        uv_timeval64_t tv;
        uv_gettimeofday(&tv);
        int64_t now_ms = (int64_t)tv.tv_sec * 1000 + tv.tv_usec / 1000;
        filename = "report." + std::to_string(uv_os_getpid()) + "."
            + std::to_string(now_ms) + ".json";
    }

    exlib::string path = is_absolute_path(filename) ? filename
                                                    : join_path(directory, filename);
    if (!is_absolute_path(path))
        path = join_path(current_cwd(), path);

    size_t slash = path.find_last_of("/\\");
    if (slash != exlib::string::npos)
        make_directory(path.substr(0, slash));

    v8::Local<v8::Object> report = build_report_object(isolate, excludeEnv,
        "WriteReport", path, err);

    v8::Local<v8::String> json;
    if (compact)
        json = v8::JSON::Stringify(isolate->context(), report)
                   .FromMaybe(v8::Local<v8::String>());
    else
        json = v8::JSON::Stringify(isolate->context(), report,
                   isolate->NewString("  "))
                   .FromMaybe(v8::Local<v8::String>());

    if (json.IsEmpty())
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_message("process.report: failed to serialize report");

    exlib::string text = isolate->toString(json);
    if (!compact)
        text.append("\n");

    FILE* fp = fopen(path.c_str(), "wb");
    if (!fp)
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kError)
            .with_code("ERR_FS_FILE_WRITE")
            .with_message("process.report: failed to write report to '" + path + "': "
                + strerror(errno));

    size_t written = fwrite(text.data(), 1, text.length(), fp);
    bool ok = written == text.length();
    if (fclose(fp) != 0)
        ok = false;

    if (!ok)
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kError)
            .with_code("ERR_FS_FILE_WRITE")
            .with_message("process.report: failed to write report to '" + path + "'");

    retVal = path;
    return result_t();
}

} /* namespace fibjs */
