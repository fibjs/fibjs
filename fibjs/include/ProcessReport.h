/*
 * ProcessReport.h
 *
 * process.report implementation.
 */

#pragma once

#include "ifs/ProcessReport.h"
#include <memory>
#include <mutex>

namespace fibjs {

struct ProcessReportData {
    // Guards only the plain configuration fields below. Report construction
    // (V8/uv calls) runs outside the lock on a snapshot copied under it.
    exlib::spinlock mutex;
    exlib::string directory;
    exlib::string filename;
    bool compact = false;
    exlib::string signal = "SIGUSR2";
    bool reportOnFatalError = false;
    bool reportOnSignal = false;
    bool reportOnUncaughtException = false;
    bool excludeNetwork = false;
    bool excludeEnv = false;
};

class ProcessReport : public ProcessReport_base {
public:
    ProcessReport(std::shared_ptr<ProcessReportData> data)
        : m_data(data)
    {
    }

public:
    virtual result_t get_directory(exlib::string& retVal);
    virtual result_t set_directory(exlib::string newVal);
    virtual result_t get_filename(exlib::string& retVal);
    virtual result_t set_filename(exlib::string newVal);
    virtual result_t get_compact(bool& retVal);
    virtual result_t set_compact(bool newVal);
    virtual result_t get_signal(exlib::string& retVal);
    virtual result_t set_signal(exlib::string newVal);
    virtual result_t get_reportOnFatalError(bool& retVal);
    virtual result_t set_reportOnFatalError(bool newVal);
    virtual result_t get_reportOnSignal(bool& retVal);
    virtual result_t set_reportOnSignal(bool newVal);
    virtual result_t get_reportOnUncaughtException(bool& retVal);
    virtual result_t set_reportOnUncaughtException(bool newVal);
    virtual result_t get_excludeNetwork(bool& retVal);
    virtual result_t set_excludeNetwork(bool newVal);
    virtual result_t get_excludeEnv(bool& retVal);
    virtual result_t set_excludeEnv(bool newVal);
    virtual result_t getReport(v8::Local<v8::Value> err, v8::Local<v8::Value>& retVal);
    virtual result_t writeReport(exlib::string filename, v8::Local<v8::Value> err,
        exlib::string& retVal);

private:
    std::shared_ptr<ProcessReportData> m_data;
};

} /* namespace fibjs */
