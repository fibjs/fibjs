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

class Buffer_base;

class registry_base : public object_base {
    DECLARE_CLASS(registry_base);

public:
    enum {
        C_CLASSES_ROOT = 0,
        C_CURRENT_USER = 1,
        C_LOCAL_MACHINE = 2,
        C_USERS = 3,
        C_CURRENT_CONFIG = 5,
        C_SZ = 1,
        C_EXPAND_SZ = 2,
        C_DWORD = 4,
        C_QWORD = 11
    };

public:
    // registry_base
    static result_t listSubKey(int32_t root, exlib::string key, std::vector<exlib::string>& retVal);
    static result_t listValue(int32_t root, exlib::string key, std::vector<exlib::string>& retVal);
    static result_t get(int32_t root, exlib::string key, v8::Local<v8::Value>& retVal);
    static result_t get(int32_t root, exlib::string key, exlib::string name, v8::Local<v8::Value>& retVal);
    static result_t set(int32_t root, exlib::string key, double value, int32_t type);
    static result_t set(int32_t root, exlib::string key, std::vector<exlib::string>& values);
    static result_t set(int32_t root, exlib::string key, Buffer_base* value);
    static result_t set(int32_t root, exlib::string key, exlib::string value, int32_t type);
    static result_t set(int32_t root, exlib::string key, exlib::string name, double value, int32_t type);
    static result_t set(int32_t root, exlib::string key, exlib::string name, std::vector<exlib::string>& values);
    static result_t set(int32_t root, exlib::string key, exlib::string name, Buffer_base* value);
    static result_t set(int32_t root, exlib::string key, exlib::string name, exlib::string value, int32_t type);
    static result_t has(int32_t root, exlib::string key, bool& retVal);
    static result_t has(int32_t root, exlib::string key, exlib::string name, bool& retVal);
    static result_t del(int32_t root, exlib::string key);
    static result_t del(int32_t root, exlib::string key, exlib::string name);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<registry_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_listSubKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_listValue(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_has(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_del(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "registry.inl.h"
