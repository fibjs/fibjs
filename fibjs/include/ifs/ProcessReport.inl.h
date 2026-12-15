/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "ProcessReport.h"


namespace fibjs {
inline ClassInfo& ProcessReport_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "getReport", s_getReport, false, ClassData::ASYNC_SYNC },
        { "writeReport", s_writeReport, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "directory", s_get_directory, s_set_directory, false },
        { "filename", s_get_filename, s_set_filename, false },
        { "compact", s_get_compact, s_set_compact, false },
        { "signal", s_get_signal, s_set_signal, false },
        { "reportOnFatalError", s_get_reportOnFatalError, s_set_reportOnFatalError, false },
        { "reportOnSignal", s_get_reportOnSignal, s_set_reportOnSignal, false },
        { "reportOnUncaughtException", s_get_reportOnUncaughtException, s_set_reportOnUncaughtException, false },
        { "excludeNetwork", s_get_excludeNetwork, s_set_excludeNetwork, false },
        { "excludeEnv", s_get_excludeEnv, s_set_excludeEnv, false }
    };

    static ClassData s_cd = {
        "ProcessReport", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void ProcessReport_base::s_get_directory(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_directory(vr);

    METHOD_RETURN();
}

inline void ProcessReport_base::s_set_directory(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "directory");

    hr = pInst->set_directory(v0);

    METHOD_VOID();
}

inline void ProcessReport_base::s_get_filename(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_filename(vr);

    METHOD_RETURN();
}

inline void ProcessReport_base::s_set_filename(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "filename");

    hr = pInst->set_filename(v0);

    METHOD_VOID();
}

inline void ProcessReport_base::s_get_compact(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_compact(vr);

    METHOD_RETURN();
}

inline void ProcessReport_base::s_set_compact(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "compact");

    hr = pInst->set_compact(v0);

    METHOD_VOID();
}

inline void ProcessReport_base::s_get_signal(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_signal(vr);

    METHOD_RETURN();
}

inline void ProcessReport_base::s_set_signal(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "signal");

    hr = pInst->set_signal(v0);

    METHOD_VOID();
}

inline void ProcessReport_base::s_get_reportOnFatalError(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_reportOnFatalError(vr);

    METHOD_RETURN();
}

inline void ProcessReport_base::s_set_reportOnFatalError(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "reportOnFatalError");

    hr = pInst->set_reportOnFatalError(v0);

    METHOD_VOID();
}

inline void ProcessReport_base::s_get_reportOnSignal(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_reportOnSignal(vr);

    METHOD_RETURN();
}

inline void ProcessReport_base::s_set_reportOnSignal(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "reportOnSignal");

    hr = pInst->set_reportOnSignal(v0);

    METHOD_VOID();
}

inline void ProcessReport_base::s_get_reportOnUncaughtException(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_reportOnUncaughtException(vr);

    METHOD_RETURN();
}

inline void ProcessReport_base::s_set_reportOnUncaughtException(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "reportOnUncaughtException");

    hr = pInst->set_reportOnUncaughtException(v0);

    METHOD_VOID();
}

inline void ProcessReport_base::s_get_excludeNetwork(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_excludeNetwork(vr);

    METHOD_RETURN();
}

inline void ProcessReport_base::s_set_excludeNetwork(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "excludeNetwork");

    hr = pInst->set_excludeNetwork(v0);

    METHOD_VOID();
}

inline void ProcessReport_base::s_get_excludeEnv(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_excludeEnv(vr);

    METHOD_RETURN();
}

inline void ProcessReport_base::s_set_excludeEnv(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "excludeEnv");

    hr = pInst->set_excludeEnv(v0);

    METHOD_VOID();
}

inline void ProcessReport_base::s_getReport(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(v8::Local<v8::Value>, 0, v8::Undefined(isolate->m_isolate), "err");

    hr = pInst->getReport(v0, vr);

    METHOD_RETURN();
}

inline void ProcessReport_base::s_writeReport(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(ProcessReport_base);
    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "filename");
    OPT_ARG_NAMED(v8::Local<v8::Value>, 1, v8::Undefined(isolate->m_isolate), "err");

    hr = pInst->writeReport(v0, v1, vr);

    METHOD_RETURN();
}

}
