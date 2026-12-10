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

class os_constants_errno_base;
class os_constants_signals_base;
class os_constants_priority_base;
class os_constants_dlopen_base;

class os_constants_base : public object_base {
    DECLARE_CLASS(os_constants_base);

public:
    enum {
        C_UV_UDP_REUSEADDR = 4
    };

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<os_constants_base>& retVal)
    { return result_t::type_mismatch(); }
};
}

#include "ifs/os_constants_errno.h"
#include "ifs/os_constants_signals.h"
#include "ifs/os_constants_priority.h"
#include "ifs/os_constants_dlopen.h"
#include "os_constants.inl.h"
