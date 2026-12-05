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

class JwkOtherPrime : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("r"), GetReturnValue(isolate, r)).Check();
        retVal->Set(context, isolate->NewStringLiteral("d"), GetReturnValue(isolate, d)).Check();
        retVal->Set(context, isolate->NewStringLiteral("t"), GetReturnValue(isolate, t)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, r));
        args.push_back(GetReturnValue(isolate, d));
        args.push_back(GetReturnValue(isolate, t));
    }

public:
    LOAD_OPTIONS(JwkOtherPrime, (r)(d)(t));

public:
    exlib::string r{};
    exlib::string d{};
    exlib::string t{};
};
}
