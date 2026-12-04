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

class AsymmetricKeyDetails : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        if (modulusLength.has_value())
            retVal->Set(context, isolate->NewStringLiteral("modulusLength"), GetReturnValue(isolate, *modulusLength)).Check();
        if (publicExponent.has_value())
            retVal->Set(context, isolate->NewStringLiteral("publicExponent"), GetReturnValue(isolate, *publicExponent)).Check();
        if (hashAlgorithm.has_value())
            retVal->Set(context, isolate->NewStringLiteral("hashAlgorithm"), GetReturnValue(isolate, *hashAlgorithm)).Check();
        if (mgf1HashAlgorithm.has_value())
            retVal->Set(context, isolate->NewStringLiteral("mgf1HashAlgorithm"), GetReturnValue(isolate, *mgf1HashAlgorithm)).Check();
        if (saltLength.has_value())
            retVal->Set(context, isolate->NewStringLiteral("saltLength"), GetReturnValue(isolate, *saltLength)).Check();
        if (divisorLength.has_value())
            retVal->Set(context, isolate->NewStringLiteral("divisorLength"), GetReturnValue(isolate, *divisorLength)).Check();
        if (namedCurve.has_value())
            retVal->Set(context, isolate->NewStringLiteral("namedCurve"), GetReturnValue(isolate, *namedCurve)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(modulusLength.has_value() ? GetReturnValue(isolate, *modulusLength) : v8::Undefined(isolate->m_isolate));
        args.push_back(publicExponent.has_value() ? GetReturnValue(isolate, *publicExponent) : v8::Undefined(isolate->m_isolate));
        args.push_back(hashAlgorithm.has_value() ? GetReturnValue(isolate, *hashAlgorithm) : v8::Undefined(isolate->m_isolate));
        args.push_back(mgf1HashAlgorithm.has_value() ? GetReturnValue(isolate, *mgf1HashAlgorithm) : v8::Undefined(isolate->m_isolate));
        args.push_back(saltLength.has_value() ? GetReturnValue(isolate, *saltLength) : v8::Undefined(isolate->m_isolate));
        args.push_back(divisorLength.has_value() ? GetReturnValue(isolate, *divisorLength) : v8::Undefined(isolate->m_isolate));
        args.push_back(namedCurve.has_value() ? GetReturnValue(isolate, *namedCurve) : v8::Undefined(isolate->m_isolate));
    }

public:
    LOAD_OPTIONS(AsymmetricKeyDetails, (modulusLength)(publicExponent)(hashAlgorithm)(mgf1HashAlgorithm)(saltLength)(divisorLength)(namedCurve));

public:
    std::optional<int32_t> modulusLength;
    std::optional<Int64> publicExponent;
    std::optional<exlib::string> hashAlgorithm;
    std::optional<exlib::string> mgf1HashAlgorithm;
    std::optional<int32_t> saltLength;
    std::optional<int32_t> divisorLength;
    std::optional<exlib::string> namedCurve;
};
}
