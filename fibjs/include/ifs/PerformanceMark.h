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
#include "ifs/PerformanceEntry.h"

namespace fibjs {

class PerformanceEntry_base;

class PerformanceMark_base : public PerformanceEntry_base {
    DECLARE_CLASS(PerformanceMark_base);

public:
    // PerformanceMark_base
    virtual result_t get_detail(v8::Local<v8::Value>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<PerformanceMark_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_detail(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "PerformanceMark.inl.h"
