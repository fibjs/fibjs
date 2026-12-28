/*
 * SandBox_file.cpp
 *
 *  Created on: Jun 7, 2017
 *      Author: lion
 */

#include "object.h"
#include "SandBox.h"
#include "ifs/encoding.h"
#include "ifs/fs.h"
#include "ifs/url.h"
#include "ifs/util.h"
#include "Event.h"
#include "path.h"
#include "Stat.h"
#include "Buffer.h"
#include "options.h"
#include "AsyncUV.h"
#include "loaders/loaders.h"

namespace fibjs {

// Lightweight file type check without creating Stat object
// Returns: 0 = regular file, 1 = directory, -1 = not found/error
static inline int32_t file_type_uncached(const char* path)
{
    // Zip virtual paths (containing '$') are always treated as files
    // since zip doesn't support directory checks
    if (strchr(path, '$') != nullptr)
        return 0;

#ifdef _WIN32
    // Windows 上必须走 uv_fs_stat：裸 ::stat 按 ANSI 代码页解释窄路径，
    // 非 ASCII 路径会误判为“不存在”（2b2b5e593 引入的回归）。
    AutoReq req;
    int32_t ret = uv_fs_stat(NULL, &req, path, NULL);
    if (ret < 0)
        return -1;
    if (S_ISDIR(req.statbuf.st_mode))
        return 1;
    return 0;
#else
    // POSIX 上用裸 stat(2)：比 uv_fs_stat 少一层 uv_fs_t 初始化与 uv__to_stat
    // 转换（配对基准 9 轮：中位数 1453 vs 1483ms / 100k 次缺失解析，~2%）。
    struct stat st;
    if (::stat(path, &st) < 0)
        return -1;
    if (S_ISDIR(st.st_mode))
        return 1;
    return 0;
#endif
}

// Cached version of file_type for SandBox
// 只缓存成功结果（0=file / 1=dir）；-1（ENOENT 及其他 stat 失败）永不入库：
// 同进程内「探缺 → 落盘 → 复探」必须看到新的文件系统事实。
int32_t SandBox::file_type(exlib::string fname)
{
    Isolate* isolate = holder();
    int32_t result;

    // 只读查缓存；miss 时不建条目
    if (isolate->m_stat_cache.lookup(fname, result))
        return result;

    result = file_type_uncached(fname.c_str());
    if (result >= 0)
        isolate->m_stat_cache.set(fname, result);

    return result;
}

// Every binding of the require() facade reads through to the namespace, so the
// facade stays current after the module mutates its own state. Copying the
// values once would freeze them at the moment require() ran - Node's facade is
// live (it forwards to the namespace the same way), and a CommonJS consumer
// that requires once and reads later relies on that.
static void facade_getter(v8::Local<v8::Name> name,
    const v8::PropertyCallbackInfo<v8::Value>& info)
{
    Isolate* isolate = Isolate::current(info);
    v8::Local<v8::Context> _context = isolate->context();
    v8::Local<v8::Object> ns_obj = info.Data().As<v8::Object>();

    info.GetReturnValue().Set(
        ns_obj->Get(_context, name).FromMaybe(v8::Local<v8::Value>()));
}

// A write to the facade must not shadow the live binding. The namespace it
// forwards to is read-only, so the assignment is dropped and the next read
// still reports the module's value.
static void facade_setter(v8::Local<v8::Name>,
    v8::Local<v8::Value>,
    const v8::PropertyCallbackInfo<void>&)
{
}

// The CJS-interop facade of an ES module: an object holding the same bindings
// plus __esModule=true, so transpiled _interopRequireDefault() helpers
// recognise it and do not wrap the namespace again.
//
// Only require() may see it. import() has to keep getting the module
// namespace: a facade is not a namespace - it is a plain object, so handing it
// to import() would break what a namespace promises (a second import() of a
// module is the same object, its bindings are read-only, and its tag is
// [object Module]).
//
// Built once and cached on the module record, because require() promises
// identity too (Node's createRequiredModuleFacade does the same).
static v8::Local<v8::Value> getRequireFacade(Isolate* isolate, v8::Local<v8::Object> module,
    v8::Local<v8::Value> exports)
{
    v8::Local<v8::Context> _context = isolate->context();

    if (!exports->IsModuleNamespaceObject())
        return exports;

    // A transpiled CommonJS module already declares the marker; nothing to add.
    v8::Local<v8::Object> ns_obj = exports.As<v8::Object>();
    v8::Local<v8::String> strEsModule = isolate->NewString("__esModule");
    if (ns_obj->Has(_context, strEsModule).FromMaybe(false))
        return exports;

    // Without a default export there is nothing the marker would protect:
    // the namespace is already what require() should return.
    v8::Local<v8::String> strDefault = isolate->NewString("default");
    if (!ns_obj->Has(_context, strDefault).FromMaybe(false))
        return exports;

    v8::Local<v8::Private> strFacade = v8::Private::ForApi(
        isolate->m_isolate, isolate->NewString("requireFacade"));
    JSValue cached = module->GetPrivate(_context, strFacade);
    if (!cached.IsEmpty() && cached->IsObject())
        return cached;

    v8::Local<v8::Object> wrapper = v8::Object::New(isolate->m_isolate);

    v8::Local<v8::Array> names = ns_obj->GetOwnPropertyNames(_context)
        .FromMaybe(v8::Local<v8::Array>());
    if (!names.IsEmpty()) {
        for (uint32_t i = 0, count = names->Length(); i < count; i++) {
            v8::Local<v8::Value> key = names->Get(_context, i)
                .FromMaybe(v8::Local<v8::Value>());
            if (key.IsEmpty() || !key->IsName())
                continue;
            // SetNativeDataProperty takes the namespace as the getter's data,
            // so the accessor needs nothing else to resolve the binding.
            if (wrapper->SetNativeDataProperty(_context, key.As<v8::Name>(),
                    facade_getter, facade_setter, ns_obj)
                    .IsNothing()) {
                // Leaving the binding out would silently drop an export, so
                // fail loudly instead: a namespace property is always
                // configurable, which is the case this API rejects.
                exlib::string err_msg = "SandBox: cannot expose '";
                err_msg.append(ToString(isolate->m_isolate, key));
                err_msg.append("' on the module.exports facade.");
                isolate->ThrowError(err_msg.c_str());
                return v8::Local<v8::Value>();
            }
        }
    }
    wrapper->Set(_context, strEsModule, v8::True(isolate->m_isolate)).IsJust();

    module->SetPrivate(_context, strFacade, wrapper).IsJust();

    return wrapper;
}

result_t SandBox::wait_module(v8::Local<v8::Object> module, v8::Local<v8::Value>& retVal,
    bool for_require)
{
    Isolate* isolate = holder();
    v8::Local<v8::Context> _context = isolate->context();
    v8::Local<v8::String> strExports = isolate->NewString("exports");

    v8::Local<v8::Private> strPendding = v8::Private::ForApi(isolate->m_isolate, isolate->NewString("pendding"));
    JSValue l = module->GetPrivate(_context, strPendding);
    if (!l->IsUndefined()) {
        if (l->IsPromise()) {
            isolate->await(l);
        } else {
            obj_ptr<Lock_base> lock = Lock_base::getInstance(l);
            if (lock) {
                bool is_lock = false;
                lock->ac_acquire(true, is_lock);
                lock->release();
            }
        }
    }

    if (!module->Has(_context, strExports).FromMaybe(false))
        return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INTERNAL").with_message("SandBox: unknown error during module loading.");

    retVal = module->Get(_context, strExports).FromMaybe(v8::Local<v8::Value>());

    // Only require() gets the facade. import() keeps the namespace itself, so
    // that identity and live bindings survive a second import().
    if (for_require) {
        v8::Local<v8::Private> strIsModule = v8::Private::ForApi(
            isolate->m_isolate, isolate->NewString("isModule"));
        JSValue isModuleVal = module->GetPrivate(_context, strIsModule);
        if (!isModuleVal.IsEmpty() && isModuleVal->IsTrue() && !retVal.IsEmpty()) {
            v8::Local<v8::Value> facade = getRequireFacade(isolate, module, retVal);
            // An empty result means the facade could not be built and a V8
            // exception is already pending; report it rather than handing the
            // caller a namespace where a facade was promised.
            if (facade.IsEmpty())
                return result_t(CALL_E_JAVASCRIPT);
            retVal = facade;
        }
    }

    return result_t();
}

v8::Local<v8::Object> SandBox::get_module(v8::Local<v8::Object> mods, exlib::string id)
{
    Isolate* isolate = holder();
    v8::Local<v8::Context> _context = isolate->context();

    JSValue m = mods->Get(_context, isolate->NewString(id));
    if (m->IsObject())
        return m.As<v8::Object>();
    return v8::Local<v8::Object>();
}

result_t SandBox::loadFile(exlib::string fname, obj_ptr<Buffer_base>& data)
{
    Isolate* isolate = holder();
    std::pair<result_t, obj_ptr<Buffer_base>> result;

    if (isolate->m_file_cache.lookup(fname, result)) {
        data = result.second;
        return result.first;
    }

    if (fname.substr(fname.length() - 5) == ".node") {
        obj_ptr<Stat_base> stat;
        result_t hr = fs_base::cc_stat(fname, stat, isolate);
        result.first = hr;
        if (hr.ok())
            result.second = new Buffer();
    } else if (strchr(fname.c_str(), '$') != nullptr) {
        // zip 虚拟路径：uv 之下不可见，仍走 fs_base 的 zip VFS 实现
        fs_base::Union_readFile_ret var;
        result_t hr = fs_base::cc_readFile(fname, "", var, isolate);
        if (hr.is_return_null()) {
            result.second = new Buffer();
            result.first = result_t();
        } else {
            result.second = std::get<obj_ptr<Buffer_base>>(var);
            result.first = hr;
        }
    } else {
        // R16：普通文件直连同步读（uv_fs_open/fstat/read/close + 零拷贝 BackingStore），
        // 绕开 cc_readFile → openFile / cc_readAll / cc_close 三座 cc_ 桥。
        // 语义与 FileStream::readAll 一致（整文件读入、空文件→空 Buffer）；
        // 非普通文件（FIFO/设备等）回退 fs_base 原路线。
        int32_t open_flags = O_RDONLY;
#ifdef _WIN32
        open_flags |= _O_BINARY;
#endif

        AutoReq req;
        int32_t fd = uv_fs_open(NULL, &req, fname.c_str(), open_flags, 0, NULL);
        if (fd < 0) {
            result.first = result_t::from_system(fd);
        } else {
            AutoReq sreq;
            int32_t sret = uv_fs_fstat(NULL, &sreq, fd, NULL);

            if (sret >= 0 && !S_ISREG(sreq.statbuf.st_mode)) {
                AutoReq creq;
                uv_fs_close(NULL, &creq, fd, NULL);

                fs_base::Union_readFile_ret var;
                result_t hr = fs_base::cc_readFile(fname, "", var, isolate);
                if (hr.is_return_null()) {
                    result.second = new Buffer();
                    result.first = result_t();
                } else {
                    result.second = std::get<obj_ptr<Buffer_base>>(var);
                    result.first = hr;
                }
            } else if (sret < 0) {
                AutoReq creq;
                uv_fs_close(NULL, &creq, fd, NULL);
                result.first = result_t::from_system(sret);
            } else {
                int64_t sz = (int64_t)sreq.statbuf.st_size;

                result.first = result_t();
                if (sz == 0)
                    result.second = new Buffer();
                else {
                    std::shared_ptr<v8::BackingStore> store = NewBackingStore((size_t)sz);
                    char* base = (char*)store->Data();
                    int64_t got = 0;

                    while (got < sz) {
                        uint32_t chunk = (sz - got > (int64_t)STREAM_BUFF_SIZE) ? (uint32_t)STREAM_BUFF_SIZE : (uint32_t)(sz - got);
                        uv_buf_t b = uv_buf_init(base + got, chunk);
                        AutoReq rreq;
                        int32_t n = uv_fs_read(NULL, &rreq, fd, &b, 1, got, NULL);
                        if (n < 0) {
                            result.first = result_t::from_system(n);
                            break;
                        }
                        if (n == 0)
                            break;
                        got += n;
                    }

                    if (result.first.ok()) {
                        if (got > 0)
                            result.second = new Buffer(store, 0, (size_t)got);
                        else
                            result.second = new Buffer();
                    }
                }

                AutoReq creq;
                uv_fs_close(NULL, &creq, fd, NULL);
            }
        }
    }

    // 读取失败的结果不入缓存，避免同进程内包元数据（package.json）持续“读不到”
    if (result.first.ok())
        isolate->m_file_cache.set(fname, result);

    data = result.second;
    return result.first;
}

result_t SandBox::realpath(exlib::string fname, exlib::string& retVal)
{
    Isolate* isolate = holder();
    std::pair<result_t, exlib::string> result;

    if (isolate->m_realpath_cache.lookup(fname, result)) {
        retVal = result.second;
        return result.first;
    }

#ifdef _WIN32
    fs_base::Union_realpath_ret resolved;
    result.first = fs_base::cc_realpath(fname, resolved, isolate);
    if (result.first.ok())
        result.second = std::get<exlib::string>(resolved);
#else
    // 直连 uv_fs_realpath：POSIX 即一次 realpath(3)，绕开 cc_realpath →
    // 逐组件 cc_lstat（每组件一个 Stat JS 对象 + AsyncEvent 桥）的手写走查。
    // 配对基准：冷解析 300 文件 12.5→10.5ms（4/4 占优，约 6.7µs/次）。
    // 语义注记：uv 返回盘上规范大小写（如 fs.realpathSync.native / node 语义），
    // 大小写不敏感 FS 上会把 './Foo' 与 './foo' 归一到同一模块 key（修复双重加载）；
    // Windows 保留 cc_realpath（避免 \\?\ 前缀语义变化）。失败（zip 虚拟路径、
    // 不存在）时调用方回退到原路径，行为不变。
    AutoReq req;
    result.first = result_t::from_system(uv_fs_realpath(NULL, &req, fname.c_str(), NULL));
    if (result.first.ok())
        result.second = (const char*)req.ptr;
#endif

    // 失败结果不入缓存（与 file_type / loadFile 同策略）
    if (result.first.ok())
        isolate->m_realpath_cache.set(fname, result);

    retVal = result.second;
    return result.first;
}

// 轻量 path join：与 resolvePath 的 POSIX 路径（Path::resolvePosix）语义等价，
// 但避免每次构造 Path（含 27 个 exlib::string 成员）。Windows 保留 resolvePath
// （盘符/UNC 语义）。配对基准：包名缺失 100k 次 2330→2293ms（4/4 配对占优，~1.6%）。
static inline void appendPath(exlib::string& buf, const exlib::string& other)
{
#ifdef _WIN32
    resolvePath(buf, other);
#else
    if (other.empty())
        return;

    if (isPosixPathSlash(other[0]) || buf.empty())
        buf = other;
    else {
        if (!isPosixPathSlash(buf[buf.length() - 1]))
            buf.append(1, PATH_SLASH);
        buf.append(other);
    }
#endif
}

// 探测链全部失败时选谁：最后一次失败若是带描述的 not-found（探测到的虚拟路径），
// 它就是最有信息量的答案（调用方只读码决定“未找到”，码相同、描述更准）；
// 其余情况保持合成的空描述 not-found。
static result_t pick_not_found(result_t last, int32_t bare)
{
    return (last.is_not_found() && last.has_payload()) ? last : result_t(bare);
}

result_t SandBox::resolveFile(v8::Local<v8::Object> mods, exlib::string& fname, obj_ptr<Buffer_base>& data,
    v8::Local<v8::Object>* retVal, int32_t known_type)
{
    size_t cnt = m_loaders.size();
    result_t hr;
    result_t last_err(CALL_E_FILE_NOT_FOUND);
    exlib::string fname1;

    // Fast path: check if file exists before expensive realpath call
    // known_type 由调用方（5 参版）预取，避免同一路径重复 stat
    int32_t ftype = known_type == -2 ? file_type(fname) : known_type;
    if (ftype == 0) {
        // File exists, now do realpath
        hr = realpath(fname, fname1);
        if (hr.failed())
            fname1 = fname;

        if (retVal) {
            *retVal = get_module(mods, fname1);
            if (!IsEmpty(*retVal)) {
                fname = fname1;
                return result_t();
            }
        }

        hr = loadFile(fname1, data);
        if (hr.ok()) {
            fname = fname1;
            return result_t();
        }
        last_err = hr;
    }

    // Try with extensions
    for (size_t i = 0; i < cnt; i++) {
        obj_ptr<ExtLoader>& l = m_loaders[i];
        exlib::string fname2 = fname + l->m_ext;

        // Fast path: check if file with extension exists
        ftype = file_type(fname2);
        if (ftype != 0)
            continue; // Not a file, skip

        hr = realpath(fname2, fname1);
        if (hr.failed())
            fname1 = fname2;

        if (retVal) {
            *retVal = get_module(mods, fname1);
            if (!IsEmpty(*retVal)) {
                fname = fname1;
                return result_t();
            }
        }

        hr = loadFile(fname1, data);
        if (hr.ok()) {
            fname = fname1;
            return result_t();
        }
        last_err = hr;
    }

    // 所有探测都失败：最后一次失败若是带描述的 not-found（探测到的虚拟路径），
    // 它就是给调用者最有信息量的答案（调用方只读码决定“未找到”）
    return pick_not_found(last_err, CALL_E_FILE_NOT_FOUND);
}

result_t SandBox::resolvePackage(v8::Local<v8::Object> mods, exlib::string module_name, exlib::string script_name,
    obj_ptr<Buffer_base>& data, ModuleType type, exlib::string& out, v8::Local<v8::Object>* retVal)
{
    Isolate* isolate = holder();
    v8::Local<v8::Context> context = isolate->context();
    exlib::string module_name1;
    result_t hr;
    obj_ptr<Buffer_base> bin;

    module_name1 = module_name;
    appendPath(module_name1, "package.json");
    hr = loadFile(module_name1, bin);
    if (hr.ok()) {
        v8::Local<v8::Value> v;
        exlib::string buf;

        bin->toString(buf);
        hr = json_base::decode(buf, v);
        if (hr.failed())
            return hr;

        if (v.IsEmpty() || !v->IsObject())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_PACKAGE_CONFIG").with_message("SandBox: Invalid package.json file '" + module_name1 + "'");

        v8::Local<v8::Object> o = v.As<v8::Object>();

        v8::Local<v8::String> strExports = isolate->NewString("exports", 7);
        v8::Local<v8::String> strImports = isolate->NewString("imports", 7);
        bool is_internal = script_name[0] == '#';
        JSValue exports = o->Get(context, is_internal ? strImports : strExports);
        if (!IsEmpty(exports)) {
            exlib::string script_part;

            std::function<bool(JSValue)> resolve_export;
            resolve_export = [&](JSValue exports) -> bool {
                JSValue def_value;

                if (exports->IsArray()) {
                    v8::Local<v8::Array> arr = exports.As<v8::Array>();
                    int32_t len = arr->Length();

                    for (int32_t i = 0; i < len; i++) {
                        def_value = arr->Get(context, i);
                        if (resolve_export(def_value))
                            return true;
                    }
                } else if (exports->IsObject()) {
                    o = exports.As<v8::Object>();
                    v8::Local<v8::Array> keys;
                    if (!o->GetPropertyNames(context).ToLocal(&keys))
                        return false;
                    int32_t len = keys->Length();

                    if (script_name.empty()) {
                        JSValue def_value1;
                        for (int32_t i = 0; i < len; i++) {
                            v8::Local<v8::Value> key_val;
                            if (!keys->Get(context, i).ToLocal(&key_val))
                                continue;
                            v8::Local<v8::String> key;
                            if (!key_val->ToString(context).ToLocal(&key))
                                continue;
                            exlib::string skey = isolate->toString(key);

                            if (skey == "." || skey == "node" || skey == "default") {
                                def_value = o->Get(context, key);
                                break;
                            } else if (skey == (type == kESModule ? "import" : "require")) {
                                def_value = o->Get(context, key);
                                break;
                            } else if (skey == (type == kESModule ? "require" : "import"))
                                def_value1 = o->Get(context, key);
                        }

                        if (IsEmpty(def_value) && !IsEmpty(def_value1))
                            def_value = def_value1;
                        if (IsEmpty(def_value))
                            return false;
                    } else {
                        JSValue best_value;
                        exlib::string best_script_part;
                        size_t best_left_len = 0;
                        size_t best_right_len = 0;
                        size_t best_key_len = 0;

                        for (int32_t i = 0; i < len; i++) {
                            v8::Local<v8::Value> key_val;
                            if (!keys->Get(context, i).ToLocal(&key_val))
                                continue;
                            v8::Local<v8::String> key;
                            if (!key_val->ToString(context).ToLocal(&key))
                                continue;
                            exlib::string skey = isolate->toString(key);

                            if (skey == "." || skey == "require" || skey == "import" || skey == "node" || skey == "default")
                                continue;

                            path_base::normalize(skey, skey);

                            if (skey == script_name) {
                                script_part.clear();
                                script_name.clear();
                                def_value = o->Get(context, key);
                                break;
                            }

                            size_t skey_left_len = skey.find('*');
                            if (skey_left_len != exlib::string::npos) {
                                size_t skey_len = skey.length();
                                size_t skey_right_len = skey_len - skey_left_len - 1;
                                size_t script_name_len = script_name.length();

                                if (script_name_len >= skey_left_len + skey_right_len
                                    && !qstrcmp(skey.c_str(), script_name.c_str(), skey_left_len)
                                    && !qstrcmp(skey.c_str() + skey_len - skey_right_len,
                                        script_name.c_str() + script_name_len - skey_right_len, skey_right_len)) {
                                    if (IsEmpty(best_value)
                                        || skey_left_len > best_left_len
                                        || (skey_left_len == best_left_len && skey_right_len > best_right_len)
                                        || (skey_left_len == best_left_len && skey_right_len == best_right_len && skey_len > best_key_len)) {
                                        best_script_part = script_name.substr(skey_left_len, script_name_len - skey_right_len - skey_left_len);
                                        best_value = o->Get(context, key);
                                        best_left_len = skey_left_len;
                                        best_right_len = skey_right_len;
                                        best_key_len = skey_len;
                                    }
                                }
                            }
                        }

                        if (IsEmpty(def_value) && !IsEmpty(best_value)) {
                            script_part = best_script_part;
                            script_name.clear();
                            def_value = best_value;
                        }

                        if (IsEmpty(def_value))
                            return false;

                        if (!script_name.empty())
                            return false;
                    }

                    return resolve_export(def_value);
                } else if (exports->IsString()) {
                    exlib::string match_name = isolate->toString(exports);
                    size_t match_left_len = match_name.find('*');
                    if (match_left_len != exlib::string::npos) {
                        size_t match_len = match_name.length();
                        size_t match_right_len = match_len - match_left_len - 1;

                        script_name = match_name.substr(0, match_left_len) + script_part + match_name.substr(match_len - match_right_len, match_right_len);
                    } else
                        script_name = match_name;

                    return true;
                }

                return false;
            };

            if (!resolve_export(exports)) {
                if (script_name.empty())
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: 'exports' in '" + module_name1 + "' must be a string or object");
                else
                    return result_t::make(CALL_E_NOTINSTANCE).with_type_name(errtype::kError).with_code("ERR_PACKAGE_PATH_NOT_EXPORTED").with_message("SandBox: Package subpath '" + script_name + "' is not defined by 'exports' in '" + module_name1 + "'");
            }
        } else if (script_name.empty()) {
            JSValue main = o->Get(context, isolate->NewString("main", 4));
            if (!IsEmpty(main)) {
                if (!main->IsString() && !main->IsStringObject())
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: 'main' in '" + module_name1 + "' must be a string");

                script_name = isolate->toString(main);
            }
        }
    }

    module_name1 = module_name;
    if (!script_name.empty()) {
        appendPath(module_name1, script_name);
        path_base::normalize(module_name1, module_name1);

        hr = resolveFile(mods, module_name1, data, retVal);
        if (hr.ok()) {
            out = module_name1;
            return hr;
        }
    }

    exlib::string module_name2 = module_name1;
    appendPath(module_name2, "index");
    hr = resolveFile(mods, module_name2, data, retVal);
    if (hr.ok()) {
        out = module_name2;
        return hr;
    }
    result_t last_err = hr;

    if (!script_name.empty()) {
        hr = resolvePackage(mods, module_name1, "", data, type, out, retVal);
        if (!hr.is_not_found())
            return hr;
        last_err = hr;

        hr = resolvePackage(mods, module_name1 + ".zip$", "", data, type, out, retVal);
        if (!hr.is_not_found())
            return hr;
        last_err = hr;
    }

    // 最后一次探测的描述（虚拟路径等）显式带回调用者，不靠线程槽残留兜底
    return pick_not_found(last_err, CALL_E_FILE_NOT_FOUND);
}

result_t SandBox::resolveModuleType(exlib::string fname, ModuleTypeInfo& retVal)
{
    if (fname.length() > 4
        && (!qstricmp(fname.c_str() + fname.length() - 4, ".mjs")
            || !qstricmp(fname.c_str() + fname.length() - 4, ".mts"))) {
        retVal.type = kESModule;
        retVal.explicitType = true;
        return result_t();
    }

    if (fname.length() > 4
        && (!qstricmp(fname.c_str() + fname.length() - 4, ".cjs")
            || !qstricmp(fname.c_str() + fname.length() - 4, ".cts"))) {
        retVal.type = kCommonJS;
        retVal.explicitType = true;
        return result_t();
    }

    // Data and binary dependencies are not source files: their loader (the
    // json/node/wasm ExtLoader) alone decides how they are read, so the
    // nearest package.json "type" must not turn them into ES modules.  A
    // package.json with "type": "module" used to make `import data from
    // './data.json' with { type: 'json' }` compile the JSON text as an ES
    // module body and fail on the first ':'.
    if ((fname.length() > 5 && !qstricmp(fname.c_str() + fname.length() - 5, ".json"))
        || (fname.length() > 5 && !qstricmp(fname.c_str() + fname.length() - 5, ".node"))
        || (fname.length() > 5 && !qstricmp(fname.c_str() + fname.length() - 5, ".wasm"))) {
        retVal.type = kCommonJS;
        retVal.explicitType = true;
        return result_t();
    }

    // Embedded scripts have no package.json on disk beside them; a package.json
    // in the process working directory must not decide their module system.
    if (opt_tool_find(fname.c_str())) {
        retVal.type = kCommonJS;
        retVal.explicitType = false;
        return result_t();
    }

    result_t hr;

    while (true) {
        exlib::string fname1;
        obj_ptr<Buffer_base> bin;

        path_base::dirname(fname, fname1);
        if (fname.length() == fname1.length())
            break;
        fname = fname1;

        appendPath(fname1, "package.json");
        hr = loadFile(fname1, bin);
        if (hr.ok()) {
            v8::Local<v8::Value> v;
            exlib::string buf;

            bin->toString(buf);
            hr = json_base::decode(buf, v);
            if (hr.failed())
                return hr;

            if (v.IsEmpty() || !v->IsObject())
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_PACKAGE_CONFIG").with_message("SandBox: Invalid package.json file '" + fname1 + "'");

            // Read "type" field directly instead of GetConfigValue.
            // GetConfigValue sets Runtime::m_error to the key name ("type")
            // when the field is missing, which pollutes the error state and
            // can mask real errors later (e.g. when a CJS module throws at
            // runtime, resove_module reads the stale m_error and reports
            // "Error: type" instead of the actual error).
            Isolate* isolate = holder();
            v8::Local<v8::Context> _context = isolate->context();

            exlib::string type;
            v8::Local<v8::Object> o = v.As<v8::Object>();
            JSValue type_val = o->Get(_context, isolate->NewString("type"));
            if (!type_val->IsUndefined() && !type_val->IsNull())
                GetArgumentValue(isolate, type_val, type, false);

            // Only the two values Node.js recognises count as a decision. Any
            // other value leaves the file ambiguous just like a missing field
            // does - Node.js warns [MODULE_TYPELESS_PACKAGE_JSON] for those and
            // still reparses as ESM when it finds module syntax.
            if (type == "module") {
                retVal.type = kESModule;
                retVal.explicitType = true;
            } else if (type == "commonjs") {
                retVal.type = kCommonJS;
                retVal.explicitType = true;
            } else {
                retVal.type = kCommonJS;
                retVal.explicitType = false;
            }
            return result_t();
        }
    }

    retVal.type = kCommonJS;
    retVal.explicitType = false;
    return result_t();
}

result_t SandBox::resolveFile(exlib::string module_name, exlib::string script_name, obj_ptr<Buffer_base>& data, ModuleType type,
    exlib::string& out, v8::Local<v8::Object>* retVal)
{
    v8::Local<v8::Object> _mods;
    result_t hr;

    if (retVal)
        _mods = mods();

    // base 的 stat 一次取到，4 参版与 package 守卫共用（负结果不入缓存，避免重复 stat）
    int32_t base_type = file_type(module_name);

    if (script_name.empty()) {
        hr = resolveFile(_mods, module_name, data, retVal, base_type);
        if (hr.ok()) {
            out = module_name;
            return hr;
        }
    }

    // probe-only（O1）：base 不存在时其 package.json 与 index* 必然不可解析，
    // 跳过整轮 package/index 探测（省 1 次 open + 6 次 stat）
    if (base_type >= 0) {
        hr = resolvePackage(_mods, module_name, script_name, data, type, out, retVal);
        if (!hr.is_not_found())
            return hr;
    }

    // zip 容器不存在（file_type < 0）时跳过 .zip$ 兜底：zip 虚拟路径的 file_type 恒为 0，
    // 否则每个候选都会进入 realpath(lstat)/loadFile(open) 的失败路径
    // （基准：失败解析 ~265µs → ~34µs）。容器为目录/坏文件、或路径含 '$' 的嵌套情形，
    // file_type 均 >= 0，继续走原有探测路径，行为不变。
    exlib::string zip_container = module_name + ".zip";
    if (file_type(zip_container) >= 0) {
        hr = resolvePackage(_mods, module_name + ".zip$", script_name, data, type, out, retVal);
        if (!hr.is_not_found())
            return hr;

        // 最后一次探测：容器存在但不是 zip（目录/坏文件）时，其描述（虚拟路径）就是
        // 最有信息量的答案，显式带回调用者（不再靠线程槽的残留兜底）。
        if (hr.has_payload())
            return hr;
    }

    return result_t(CALL_E_FILE_NOT_FOUND);
}

static const char* predefine_exts[] = {
    ".js",
    ".jsc",
    ".json",
    ".node",
    ".wasm"
};

result_t SandBox::setModuleCompiler(exlib::string extname, v8::Local<v8::Function> compiler)
{
    if (extname.empty())
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: extension name must not be empty.").with_result(result_t::invalid_arg());

    if (extname[0] != '.')
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("SandBox: extension name must start with '.', got '%s'.", extname.c_str()).with_result(result_t::invalid_arg());

    for (int32_t i = 0; i < (int32_t)ARRAYSIZE(predefine_exts); i++)
        if (extname == predefine_exts[i])
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: '" + extname + "' is reserved extension name!");

    obj_ptr<ExtLoader> loader;

    find_loader("test" + extname, loader);

    if (!loader) {
        loader = new custom_Loader(extname);
        m_loaders.push_back(loader);
    }
    SetPrivate(SandBox::_get_extloader_pname(extname), compiler);

    return result_t();
}

result_t SandBox::custom_resolveId(exlib::string& id, v8::Local<v8::Object>& retVal)
{
    Isolate* isolate = holder();
    v8::Local<v8::Value> _require = GetPrivate("require");

    if (_require->IsFunction()) {
        v8::Local<v8::Function> func = _require.As<v8::Function>();

        v8::Local<v8::Context> func_context;
        if (!func->GetCreationContext().ToLocal(&func_context))
            return result_t(CALL_E_JAVASCRIPT);

        v8::Local<v8::Value> arg = isolate->NewString(id);
        v8::Local<v8::Value> result = func->Call(func_context, wrap(), 1, &arg).FromMaybe(v8::Local<v8::Value>());
        if (result.IsEmpty())
            return result_t(CALL_E_JAVASCRIPT);

        if (!IsEmpty(result)) {
            retVal = InstallModule(id, result);
            return result_t();
        }
    }

    return result_t(CALL_E_FILE_NOT_FOUND);
}

result_t SandBox::resolveId(exlib::string& id, v8::Local<v8::Object>& retVal)
{
    v8::Local<v8::Object> _mods = mods();
    size_t cnt = m_loaders.size();

    retVal = get_module(_mods, id);
    if (!IsEmpty(retVal))
        return result_t();

    for (size_t i = 0; i < cnt; i++) {
        obj_ptr<ExtLoader>& l = m_loaders[i];

        retVal = get_module(_mods, id + l->m_ext);
        if (!IsEmpty(retVal))
            return result_t();
    }

    return custom_resolveId(id, retVal);
}

static void split_path(exlib::string path, std::vector<exlib::string>& a)
{
    const char* p = path.c_str();
    int32_t len = (int32_t)path.length();

    int32_t p1, i;

    p1 = 0;
    for (i = 0; i < len; i++) {
        if (isPathSlash(p[i])) {
            a.push_back(exlib::string(p + p1, i - p1));
            p1 = i + 1;
        }
    }
    a.push_back(exlib::string(p + p1, i - p1));
}

result_t SandBox::resolveModule(exlib::string base, exlib::string& id, obj_ptr<Buffer_base>& data, ModuleType type,
    v8::Local<v8::Object>& retVal)
{
    result_t hr;
    exlib::string fname;
    int32_t i;

    if (!base.empty()) {
        fname = id;

#ifdef _WIN32
        {
            exlib::string fname1 = fname;
            int32_t sz = (int32_t)fname1.length();
            const char* buf = fname1.c_str();
            char* _fname = NULL;
            for (int32_t i = 0; i < sz; i++)
                if (buf[i] == PATH_SLASH) {
                    if (!_fname)
                        _fname = fname.data();
                    _fname[i] = '/';
                }
        }
#endif

        const char* p = fname.c_str();
        if (!qstrcmp(p, "node:", 5)) {
            p += 5;
        } else if (!qstrcmp(p, "fibjs:", 6)) {
            p += 6;
        }

        const OptData* opt = opt_tool_find(p);
        if (!opt) {
            exlib::string candidate(p);
            size_t cnt = m_loaders.size();
            for (size_t k = 0; k < cnt && !opt; k++) {
                exlib::string full = candidate + m_loaders[k]->m_ext;
                opt = opt_tool_find(full.c_str());
            }
        }

        if (opt) {
            if (!opt->getDate(data))
                return result_t(CALL_E_INTERNAL);
            id = opt->name;
            retVal = get_module(mods(), id);
            return result_t();
        }

        if (isPathSlash(base[base.length() - 1]))
            base.resize(base.length() - 1);
        fname = base;

        if (id[0] == '#') {
            while (true) {
                base = fname;

                hr = resolveFile(fname, id, data, type, id, &retVal);
                if (!hr.is_not_found())
                    return hr;

                path_base::dirname(base, fname);
                if (base.length() == fname.length())
                    break;
            }
        } else {
            std::vector<exlib::string> paths;
            exlib::string module_name;
            exlib::string script_name;

            split_path(id, paths);
            if (paths.size() == 0)
                return result_t(CALL_E_PATH_NOT_FOUND);
            else if (paths.size() == 1) {
                module_name = paths[0];
            } else if (paths[0][0] == '@') {
                module_name = paths[0] + PATH_SLASH + paths[1];

                for (i = 2; i < (int32_t)paths.size(); i++) {
                    if (i > 2)
                        script_name += PATH_SLASH;
                    script_name += paths[i];
                }
            } else {
                module_name = paths[0];

                for (i = 1; i < (int32_t)paths.size(); i++) {
                    if (i > 1)
                        script_name += PATH_SLASH;
                    script_name += paths[i];
                }
            }

            while (true) {
                base = fname;

                exlib::string node_modules_path;
                if (fname.length()) {
                    node_modules_path = fname;
                    appendPath(node_modules_path, "node_modules");
                } else {
                    node_modules_path = "node_modules";
                }

                // Fast path: skip if node_modules directory doesn't exist
                if (file_type(node_modules_path) != 1) {
                    path_base::dirname(base, fname);
                    if (base.length() == fname.length())
                        break;
                    continue;
                }

                fname = node_modules_path;
                appendPath(fname, module_name);

                hr = resolveFile(fname, script_name, data, type, id, &retVal);
                if (!hr.is_not_found())
                    return hr;

                path_base::dirname(base, fname);
                if (base.length() == fname.length())
                    break;
            }
        }
    }

    return result_t(CALL_E_FILE_NOT_FOUND);
}

result_t SandBox::resolve(exlib::string base, exlib::string& id, obj_ptr<Buffer_base>& data, ModuleType type,
    v8::Local<v8::Object>& retVal, v8::Local<v8::Value>* pendding)
{
    Isolate* isolate = holder();
    v8::Local<v8::Context> _context = isolate->context();
    exlib::string orig_id = id;
    exlib::string orig_base = base;

    if (!qstrcmp(id.c_str(), "file:", 5)) {
        exlib::string path;
        result_t hr = url_base::fileURLToPath(id, nullptr, path);
        if (hr.failed())
            return hr;
        id = path;
    }

    if (is_relative(id)) {
        appendPath(base, id);
        path_base::normalize(base, id);
    } else
        path_base::normalize(id, id);

    bool isAbs;
    path_base::isAbsolute(id, isAbs);
    if (!isAbs) {
        result_t hr;

        // Optimization: Check resolve cache FIRST before any module lookup
        // Cache key includes module type (CJS/ESM) since the same specifier may resolve to different files
        v8::Local<v8::Object> _resolve_cache = resolve_cache();
        char type_char = (type == kESModule) ? 'E' : 'C';
        exlib::string cache_key = orig_base + '\x00' + type_char + '\x00' + orig_id;
        v8::Local<v8::String> v8_cache_key = isolate->NewString(cache_key);
        v8::Local<v8::Value> cached = _resolve_cache->Get(_context, v8_cache_key).FromMaybe(v8::Local<v8::Value>());
        if (!cached.IsEmpty() && cached->IsString()) {
            // Path cache hit - use cached path directly (like Node.js _pathCache)
            id = isolate->toString(cached);
            
            // Try to get module from mods if already loaded
            v8::Local<v8::Object> _mods = mods();
            retVal = get_module(_mods, id);
            
            // If module is loaded, return immediately
            if (!IsEmpty(retVal)) {
                // Check for pendding promise if module is being loaded
                if (pendding) {
                    v8::Local<v8::Private> strPendding = v8::Private::ForApi(isolate->m_isolate, isolate->NewString("pendding"));
                    JSValue p = retVal->GetPrivate(_context, strPendding);
                    if (p->IsPromise())
                        *pendding = p;
                }
                return result_t();
            }
            
            // Module not loaded yet, need to load file content for run_module()
            // But path is already resolved, so just load the file
            return loadFile(id, data);
        }

        hr = resolveId(id, retVal);
        if (!hr.is_not_found()) {
            // Check for pendding promise if module is being loaded
            if (pendding && !IsEmpty(retVal)) {
                v8::Local<v8::Private> strPendding = v8::Private::ForApi(isolate->m_isolate, isolate->NewString("pendding"));
                JSValue p = retVal->GetPrivate(_context, strPendding);
                if (p->IsPromise())
                    *pendding = p;
            }
            return hr;
        }

        hr = resolveModule(base, id, data, type, retVal);
        if (hr.ok()) {
            // Cache the resolved path
            _resolve_cache->Set(_context, v8_cache_key, isolate->NewString(id)).IsJust();
        }
        return hr;
    }

    result_t hr = resolveFile(id, "", data, type, id, &retVal);
    // Check for pendding promise if module is being loaded
    if (pendding && !IsEmpty(retVal)) {
        v8::Local<v8::Private> strPendding = v8::Private::ForApi(isolate->m_isolate, isolate->NewString("pendding"));
        JSValue p = retVal->GetPrivate(_context, strPendding);
        if (p->IsPromise())
            *pendding = p;
    }
    return hr;
}

result_t SandBox::resolve(exlib::string base, exlib::string& id, obj_ptr<Buffer_base>& data,
    v8::Local<v8::Object>& retVal)
{
    return resolve(base, id, data, kCommonJS, retVal);
}

result_t SandBox::resolve(exlib::string id, exlib::string base, exlib::string& retVal)
{
    result_t hr;
    obj_ptr<Buffer_base> data;
    v8::Local<v8::Object> v;

    hr = resolve(base, id, data, v);
    if (hr.failed())
        return hr;

    retVal = id;
    return result_t();
}
}
