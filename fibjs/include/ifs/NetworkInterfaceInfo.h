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

class NetworkInterfaceInfo : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("address"), GetReturnValue(isolate, address)).Check();
        retVal->Set(context, isolate->NewStringLiteral("netmask"), GetReturnValue(isolate, netmask)).Check();
        retVal->Set(context, isolate->NewStringLiteral("family"), GetReturnValue(isolate, family)).Check();
        retVal->Set(context, isolate->NewStringLiteral("mac"), GetReturnValue(isolate, mac)).Check();
        retVal->Set(context, isolate->NewStringLiteral("internal"), GetReturnValue(isolate, internal)).Check();
        if (scopeid.has_value())
            retVal->Set(context, isolate->NewStringLiteral("scopeid"), GetReturnValue(isolate, *scopeid)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, address));
        args.push_back(GetReturnValue(isolate, netmask));
        args.push_back(GetReturnValue(isolate, family));
        args.push_back(GetReturnValue(isolate, mac));
        args.push_back(GetReturnValue(isolate, internal));
        args.push_back(scopeid.has_value() ? GetReturnValue(isolate, *scopeid) : v8::Undefined(isolate->m_isolate));
    }

public:
    LOAD_OPTIONS(NetworkInterfaceInfo, (address)(netmask)(family)(mac)(internal)(scopeid));

public:
    exlib::string address{};
    exlib::string netmask{};
    exlib::string family{};
    exlib::string mac{};
    bool internal{};
    std::optional<int32_t> scopeid;
};
}
