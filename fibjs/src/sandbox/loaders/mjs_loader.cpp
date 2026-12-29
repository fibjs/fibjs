/*
 * mjs_loader.cpp
 *
 *  Created on: Jun 10, 2023
 *      Author: lion
 */

#include "object.h"
#include "path.h"
#include "SandBox.h"
#include "Buffer.h"
#include "loaders.h"
#include "ts_cache.h"
#include "../../util/ts_strip/ts_strip.h"
#include "ifs/url.h"
#include "ModuleEvalState.h"

namespace fibjs {

// Registers every module of the graph while v8::Module::Evaluate() runs so
// the microtask dispatcher can keep top-level-await continuations queued until
// the synchronous module-graph evaluation has finished.
class EvalModuleScope {
public:
    EvalModuleScope(Isolate* isolate, v8::Local<v8::Module> root_module,
        const std::vector<SandBox::module_map_iter>& module_refs)
        : m_isolate(isolate)
    {
        std::vector<v8::Global<v8::Module>> modules;
        modules.reserve(module_refs.size() + 1);
        modules.emplace_back(isolate->m_isolate, root_module);

        for (auto& ref : module_refs) {
            v8::Local<v8::Module> mod = ref->second.first.Get(isolate->m_isolate);
            if (!mod.IsEmpty())
                modules.emplace_back(isolate->m_isolate, mod);
        }

        PushEvalModuleScope(isolate, std::move(modules));
    }

    ~EvalModuleScope()
    {
        PopEvalModuleScope(m_isolate);
    }

private:
    Isolate* m_isolate;
};

static v8::Local<v8::Value> evaluateRootModule(Isolate* isolate,
    v8::Local<v8::Module> root_module,
    const std::vector<SandBox::module_map_iter>& module_refs,
    v8::Local<v8::Context> context)
{
    EvalModuleScope eval_scope(isolate, root_module, module_refs);
    return root_module->Evaluate(context).FromMaybe(v8::Local<v8::Value>());
}

// A CommonJS export object that cannot take the `default` binding in place -
// a frozen/sealed object, a primitive, an ES module namespace re-exported from
// CJS, or an object that already declares its own `default` - gets a wrapper
// carrying the named exports plus `default = module.exports`.
//
// Node gives every CommonJS module the same shape (default is always
// module.exports) and the same namespace object on every import(). The wrapper
// is therefore cached on the module record. Named exports are values
// snapshotted when the wrapper is built: the synthetic module used for static
// imports snapshots too, and Node's CommonJS namespace behaves the same way.
static v8::Local<v8::Value> defaultWrapper(Isolate* isolate, v8::Local<v8::Object> module,
    v8::Local<v8::Value> exports)
{
    v8::Local<v8::Context> _context = isolate->context();

    v8::Local<v8::Private> strCached = v8::Private::ForApi(
        isolate->m_isolate, isolate->NewString("importDefaultWrapper"));
    JSValue cached;
    if (!module.IsEmpty())
        cached = module->GetPrivate(_context, strCached);
    if (!cached.IsEmpty() && cached->IsObject())
        return cached;

    // Enumeration and value reads can run proxy traps. A throw from a trap is
    // not import()'s failure, so it must not abort the import; a wrapper with
    // the names that could be read is better than no namespace at all.
    TryCatch try_catch;

    v8::Local<v8::Object> wrapper = v8::Object::New(isolate->m_isolate);

    if (exports->IsObject()) {
        v8::Local<v8::Object> src = exports.As<v8::Object>();
        v8::Local<v8::String> strDefault = isolate->NewString("default");
        v8::Local<v8::Array> names;
        if (src->GetPropertyNames(_context).ToLocal(&names)) {
            for (uint32_t i = 0, count = names->Length(); i < count; i++) {
                v8::Local<v8::Value> key;
                if (!names->Get(_context, i).ToLocal(&key) || !key->IsName())
                    continue;
                // The binding import() exposes as `default` is module.exports,
                // never the exports object's own property of that name.
                if (key->StrictEquals(strDefault))
                    continue;
                v8::Local<v8::Value> value = src->Get(_context, key)
                                                 .FromMaybe(v8::Local<v8::Value>());
                if (value.IsEmpty())
                    continue;
                // Define, not Set: a `__proto__` key from a JSON module must
                // become an own export, not change the wrapper's prototype.
                wrapper->DefineOwnProperty(_context, key.As<v8::Name>(), value, v8::None).IsJust();
            }
        }
    }

    wrapper->DefineOwnProperty(_context, isolate->NewString("default"), exports,
        (v8::PropertyAttribute)(v8::DontEnum))
        .FromMaybe(false);

    if (!module.IsEmpty())
        module->SetPrivate(_context, strCached, wrapper).IsJust();

    return wrapper;
}

// import() of CommonJS (and of a builtin) must expose the exports object as the
// `default` binding, the way Node's CommonJS namespace does:
// ns.default === module.exports for every shape of exports. Plain export
// objects get the binding added in place, so import() and require() stay the
// same object (builtins rely on that); shapes that cannot be decorated get a
// cached wrapper (see defaultWrapper).
//
// The property is non-enumerable: it exists for `ns.default`, not for the
// module's own shape - spreading or JSON.stringify()-ing a CommonJS export
// object must not grow a key that is only meaningful inside import().
//
// isCJS is what resove_module() decided for the module record. A real ES module
// namespace is returned untouched: importing an ES module must keep exposing
// that module's own `default`, not the namespace object.
static v8::Local<v8::Value> withDefaultExport(Isolate* isolate, v8::Local<v8::Object> module,
    v8::Local<v8::Value> exports, bool isCJS)
{
    if (!isCJS)
        return exports;

    v8::Local<v8::Context> _context = isolate->context();
    v8::Local<v8::String> strDefault = isolate->NewString("default");

    if (!exports->IsObject())
        return defaultWrapper(isolate, module, exports);

    v8::Local<v8::Object> obj = exports.As<v8::Object>();

    bool has_own_default = false;
    bool default_is_exports = false;

    // Each probe can run a proxy trap and throw. A throw here is not import()'s
    // failure: fall through to the wrapper, which never mutates exports.
    {
        TryCatch try_catch;

        v8::Maybe<bool> has_own = obj->HasOwnProperty(_context, strDefault);
        if (has_own.IsJust() && has_own.FromJust() && !try_catch.HasCaught()) {
            v8::Local<v8::Value> own = obj->Get(_context, strDefault)
                                          .FromMaybe(v8::Local<v8::Value>());
            if (!own.IsEmpty() && !try_catch.HasCaught()) {
                has_own_default = true;
                default_is_exports = own->StrictEquals(exports);
            }
        }
    }

    // `default` already points at the exports object itself: an earlier import()
    // decorated it in place, or the module exports a self-referencing default.
    // Either way it is exactly the binding Node exposes.
    if (default_is_exports)
        return exports;

    // An exports object with its own `default` cannot be decorated in place
    // without changing what require() returns. Node still reports module.exports
    // as the default binding, so it needs the wrapper.
    if (!has_own_default) {
        TryCatch try_catch;

        // Add the binding in place so import() and require() keep returning the
        // very same object (builtins rely on that). A sealed or frozen export
        // object refuses, and then the wrapper is the only way ns.default works.
        v8::Maybe<bool> defined = obj->DefineOwnProperty(_context, strDefault, exports,
            (v8::PropertyAttribute)(v8::DontEnum));
        if (defined.IsJust() && defined.FromJust() && !try_catch.HasCaught())
            return exports;
    }

    return defaultWrapper(isolate, module, exports);
}

class esm_importer : public object_base {
private:
    struct module_data {
        exlib::string id;
        v8::Global<v8::Module> module;
    };

public:
    esm_importer(SandBox* sb)
        : m_sb(sb)
        , m_isolate(sb->holder())
    {
    }

public:
    static esm_importer* getInstance(v8::Local<v8::Value> o)
    {
        return (esm_importer*)object_base::getInstance(o);
    }

