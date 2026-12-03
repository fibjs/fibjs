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

class HttpCookieOptions : public obj_base {
public:
    enum { kFibjsOptions = 1 };
    static HttpCookieOptions* getInstance(v8::Local<v8::Value> v) { return nullptr; }
    static result_t load(v8::Local<v8::Value> v, obj_ptr<HttpCookieOptions>& retVal)
    {
        if (!IsJSObject(v))
            return result_t::type_mismatch();
        v8::Local<v8::Object> opt = v.As<v8::Object>();
        obj_ptr<HttpCookieOptions> o = new HttpCookieOptions();
        result_t hr;
        hr = GetConfigValue(opt, "name", o->name, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "value", o->value, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "expires", o->expires, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "domain", o->domain, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "path", o->path, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "secure", o->secure, false);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "httpOnly", o->httpOnly, false);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        retVal = o;
        return result_t();
    }

public:
    std::optional<exlib::string> name;
    std::optional<exlib::string> value;
    std::optional<std::variant<date_t, exlib::string, double>> expires;
    std::optional<exlib::string> domain;
    std::optional<exlib::string> path;
    std::optional<bool> secure;
    std::optional<bool> httpOnly;
};
}
