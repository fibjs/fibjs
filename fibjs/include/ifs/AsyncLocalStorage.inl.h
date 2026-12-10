/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "AsyncLocalStorage.h"


namespace fibjs {
inline ClassInfo& AsyncLocalStorage_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "snapshot", s_static_snapshot, true, ClassData::ASYNC_SYNC },
        { "bind", s_static_bind, true, ClassData::ASYNC_SYNC },
        { "disable", s_disable, false, ClassData::ASYNC_SYNC },
        { "getStore", s_getStore, false, ClassData::ASYNC_SYNC },
        { "enterWith", s_enterWith, false, ClassData::ASYNC_SYNC },
        { "run", s_run, false, ClassData::ASYNC_SYNC },
        { "exit", s_exit, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "name", s_get_name, block_set, false }
    };

    static ClassData s_cd = {
        "AsyncLocalStorage", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void AsyncLocalStorage_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void AsyncLocalStorage_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<AsyncLocalStorage_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<AsyncLocalStorageOptions>, 0, new AsyncLocalStorageOptions(), "options");

    hr = _new((AsyncLocalStorageOptions*)v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t AsyncLocalStorage_base::load(v8::Local<v8::Value> v, obj_ptr<AsyncLocalStorage_base>& retVal)
{
    obj_ptr<AsyncLocalStorage_base> vr;

    LOAD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<AsyncLocalStorageOptions>, 0, new AsyncLocalStorageOptions(), "options");

    hr = _new((AsyncLocalStorageOptions*)v0, vr, args.This());

    LOAD_RETURN();
}

inline void AsyncLocalStorage_base::s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(AsyncLocalStorage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_name(vr);

    METHOD_RETURN();
}

inline void AsyncLocalStorage_base::s_static_snapshot(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = snapshot(vr);

    METHOD_RETURN();
}

inline void AsyncLocalStorage_base::s_static_bind(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "fn");

    ARG_NAMED(v8::Local<v8::Function>, 0, "fn");

    hr = bind(v0, vr);

    METHOD_RETURN();
}

inline void AsyncLocalStorage_base::s_disable(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(AsyncLocalStorage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->disable();

    METHOD_VOID();
}

inline void AsyncLocalStorage_base::s_getStore(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(AsyncLocalStorage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getStore(vr);

    METHOD_RETURN();
}

inline void AsyncLocalStorage_base::s_enterWith(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(AsyncLocalStorage_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "store");

    ARG_NAMED(v8::Local<v8::Value>, 0, "store");

    hr = pInst->enterWith(v0);

    METHOD_VOID();
}

inline void AsyncLocalStorage_base::s_run(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(AsyncLocalStorage_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(-1, 2, "callback");

    ARG_NAMED(v8::Local<v8::Value>, 0, "store");
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");
    ARG_LIST(2);

    hr = pInst->run(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void AsyncLocalStorage_base::s_exit(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(AsyncLocalStorage_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(-1, 1, "callback");

    ARG_NAMED(v8::Local<v8::Function>, 0, "callback");
    ARG_LIST(1);

    hr = pInst->exit(v0, v1, vr);

    METHOD_RETURN();
}

}
