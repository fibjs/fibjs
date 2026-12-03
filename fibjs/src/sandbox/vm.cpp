/*
 * vm.cpp
 *
 *  Created on: Oct 15, 2023
 *      Author: lion
 */

#include "object.h"
#include "ifs/vm.h"
#include "ifs/ScriptOptions.h"
#include "ifs/ScriptRunOptions.h"

namespace fibjs {

DECLARE_MODULE(vm);

void vm_get_global(v8::Local<v8::Object> obj, v8::Local<v8::Object>& retVal)
{
    Isolate* isolate = Isolate::current(obj);
    v8::Local<v8::Context> context = isolate->context();

    v8::MaybeLocal<v8::Value> maybe_value = obj->GetPrivate(context,
        v8::Private::ForApi(isolate->m_isolate, isolate->NewString("_global")));
    if (!maybe_value.IsEmpty()) {
        v8::Local<v8::Value> value;
        if (maybe_value.ToLocal(&value) && value->IsObject())
            retVal = value.As<v8::Object>();
    }
}

result_t vm_base::createContext(v8::Local<v8::Object> contextObject, v8::Local<v8::Object> opts, v8::Local<v8::Object>& retVal)
{
    vm_get_global(contextObject, retVal);
    if (!retVal.IsEmpty()) {
        retVal = contextObject;
        return result_t();
    }

    obj_ptr<SandBox_base> sbox;

    ValueMap mods;
    retVal = contextObject;
    return SandBox_base::_new(mods, contextObject, sbox);
}

result_t vm_base::isContext(v8::Local<v8::Object> contextObject, bool& retVal)
{
    v8::Local<v8::Object> _global;
    vm_get_global(contextObject, _global);

    retVal = !_global.IsEmpty();

    return result_t();
}

// the filename form of the vm options: the string is carried as the script file
// name, the way the options object spells it
static obj_ptr<VmRunOptions> vm_filename_options(exlib::string filename)
{
    obj_ptr<VmRunOptions> opts = new VmRunOptions();
    opts->filename = filename;
    return opts;
}

// The record carries the compile options and the run limit together; the two
// native records keep serving vm.Script, which takes them separately.
static void vm_load_options(VmRunOptions* opts,
    obj_ptr<ScriptOptions>& compile_options, obj_ptr<ScriptRunOptions>& run_options)
{
    compile_options = new ScriptOptions();
    compile_options->filename = opts->filename;
    compile_options->lineOffset = opts->lineOffset;
    compile_options->columnOffset = opts->columnOffset;
    compile_options->cachedData = opts->cachedData;
    compile_options->type = opts->type;

    run_options = new ScriptRunOptions();
    run_options->timeout = opts->timeout;
}

result_t vm_base::runInContext(exlib::string code, v8::Local<v8::Object> contextifiedObject,
    Union_runInContext_opts opts, v8::Local<v8::Value>& retVal)
{
    obj_ptr<VmRunOptions> o = std::holds_alternative<exlib::string>(opts)
        ? vm_filename_options(std::get<exlib::string>(opts))
        : std::get<obj_ptr<VmRunOptions>>(opts);

    obj_ptr<ScriptOptions> compile_options;
    obj_ptr<ScriptRunOptions> run_options;
    vm_load_options(o.get(), compile_options, run_options);

    obj_ptr<Script_base> script;
    result_t hr = Script_base::_new(code, compile_options, script);
    if (hr.failed())
        return hr;

    return script->runInContext(contextifiedObject, run_options, retVal);
}

result_t vm_base::runInNewContext(exlib::string code, v8::Local<v8::Object> contextObject,
    Union_runInNewContext_opts opts, v8::Local<v8::Value>& retVal)
{
    obj_ptr<VmRunOptions> o = std::holds_alternative<exlib::string>(opts)
        ? vm_filename_options(std::get<exlib::string>(opts))
        : std::get<obj_ptr<VmRunOptions>>(opts);

    obj_ptr<ScriptOptions> compile_options;
    obj_ptr<ScriptRunOptions> run_options;
    vm_load_options(o.get(), compile_options, run_options);

    obj_ptr<Script_base> script;
    result_t hr = Script_base::_new(code, compile_options, script);
    if (hr.failed())
        return hr;

    return script->runInNewContext(contextObject, run_options, retVal);
}

result_t vm_base::runInThisContext(exlib::string code, Union_runInThisContext_opts opts,
    v8::Local<v8::Value>& retVal)
{
    obj_ptr<VmRunOptions> o = std::holds_alternative<exlib::string>(opts)
        ? vm_filename_options(std::get<exlib::string>(opts))
        : std::get<obj_ptr<VmRunOptions>>(opts);

    obj_ptr<ScriptOptions> compile_options;
    obj_ptr<ScriptRunOptions> run_options;
    vm_load_options(o.get(), compile_options, run_options);

    obj_ptr<Script_base> script;
    result_t hr = Script_base::_new(code, compile_options, script);
    if (hr.failed())
        return hr;

    return script->runInThisContext(run_options, retVal);
}

}
