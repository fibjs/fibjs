/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "perf_hooks.h"


namespace fibjs {
inline ClassInfo& perf_hooks_base::class_info()
{
    static ClassData::ClassObject s_object[] = {
        { "PerformanceObserver", PerformanceObserver_base::class_info },
        { "performance", performance_base::class_info }
    };

    static ClassData s_cd = {
        "perf_hooks", true, s__new, NULL,
        0, NULL, ARRAYSIZE(s_object), s_object, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

}
