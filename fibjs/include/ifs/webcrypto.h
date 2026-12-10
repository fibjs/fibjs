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

namespace fibjs {

class CryptoKey_base;
class subtle_base;

class webcrypto_base : public object_base {
    DECLARE_CLASS(webcrypto_base);

public:
    // webcrypto_base
    static result_t getRandomValues(v8::Local<v8::TypedArray> data, v8::Local<v8::TypedArray>& retVal);
    static result_t randomUUID(exlib::string& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<webcrypto_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_getRandomValues(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_randomUUID(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/CryptoKey.h"
#include "ifs/subtle.h"
#include "webcrypto.inl.h"
