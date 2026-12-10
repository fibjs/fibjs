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

class PerformanceEntry_base : public object_base {
    DECLARE_CLASS(PerformanceEntry_base);

public:
    // PerformanceEntry_base
    virtual result_t get_name(exlib::string& retVal) = 0;
    virtual result_t get_entryType(exlib::string& retVal) = 0;
    virtual result_t get_startTime(double& retVal) = 0;
    virtual result_t get_duration(double& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<PerformanceEntry_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_entryType(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_startTime(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_duration(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "PerformanceEntry.inl.h"
