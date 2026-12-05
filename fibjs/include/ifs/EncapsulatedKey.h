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

class EncapsulatedKey : public NType {
public:
    virtual bool spread_args() const override
    {
        return false;
    }

    virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
    {
        v8::Local<v8::Context> context = isolate->context();
        retVal->Set(context, isolate->NewStringLiteral("sharedKey"), GetReturnValue(isolate, sharedKey)).Check();
        retVal->Set(context, isolate->NewStringLiteral("ciphertext"), GetReturnValue(isolate, ciphertext)).Check();
    }

    virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
    {
        args.push_back(GetReturnValue(isolate, sharedKey));
        args.push_back(GetReturnValue(isolate, ciphertext));
    }

public:
    LOAD_OPTIONS(EncapsulatedKey, (sharedKey)(ciphertext));

public:
    obj_ptr<CryptoKey_base> sharedKey{};
    std::shared_ptr<v8::BackingStore> ciphertext{};
};
}
