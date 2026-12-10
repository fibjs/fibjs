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

class module_base : public object_base {
    DECLARE_CLASS(module_base);

public:
    // module_base
    static result_t createRequire(exlib::string base, v8::Local<v8::Function>& retVal);
    static result_t get_builtinModules(std::vector<exlib::string>& retVal);
    static result_t isBuiltin(v8::Local<v8::Value> id, bool& retVal);
    static result_t enableCompileCache(exlib::string cacheDir, v8::Local<v8::Object>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<module_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_createRequire(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_builtinModules(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isBuiltin(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_enableCompileCache(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "module.inl.h"
