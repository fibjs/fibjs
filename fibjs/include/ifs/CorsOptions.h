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

class CorsOptions : public obj_base {
public:
    enum { kFibjsOptions = 1 };
    static CorsOptions* getInstance(v8::Local<v8::Value> v) { return nullptr; }
    static result_t load(v8::Local<v8::Value> v, obj_ptr<CorsOptions>& retVal)
    {
        if (!IsJSObject(v))
            return result_t::type_mismatch();
        v8::Local<v8::Object> opt = v.As<v8::Object>();
        obj_ptr<CorsOptions> o = new CorsOptions();
        result_t hr;
        hr = GetConfigValue(opt, "origins", o->origins, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "credentials", o->credentials, false);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        retVal = o;
        return result_t();
    }

public:
    std::optional<std::variant<exlib::string, std::vector<exlib::string>>> origins;
    std::optional<bool> credentials;
};
}
