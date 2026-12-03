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

class ReaddirOptions : public obj_base {
public:
    enum { kFibjsOptions = 1 };
    static ReaddirOptions* getInstance(v8::Local<v8::Value> v) { return nullptr; }
    static result_t load(v8::Local<v8::Value> v, obj_ptr<ReaddirOptions>& retVal)
    {
        if (!IsJSObject(v))
            return result_t::type_mismatch();
        v8::Local<v8::Object> opt = v.As<v8::Object>();
        obj_ptr<ReaddirOptions> o = new ReaddirOptions();
        result_t hr;
        hr = GetConfigValue(opt, "recursive", o->recursive, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "withFileTypes", o->withFileTypes, false);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "encoding", o->encoding, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        retVal = o;
        return result_t();
    }

public:
    std::optional<bool> recursive;
    std::optional<bool> withFileTypes;
    std::optional<exlib::string> encoding = "utf8";
};
}
