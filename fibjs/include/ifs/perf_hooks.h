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

class PerformanceObserver_base;
class PerformanceEntry_base;
class PerformanceMark_base;
class PerformanceMeasure_base;
class PerformanceObserverEntryList_base;
class performance_base;

class perf_hooks_base : public object_base {
    DECLARE_CLASS(perf_hooks_base);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<perf_hooks_base>& retVal)
    { return result_t::type_mismatch(); }
};
}

#include "ifs/PerformanceObserver.h"
#include "ifs/PerformanceEntry.h"
#include "ifs/PerformanceMark.h"
#include "ifs/PerformanceMeasure.h"
#include "ifs/PerformanceObserverEntryList.h"
#include "ifs/performance.h"
#include "perf_hooks.inl.h"