    static bool is_typescript(exlib::string id)
    {
        if (id.length() < 3)
            return false;

        if (!qstrcmp(id.c_str() + id.length() - 3, ".ts"))
            return true;

        if (id.length() < 4)
            return false;

        if (!qstrcmp(id.c_str() + id.length() - 4, ".cts")
            || !qstrcmp(id.c_str() + id.length() - 4, ".mts"))
            return true;

        return false;
    }

public:
    result_t require(exlib::string id, Buffer_base* data, v8::Local<v8::Object> mod)
    {
        v8::Local<v8::Context> _context = m_isolate->context();

        v8::Local<v8::Module> root_module = load_module(id, (Buffer*)data, v8::Local<v8::Value>());
        if (root_module.IsEmpty())
            return result_t(CALL_E_JAVASCRIPT);

        v8::Local<v8::Promise::Resolver> resolver;
        if (!v8::Promise::Resolver::New(_context).ToLocal(&resolver))
            return result_t(CALL_E_JAVASCRIPT);
        m_resolver.Reset(m_isolate->m_isolate, resolver);

        v8::Local<v8::Private> strPendding = v8::Private::ForApi(m_isolate->m_isolate, m_isolate->NewString("pendding"));
        mod->SetPrivate(_context, strPendding, resolver->GetPromise()).IsJust();

        // Mark as ESM module
        v8::Local<v8::Private> strIsModule = v8::Private::ForApi(m_isolate->m_isolate, m_isolate->NewString("isModule"));
        mod->SetPrivate(_context, strIsModule, v8::True(m_isolate->m_isolate)).IsJust();

        result_t hr = evaluate(id, mod, root_module);
        if (hr.failed()) {
            saveModule();
            return hr;
        }

        v8::Local<v8::Value> result = m_isolate->await(resolver->GetPromise());
        if (result.IsEmpty())
            return result_t(CALL_E_JAVASCRIPT);

        return result_t();
    }

