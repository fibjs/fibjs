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
class assert_base;
class ConsoleObject_base;

class console_base : public object_base {
    DECLARE_CLASS(console_base);

public:
    using Union_add_cfg = std::variant<v8::Local<v8::Object>, v8::Local<v8::Array>>;
    using Union_use_cfg = std::variant<v8::Local<v8::Object>, v8::Local<v8::Array>>;

public:
    enum {
        C_FATAL = 0,
        C_ALERT = 1,
        C_CRIT = 2,
        C_ERROR = 3,
        C_WARN = 4,
        C_NOTICE = 5,
        C_INFO = 6,
        C_DEBUG = 7,
        C_PRINT = 9,
        C_NOTSET = 10
    };

public:
    // console_base
    static result_t get_loglevel(int32_t& retVal);
    static result_t set_loglevel(int32_t newVal);
    static result_t get_width(int32_t& retVal);
    static result_t get_height(int32_t& retVal);
    static result_t add(exlib::string type);
    static result_t add(Union_add_cfg cfg);
    static result_t use(exlib::string type);
    static result_t use(Union_use_cfg cfg);
    static result_t reset();
    static result_t log(OptArgs args);
    static result_t debug(OptArgs args);
    static result_t info(OptArgs args);
    static result_t notice(OptArgs args);
    static result_t warn(OptArgs args);
    static result_t warning(OptArgs args);
    static result_t error(OptArgs args);
    static result_t crit(OptArgs args);
    static result_t critical(OptArgs args);
    static result_t alert(OptArgs args);
    static result_t trace(OptArgs args);
    static result_t dir(v8::Local<v8::Value> obj, InspectOptions* options);
    static result_t table(v8::Local<v8::Value> obj);
    static result_t table(v8::Local<v8::Value> obj, std::vector<exlib::string>& fields);
    static result_t print(OptArgs args);
    static result_t moveTo(int32_t row, int32_t column);
    static result_t hideCursor();
    static result_t showCursor();
    static result_t clear();
    static result_t readLine(exlib::string msg, exlib::string& retVal, AsyncHandle ac);
    static result_t getpass(exlib::string msg, exlib::string& retVal, AsyncHandle ac);
    static result_t time(exlib::string label);
    static result_t timeElapse(exlib::string label);
    static result_t timeEnd(exlib::string label);
    static result_t timeLog(exlib::string label, OptArgs args);
    static result_t count(exlib::string label);
    static result_t countReset(exlib::string label);
    static result_t group(OptArgs args);
    static result_t groupCollapsed(OptArgs args);
    static result_t groupEnd();

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<console_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_get_loglevel(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_loglevel(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_width(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_height(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_add(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_use(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_reset(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_log(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_debug(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_info(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_notice(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_warn(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_warning(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_error(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_crit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_critical(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_alert(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_trace(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_dir(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_table(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_print(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_moveTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_hideCursor(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_showCursor(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_clear(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_readLine(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getpass(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_time(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_timeElapse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_timeEnd(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_timeLog(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_count(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_countReset(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_group(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_groupCollapsed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_groupEnd(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_STATICVALUE2(console_base, readLine, exlib::string, exlib::string);
    ASYNC_STATICVALUE2(console_base, getpass, exlib::string, exlib::string);
};
}

#include "ifs/InspectOptions.h"
#include "ifs/assert.h"
#include "ifs/ConsoleObject.h"
#include "console.inl.h"
