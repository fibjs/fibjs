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

class ProcessReport_base : public object_base {
    DECLARE_CLASS(ProcessReport_base);

public:
    // ProcessReport_base
    virtual result_t get_directory(exlib::string& retVal) = 0;
    virtual result_t set_directory(exlib::string newVal) = 0;
    virtual result_t get_filename(exlib::string& retVal) = 0;
    virtual result_t set_filename(exlib::string newVal) = 0;
    virtual result_t get_compact(bool& retVal) = 0;
    virtual result_t set_compact(bool newVal) = 0;
    virtual result_t get_signal(exlib::string& retVal) = 0;
    virtual result_t set_signal(exlib::string newVal) = 0;
    virtual result_t get_reportOnFatalError(bool& retVal) = 0;
    virtual result_t set_reportOnFatalError(bool newVal) = 0;
    virtual result_t get_reportOnSignal(bool& retVal) = 0;
    virtual result_t set_reportOnSignal(bool newVal) = 0;
    virtual result_t get_reportOnUncaughtException(bool& retVal) = 0;
    virtual result_t set_reportOnUncaughtException(bool newVal) = 0;
    virtual result_t get_excludeNetwork(bool& retVal) = 0;
    virtual result_t set_excludeNetwork(bool newVal) = 0;
    virtual result_t get_excludeEnv(bool& retVal) = 0;
    virtual result_t set_excludeEnv(bool newVal) = 0;
    virtual result_t getReport(v8::Local<v8::Value> err, v8::Local<v8::Value>& retVal) = 0;
    virtual result_t writeReport(exlib::string filename, v8::Local<v8::Value> err, exlib::string& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<ProcessReport_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_directory(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_directory(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_filename(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_filename(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_compact(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_compact(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_signal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_signal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_reportOnFatalError(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_reportOnFatalError(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_reportOnSignal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_reportOnSignal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_reportOnUncaughtException(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_reportOnUncaughtException(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_excludeNetwork(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_excludeNetwork(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_excludeEnv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_excludeEnv(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getReport(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeReport(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "ProcessReport.inl.h"
