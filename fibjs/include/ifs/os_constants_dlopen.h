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

class os_constants_dlopen_base : public object_base {
    DECLARE_CLASS(os_constants_dlopen_base);

public:
    enum {
        C_RTLD_LAZY = 1,
        C_RTLD_NOW = 2,
        C_RTLD_GLOBAL = 256,
        C_RTLD_LOCAL = 0,
        C_RTLD_DEEPBIND = 8
    };

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<os_constants_dlopen_base>& retVal)
    { return result_t::type_mismatch(); }
};
}
#include "os_constants_dlopen.inl.h"
