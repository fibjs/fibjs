/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "module.h"


namespace fibjs {
inline ClassInfo& module_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "createRequire", s_static_createRequire, true, ClassData::ASYNC_SYNC },
        { "isBuiltin", s_static_isBuiltin, true, ClassData::ASYNC_SYNC },
        { "enableCompileCache", s_static_enableCompileCache, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "builtinModules", s_static_get_builtinModules, block_set, true }
    };

    static ClassData s_cd = {
        "module", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void module_base::s_static_createRequire(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "base");

    ARG_NAMED(exlib::string, 0, "base");

    hr = createRequire(v0, vr);

    METHOD_RETURN();
}

inline void module_base::s_static_get_builtinModules(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_builtinModules(vr);

    METHOD_RETURN();
}

inline void module_base::s_static_isBuiltin(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(v8::Local<v8::Value>, 0, v8::Undefined(isolate->m_isolate), "id");

    hr = isBuiltin(v0, vr);

    METHOD_RETURN();
}

inline void module_base::s_static_enableCompileCache(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "cacheDir");

    hr = enableCompileCache(v0, vr);

    METHOD_RETURN();
}

}
