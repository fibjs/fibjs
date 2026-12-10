/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "performance.h"


namespace fibjs {
class Options_performance_mark_options : public obj_base {
public:
    LOAD_OPTIONS(Options_performance_mark_options, (startTime)(detail));

public:
    std::optional<double> startTime;
    std::optional<Variant> detail;
};

class Options_performance_measure_options : public obj_base {
public:
    LOAD_OPTIONS(Options_performance_measure_options, (start)(end)(duration)(detail));

public:
    std::optional<std::variant<exlib::string, double>> start;
    std::optional<std::variant<exlib::string, double>> end;
    std::optional<double> duration;
    std::optional<Variant> detail;
};

inline ClassInfo& performance_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "clearMarks", s_static_clearMarks, true, ClassData::ASYNC_SYNC },
        { "clearMeasures", s_static_clearMeasures, true, ClassData::ASYNC_SYNC },
        { "mark", s_static_mark, true, ClassData::ASYNC_SYNC },
        { "measure", s_static_measure, true, ClassData::ASYNC_SYNC },
        { "getEntries", s_static_getEntries, true, ClassData::ASYNC_SYNC },
        { "getEntriesByType", s_static_getEntriesByType, true, ClassData::ASYNC_SYNC },
        { "getEntriesByName", s_static_getEntriesByName, true, ClassData::ASYNC_SYNC },
        { "markResourceTiming", s_static_markResourceTiming, true, ClassData::ASYNC_SYNC },
        { "now", s_static_now, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "timeOrigin", s_static_get_timeOrigin, block_set, true }
    };

    static ClassData s_cd = {
        "performance", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void performance_base::s_static_clearMarks(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "name");

    hr = clearMarks(v0);

    METHOD_VOID();
}

inline void performance_base::s_static_clearMeasures(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "name");

    hr = clearMeasures(v0);

    METHOD_VOID();
}

inline void performance_base::s_static_mark(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");
    OPT_ARG_NAMED(obj_ptr<Options_performance_mark_options>, 1, new Options_performance_mark_options(), "options");

    hr = mark(v0, (Options_performance_mark_options*)v1);

    METHOD_VOID();
}

inline void performance_base::s_static_measure(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");
    OPT_ARG_NAMED(obj_ptr<Options_performance_measure_options>, 1, new Options_performance_measure_options(), "options");

    hr = measure(v0, (Options_performance_measure_options*)v1);

    METHOD_OVER_NAMED(3, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");
    OPT_ARG_NAMED(exlib::string, 1, "", "startMark");
    OPT_ARG_NAMED(exlib::string, 2, "", "endMark");

    hr = measure(v0, v1, v2);

    METHOD_VOID();
}

inline void performance_base::s_static_getEntries(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<PerformanceEntry_base>> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = getEntries(vr);

    METHOD_RETURN();
}

inline void performance_base::s_static_getEntriesByType(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<PerformanceEntry_base>> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "type");

    ARG_NAMED(exlib::string, 0, "type");

    hr = getEntriesByType(v0, vr);

    METHOD_RETURN();
}

inline void performance_base::s_static_getEntriesByName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<PerformanceEntry_base>> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");
    OPT_ARG_NAMED(exlib::string, 1, "", "type");

    hr = getEntriesByName(v0, v1, vr);

    METHOD_RETURN();
}

inline void performance_base::s_static_markResourceTiming(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(7, 7, "responseStatus");

    ARG_NAMED(v8::Local<v8::Object>, 0, "timingInfo");
    ARG_NAMED(exlib::string, 1, "requestedUrl");
    ARG_NAMED(exlib::string, 2, "initiatorType");
    ARG_NAMED(v8::Local<v8::Value>, 3, "global");
    ARG_NAMED(exlib::string, 4, "cacheState");
    ARG_NAMED(v8::Local<v8::Object>, 5, "bodyInfo");
    ARG_NAMED(int32_t, 6, "responseStatus");

    hr = markResourceTiming(v0, v1, v2, v3, v4, v5, v6);

    METHOD_VOID();
}

inline void performance_base::s_static_now(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = now(vr);

    METHOD_RETURN();
}

inline void performance_base::s_static_get_timeOrigin(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_timeOrigin(vr);

    METHOD_RETURN();
}

}
