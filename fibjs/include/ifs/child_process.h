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
class ChildProcessOptions;
class Buffer_base;
class SshOptions;

class child_process_base : public object_base {
    DECLARE_CLASS(child_process_base);

public:
    using Union_execSync_ret = std::variant<std::nullptr_t, obj_ptr<Buffer_base>, exlib::string>;
    using Union_execFileSync_ret = std::variant<std::nullptr_t, obj_ptr<Buffer_base>, exlib::string>;

public:
    class SpawnSyncType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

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
        std::vector<std::variant<obj_ptr<Buffer_base>, exlib::string, std::nullptr_t>> output{std::nullptr_t{}};
        std::variant<obj_ptr<Buffer_base>, exlib::string, std::nullptr_t> stdout{std::nullptr_t{}};
        std::variant<obj_ptr<Buffer_base>, exlib::string, std::nullptr_t> stderr{std::nullptr_t{}};
        std::variant<int32_t, std::nullptr_t> status{std::nullptr_t{}};
        std::variant<exlib::string, std::nullptr_t> signal{std::nullptr_t{}};
        Variant error;
    };

public:
    // child_process_base
    static result_t spawn(exlib::string command, v8::Local<v8::Array> args, ChildProcessOptions* options, obj_ptr<ChildProcess_base>& retVal);
    static result_t spawn(exlib::string command, ChildProcessOptions* options, obj_ptr<ChildProcess_base>& retVal);
    static result_t exec(exlib::string command, v8::Local<v8::Function> callback, obj_ptr<ChildProcess_base>& retVal);
    static result_t exec(exlib::string command, ChildProcessOptions* options, v8::Local<v8::Function> callback, obj_ptr<ChildProcess_base>& retVal);
    static result_t execFile(exlib::string command, v8::Local<v8::Array> args, v8::Local<v8::Function> callback, obj_ptr<ChildProcess_base>& retVal);
    static result_t execFile(exlib::string command, v8::Local<v8::Array> args, ChildProcessOptions* options, v8::Local<v8::Function> callback, obj_ptr<ChildProcess_base>& retVal);
    static result_t execFile(exlib::string command, v8::Local<v8::Function> callback, obj_ptr<ChildProcess_base>& retVal);
    static result_t execFile(exlib::string command, ChildProcessOptions* options, v8::Local<v8::Function> callback, obj_ptr<ChildProcess_base>& retVal);
    static result_t spawnSync(exlib::string command, v8::Local<v8::Array> args, ChildProcessOptions* options, obj_ptr<SpawnSyncType>& retVal);
    static result_t spawnSync(exlib::string command, ChildProcessOptions* options, obj_ptr<SpawnSyncType>& retVal);
    static result_t execSync(exlib::string command, ChildProcessOptions* options, Union_execSync_ret& retVal);
    static result_t execFileSync(exlib::string command, v8::Local<v8::Array> args, ChildProcessOptions* options, Union_execFileSync_ret& retVal);
    static result_t execFileSync(exlib::string command, ChildProcessOptions* options, Union_execFileSync_ret& retVal);
    static result_t fork(exlib::string module, v8::Local<v8::Array> args, ChildProcessOptions* options, obj_ptr<ChildProcess_base>& retVal);
    static result_t fork(exlib::string module, ChildProcessOptions* options, obj_ptr<ChildProcess_base>& retVal);
    static result_t run(exlib::string command, v8::Local<v8::Array> args, ChildProcessOptions* options, int32_t& retVal, AsyncHandle ac);
    static result_t run(exlib::string command, ChildProcessOptions* options, int32_t& retVal, AsyncHandle ac);
    static result_t sh(v8::Local<v8::Array> strings, OptArgs args, exlib::string& retVal, AsyncHandle ac);
    static result_t ssh(exlib::string host, SshOptions* options, v8::Local<v8::Function>& retVal);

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
    ASYNC_STATICVALUE4(child_process_base, run, exlib::string, v8::Local<v8::Array>, obj_ptr<ChildProcessOptions>, int32_t);
    ASYNC_STATICVALUE3(child_process_base, run, exlib::string, obj_ptr<ChildProcessOptions>, int32_t);
    ASYNC_STATICVALUE3(child_process_base, sh, v8::Local<v8::Array>, OptArgs, exlib::string);
};
}

#include "ifs/ChildProcess.h"
#include "ifs/ChildProcessOptions.h"
#include "ifs/Buffer.h"
#include "ifs/SshOptions.h"
#include "child_process.inl.h"
