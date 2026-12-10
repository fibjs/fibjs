/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Service.h"


namespace fibjs {
inline ClassInfo& Service_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "run", s_run, false, ClassData::ASYNC_ASYNC },
        { "install", s_static_install, true, ClassData::ASYNC_SYNC },
        { "remove", s_static_remove, true, ClassData::ASYNC_SYNC },
        { "start", s_static_start, true, ClassData::ASYNC_SYNC },
        { "stop", s_static_stop, true, ClassData::ASYNC_SYNC },
        { "restart", s_static_restart, true, ClassData::ASYNC_SYNC },
        { "isInstalled", s_static_isInstalled, true, ClassData::ASYNC_SYNC },
        { "isRunning", s_static_isRunning, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "name", s_get_name, s_set_name, false },
        { "onstop", s_get_onstop, s_set_onstop, false },
        { "onpause", s_get_onpause, s_set_onpause, false },
        { "oncontinue", s_get_oncontinue, s_set_oncontinue, false }
    };

    static ClassData s_cd = {
        "Service", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &EventEmitter_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Service_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void Service_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Service_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(3, 2, "worker");

    ARG_NAMED(exlib::string, 0, "name");
    ARG_NAMED(v8::Local<v8::Function>, 1, "worker");
    OPT_ARG_NAMED(EventMap, 2, EventMap(), "event");

    hr = _new(v0, v1, v2, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t Service_base::load(v8::Local<v8::Value> v, obj_ptr<Service_base>& retVal)
{
    return result_t::type_mismatch();
}

inline void Service_base::s_run(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Service_base);
    ASYNC_METHOD_ENTER("Service.run");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_run(cb, args);
    else
        hr = pInst->ac_run();

    ASYNC_METHOD_VOID();
}

inline void Service_base::s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(Service_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_name(vr);

    METHOD_RETURN();
}

inline void Service_base::s_set_name(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Service_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->set_name(v0);

    METHOD_VOID();
}

inline void Service_base::s_get_onstop(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Service_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("stop", vr);

    METHOD_RETURN();
}

inline void Service_base::s_set_onstop(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Service_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onstop");

    hr = pInst->setListener("stop", v0);

    METHOD_VOID();
}

inline void Service_base::s_get_onpause(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Service_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("pause", vr);

    METHOD_RETURN();
}

inline void Service_base::s_set_onpause(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Service_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onpause");

    hr = pInst->setListener("pause", v0);

    METHOD_VOID();
}

inline void Service_base::s_get_oncontinue(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Service_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("continue", vr);

    METHOD_RETURN();
}

inline void Service_base::s_set_oncontinue(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Service_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "oncontinue");

    hr = pInst->setListener("continue", v0);

    METHOD_VOID();
}

inline void Service_base::s_static_install(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(4, 2, "cmd");

    ARG_NAMED(exlib::string, 0, "name");
    ARG_NAMED(exlib::string, 1, "cmd");
    OPT_ARG_NAMED(exlib::string, 2, "", "displayName");
    OPT_ARG_NAMED(exlib::string, 3, "", "description");

    hr = install(v0, v1, v2, v3);

    METHOD_VOID();
}

inline void Service_base::s_static_remove(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = remove(v0);

    METHOD_VOID();
}

inline void Service_base::s_static_start(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = start(v0);

    METHOD_VOID();
}

inline void Service_base::s_static_stop(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = stop(v0);

    METHOD_VOID();
}

inline void Service_base::s_static_restart(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = restart(v0);

    METHOD_VOID();
}

inline void Service_base::s_static_isInstalled(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = isInstalled(v0, vr);

    METHOD_RETURN();
}

inline void Service_base::s_static_isRunning(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = isRunning(v0, vr);

    METHOD_RETURN();
}

}
