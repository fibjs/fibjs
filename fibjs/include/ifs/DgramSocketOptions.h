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

class DgramSocketOptions : public obj_base {
public:
    enum { kFibjsOptions = 1 };
    static DgramSocketOptions* getInstance(v8::Local<v8::Value> v) { return nullptr; }
    static result_t load(v8::Local<v8::Value> v, obj_ptr<DgramSocketOptions>& retVal)
    {
        if (!IsJSObject(v))
            return result_t::type_mismatch();
        v8::Local<v8::Object> opt = v.As<v8::Object>();
        obj_ptr<DgramSocketOptions> o = new DgramSocketOptions();
        result_t hr;
        hr = GetConfigValue(opt, "type", o->type, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "reuseAddr", o->reuseAddr, false);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "ipv6Only", o->ipv6Only, false);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "recvBufferSize", o->recvBufferSize, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "sendBufferSize", o->sendBufferSize, true);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        retVal = o;
        return result_t();
    }

public:
    std::optional<std::variant<exlib::string, double>> type;
    std::optional<bool> reuseAddr;
    std::optional<bool> ipv6Only;
    std::optional<std::variant<exlib::string, int32_t>> recvBufferSize;
    std::optional<std::variant<exlib::string, int32_t>> sendBufferSize;
};
}
