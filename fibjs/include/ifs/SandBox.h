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
#include "../OrderedMap.h"
#include "ifs/MapTypes.h"

namespace fibjs {

class Buffer_base;

class SandBox_base : public object_base {
    DECLARE_CLASS(SandBox_base);

public:
    using Union_addScript_script = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // SandBox_base
    static result_t _new(ValueMap& mods, obj_ptr<SandBox_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(ValueMap& mods, v8::Local<v8::Function> require, obj_ptr<SandBox_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(ValueMap& mods, v8::Local<v8::Object> global, obj_ptr<SandBox_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(ValueMap& mods, v8::Local<v8::Function> require, v8::Local<v8::Object> global, obj_ptr<SandBox_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t addBuiltinModules() = 0;
    virtual result_t add(exlib::string id, v8::Local<v8::Value> mod) = 0;
    virtual result_t add(ValueMap& mods) = 0;
    virtual result_t addScript(exlib::string srcname, Union_addScript_script script, v8::Local<v8::Value>& retVal) = 0;
    virtual result_t remove(exlib::string id) = 0;
    virtual result_t has(exlib::string id, bool& retVal) = 0;
    virtual result_t clone(obj_ptr<SandBox_base>& retVal) = 0;
    virtual result_t freeze() = 0;
    virtual result_t run(exlib::string fname) = 0;
    virtual result_t resolve(exlib::string id, exlib::string base, exlib::string& retVal) = 0;
    virtual result_t require(exlib::string id, exlib::string base, v8::Local<v8::Value>& retVal) = 0;
    virtual result_t import(exlib::string id, exlib::string base, v8::Local<v8::Promise>& retVal) = 0;
    virtual result_t setModuleCompiler(exlib::string extname, v8::Local<v8::Function> compiler) = 0;
    virtual result_t get_global(v8::Local<v8::Object>& retVal) = 0;
    virtual result_t get_modules(ValueMap& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<SandBox_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_addBuiltinModules(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_add(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_addScript(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_remove(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_has(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_clone(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_freeze(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_run(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolve(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_require(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_import(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setModuleCompiler(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_global(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_modules(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "SandBox.inl.h"
