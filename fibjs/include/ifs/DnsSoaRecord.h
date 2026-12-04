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

class DnsSoaRecord : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("nsname"), GetReturnValue(isolate, nsname)).Check();
        retVal->Set(context, isolate->NewStringLiteral("hostmaster"), GetReturnValue(isolate, hostmaster)).Check();
        retVal->Set(context, isolate->NewStringLiteral("serial"), GetReturnValue(isolate, serial)).Check();
        retVal->Set(context, isolate->NewStringLiteral("refresh"), GetReturnValue(isolate, refresh)).Check();
        retVal->Set(context, isolate->NewStringLiteral("retry"), GetReturnValue(isolate, retry)).Check();
        retVal->Set(context, isolate->NewStringLiteral("expire"), GetReturnValue(isolate, expire)).Check();
        retVal->Set(context, isolate->NewStringLiteral("minttl"), GetReturnValue(isolate, minttl)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, nsname));
        args.push_back(GetReturnValue(isolate, hostmaster));
        args.push_back(GetReturnValue(isolate, serial));
        args.push_back(GetReturnValue(isolate, refresh));
        args.push_back(GetReturnValue(isolate, retry));
        args.push_back(GetReturnValue(isolate, expire));
        args.push_back(GetReturnValue(isolate, minttl));
    }

public:
    LOAD_OPTIONS(DnsSoaRecord, (nsname)(hostmaster)(serial)(refresh)(retry)(expire)(minttl));

public:
    exlib::string nsname{};
    exlib::string hostmaster{};
    double serial{};
    double refresh{};
    double retry{};
    double expire{};
    double minttl{};
};
}
