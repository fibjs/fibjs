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

class DnsAddressRecord : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("address"), GetReturnValue(isolate, address)).Check();
        retVal->Set(context, isolate->NewStringLiteral("ttl"), GetReturnValue(isolate, ttl)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, address));
        args.push_back(GetReturnValue(isolate, ttl));
    }

public:
    LOAD_OPTIONS(DnsAddressRecord, (address)(ttl));

public:
    exlib::string address{};
    int64_t ttl{};
};
}
