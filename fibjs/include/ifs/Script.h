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

class ScriptOptions;
class ScriptRunOptions;
class Buffer_base;

class Script_base : public object_base {
    DECLARE_CLASS(Script_base);

public:
    // Script_base
    static result_t _new(exlib::string code, ScriptOptions* opts, obj_ptr<Script_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t runInContext(v8::Local<v8::Object> contextifiedObject, ScriptRunOptions* opts, v8::Local<v8::Value>& retVal) = 0;
    virtual result_t runInNewContext(v8::Local<v8::Object> contextObject, ScriptRunOptions* opts, v8::Local<v8::Value>& retVal) = 0;
    virtual result_t runInThisContext(ScriptRunOptions* opts, v8::Local<v8::Value>& retVal) = 0;
    virtual result_t createCachedData(obj_ptr<Buffer_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Script_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_runInContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_runInNewContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_runInThisContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_createCachedData(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/ScriptOptions.h"
#include "ifs/ScriptRunOptions.h"
#include "ifs/Buffer.h"
#include "Script.inl.h"
