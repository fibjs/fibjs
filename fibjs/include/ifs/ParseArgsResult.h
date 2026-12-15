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

class ParseArgsResult : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("values"), GetReturnValue(isolate, values)).Check();
        retVal->Set(context, isolate->NewStringLiteral("positionals"), GetReturnValue(isolate, positionals)).Check();
        if (tokens.has_value())
            retVal->Set(context, isolate->NewStringLiteral("tokens"), GetReturnValue(isolate, *tokens)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, values));
        args.push_back(GetReturnValue(isolate, positionals));
        args.push_back(tokens.has_value() ? GetReturnValue(isolate, *tokens) : v8::Undefined(isolate->m_isolate));
    }

public:

public:
    v8::Local<v8::Object> values{};
    std::vector<exlib::string> positionals{};
    std::optional<std::vector<v8::Local<v8::Object>>> tokens;
};
}
