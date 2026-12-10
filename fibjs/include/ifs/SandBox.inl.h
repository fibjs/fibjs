/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "SandBox.h"


namespace fibjs {
inline ClassInfo& SandBox_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "addBuiltinModules", s_addBuiltinModules, false, ClassData::ASYNC_SYNC },
        { "add", s_add, false, ClassData::ASYNC_SYNC },
        { "addScript", s_addScript, false, ClassData::ASYNC_SYNC },
        { "remove", s_remove, false, ClassData::ASYNC_SYNC },
        { "has", s_has, false, ClassData::ASYNC_SYNC },
        { "clone", s_clone, false, ClassData::ASYNC_SYNC },
        { "freeze", s_freeze, false, ClassData::ASYNC_SYNC },
        { "run", s_run, false, ClassData::ASYNC_SYNC },
        { "resolve", s_resolve, false, ClassData::ASYNC_SYNC },
        { "require", s_require, false, ClassData::ASYNC_SYNC },
        { "import", s_import, false, ClassData::ASYNC_SYNC },
        { "setModuleCompiler", s_setModuleCompiler, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "global", s_get_global, block_set, false },
        { "modules", s_get_modules, block_set, false }
    };

    static ClassData s_cd = {
        "SandBox", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void SandBox_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void SandBox_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SandBox_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(ValueMap, 0, ValueMap(), "mods");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(2, 2, "require");

    ARG_NAMED(ValueMap, 0, "mods");
    ARG_NAMED(v8::Local<v8::Function>, 1, "require");

    hr = _new(v0, v1, vr, args.This());

    METHOD_OVER_NAMED(2, 2, "global");

    ARG_NAMED(ValueMap, 0, "mods");
    ARG_NAMED(v8::Local<v8::Object>, 1, "global");

    hr = _new(v0, v1, vr, args.This());

    METHOD_OVER_NAMED(3, 3, "global");

    ARG_NAMED(ValueMap, 0, "mods");
    ARG_NAMED(v8::Local<v8::Function>, 1, "require");
    ARG_NAMED(v8::Local<v8::Object>, 2, "global");

    hr = _new(v0, v1, v2, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t SandBox_base::load(v8::Local<v8::Value> v, obj_ptr<SandBox_base>& retVal)
{
    obj_ptr<SandBox_base> vr;

    LOAD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(ValueMap, 0, ValueMap(), "mods");

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void SandBox_base::s_addBuiltinModules(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(SandBox_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->addBuiltinModules();

    METHOD_VOID();
}

inline void SandBox_base::s_add(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(SandBox_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "mod");

    ARG_NAMED(exlib::string, 0, "id");
    ARG_NAMED(v8::Local<v8::Value>, 1, "mod");

    hr = pInst->add(v0, v1);

    METHOD_OVER_NAMED(1, 1, "mods");

    ARG_NAMED(ValueMap, 0, "mods");

    hr = pInst->add(v0);

    METHOD_VOID();
}

inline void SandBox_base::s_addScript(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(SandBox_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "script");

    ARG_NAMED(exlib::string, 0, "srcname");
    ARG(Union_addScript_script, 1);

    hr = pInst->addScript(v0, v1, vr);

    METHOD_RETURN();
}

inline void SandBox_base::s_remove(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(SandBox_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "id");

    ARG_NAMED(exlib::string, 0, "id");

    hr = pInst->remove(v0);

    METHOD_VOID();
}

inline void SandBox_base::s_has(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(SandBox_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "id");

    ARG_NAMED(exlib::string, 0, "id");

    hr = pInst->has(v0, vr);

    METHOD_RETURN();
}

inline void SandBox_base::s_clone(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SandBox_base> vr;

    METHOD_INSTANCE(SandBox_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->clone(vr);

    METHOD_RETURN();
}

inline void SandBox_base::s_freeze(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(SandBox_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->freeze();

    METHOD_VOID();
}

inline void SandBox_base::s_run(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(SandBox_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "fname");

    ARG_NAMED(exlib::string, 0, "fname");

    hr = pInst->run(v0);

    METHOD_VOID();
}

inline void SandBox_base::s_resolve(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(SandBox_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "base");

    ARG_NAMED(exlib::string, 0, "id");
    ARG_NAMED(exlib::string, 1, "base");

    hr = pInst->resolve(v0, v1, vr);

    METHOD_RETURN();
}

inline void SandBox_base::s_require(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(SandBox_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "base");

    ARG_NAMED(exlib::string, 0, "id");
    ARG_NAMED(exlib::string, 1, "base");

    hr = pInst->require(v0, v1, vr);

    METHOD_RETURN();
}

inline void SandBox_base::s_import(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Promise> vr;

    METHOD_INSTANCE(SandBox_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "base");

    ARG_NAMED(exlib::string, 0, "id");
    ARG_NAMED(exlib::string, 1, "base");

    hr = pInst->import(v0, v1, vr);

    METHOD_RETURN();
}

inline void SandBox_base::s_setModuleCompiler(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(SandBox_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "compiler");

    ARG_NAMED(exlib::string, 0, "extname");
    ARG_NAMED(v8::Local<v8::Function>, 1, "compiler");

    hr = pInst->setModuleCompiler(v0, v1);

    METHOD_VOID();
}

inline void SandBox_base::s_get_global(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(SandBox_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_global(vr);

    METHOD_RETURN();
}

inline void SandBox_base::s_get_modules(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ValueMap vr;

    METHOD_INSTANCE(SandBox_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_modules(vr);

    METHOD_RETURN();
}

}
