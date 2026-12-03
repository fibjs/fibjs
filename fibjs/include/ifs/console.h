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

namespace fibjs {
inline ClassInfo& console_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "add", s_static_add, true, ClassData::ASYNC_SYNC },
        { "use", s_static_use, true, ClassData::ASYNC_SYNC },
        { "reset", s_static_reset, true, ClassData::ASYNC_SYNC },
        { "log", s_static_log, true, ClassData::ASYNC_SYNC },
        { "debug", s_static_debug, true, ClassData::ASYNC_SYNC },
        { "info", s_static_info, true, ClassData::ASYNC_SYNC },
        { "notice", s_static_notice, true, ClassData::ASYNC_SYNC },
        { "warn", s_static_warn, true, ClassData::ASYNC_SYNC },
        { "warning", s_static_warning, true, ClassData::ASYNC_SYNC },
        { "error", s_static_error, true, ClassData::ASYNC_SYNC },
        { "crit", s_static_crit, true, ClassData::ASYNC_SYNC },
        { "critical", s_static_critical, true, ClassData::ASYNC_SYNC },
        { "alert", s_static_alert, true, ClassData::ASYNC_SYNC },
        { "trace", s_static_trace, true, ClassData::ASYNC_SYNC },
        { "dir", s_static_dir, true, ClassData::ASYNC_SYNC },
        { "table", s_static_table, true, ClassData::ASYNC_SYNC },
        { "print", s_static_print, true, ClassData::ASYNC_SYNC },
        { "moveTo", s_static_moveTo, true, ClassData::ASYNC_SYNC },
        { "hideCursor", s_static_hideCursor, true, ClassData::ASYNC_SYNC },
        { "showCursor", s_static_showCursor, true, ClassData::ASYNC_SYNC },
        { "clear", s_static_clear, true, ClassData::ASYNC_SYNC },
        { "readLine", s_static_readLine, true, ClassData::ASYNC_ASYNC },
        { "getpass", s_static_getpass, true, ClassData::ASYNC_ASYNC },
        { "time", s_static_time, true, ClassData::ASYNC_SYNC },
        { "timeElapse", s_static_timeElapse, true, ClassData::ASYNC_SYNC },
        { "timeEnd", s_static_timeEnd, true, ClassData::ASYNC_SYNC },
        { "timeLog", s_static_timeLog, true, ClassData::ASYNC_SYNC },
        { "count", s_static_count, true, ClassData::ASYNC_SYNC },
        { "countReset", s_static_countReset, true, ClassData::ASYNC_SYNC },
        { "group", s_static_group, true, ClassData::ASYNC_SYNC },
        { "groupCollapsed", s_static_groupCollapsed, true, ClassData::ASYNC_SYNC },
        { "groupEnd", s_static_groupEnd, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "assert", assert_base::class_info },
        { "Console", ConsoleObject_base::class_info }
    };

    static ClassData::ClassProperty s_property[] = {
        { "loglevel", s_static_get_loglevel, s_static_set_loglevel, true },
        { "width", s_static_get_width, block_set, true },
        { "height", s_static_get_height, block_set, true }
    };

    static ClassData::ClassConst s_const[] = {
        { "FATAL", ClassData::CONST_Integer, { .intValue = C_FATAL } },
        { "ALERT", ClassData::CONST_Integer, { .intValue = C_ALERT } },
        { "CRIT", ClassData::CONST_Integer, { .intValue = C_CRIT } },
        { "ERROR", ClassData::CONST_Integer, { .intValue = C_ERROR } },
        { "WARN", ClassData::CONST_Integer, { .intValue = C_WARN } },
        { "NOTICE", ClassData::CONST_Integer, { .intValue = C_NOTICE } },
        { "INFO", ClassData::CONST_Integer, { .intValue = C_INFO } },
        { "DEBUG", ClassData::CONST_Integer, { .intValue = C_DEBUG } },
        { "PRINT", ClassData::CONST_Integer, { .intValue = C_PRINT } },
        { "NOTSET", ClassData::CONST_Integer, { .intValue = C_NOTSET } }
    };

    static ClassData s_cd = {
        "console", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, ARRAYSIZE(s_property), s_property, ARRAYSIZE(s_const), s_const, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void console_base::s_static_get_loglevel(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_loglevel(vr);

    METHOD_RETURN();
}

inline void console_base::s_static_set_loglevel(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "loglevel");

    hr = set_loglevel(v0);

    METHOD_VOID();
}

inline void console_base::s_static_get_width(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_width(vr);

    METHOD_RETURN();
}

inline void console_base::s_static_get_height(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_height(vr);

    METHOD_RETURN();
}

