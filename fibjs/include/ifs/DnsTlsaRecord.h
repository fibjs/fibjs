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

class DnsTlsaRecord : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("certUsage"), GetReturnValue(isolate, certUsage)).Check();
        retVal->Set(context, isolate->NewStringLiteral("selector"), GetReturnValue(isolate, selector)).Check();
        retVal->Set(context, isolate->NewStringLiteral("match"), GetReturnValue(isolate, match)).Check();
        retVal->Set(context, isolate->NewStringLiteral("data"), GetReturnValue(isolate, data)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, certUsage));
        args.push_back(GetReturnValue(isolate, selector));
        args.push_back(GetReturnValue(isolate, match));
        args.push_back(GetReturnValue(isolate, data));
    }

public:
    LOAD_OPTIONS(DnsTlsaRecord, (certUsage)(selector)(match)(data));

public:
    int32_t certUsage{};
    int32_t selector{};
    int32_t match{};
    std::shared_ptr<v8::BackingStore> data{};
};
}
