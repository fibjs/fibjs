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
#include "../OrderedMap.h"
#include "ifs/MapTypes.h"
#include <boost/preprocessor.hpp>

namespace fibjs {

class FileHandlerOptions : public obj_base {
public:
    enum { kFibjsOptions = 1 };
    static FileHandlerOptions* getInstance(v8::Local<v8::Value> v) { return nullptr; }
    static result_t load(v8::Local<v8::Value> v, obj_ptr<FileHandlerOptions>& retVal)
    {
        if (!IsJSObject(v))
            return result_t::type_mismatch();
        v8::Local<v8::Object> opt = v.As<v8::Object>();
        obj_ptr<FileHandlerOptions> o = new FileHandlerOptions();
        result_t hr;
        hr = GetConfigValue(opt, "autoIndex", o->autoIndex, false);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "maxAge", o->maxAge, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "immutable", o->immutable, false);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "cacheControl", o->cacheControl, false);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "headers", o->headers, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        retVal = o;
        return result_t();
    }

public:
    std::optional<bool> autoIndex;
    std::optional<int32_t> maxAge;
    std::optional<bool> immutable;
    std::optional<bool> cacheControl;
    std::optional<OrderedMap<HeaderMap>> headers;
};
}