inline void console_base::s_static_add(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "type");

    ARG_NAMED(exlib::string, 0, "type");

    hr = add(v0);

    METHOD_OVER_NAMED(1, 1, "cfg");

    ARG(Union_add_cfg, 0);

    hr = add(v0);

    METHOD_VOID();
}

inline void console_base::s_static_use(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "type");

    ARG_NAMED(exlib::string, 0, "type");

    hr = use(v0);

    METHOD_OVER_NAMED(1, 1, "cfg");

    ARG(Union_use_cfg, 0);

    hr = use(v0);

    METHOD_VOID();
}

inline void console_base::s_static_reset(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = reset();

    METHOD_VOID();
}

inline void console_base::s_static_log(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = log(v0);

    METHOD_VOID();
}

inline void console_base::s_static_debug(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = debug(v0);

    METHOD_VOID();
}

inline void console_base::s_static_info(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = info(v0);

    METHOD_VOID();
}

inline void console_base::s_static_notice(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = notice(v0);

    METHOD_VOID();
}

inline void console_base::s_static_warn(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = warn(v0);

    METHOD_VOID();
}

inline void console_base::s_static_warning(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = warning(v0);

    METHOD_VOID();
}

inline void console_base::s_static_error(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = error(v0);

    METHOD_VOID();
}

inline void console_base::s_static_crit(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = crit(v0);

    METHOD_VOID();
}

inline void console_base::s_static_critical(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = critical(v0);

    METHOD_VOID();
}

inline void console_base::s_static_alert(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = alert(v0);

    METHOD_VOID();
}

inline void console_base::s_static_trace(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = trace(v0);

    METHOD_VOID();
}

inline void console_base::s_static_dir(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "obj");

    ARG_NAMED(v8::Local<v8::Value>, 0, "obj");
    OPT_ARG_NAMED(obj_ptr<InspectOptions>, 1, new InspectOptions(), "options");

    hr = dir(v0, (InspectOptions*)v1);

    METHOD_VOID();
}

inline void console_base::s_static_table(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "obj");

    ARG_NAMED(v8::Local<v8::Value>, 0, "obj");

    hr = table(v0);

    METHOD_OVER_NAMED(2, 2, "fields");

    ARG_NAMED(v8::Local<v8::Value>, 0, "obj");
    ARG_NAMED(std::vector<exlib::string>, 1, "fields");

    hr = table(v0, v1);

    METHOD_VOID();
}

inline void console_base::s_static_print(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = print(v0);

    METHOD_VOID();
}

inline void console_base::s_static_moveTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "column");

    ARG_NAMED(int32_t, 0, "row");
    ARG_NAMED(int32_t, 1, "column");

    hr = moveTo(v0, v1);

    METHOD_VOID();
}

inline void console_base::s_static_hideCursor(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = hideCursor();

    METHOD_VOID();
}

inline void console_base::s_static_showCursor(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = showCursor();

    METHOD_VOID();
}

inline void console_base::s_static_clear(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = clear();

    METHOD_VOID();
}

inline void console_base::s_static_readLine(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    ASYNC_METHOD_ENTER("console.readLine");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "msg");

    if (!cb.IsEmpty())
        hr = acb_readLine(v0, cb, args);
    else
        hr = ac_readLine(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void console_base::s_static_getpass(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    ASYNC_METHOD_ENTER("console.getpass");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "msg");

    if (!cb.IsEmpty())
        hr = acb_getpass(v0, cb, args);
    else
        hr = ac_getpass(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void console_base::s_static_time(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "time", "label");

    hr = time(v0);

    METHOD_VOID();
}

inline void console_base::s_static_timeElapse(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "time", "label");

    hr = timeElapse(v0);

    METHOD_VOID();
}

inline void console_base::s_static_timeEnd(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "time", "label");

    hr = timeEnd(v0);

    METHOD_VOID();
}

inline void console_base::s_static_timeLog(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "time", "label");
    ARG_LIST(1);

    hr = timeLog(v0, v1);

    METHOD_VOID();
}

inline void console_base::s_static_count(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "default", "label");

    hr = count(v0);

    METHOD_VOID();
}

inline void console_base::s_static_countReset(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "default", "label");

    hr = countReset(v0);

    METHOD_VOID();
}

inline void console_base::s_static_group(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = group(v0);

    METHOD_VOID();
}

inline void console_base::s_static_groupCollapsed(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = groupCollapsed(v0);

    METHOD_VOID();
}

inline void console_base::s_static_groupEnd(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = groupEnd();

    METHOD_VOID();
}
}
