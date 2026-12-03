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

namespace fibjs {
inline ClassInfo& dgram_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "createSocket", s_static_createSocket, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "Socket", DgramSocket_base::class_info }
    };

    static ClassData s_cd = {
        "dgram", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void dgram_base::s_static_createSocket(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<DgramSocket_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "opts");

    ARG(Union_createSocket_opts, 0);

    hr = createSocket(v0, vr);

    METHOD_OVER_NAMED(2, 2, "callback");

    ARG(Union_createSocket_opts, 0);
    ARG_NAMED(v8::Local<v8::Function>, 1, "callback");

    hr = createSocket(v0, v1, vr);

    METHOD_RETURN();
}
}
