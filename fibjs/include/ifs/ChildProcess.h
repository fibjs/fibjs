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
    using Union_get_exitCode_ret = std::variant<int32_t, std::nullptr_t>;
    using Union_get_stdin_ret = std::variant<obj_ptr<Stream_base>, std::nullptr_t>;
    using Union_get_stdout_ret = std::variant<obj_ptr<Stream_base>, std::nullptr_t>;
    using Union_get_stderr_ret = std::variant<obj_ptr<Stream_base>, std::nullptr_t>;
    using Union_get_stdio_ret = std::variant<obj_ptr<Stream_base>, std::nullptr_t>;

public:
    class UsageType : public NType {
    public:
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
    virtual result_t kill(Union_kill_signal signal) = 0;
    virtual result_t join(int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t get_connected(bool& retVal) = 0;
    virtual result_t disconnect() = 0;
    virtual result_t send(v8::Local<v8::Value> msg) = 0;
    virtual result_t resize(int32_t cols, int32_t rows) = 0;
    virtual result_t get_cols(int32_t& retVal) = 0;
    virtual result_t get_rows(int32_t& retVal) = 0;
    virtual result_t usage(obj_ptr<UsageType>& retVal) = 0;
    virtual result_t get_pid(int32_t& retVal) = 0;
    virtual result_t get_killed(bool& retVal) = 0;
    virtual result_t get_exitCode(Union_get_exitCode_ret& retVal) = 0;
    virtual result_t get_stdin(Union_get_stdin_ret& retVal) = 0;
    virtual result_t get_stdout(Union_get_stdout_ret& retVal) = 0;
    virtual result_t get_stderr(Union_get_stderr_ret& retVal) = 0;
    virtual result_t get_stdio(std::vector<Union_get_stdio_ret>& retVal) = 0;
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
    static void s_get_killed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_exitCode(const v8::FunctionCallbackInfo<v8::Value>& args);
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

namespace fibjs {
inline ClassInfo& ChildProcess_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "kill", s_kill, false, ClassData::ASYNC_SYNC },
        { "join", s_join, false, ClassData::ASYNC_ASYNC },
        { "disconnect", s_disconnect, false, ClassData::ASYNC_SYNC },
        { "send", s_send, false, ClassData::ASYNC_SYNC },
        { "resize", s_resize, false, ClassData::ASYNC_SYNC },
        { "usage", s_usage, false, ClassData::ASYNC_SYNC },
        { "ref", s_ref, false, ClassData::ASYNC_SYNC },
        { "unref", s_unref, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "connected", s_get_connected, block_set, false },
        { "cols", s_get_cols, block_set, false },
        { "rows", s_get_rows, block_set, false },
        { "pid", s_get_pid, block_set, false },
        { "killed", s_get_killed, block_set, false },
        { "exitCode", s_get_exitCode, block_set, false },
        { "stdin", s_get_stdin, block_set, false },
        { "stdout", s_get_stdout, block_set, false },
        { "stderr", s_get_stderr, block_set, false },
        { "stdio", s_get_stdio, block_set, false },
        { "onexit", s_get_onexit, s_set_onexit, false },
        { "onmessage", s_get_onmessage, s_set_onmessage, false },
        { "onspawn", s_get_onspawn, s_set_onspawn, false },
        { "ondisconnect", s_get_ondisconnect, s_set_ondisconnect, false }
    };

    static ClassData s_cd = {
        "ChildProcess", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &EventEmitter_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void ChildProcess_base::s_kill(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(Union_kill_signal, 0, exlib::string("SIGTERM"), "signal");

    hr = pInst->kill(v0);

    METHOD_VOID();
}

inline void ChildProcess_base::s_join(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    ASYNC_METHOD_INSTANCE(ChildProcess_base);
    ASYNC_METHOD_ENTER("ChildProcess.join");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_join(cb, args);
    else
        hr = pInst->ac_join(vr);

    ASYNC_METHOD_RETURN();
}

inline void ChildProcess_base::s_get_connected(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_connected(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_disconnect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->disconnect();

    METHOD_VOID();
}

inline void ChildProcess_base::s_send(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "msg");

    ARG_NAMED(v8::Local<v8::Value>, 0, "msg");

    hr = pInst->send(v0);

    METHOD_VOID();
}

inline void ChildProcess_base::s_resize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "rows");

    ARG_NAMED(int32_t, 0, "cols");
    ARG_NAMED(int32_t, 1, "rows");

    hr = pInst->resize(v0, v1);

    METHOD_VOID();
}

inline void ChildProcess_base::s_get_cols(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_cols(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_rows(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_rows(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_usage(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<UsageType> vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->usage(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_pid(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_pid(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_killed(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_killed(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_exitCode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_exitCode_ret vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_exitCode(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_stdin(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_stdin_ret vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_stdin(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_stdout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_stdout_ret vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_stdout(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_stderr(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_stderr_ret vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_stderr(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_stdio(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<Union_get_stdio_ret> vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_stdio(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_onexit(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("exit", vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_set_onexit(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onexit");

    hr = pInst->setListener("exit", v0);

    METHOD_VOID();
}

inline void ChildProcess_base::s_get_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("message", vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_set_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onmessage");

    hr = pInst->setListener("message", v0);

    METHOD_VOID();
}

inline void ChildProcess_base::s_get_onspawn(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("spawn", vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_set_onspawn(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onspawn");

    hr = pInst->setListener("spawn", v0);

    METHOD_VOID();
}

inline void ChildProcess_base::s_get_ondisconnect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("disconnect", vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_set_ondisconnect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "ondisconnect");

    hr = pInst->setListener("disconnect", v0);

    METHOD_VOID();
}

inline void ChildProcess_base::s_ref(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ChildProcess_base> vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->ref(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_unref(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ChildProcess_base> vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->unref(vr);

    METHOD_RETURN();
}
}
