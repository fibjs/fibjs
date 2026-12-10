/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "PerformanceEntry.h"


namespace fibjs {
inline ClassInfo& PerformanceEntry_base::class_info()
{
    static ClassData::ClassProperty s_property[] = {
        { "name", s_get_name, block_set, false },
        { "entryType", s_get_entryType, block_set, false },
        { "startTime", s_get_startTime, block_set, false },
        { "duration", s_get_duration, block_set, false }
    };

    static ClassData s_cd = {
        "PerformanceEntry", false, s__new, NULL,
        0, NULL, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void PerformanceEntry_base::s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(PerformanceEntry_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_name(vr);

    METHOD_RETURN();
}

inline void PerformanceEntry_base::s_get_entryType(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(PerformanceEntry_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_entryType(vr);

    METHOD_RETURN();
}

inline void PerformanceEntry_base::s_get_startTime(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(PerformanceEntry_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_startTime(vr);

    METHOD_RETURN();
}

inline void PerformanceEntry_base::s_get_duration(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(PerformanceEntry_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_duration(vr);

    METHOD_RETURN();
}

}
