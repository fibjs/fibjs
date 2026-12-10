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
#include <boost/preprocessor.hpp>

namespace fibjs {

class PerformanceEntry_base;
class Options_performance_mark_options;
class Options_performance_measure_options;

class performance_base : public object_base {
    DECLARE_CLASS(performance_base);

public:
    // performance_base
    static result_t clearMarks(exlib::string name);
    static result_t clearMeasures(exlib::string name);
    static result_t mark(exlib::string name, Options_performance_mark_options* options);
    static result_t measure(exlib::string name, Options_performance_measure_options* options);
    static result_t measure(exlib::string name, exlib::string startMark, exlib::string endMark);
    static result_t getEntries(std::vector<obj_ptr<PerformanceEntry_base>>& retVal);
    static result_t getEntriesByType(exlib::string type, std::vector<obj_ptr<PerformanceEntry_base>>& retVal);
    static result_t getEntriesByName(exlib::string name, exlib::string type, std::vector<obj_ptr<PerformanceEntry_base>>& retVal);
    static result_t markResourceTiming(v8::Local<v8::Object> timingInfo, exlib::string requestedUrl, exlib::string initiatorType, v8::Local<v8::Value> global, exlib::string cacheState, v8::Local<v8::Object> bodyInfo, int32_t responseStatus);
    static result_t now(double& retVal);
    static result_t get_timeOrigin(double& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<performance_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_clearMarks(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_clearMeasures(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_mark(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_measure(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getEntries(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getEntriesByType(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_getEntriesByName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_markResourceTiming(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_now(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_timeOrigin(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/PerformanceEntry.h"
#include "performance.inl.h"