    result_t eval(exlib::string code, exlib::string fname, v8::Local<v8::Value>& retVal)
    {
        v8::Local<v8::Context> _context = m_isolate->context();

        v8::Local<v8::PrimitiveArray> pargs = v8::PrimitiveArray::New(m_isolate->m_isolate, 1);
        pargs->Set(m_isolate->m_isolate, 0, v8::Number::New(m_isolate->m_isolate, m_sb->m_id));

        v8::ScriptOrigin so_origin(m_isolate->NewString(fname), 0, 0, false,
            -1, v8::Local<v8::Value>(), false, false, true, pargs);
        v8::ScriptCompiler::Source source(m_isolate->NewString(code), so_origin);

        v8::Local<v8::Module> root_module = v8::ScriptCompiler::CompileModule(m_isolate->m_isolate, &source)
                                                .FromMaybe(v8::Local<v8::Module>());
        if (root_module.IsEmpty())
            return result_t(CALL_E_JAVASCRIPT);

        // Set up module loading scope
        Runtime* rt = Runtime::current();
        m_sb->m_module_pendings++;
        SandBox* prev_sb = rt->m_module_pending;
        rt->m_module_pending = m_sb;

        // Resolve all static imports
        result_t hr = resolveModuleTree(fname, root_module);
        if (hr.ok()) {
            v8::Maybe<bool> result = root_module->InstantiateModule(_context, resolveModuleCallback);
            if (!result.FromMaybe(false))
                hr = result_t(CALL_E_JAVASCRIPT);
            else {
                // After InstantiateModule succeeds, eagerly init import.meta for all SourceTextModules
                // before resetting m_module_pending. Without this, V8 fires the lazy callback during
                // Evaluate() when m_module_pending is already null, leaving import.meta.url empty.
                m_sb->m_pending_module = fname;
                initImportMeta(m_isolate->m_isolate, root_module);

                for (auto& ref : module_refs) {
                    v8::Local<v8::Module> mod = ref->second.first.Get(m_isolate->m_isolate);
                    if (!mod->IsSyntheticModule()) {
                        m_sb->m_pending_module = ref->first;
                        initImportMeta(m_isolate->m_isolate, mod);
                    }
                }
            }
        }

        rt->m_module_pending = prev_sb;
        if (--m_sb->m_module_pendings == 0)
            m_sb->module_deps_map.clear();

        if (hr.failed()) {
            saveModule();
            return hr;
        }

        // Evaluate the module. m_eval_evaluating must be > 0 around Evaluate()
        // so that Isolate::RunMicrotasks keeps TLA continuations queued while
        // the module graph DFS is in progress (same as esm_importer::evaluate).
        // Otherwise a TLA continuation dispatched to another fiber can fulfill
        // a dependency while this module is still kEvaluating and crash V8 with
        // "Check failed: status() >= kEvaluatingAsync." in SourceTextModule::GetCycleRoot.
        //
        // Note: a separate counter (not m_module_evaluating) is used so that
        // global require keeps working inside the evaluated module body, as
        // fibjs allows require() in -e code (see eval_test.js).
        m_isolate->m_eval_evaluating++;
        v8::Local<v8::Value> result = evaluateRootModule(m_isolate, root_module, module_refs, _context);
        m_isolate->m_eval_evaluating--;

        if (result.IsEmpty()) {
            saveModule();
            return result_t(CALL_E_JAVASCRIPT);
        }

        // Wait for the promise to resolve
        if (result->IsPromise()) {
            v8::Local<v8::Promise> promise = result.As<v8::Promise>();
            result = m_isolate->await(promise);
            if (result.IsEmpty()) {
                saveModule();
                return result_t(CALL_E_JAVASCRIPT);
            }
        }

        saveModule();
        retVal = result;
        return result_t();
    }

    v8::MaybeLocal<v8::Promise> async_import(exlib::string id, exlib::string base)
    {
        result_t hr;
        v8::Local<v8::Context> _context = m_isolate->context();

        obj_ptr<Buffer_base> data;
        v8::Local<v8::Value> exports;
        v8::Local<v8::Value> pendding;
        v8::Local<v8::Object> mod_record;
        bool isCJS = false;
        bool loaded = false;

        hr = resove_module(id, base, data, exports, pendding, isCJS, loaded, mod_record);
        if (hr.failed()) {
            // When hr == CALL_E_JAVASCRIPT, a V8 exception is already pending
            // (e.g. the CJS module threw at runtime). Calling ThrowResult would
            // construct a generic "JavaScript error." and overwrite the real
            // pending exception. Let V8 propagate the original exception instead.
            if (!hr.is_javascript())
                ThrowResult(hr);
            return v8::MaybeLocal<v8::Promise>();
        }

        // If module is being loaded by another concurrent import, return its pendding promise
        if (!IsEmpty(pendding))
            return pendding.As<v8::Promise>();

        // `loaded` rather than IsEmpty(exports): a module may legitimately
        // export null (a JSON file holding `null`, module.exports = null), and
        // that must not be mistaken for "not loaded yet" and loaded twice.
        if (loaded) {
            // For cached modules, directly return the exports. A CommonJS
            // export object reaches import() as the namespace itself and gets
            // the `default` binding here; a real ES module namespace is
            // returned untouched (see withDefaultExport).
            v8::Local<v8::Value> ns = withDefaultExport(m_isolate, mod_record, exports, isCJS);

            v8::Local<v8::Promise::Resolver> resolver;
            if (!v8::Promise::Resolver::New(_context).ToLocal(&resolver))
                return v8::MaybeLocal<v8::Promise>();
            if (!resolver->Resolve(_context, ns).FromMaybe(false))
                return v8::MaybeLocal<v8::Promise>();

            return resolver->GetPromise();
        }

        SandBox::Context context(m_sb, id);

        v8::Local<v8::String> strExports = m_isolate->NewString("exports");
        v8::Local<v8::String> strModule = m_isolate->NewString(id);
        v8::Local<v8::Value> mod_exports = v8::Object::New(m_isolate->m_isolate);

        v8::Local<v8::Object> mod = v8::Object::New(m_isolate->m_isolate);
        mod->Set(_context, m_isolate->NewString("id"), strModule).IsJust();
        mod->Set(_context, strExports, mod_exports).IsJust();
        mod->Set(_context, m_isolate->NewString("filename"), strModule).IsJust();

        v8::Local<v8::Promise::Resolver> resolver;
        if (!v8::Promise::Resolver::New(_context).ToLocal(&resolver))
            return v8::MaybeLocal<v8::Promise>();
        m_resolver.Reset(m_isolate->m_isolate, resolver);

        v8::Local<v8::Private> strPendding = v8::Private::ForApi(m_isolate->m_isolate, m_isolate->NewString("pendding"));
        mod->SetPrivate(_context, strPendding, resolver->GetPromise()).IsJust();

        // Mark as ESM module
        v8::Local<v8::Private> strIsModule = v8::Private::ForApi(m_isolate->m_isolate, m_isolate->NewString("isModule"));
        mod->SetPrivate(_context, strIsModule, v8::True(m_isolate->m_isolate)).IsJust();

        v8::Local<v8::Object> mods = m_sb->mods();

        // Register module to mods BEFORE load_module to prevent race condition
        // when concurrent imports try to load the same module
        mods->Set(_context, strModule, mod).IsJust();

        v8::Local<v8::Module> root_module = load_module(id, data.As<Buffer>(), exports);
        if (root_module.IsEmpty()) {
            // Clean up on failure
            mod->DeletePrivate(_context, strPendding).IsJust();
            mod->Delete(_context, strExports).IsJust();
            mods->Delete(_context, strModule).IsJust();
            return v8::MaybeLocal<v8::Promise>();
        }

        hr = evaluate(id, mod, root_module);
        if (hr.ok()) {
            v8::Local<v8::Promise::Resolver> resolver = m_resolver.Get(m_isolate->m_isolate);
            if (resolver.IsEmpty())
                return v8::MaybeLocal<v8::Promise>();
            return resolver->GetPromise();
        }

        saveModule();

        mod->DeletePrivate(_context, strPendding).IsJust();

        mod->Delete(_context, strExports).IsJust();
        mods->Delete(_context, strModule).IsJust();

        return v8::MaybeLocal<v8::Promise>();
    }

private:
    // For dynamic import: check pendding promise and return it if module is being loaded
    result_t resove_module(exlib::string& id, exlib::string base, obj_ptr<Buffer_base>& data,
        v8::Local<v8::Value>& exports, v8::Local<v8::Value>& pendding, bool& isCJS, bool& loaded,
        v8::Local<v8::Object>& mod_out)
    {
        result_t hr;

        v8::Local<v8::Object> mod;
        hr = m_sb->resolve(base, id, data, SandBox::kESModule, mod, &pendding);
        if (hr.is_not_found())
            return result_t::make(UV_ENOENT).with_code("ERR_MODULE_NOT_FOUND").with_message("Cannot find module '" + id + "' imported from " + m_sb->m_pending_module);

        if (hr.failed())
            return hr;

        // If pendding promise is returned, let caller handle it
        if (!IsEmpty(pendding))
            return result_t();

        if (IsEmpty(mod)) {
            result_t hr;
            SandBox::ModuleTypeInfo info;

            hr = m_sb->resolveModuleType(id, info);
            if (hr.failed())
                return hr;

            if (info.type == SandBox::ModuleType::kCommonJS) {
                hr = m_sb->installScript(id, data, mod, false);
                // has_payload(): the description is the signal (a stored syntax
                // error), not which code carries it (A0.3).
                if (hr.has_payload()) {
                    const ErrorPayload* p = hr.payload();
                    exlib::string err_msg = p ? p->message : exlib::string();
                    // If the file uses ESM syntax but was detected as CJS (e.g., .js
                    // file with import/export but no "type": "module" in package.json),
                    // treat it as ESM: leave mod empty so the caller loads it as ESM.
                    if (err_msg.find("ESM syntax detected; retry as ES module.") == exlib::string::npos)
                        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kSyntaxError).with_message(err_msg);
                } else if (hr.failed()) {
                    // CALL_E_JAVASCRIPT: a V8 exception is already pending.
                    // Return directly to let it propagate.
                    return hr;
                }
            }
        }

