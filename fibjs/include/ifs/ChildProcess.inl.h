/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "ChildProcess.h"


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
        { "exitCode", s_get_exitCode, block_set, false },
        { "signalCode", s_get_signalCode, block_set, false },
        { "spawnfile", s_get_spawnfile, block_set, false },
        { "spawnargs", s_get_spawnargs, block_set, false },
        { "channel", s_get_channel, block_set, false },
        { "killed", s_get_killed, block_set, false },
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
    bool vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(Union_kill_signal, 0, exlib::string("SIGTERM"), "signal");

    hr = pInst->kill(v0, vr);

    METHOD_RETURN();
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
    bool vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "msg");

    ARG_NAMED(v8::Local<v8::Value>, 0, "msg");

    hr = pInst->send(v0, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG_NAMED(v8::Local<v8::Value>, 0, "msg");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = pInst->send(v0, v1, vr);

    METHOD_RETURN();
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

inline void ChildProcess_base::s_get_exitCode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_exitCode(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_signalCode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_signalCode(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_spawnfile(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_spawnfile(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_spawnargs(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_spawnargs(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_channel(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_channel(vr);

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

inline void ChildProcess_base::s_get_stdin(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_stdin(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_stdout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_stdout(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_stderr(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(ChildProcess_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_stderr(vr);

    METHOD_RETURN();
}

inline void ChildProcess_base::s_get_stdio(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<Stream_base>> vr;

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
