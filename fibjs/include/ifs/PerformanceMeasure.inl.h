/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "PerformanceMeasure.h"


namespace fibjs {
inline ClassInfo& PerformanceMeasure_base::class_info()
{
    static ClassData::ClassProperty s_property[] = {
        { "detail", s_get_detail, block_set, false }
    };

    static ClassData s_cd = {
        "PerformanceMeasure", false, s__new, NULL,
        0, NULL, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &PerformanceEntry_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void PerformanceMeasure_base::s_get_detail(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(PerformanceMeasure_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_detail(vr);

    METHOD_RETURN();
}

}