        if (!IsEmpty(mod)) {
            // Check if module is ESM or CJS by looking at isModule private marker
            v8::Local<v8::Context> _context = m_isolate->context();
            v8::Local<v8::Private> strIsModule = v8::Private::ForApi(m_isolate->m_isolate, m_isolate->NewString("isModule"));
            JSValue isModuleVal = mod->GetPrivate(_context, strIsModule);
            bool isESM = !isModuleVal->IsUndefined() && isModuleVal->IsTrue();
            isCJS = !isESM;

            hr = m_sb->wait_module(mod, exports);
            if (hr.failed())
                return hr;

            // The record is where import() caches the namespace it hands back
            // (see defaultWrapper), so the caller needs the same object the
            // module map holds.
            mod_out = mod;
            loaded = true;
            return result_t();
        }

        return result_t();
    }

    // For static imports in resolveModuleTree: no pendding check needed
    result_t resove_module(exlib::string& id, exlib::string base, obj_ptr<Buffer_base>& data, v8::Local<v8::Value>& exports, bool& isCJS)
    {
        result_t hr;

        v8::Local<v8::Object> mod;
        hr = m_sb->resolve(base, id, data, SandBox::kESModule, mod);
        if (hr.is_not_found())
            return result_t::make(UV_ENOENT).with_code("ERR_MODULE_NOT_FOUND").with_message("Cannot find module '" + id + "' imported from " + m_sb->m_pending_module);

        if (hr.failed())
            return hr;

        if (IsEmpty(mod)) {
            result_t hr;
            SandBox::ModuleTypeInfo info;

            hr = m_sb->resolveModuleType(id, info);
            if (hr.failed())
                return hr;

            if (info.type == SandBox::ModuleType::kCommonJS) {
                hr = m_sb->installScript(id, data, mod, false);
                // has_payload(): the description is the signal (a stored syntax
                // error), not which code carries it (A0.3).
                if (hr.has_payload()) {
                    const ErrorPayload* p = hr.payload();
                    exlib::string err_msg = p ? p->message : exlib::string();
                    // If the file uses ESM syntax but was detected as CJS (e.g., .js
                    // file with import/export but no "type": "module" in package.json),
                    // treat it as ESM: leave mod empty so the caller loads it as ESM.
                    if (err_msg.find("ESM syntax detected; retry as ES module.") == exlib::string::npos)
                        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kSyntaxError).with_message(err_msg);
                } else if (hr.failed()) {
                    // CALL_E_JAVASCRIPT: a V8 exception is already pending.
                    // Return directly to let it propagate.
                    return hr;
                }
            }
        }

        if (!IsEmpty(mod)) {
            // Check if module is ESM or CJS by looking at isModule private marker
            v8::Local<v8::Context> _context = m_isolate->context();
            v8::Local<v8::Private> strIsModule = v8::Private::ForApi(m_isolate->m_isolate, m_isolate->NewString("isModule"));
            JSValue isModuleVal = mod->GetPrivate(_context, strIsModule);
            bool isESM = !isModuleVal->IsUndefined() && isModuleVal->IsTrue();
            isCJS = !isESM;

            // For ESM modules still being evaluated (has pendding promise),
            // skip wait_module if v8::Module is already in module_map.
            // V8 handles ESM circular dependencies via live bindings natively;
            // blocking here would deadlock when a dynamic import triggers
            // a static import back to the evaluating module.
            if (isESM) {
                v8::Local<v8::Private> strPendding = v8::Private::ForApi(m_isolate->m_isolate, m_isolate->NewString("pendding"));
                JSValue p = mod->GetPrivate(_context, strPendding);
                if (p->IsPromise() && m_sb->module_map.find(id) != m_sb->module_map.end())
                    return result_t();
            }

            hr = m_sb->wait_module(mod, exports);
            if (hr.failed())
                return hr;

            return result_t();
        }

