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

class SandBox_base;
class Script_base;
class VmRunOptions;

class vm_base : public object_base {
    DECLARE_CLASS(vm_base);

public:
    using Union_runInContext_opts = std::variant<obj_ptr<VmRunOptions>, exlib::string>;
    using Union_runInNewContext_opts = std::variant<obj_ptr<VmRunOptions>, exlib::string>;
    using Union_runInThisContext_opts = std::variant<obj_ptr<VmRunOptions>, exlib::string>;

public:
    // vm_base
    static result_t createContext(v8::Local<v8::Object> contextObject, v8::Local<v8::Object> opts, v8::Local<v8::Object>& retVal);
    static result_t isContext(v8::Local<v8::Object> contextObject, bool& retVal);
    static result_t runInContext(exlib::string code, v8::Local<v8::Object> contextifiedObject, Union_runInContext_opts opts, v8::Local<v8::Value>& retVal);
    static result_t runInNewContext(exlib::string code, v8::Local<v8::Object> contextObject, Union_runInNewContext_opts opts, v8::Local<v8::Value>& retVal);
    static result_t runInThisContext(exlib::string code, Union_runInThisContext_opts opts, v8::Local<v8::Value>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<vm_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_createContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_runInContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_runInNewContext(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_runInThisContext(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/SandBox.h"
#include "ifs/Script.h"
#include "ifs/VmRunOptions.h"
#include "vm.inl.h"
