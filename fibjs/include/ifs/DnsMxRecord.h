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

class DnsMxRecord : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("exchange"), GetReturnValue(isolate, exchange)).Check();
        retVal->Set(context, isolate->NewStringLiteral("priority"), GetReturnValue(isolate, priority)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, exchange));
        args.push_back(GetReturnValue(isolate, priority));
    }

public:
    LOAD_OPTIONS(DnsMxRecord, (exchange)(priority));

public:
    exlib::string exchange{};
    int32_t priority{};
};
}
