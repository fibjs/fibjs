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

class EventSource_base;
class Handler_base;

class sse_base : public object_base {
    DECLARE_CLASS(sse_base);

public:
    enum {
        C_CONNECTING = 0,
        C_OPEN = 1,
        C_CLOSED = 2,
        C_SENDER = 3
    };

public:
    // sse_base
    static result_t upgrade(v8::Local<v8::Function> accept, obj_ptr<Handler_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<sse_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_upgrade(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/EventSource.h"
#include "ifs/Handler.h"
#include "sse.inl.h"
