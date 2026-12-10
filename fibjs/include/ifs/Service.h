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
#include "ifs/EventEmitter.h"

namespace fibjs {

class EventEmitter_base;

class Service_base : public EventEmitter_base {
    DECLARE_CLASS(Service_base);
    EVENT_SUPPORT();

public:
    // Service_base
    static result_t _new(exlib::string name, v8::Local<v8::Function> worker, EventMap& event, obj_ptr<Service_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t run(AsyncHandle ac) = 0;
    virtual result_t get_name(exlib::string& retVal) = 0;
    virtual result_t set_name(exlib::string newVal) = 0;
    static result_t install(exlib::string name, exlib::string cmd, exlib::string displayName, exlib::string description);
    static result_t remove(exlib::string name);
    static result_t start(exlib::string name);
    static result_t stop(exlib::string name);
    static result_t restart(exlib::string name);
    static result_t isInstalled(exlib::string name, bool& retVal);
    static result_t isRunning(exlib::string name, bool& retVal);

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Service_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_run(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onstop(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onstop(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onpause(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onpause(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_oncontinue(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_oncontinue(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_install(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_remove(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_start(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_stop(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_restart(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isInstalled(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isRunning(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBER0(Service_base, run);
};
}
#include "Service.inl.h"
