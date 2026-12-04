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

class DnsNaptrRecord : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("flags"), GetReturnValue(isolate, flags)).Check();
        retVal->Set(context, isolate->NewStringLiteral("service"), GetReturnValue(isolate, service)).Check();
        retVal->Set(context, isolate->NewStringLiteral("regexp"), GetReturnValue(isolate, regexp)).Check();
        retVal->Set(context, isolate->NewStringLiteral("replacement"), GetReturnValue(isolate, replacement)).Check();
        retVal->Set(context, isolate->NewStringLiteral("order"), GetReturnValue(isolate, order)).Check();
        retVal->Set(context, isolate->NewStringLiteral("preference"), GetReturnValue(isolate, preference)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, flags));
        args.push_back(GetReturnValue(isolate, service));
        args.push_back(GetReturnValue(isolate, regexp));
        args.push_back(GetReturnValue(isolate, replacement));
        args.push_back(GetReturnValue(isolate, order));
        args.push_back(GetReturnValue(isolate, preference));
    }

public:
    LOAD_OPTIONS(DnsNaptrRecord, (flags)(service)(regexp)(replacement)(order)(preference));

public:
    exlib::string flags{};
    exlib::string service{};
    exlib::string regexp{};
    exlib::string replacement{};
    int32_t order{};
    int32_t preference{};
};
}
