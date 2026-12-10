/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "vm.h"


namespace fibjs {
inline ClassInfo& vm_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "createContext", s_static_createContext, true, ClassData::ASYNC_SYNC },
        { "isContext", s_static_isContext, true, ClassData::ASYNC_SYNC },
        { "runInContext", s_static_runInContext, true, ClassData::ASYNC_SYNC },
        { "runInNewContext", s_static_runInNewContext, true, ClassData::ASYNC_SYNC },
        { "runInThisContext", s_static_runInThisContext, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "SandBox", SandBox_base::class_info },
        { "Script", Script_base::class_info }
    };

    static ClassData s_cd = {
        "vm", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void vm_base::s_static_createContext(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(v8::Local<v8::Object>, 0, v8::Object::New(isolate->m_isolate), "contextObject");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "opts");

    hr = createContext(v0, v1, vr);

    METHOD_RETURN();
}

inline void vm_base::s_static_isContext(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "contextObject");

    ARG_NAMED(v8::Local<v8::Object>, 0, "contextObject");

    hr = isContext(v0, vr);

    METHOD_RETURN();
}

inline void vm_base::s_static_runInContext(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "contextifiedObject");

    ARG_NAMED(exlib::string, 0, "code");
    ARG_NAMED(v8::Local<v8::Object>, 1, "contextifiedObject");
    OPT_ARG_NAMED(Union_runInContext_opts, 2, new VmRunOptions(), "opts");

    hr = runInContext(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void vm_base::s_static_runInNewContext(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 1, "code");

    ARG_NAMED(exlib::string, 0, "code");
    OPT_ARG_NAMED(v8::Local<v8::Object>, 1, v8::Object::New(isolate->m_isolate), "contextObject");
    OPT_ARG_NAMED(Union_runInNewContext_opts, 2, new VmRunOptions(), "opts");

    hr = runInNewContext(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void vm_base::s_static_runInThisContext(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "code");

    ARG_NAMED(exlib::string, 0, "code");
    OPT_ARG_NAMED(Union_runInThisContext_opts, 1, new VmRunOptions(), "opts");

    hr = runInThisContext(v0, v1, vr);

    METHOD_RETURN();
}

}
