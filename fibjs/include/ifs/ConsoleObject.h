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

class InspectOptions;

class ConsoleObject_base : public object_base {
    DECLARE_CLASS(ConsoleObject_base);

public:
    // ConsoleObject_base
    static result_t _new(obj_ptr<ConsoleObject_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(v8::Local<v8::Value> out, v8::Local<v8::Value> err, obj_ptr<ConsoleObject_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t _function(OptArgs args) = 0;
    virtual result_t get_section(exlib::string& retVal) = 0;
    virtual result_t get_enabled(bool& retVal) = 0;
    virtual result_t log(OptArgs args) = 0;
    virtual result_t debug(OptArgs args) = 0;
    virtual result_t info(OptArgs args) = 0;
    virtual result_t notice(OptArgs args) = 0;
    virtual result_t warn(OptArgs args) = 0;
    virtual result_t warning(OptArgs args) = 0;
    virtual result_t error(OptArgs args) = 0;
    virtual result_t crit(OptArgs args) = 0;
    virtual result_t critical(OptArgs args) = 0;
    virtual result_t alert(OptArgs args) = 0;
    virtual result_t trace(OptArgs args) = 0;
    virtual result_t dir(v8::Local<v8::Value> obj, InspectOptions* options) = 0;
    virtual result_t table(v8::Local<v8::Value> obj) = 0;
    virtual result_t table(v8::Local<v8::Value> obj, std::vector<exlib::string>& fields) = 0;
    virtual result_t time(exlib::string label) = 0;
    virtual result_t timeElapse(exlib::string label) = 0;
    virtual result_t timeEnd(exlib::string label) = 0;
    virtual result_t timeLog(exlib::string label, OptArgs args) = 0;
    virtual result_t count(exlib::string label) = 0;
    virtual result_t countReset(exlib::string label) = 0;
    virtual result_t group(OptArgs args) = 0;
    virtual result_t groupCollapsed(OptArgs args) = 0;
    virtual result_t groupEnd() = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<ConsoleObject_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s__function(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_section(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_enabled(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_log(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_debug(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_info(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_notice(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_warn(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_warning(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_error(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_crit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_critical(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_alert(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_trace(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_dir(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_table(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_time(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_timeElapse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_timeEnd(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_timeLog(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_count(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_countReset(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_group(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_groupCollapsed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_groupEnd(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/InspectOptions.h"
#include "ConsoleObject.inl.h"
