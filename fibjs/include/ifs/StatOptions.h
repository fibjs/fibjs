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

class StatOptions : public obj_base {
public:
    enum { kFibjsOptions = 1 };
    static StatOptions* getInstance(v8::Local<v8::Value> v) { return nullptr; }
    static result_t load(v8::Local<v8::Value> v, obj_ptr<StatOptions>& retVal)
    {
        if (!IsJSObject(v))
            return result_t::type_mismatch();
        v8::Local<v8::Object> opt = v.As<v8::Object>();
        obj_ptr<StatOptions> o = new StatOptions();
        result_t hr;
        hr = GetConfigValue(opt, "throwIfNoEntry", o->throwIfNoEntry, false);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        retVal = o;
        return result_t();
    }

public:
    std::optional<bool> throwIfNoEntry;
};
}
