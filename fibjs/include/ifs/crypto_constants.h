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

class crypto_constants_base : public object_base {
    DECLARE_CLASS(crypto_constants_base);

public:
    enum {
        C_RSA_PKCS1_PADDING = 1,
        C_RSA_NO_PADDING = 3,
        C_RSA_PKCS1_OAEP_PADDING = 4,
        C_RSA_X931_PADDING = 5,
        C_RSA_PKCS1_PSS_PADDING = 6,
        C_RSA_PSS_SALTLEN_DIGEST = -1,
        C_RSA_PSS_SALTLEN_MAX_SIGN = -2,
        C_RSA_PSS_SALTLEN_AUTO = -2
    };

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<crypto_constants_base>& retVal)
    { return result_t::type_mismatch(); }
};
}
#include "crypto_constants.inl.h"
