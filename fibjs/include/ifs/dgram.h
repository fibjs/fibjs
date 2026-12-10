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

class DgramSocket_base;
class DgramSocketOptions;

class dgram_base : public object_base {
    DECLARE_CLASS(dgram_base);

public:
    using Union_createSocket_opts = std::variant<exlib::string, obj_ptr<DgramSocketOptions>>;

public:
    // dgram_base
    static result_t createSocket(Union_createSocket_opts opts, obj_ptr<DgramSocket_base>& retVal);
    static result_t createSocket(Union_createSocket_opts opts, v8::Local<v8::Function> callback, obj_ptr<DgramSocket_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<dgram_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_createSocket(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/DgramSocket.h"
#include "ifs/DgramSocketOptions.h"
#include "dgram.inl.h"
