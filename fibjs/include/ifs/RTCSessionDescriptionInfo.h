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

class RTCSessionDescriptionInfo : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("type"), GetReturnValue(isolate, type)).Check();
        retVal->Set(context, isolate->NewStringLiteral("sdp"), GetReturnValue(isolate, sdp)).Check();
        if (usernameFragment.has_value())
            retVal->Set(context, isolate->NewStringLiteral("usernameFragment"), GetReturnValue(isolate, *usernameFragment)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, type));
        args.push_back(GetReturnValue(isolate, sdp));
        args.push_back(usernameFragment.has_value() ? GetReturnValue(isolate, *usernameFragment) : v8::Undefined(isolate->m_isolate));
    }

public:
    LOAD_OPTIONS(RTCSessionDescriptionInfo, (type)(sdp)(usernameFragment));

public:
    exlib::string type{};
    exlib::string sdp{};
    std::optional<exlib::string> usernameFragment = "";
};
}