        return result_t();
    }

    v8::Local<v8::Module> load_module(exlib::string id, Buffer* data_, v8::Local<v8::Value> exports)
    {
        class LoadScope {
        public:
            LoadScope(SandBox* sb)
                : m_rt(Runtime::current())
                , m_sb(sb)

            {
                m_sb->m_module_pendings++;
                m_prev_sb = m_rt->m_module_pending;
                m_rt->m_module_pending = m_sb;
            }

            ~LoadScope()
            {
                m_rt->m_module_pending = m_prev_sb;
                if (--m_sb->m_module_pendings == 0)
                    m_sb->module_deps_map.clear();
            }

        private:
            Runtime* m_rt;
            SandBox* m_sb;
            SandBox* m_prev_sb;
        };

        v8::Local<v8::Context> _context = m_isolate->context();

        LoadScope scope(m_sb);

        v8::Local<v8::Module> root_module = compile_module(id, data_, exports);
        if (root_module.IsEmpty())
            return root_module;

        result_t hr = resolveModuleTree(id, root_module);
        if (hr.ok()) {
            v8::Maybe<bool> result = root_module->InstantiateModule(_context, resolveModuleCallback);
            if (!result.FromMaybe(false))
                hr = result_t(CALL_E_JAVASCRIPT);
            else {
                // After InstantiateModule succeeds, init import.meta for all SourceTextModules
                // Must be done after instantiation to avoid V8 Reset assertion failure
                for (auto& ref : module_refs) {
                    v8::Local<v8::Module> mod = ref->second.first.Get(m_isolate->m_isolate);
                    // Only init import meta for SourceTextModule (not SyntheticModule)
                    if (!mod->IsSyntheticModule()) {
                        m_sb->m_pending_module = ref->first;
                        initImportMeta(m_isolate->m_isolate, mod);
                    }
                }
            }
        }

        if (hr.failed()) {
            if (!hr.is_javascript())
                ThrowResult(hr);
            return v8::Local<v8::Module>();
        }

        return root_module;
    }

    v8::Local<v8::Module> compile_module(exlib::string id, Buffer* data_, v8::Local<v8::Value> exports, bool isCJS = false)
    {
        v8::Local<v8::Context> _context = m_isolate->context();
        v8::Local<v8::Module> module;

        SandBox::module_map_iter it = m_sb->module_map.find(id);
        if (it != m_sb->module_map.end()) {
            it->second.second++;
            module_refs.push_back(it);

            return it->second.first.Get(m_isolate->m_isolate);
        }

        // exports.IsEmpty() means "no exports were produced for this id" (the
        // id names source text, not a loaded module). The looser IsEmpty()
        // helper would also treat a module that exports null - a JSON file
        // holding `null`, or `module.exports = null` - as unloaded and try to
        // compile its raw source as an ES module.
        if (!exports.IsEmpty()) {
            v8::Local<v8::Object> obj;
            bool has_props = false;

            // A CommonJS module may export a primitive (`module.exports = 42`,
            // or a JSON file holding a number, string or null). There are no
            // named exports to copy in that case; the value is only reachable
            // as the `default` binding.
            if (exports->IsObject()) {
                obj = exports.As<v8::Object>();
                has_props = true;
            }

            v8::Local<v8::Array> names;
            int length = 0;
            if (has_props && !obj->GetPropertyNames(_context).ToLocal(&names))
                return v8::Local<v8::Module>();
            if (has_props)
                length = names->Length();

            std::vector<v8::Local<v8::String>> export_names;
            std::vector<v8::Local<v8::String>> named_names;
            std::vector<v8::Local<v8::Value>> named_values;

            v8::Local<v8::String> strDefault = m_isolate->NewString("default");
            // For ESM (not CJS): exports is ModuleNamespace, need to get 'default' from it
            // For CJS: exports itself is the default value
            // Also treat plain objects with __esModule marker (the CJS interop
            // facade built for require(esm)) as namespace-like: their default
            // export is obj.default, not the whole object.
            bool isESMNamespace = !isCJS && (exports->IsModuleNamespaceObject()
                || (has_props && obj->Has(_context, m_isolate->NewString("__esModule")).FromMaybe(false)));

            // For CJS: always add default (exports itself is the default)
            // For ESM: only add default if the module has it
            bool hasDefault = isCJS || (has_props && obj->Has(_context, strDefault).FromMaybe(false));
            if (hasDefault)
                export_names.push_back(strDefault);
            for (int i = 0; i < length; ++i) {
                v8::Local<v8::Value> name_val;
                if (!names->Get(_context, i).ToLocal(&name_val))
                    return v8::Local<v8::Module>();
                v8::Local<v8::String> name;
                if (!name_val->ToString(_context).ToLocal(&name))
                    return v8::Local<v8::Module>();
                v8::String::Utf8Value sname(m_isolate->m_isolate, name);
                if (!qstrcmp(*sname, "default"))
                    continue;

                // Reading an enumerable getter can throw (for example the
                // builtin console's width/height getters when stderr is not a
                // terminal). A failed read must not abort the whole import:
                // skip that export and keep the rest, like defaultWrapper does
                // for dynamic import().
                v8::Local<v8::Value> value;
                {
                    TryCatch try_catch;
                    value = obj->Get(_context, name).FromMaybe(v8::Local<v8::Value>());
                    if (try_catch.HasCaught() || value.IsEmpty())
                        continue;
                }
                export_names.push_back(name);
                named_names.push_back(name);
                named_values.push_back(value);
            }

            module = v8::Module::CreateSyntheticModule(m_isolate->m_isolate, m_isolate->NewString(id),
                v8::MemorySpan<const v8::Local<v8::String>>(export_names.data(), export_names.size()), ModuleEvaluationSteps);

            module->InstantiateModule(_context, resolveModuleCallback).IsJust();
            module->Evaluate(_context).FromMaybe(v8::Local<v8::Value>());

            // Set default export if present
            if (hasDefault) {
                // For ESM ModuleNamespace: get 'default' from namespace object
                // For CJS: use exports object itself as default
                if (isESMNamespace) {
                    v8::Local<v8::Value> defaultValue = obj->Get(_context, strDefault).FromMaybe(v8::Local<v8::Value>());
                    if (defaultValue.IsEmpty())
                        return v8::Local<v8::Module>();
                    module->SetSyntheticModuleExport(m_isolate->m_isolate, strDefault, defaultValue).IsJust();
                } else {
                    module->SetSyntheticModuleExport(m_isolate->m_isolate, strDefault, exports).IsJust();
                }
            }

            // Set named exports
            for (size_t i = 0; i < named_names.size(); ++i)
                module->SetSyntheticModuleExport(m_isolate->m_isolate, named_names[i], named_values[i]).IsJust();
        } else {
            exlib::string exception;

            {
                TryCatch try_catch;

                if (is_typescript(id)) {
                    // Content key: identical sources share one entry, wherever they live
                    size_t key = ts_cache_key(data_->data(), data_->length());

                    // Owns the stripped buffer so that data_ stays valid until the
                    // module is compiled.
                    obj_ptr<Buffer_base> stripped_js;

                    // Try to get cached JS first (skips small files automatically)
                    obj_ptr<Buffer_base> cached_js;
                    if (ts_cache_get(key, data_->length(), cached_js)) {
                        // Cache hit: use cached JS
                        data_ = Buffer::Cast(cached_js);
                    } else {
                        // Cache miss: strip TypeScript types. The source buffer belongs
                        // to the isolate's file cache (every sandbox in this process
                        // shares it), so the stripper works on a copy of its own.
                        try {
                            stripped_js = ts_strip::stripToBuffer(data_->data(), data_->length());
                        } catch (const std::exception& e) {
                            exception = e.what();
                        }

                        if (exception.empty()) {
                            data_ = Buffer::Cast(stripped_js);
                            // Async save to cache (fire and forget, zero copy with ref counting)
                            ts_cache_set(key, data_);
                        }
                    }
                    if (exception.empty()) {
                        v8::Local<v8::PrimitiveArray> pargs = v8::PrimitiveArray::New(m_isolate->m_isolate, 1);
                        pargs->Set(m_isolate->m_isolate, 0, v8::Number::New(m_isolate->m_isolate, m_sb->m_id));
                        v8::ScriptOrigin so_origin(m_isolate->NewString(id), 0, 0, false,
                            -1, v8::Local<v8::Value>(), false, false, true, pargs);

                        v8::ScriptCompiler::Source source(m_isolate->NewString((const char*)data_->data(), data_->length()), so_origin);
                        module = v8::ScriptCompiler::CompileModule(m_isolate->m_isolate, &source)
                                     .FromMaybe(v8::Local<v8::Module>());
                        if (module.IsEmpty())
                            exception = GetException(try_catch, result_t(), false, false);
                    }
                } else {
                    v8::Local<v8::PrimitiveArray> pargs = v8::PrimitiveArray::New(m_isolate->m_isolate, 1);
                    pargs->Set(m_isolate->m_isolate, 0, v8::Number::New(m_isolate->m_isolate, m_sb->m_id));
                    v8::ScriptOrigin so_origin(m_isolate->NewString(id), 0, 0, false,
                        -1, v8::Local<v8::Value>(), false, false, true, pargs);

                    v8::ScriptCompiler::Source source(m_isolate->NewString((const char*)data_->data(), data_->length()), so_origin);
                    module = v8::ScriptCompiler::CompileModule(m_isolate->m_isolate, &source).FromMaybe(v8::Local<v8::Module>());
                    if (module.IsEmpty())
                        exception = GetException(try_catch, result_t(), false, false);
                }
            }

            if (module.IsEmpty()) {
                ThrowError(exception);
                return v8::Local<v8::Module>();
            }
        }

        it = m_sb->module_map.emplace(id, std::make_pair<v8::Global<v8::Module>, int32_t>(v8::Global<v8::Module>(m_isolate->m_isolate, module), 1)).first;
        module_refs.push_back(it);

        return module;
    }

    result_t resolveModuleTree(exlib::string base, v8::Local<v8::Module> module)
    {
        v8::Local<v8::Context> _context = m_isolate->context();
        int module_id = module->GetIdentityHash();
        std::unordered_map<int32_t, std::unordered_map<exlib::string, v8::Global<v8::Module>>>::iterator it = m_sb->module_deps_map.find(module_id);
        if (it == m_sb->module_deps_map.end())
            it = m_sb->module_deps_map.emplace(module_id, std::unordered_map<exlib::string, v8::Global<v8::Module>>()).first;
        std::unordered_map<exlib::string, v8::Global<v8::Module>>& deps = it->second;

        v8::Local<v8::FixedArray> module_requests = module->GetModuleRequests();
        for (int i = 0, length = module_requests->Length(); i < length; ++i) {
            v8::Local<v8::ModuleRequest> module_request = module_requests->Get(_context, i).As<v8::ModuleRequest>();
            exlib::string dep_id = ToString(m_isolate->m_isolate, module_request->GetSpecifier());
            exlib::string id = dep_id;

            if (deps.find(id) != deps.end())
                continue;

            result_t hr;
            obj_ptr<Buffer_base> data;
            v8::Local<v8::Value> exports;
            bool isCJS = false;

            exlib::string pname;
            path_base::dirname(base, pname);

            // Set pending module for error reporting before resolving
            m_sb->m_pending_module = base;

            hr = resove_module(id, pname, data, exports, isCJS);
            if (hr.failed())
                return hr;

            v8::Local<v8::Module> dep_module = compile_module(id, data.As<Buffer>(), exports, isCJS);
            if (dep_module.IsEmpty())
                return result_t(CALL_E_JAVASCRIPT);

            deps.emplace(dep_id, v8::Global<v8::Module>(m_isolate->m_isolate, dep_module));

            hr = resolveModuleTree(id, dep_module);
            if (hr.failed())
                return hr;
        }

        return result_t();
    }

    result_t evaluate(exlib::string id, v8::Local<v8::Object> mod, v8::Local<v8::Module> root_module)
    {
        v8::Local<v8::Context> _context = m_isolate->context();

        m_isolate->m_module_evaluating++;

        TryCatch try_catch;
        v8::Local<v8::Value> result = evaluateRootModule(m_isolate, root_module, module_refs, _context);

        m_isolate->m_module_evaluating--;

        if (result.IsEmpty()) {
            try_catch.ReThrow();
            return result_t(CALL_E_JAVASCRIPT);
        }

        if (!result->IsPromise())
            return result_t(CALL_E_JAVASCRIPT);

        v8::Local<v8::Promise> promise = result.As<v8::Promise>();

        v8::Local<v8::Function> on_then, on_reject;
        if (!v8::Function::New(_context, promise_then, wrap(m_isolate)).ToLocal(&on_then)
            || !v8::Function::New(_context, promise_reject, wrap(m_isolate)).ToLocal(&on_reject))
            return result_t(CALL_E_JAVASCRIPT);

        promise->Then(_context, on_then, on_reject)
            .FromMaybe(v8::Local<v8::Promise>());

        return result_t();
    }

