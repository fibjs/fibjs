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

class RTCFingerprint : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("algorithm"), GetReturnValue(isolate, algorithm)).Check();
        retVal->Set(context, isolate->NewStringLiteral("fingerprint"), GetReturnValue(isolate, fingerprint)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, algorithm));
        args.push_back(GetReturnValue(isolate, fingerprint));
    }

public:
    LOAD_OPTIONS(RTCFingerprint, (algorithm)(fingerprint));

public:
    exlib::string algorithm{};
    exlib::string fingerprint{};
};
}
