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
#include "ifs/Buffer.h"
#include "ifs/AbortSignal.h"

namespace fibjs {

class ChildProcessOptions : public obj_base {
public:
    enum { kFibjsOptions = 1 };
    static ChildProcessOptions* getInstance(v8::Local<v8::Value> v) { return nullptr; }
    static result_t load(v8::Local<v8::Value> v, obj_ptr<ChildProcessOptions>& retVal)
    {
        if (!IsJSObject(v))
            return result_t::type_mismatch();
        v8::Local<v8::Object> opt = v.As<v8::Object>();
        obj_ptr<ChildProcessOptions> o = new ChildProcessOptions();
        result_t hr;
        hr = GetConfigValue(opt, "cwd", o->cwd, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "argv0", o->argv0, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "execPath", o->execPath, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "execArgv", o->execArgv, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "serialization", o->serialization, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "stdio", o->stdio, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "env", o->env, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "encoding", o->encoding, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "input", o->input, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "maxBuffer", o->maxBuffer, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "shell", o->shell, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "silent", o->silent, false);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "detached", o->detached, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "uid", o->uid, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "gid", o->gid, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "windowsVerbatimArguments", o->windowsVerbatimArguments, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "windowsHide", o->windowsHide, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "timeout", o->timeout, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "killSignal", o->killSignal, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "signal", o->signal, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "cols", o->cols, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "rows", o->rows, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        retVal = o;
        return result_t();
    }

public:
    std::optional<exlib::string> cwd;
    std::optional<exlib::string> argv0;
    std::optional<exlib::string> execPath;
    std::optional<std::vector<exlib::string>> execArgv;
    std::optional<exlib::string> serialization;
    std::optional<std::variant<exlib::string, v8::Local<v8::Array>>> stdio;
    std::optional<v8::Local<v8::Value>> env;
    std::optional<exlib::string> encoding;
    std::optional<std::variant<obj_ptr<Buffer_base>, exlib::string>> input;
    std::optional<int32_t> maxBuffer;
    std::optional<std::variant<exlib::string, bool>> shell;
    std::optional<bool> silent;
    std::optional<bool> detached;
    std::optional<int32_t> uid;
    std::optional<int32_t> gid;
    std::optional<bool> windowsVerbatimArguments;
    std::optional<bool> windowsHide;
    std::optional<int32_t> timeout;
    std::optional<exlib::string> killSignal;
    std::optional<obj_ptr<AbortSignal_base>> signal;
    std::optional<int32_t> cols;
    std::optional<int32_t> rows;
};
}
