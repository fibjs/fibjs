/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "PerformanceObserverEntryList.h"


namespace fibjs {
inline ClassInfo& PerformanceObserverEntryList_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "getEntries", s_getEntries, false, ClassData::ASYNC_SYNC },
        { "getEntriesByName", s_getEntriesByName, false, ClassData::ASYNC_SYNC },
        { "getEntriesByType", s_getEntriesByType, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "PerformanceObserverEntryList", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void PerformanceObserverEntryList_base::s_getEntries(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<PerformanceEntry_base>> vr;

    METHOD_INSTANCE(PerformanceObserverEntryList_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getEntries(vr);

    METHOD_RETURN();
}

inline void PerformanceObserverEntryList_base::s_getEntriesByName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<PerformanceEntry_base>> vr;

    METHOD_INSTANCE(PerformanceObserverEntryList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");
    OPT_ARG_NAMED(exlib::string, 1, "", "entryType");

    hr = pInst->getEntriesByName(v0, v1, vr);

    METHOD_RETURN();
}

inline void PerformanceObserverEntryList_base::s_getEntriesByType(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<PerformanceEntry_base>> vr;

    METHOD_INSTANCE(PerformanceObserverEntryList_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "entryType");

    ARG_NAMED(exlib::string, 0, "entryType");

    hr = pInst->getEntriesByType(v0, vr);

    METHOD_RETURN();
}

}
