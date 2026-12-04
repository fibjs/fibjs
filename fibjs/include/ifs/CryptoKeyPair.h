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
#include "ifs/CryptoKey.h"

namespace fibjs {

class CryptoKeyPair : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("publicKey"), GetReturnValue(isolate, publicKey)).Check();
        retVal->Set(context, isolate->NewStringLiteral("privateKey"), GetReturnValue(isolate, privateKey)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, publicKey));
        args.push_back(GetReturnValue(isolate, privateKey));
    }

public:
    LOAD_OPTIONS(CryptoKeyPair, (publicKey)(privateKey));

public:
    obj_ptr<CryptoKey_base> publicKey{};
    obj_ptr<CryptoKey_base> privateKey{};
};
}
