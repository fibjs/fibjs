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
#include "ifs/EventEmitter.h"

namespace fibjs {

class EventEmitter_base;
class Stream_base;

class ChildProcess_base : public EventEmitter_base {
    DECLARE_CLASS(ChildProcess_base);
    EVENT_SUPPORT();

public:
    using Union_kill_signal = std::variant<exlib::string, int32_t>;

public:
    class UsageType : public NType {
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
            retVal->Set(context, isolate->NewStringLiteral("rss"), GetReturnValue(isolate, rss)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, user));
            args.push_back(GetReturnValue(isolate, system));
            args.push_back(GetReturnValue(isolate, rss));
        }

    public:
        double user;
        double system;
        double rss;
    };

public:
    // ChildProcess_base
    virtual result_t kill(Union_kill_signal signal, bool& retVal) = 0;
    virtual result_t join(int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t get_connected(bool& retVal) = 0;
    virtual result_t disconnect() = 0;
    virtual result_t send(v8::Local<v8::Value> msg, bool& retVal) = 0;
    virtual result_t send(v8::Local<v8::Value> msg, v8::Local<v8::Function> callback, bool& retVal) = 0;
    virtual result_t resize(int32_t cols, int32_t rows) = 0;
    virtual result_t get_cols(int32_t& retVal) = 0;
    virtual result_t get_rows(int32_t& retVal) = 0;
    virtual result_t usage(obj_ptr<UsageType>& retVal) = 0;
    virtual result_t get_pid(int32_t& retVal) = 0;
    virtual result_t get_exitCode(int32_t& retVal) = 0;
    virtual result_t get_signalCode(exlib::string& retVal) = 0;
    virtual result_t get_spawnfile(exlib::string& retVal) = 0;
    virtual result_t get_spawnargs(std::vector<exlib::string>& retVal) = 0;
    virtual result_t get_channel(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t get_killed(bool& retVal) = 0;
    virtual result_t get_stdin(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t get_stdout(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t get_stderr(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t get_stdio(std::vector<obj_ptr<Stream_base>>& retVal) = 0;
    virtual result_t ref(obj_ptr<ChildProcess_base>& retVal) = 0;
    virtual result_t unref(obj_ptr<ChildProcess_base>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<ChildProcess_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_kill(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_join(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_connected(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_disconnect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_send(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_cols(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_rows(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_usage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_pid(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_exitCode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_signalCode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_spawnfile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_spawnargs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_channel(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_killed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_stdin(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_stdout(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_stderr(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_stdio(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onexit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onexit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onspawn(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onspawn(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ondisconnect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_ondisconnect(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_ref(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_unref(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE1(ChildProcess_base, join, int32_t);
};
}

#include "ifs/Stream.h"
#include "ChildProcess.inl.h"