private:
    static v8::MaybeLocal<v8::Value> ModuleEvaluationSteps(v8::Local<v8::Context> context, v8::Local<v8::Module> module)
    {
        v8::Isolate* isolate = context->GetIsolate();

        v8::Local<v8::Promise::Resolver> resolver;
        if (!v8::Promise::Resolver::New(context).ToLocal(&resolver))
            return v8::MaybeLocal<v8::Value>();
        if (!resolver->Resolve(context, v8::Undefined(isolate)).FromMaybe(false))
            return v8::MaybeLocal<v8::Value>();
        return resolver->GetPromise();
    }

    static v8::MaybeLocal<v8::Module> resolveModuleCallback(v8::Local<v8::Context> context,
        v8::Local<v8::String> specifier, v8::Local<v8::FixedArray> import_assertions,
        v8::Local<v8::Module> referrer)
    {
        Isolate* isolate = Isolate::current(context);
        Runtime* rt = Runtime::current();

        SandBox* sb = rt->m_module_pending;

        int module_id = referrer->GetIdentityHash();
        std::unordered_map<int32_t, std::unordered_map<exlib::string, v8::Global<v8::Module>>>::iterator it = sb->module_deps_map.find(module_id);
        if (it == sb->module_deps_map.end())
            return v8::MaybeLocal<v8::Module>();

        std::unordered_map<exlib::string, v8::Global<v8::Module>>& deps = it->second;
        exlib::string id = ToString(isolate->m_isolate, specifier);
        std::unordered_map<exlib::string, v8::Global<v8::Module>>::iterator it2 = deps.find(id);
        if (it2 == deps.end())
            return v8::MaybeLocal<v8::Module>();

        return v8::MaybeLocal<v8::Module>(it2->second.Get(isolate->m_isolate));
    }

    static void promise_then(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        Isolate* isolate = Isolate::current(args);
        v8::Local<v8::Context> context = isolate->context();
        obj_ptr<esm_importer> impoter = esm_importer::getInstance(args.Data());
        SandBox::module_map_iter& root_module = impoter->module_refs[0];
        v8::Local<v8::Module> module = root_module->second.first.Get(isolate->m_isolate);
        v8::Local<v8::Value> result = module->GetModuleNamespace();

        v8::Local<v8::Promise::Resolver> resolver = impoter->m_resolver.Get(isolate->m_isolate);
        if (resolver.IsEmpty())
            return;
        resolver->Resolve(context, result).IsJust();

        v8::Local<v8::Object> mods = impoter->m_sb->mods();
        v8::Local<v8::Value> _mod = mods->Get(context, isolate->NewString(root_module->first)).FromMaybe(v8::Local<v8::Value>());
        if (!IsEmpty(_mod)) {
            v8::Local<v8::Object> mod = _mod.As<v8::Object>();
            v8::Local<v8::Private> strPendding = v8::Private::ForApi(isolate->m_isolate, isolate->NewString("pendding"));

            mod->DeletePrivate(context, strPendding).IsJust();
            // Store the module namespace in mod.exports. When retrieved via
            // wait_module(), the namespace is wrapped with __esModule=true if
            // needed (see SandBox_resolve.cpp). compile_module() also detects
            // the __esModule marker and treats the object as namespace-like.
            mod->Set(context, isolate->NewString("exports"), result).IsJust();
        }

        impoter->saveModule();
    }

    static void promise_reject(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        Isolate* isolate = Isolate::current(args);
        v8::Local<v8::Context> context = isolate->context();

        obj_ptr<esm_importer> impoter = esm_importer::getInstance(args.Data());
        v8::Local<v8::Promise::Resolver> resolver = impoter->m_resolver.Get(isolate->m_isolate);
        if (resolver.IsEmpty())
            return;
        resolver->Reject(context, args[0]).IsJust();

        SandBox::module_map_iter& root_module = impoter->module_refs[0];
        v8::Local<v8::Object> mods = impoter->m_sb->mods();
        v8::Local<v8::Value> _mod = mods->Get(context, isolate->NewString(root_module->first)).FromMaybe(v8::Local<v8::Value>());
        if (!IsEmpty(_mod)) {
            v8::Local<v8::Object> mod = _mod.As<v8::Object>();
            v8::Local<v8::Private> strPendding = v8::Private::ForApi(isolate->m_isolate, isolate->NewString("pendding"));

            mod->DeletePrivate(context, strPendding).IsJust();
            mod->Delete(context, isolate->NewString("exports")).IsJust();
            mods->Delete(context, isolate->NewString(root_module->first)).IsJust();
        }

        impoter->saveModule();
    }

    void saveModule()
    {
        v8::Local<v8::Context> _context = m_isolate->context();
        v8::Local<v8::Object> mods = m_sb->mods();

        for (int32_t i = 0, length = module_refs.size(); i < length; ++i) {
            SandBox::module_map_iter& it = module_refs[i];

            if (i > 0) {
                v8::Local<v8::Module> module = it->second.first.Get(m_isolate->m_isolate);
                v8::Module::Status status = module->GetStatus();
                if (status == v8::Module::Status::kEvaluated) {
                    v8::Local<v8::String> strId = m_isolate->NewString(it->first);
                    if (!mods->Has(_context, strId).FromMaybe(false)) {
                        v8::Local<v8::Object> mod = v8::Object::New(m_isolate->m_isolate);

                        mod->Set(_context, m_isolate->NewString("id"), strId).IsJust();
                        mod->Set(_context, m_isolate->NewString("exports"), module->GetModuleNamespace()).IsJust();
                        mod->Set(_context, m_isolate->NewString("filename"), strId).IsJust();

                        // Mark as ESM module
                        v8::Local<v8::Private> strIsModule = v8::Private::ForApi(m_isolate->m_isolate, m_isolate->NewString("isModule"));
                        mod->SetPrivate(_context, strIsModule, v8::True(m_isolate->m_isolate)).IsJust();

                        mods->Set(_context, strId, mod).IsJust();
                    }
                }
            }

            if (--it->second.second == 0)
                m_sb->module_map.erase(it);
        }
    }

