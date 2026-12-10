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

class AsyncLocalStorage_base;
class AsyncResource_base;

class async_hooks_base : public object_base {
    DECLARE_CLASS(async_hooks_base);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<async_hooks_base>& retVal)
    { return result_t::type_mismatch(); }
};
}

#include "ifs/AsyncLocalStorage.h"
#include "ifs/AsyncResource.h"
#include "async_hooks.inl.h"
