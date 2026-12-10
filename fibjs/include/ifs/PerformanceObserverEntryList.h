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

class PerformanceEntry_base;

class PerformanceObserverEntryList_base : public object_base {
    DECLARE_CLASS(PerformanceObserverEntryList_base);

public:
    // PerformanceObserverEntryList_base
    virtual result_t getEntries(std::vector<obj_ptr<PerformanceEntry_base>>& retVal) = 0;
    virtual result_t getEntriesByName(exlib::string name, exlib::string entryType, std::vector<obj_ptr<PerformanceEntry_base>>& retVal) = 0;
    virtual result_t getEntriesByType(exlib::string entryType, std::vector<obj_ptr<PerformanceEntry_base>>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<PerformanceObserverEntryList_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_getEntries(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getEntriesByName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getEntriesByType(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/PerformanceEntry.h"
#include "PerformanceObserverEntryList.inl.h"
