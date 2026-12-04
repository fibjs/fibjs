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

class DnsSrvRecord : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("name"), GetReturnValue(isolate, name)).Check();
        retVal->Set(context, isolate->NewStringLiteral("port"), GetReturnValue(isolate, port)).Check();
        retVal->Set(context, isolate->NewStringLiteral("priority"), GetReturnValue(isolate, priority)).Check();
        retVal->Set(context, isolate->NewStringLiteral("weight"), GetReturnValue(isolate, weight)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, name));
        args.push_back(GetReturnValue(isolate, port));
        args.push_back(GetReturnValue(isolate, priority));
        args.push_back(GetReturnValue(isolate, weight));
    }

public:
    LOAD_OPTIONS(DnsSrvRecord, (name)(port)(priority)(weight));

public:
    exlib::string name{};
    int32_t port{};
    int32_t priority{};
    int32_t weight{};
};
}