public:
    obj_ptr<SandBox> m_sb;
    Isolate* m_isolate;

    std::vector<SandBox::module_map_iter> module_refs;
    v8::Global<v8::Promise::Resolver> m_resolver;
};

void SandBox::ImportMetaObjectCallback(v8::Local<v8::Context> context, v8::Local<v8::Module> module,
    v8::Local<v8::Object> meta)
{
    Isolate* isolate = Isolate::current(context);
    Runtime* rt = Runtime::current();

    SandBox* sb = rt->m_module_pending;
    if (sb == nullptr)
        return;

    meta->SetPrivate(context, v8::Private::ForApi(isolate->m_isolate, isolate->NewString("sandbox")), sb->wrap()).IsJust();

    exlib::string path_name;
    path_base::dirname(sb->m_pending_module, path_name);

    meta->Set(context, isolate->NewString("dirname"), isolate->NewString(path_name)).IsJust();
    meta->Set(context, isolate->NewString("filename"), isolate->NewString(sb->m_pending_module)).IsJust();

    obj_ptr<UrlObject_base> u;
    url_base::pathToFileURL(sb->m_pending_module, nullptr, u);

    exlib::string url;
    u->get_href(url);

    meta->Set(context, isolate->NewString("url"), isolate->NewString(url)).IsJust();
}

