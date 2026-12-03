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

namespace fibjs {
inline ClassInfo& ConsoleObject_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "log", s_log, false, ClassData::ASYNC_SYNC },
        { "debug", s_debug, false, ClassData::ASYNC_SYNC },
        { "info", s_info, false, ClassData::ASYNC_SYNC },
        { "notice", s_notice, false, ClassData::ASYNC_SYNC },
        { "warn", s_warn, false, ClassData::ASYNC_SYNC },
        { "warning", s_warning, false, ClassData::ASYNC_SYNC },
        { "error", s_error, false, ClassData::ASYNC_SYNC },
        { "crit", s_crit, false, ClassData::ASYNC_SYNC },
        { "critical", s_critical, false, ClassData::ASYNC_SYNC },
        { "alert", s_alert, false, ClassData::ASYNC_SYNC },
        { "trace", s_trace, false, ClassData::ASYNC_SYNC },
        { "dir", s_dir, false, ClassData::ASYNC_SYNC },
        { "table", s_table, false, ClassData::ASYNC_SYNC },
        { "time", s_time, false, ClassData::ASYNC_SYNC },
        { "timeElapse", s_timeElapse, false, ClassData::ASYNC_SYNC },
        { "timeEnd", s_timeEnd, false, ClassData::ASYNC_SYNC },
        { "timeLog", s_timeLog, false, ClassData::ASYNC_SYNC },
        { "count", s_count, false, ClassData::ASYNC_SYNC },
        { "countReset", s_countReset, false, ClassData::ASYNC_SYNC },
        { "group", s_group, false, ClassData::ASYNC_SYNC },
        { "groupCollapsed", s_groupCollapsed, false, ClassData::ASYNC_SYNC },
        { "groupEnd", s_groupEnd, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "section", s_get_section, block_set, false },
        { "enabled", s_get_enabled, block_set, false }
    };

    static ClassData s_cd = {
        "ConsoleObject", false, s__new, s__function,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void ConsoleObject_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void ConsoleObject_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ConsoleObject_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    METHOD_OVER_NAMED(2, 1, "out");

    ARG_NAMED(v8::Local<v8::Value>, 0, "out");
    OPT_ARG_NAMED(v8::Local<v8::Value>, 1, v8::Undefined(isolate->m_isolate), "err");

    hr = _new(v0, v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t ConsoleObject_base::load(v8::Local<v8::Value> v, obj_ptr<ConsoleObject_base>& retVal)
{
    obj_ptr<ConsoleObject_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(2, 1, "out");

    ARG_NAMED(v8::Local<v8::Value>, 0, "out");
    OPT_ARG_NAMED(v8::Local<v8::Value>, 1, v8::Undefined(isolate->m_isolate), "err");

    hr = _new(v0, v1, vr, args.This());

    LOAD_RETURN();
}

inline void ConsoleObject_base::s__function(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->_function(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_get_section(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_section(vr);

    METHOD_RETURN();
}

inline void ConsoleObject_base::s_get_enabled(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_enabled(vr);

    METHOD_RETURN();
}

inline void ConsoleObject_base::s_log(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->log(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_debug(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->debug(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_info(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->info(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_notice(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->notice(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_warn(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->warn(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_warning(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->warning(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_error(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->error(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_crit(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->crit(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_critical(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->critical(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_alert(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->alert(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_trace(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->trace(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_dir(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "obj");

    ARG_NAMED(v8::Local<v8::Value>, 0, "obj");
    OPT_ARG_NAMED(obj_ptr<InspectOptions>, 1, new InspectOptions(), "options");

    hr = pInst->dir(v0, (InspectOptions*)v1);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_table(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "obj");

    ARG_NAMED(v8::Local<v8::Value>, 0, "obj");

    hr = pInst->table(v0);

    METHOD_OVER_NAMED(2, 2, "fields");

    ARG_NAMED(v8::Local<v8::Value>, 0, "obj");
    ARG_NAMED(std::vector<exlib::string>, 1, "fields");

    hr = pInst->table(v0, v1);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_time(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "time", "label");

    hr = pInst->time(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_timeElapse(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "time", "label");

    hr = pInst->timeElapse(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_timeEnd(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "time", "label");

    hr = pInst->timeEnd(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_timeLog(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "time", "label");
    ARG_LIST(1);

    hr = pInst->timeLog(v0, v1);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_count(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "default", "label");

    hr = pInst->count(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_countReset(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "default", "label");

    hr = pInst->countReset(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_group(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->group(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_groupCollapsed(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->groupCollapsed(v0);

    METHOD_VOID();
}

inline void ConsoleObject_base::s_groupEnd(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ConsoleObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->groupEnd();

    METHOD_VOID();
}
}