v8::MaybeLocal<v8::Promise> SandBox::async_import(exlib::string id, exlib::string base)
{
    Isolate* isolate = holder();
    obj_ptr<esm_importer> importer = new esm_importer(this);
    return importer->async_import(id, base);
}

v8::MaybeLocal<v8::Promise> SandBox::ImportModuleDynamically(v8::Local<v8::Context> context,
    v8::Local<v8::Data> host_defined_options, v8::Local<v8::Value> resource_name,
    v8::Local<v8::String> specifier, v8::Local<v8::FixedArray> import_assertions)
{
    Isolate* isolate = Isolate::current(context);
    v8::Local<v8::PrimitiveArray> _host_options = host_defined_options.As<v8::PrimitiveArray>();
    uint32_t id = _host_options->Get(isolate->m_isolate, 0)->Uint32Value(context).FromMaybe(0);

    exlib::string base = ToString(isolate->m_isolate, resource_name);
    exlib::string spec = ToString(isolate->m_isolate, specifier);
    exlib::string pname;
    path_base::dirname(base, pname);

    auto it = isolate->m_sandboxes.find(id);
    if (it == isolate->m_sandboxes.end()) {
        // Throw JavaScript error instead of segfault
        exlib::string error_msg = "Cannot import module '" + spec + "': Sandbox has been garbage collected";
        isolate->m_isolate->ThrowException(
            v8::Exception::Error(isolate->NewString(error_msg))
        );
        return v8::MaybeLocal<v8::Promise>();
    }
    
    return it->second->async_import(spec, pname);
}

result_t mjs_Loader::run(SandBox::Context* ctx, Buffer_base* src, exlib::string name,
    exlib::string arg_names, std::vector<v8::Local<v8::Value>>& args, bool in_cjs)
{
    if (!in_cjs)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_REQUIRE_ESM").with_message("SandBox: ECMAScript modules are not supported in require; please use import instead.");

    obj_ptr<esm_importer> importer = new esm_importer(ctx->m_sb);
    return importer->require(name, src, args[2].As<v8::Object>());
}

result_t SandBox::evalModule(exlib::string code, exlib::string fname, v8::Local<v8::Value>& retVal)
{
    obj_ptr<esm_importer> importer = new esm_importer(this);
    return importer->eval(code, fname, retVal);
}
}