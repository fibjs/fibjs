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

class Buffer_base;
class SignOptions;
class KeyObject_base;

class Sign_base : public object_base {
    DECLARE_CLASS(Sign_base);

public:
    using Union_update_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_sign_ret = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_sign_privateKey = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;

public:
    // Sign_base
    virtual result_t update(Union_update_data data, exlib::string codec, obj_ptr<Sign_base>& retVal) = 0;
    virtual result_t sign(SignOptions* privateKey, exlib::string encoding, Union_sign_ret& retVal) = 0;
    virtual result_t sign(Union_sign_privateKey privateKey, exlib::string encoding, Union_sign_ret& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<Sign_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_update(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_sign(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "ifs/SignOptions.h"
#include "ifs/KeyObject.h"

namespace fibjs {
inline ClassInfo& Sign_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "update", s_update, false, ClassData::ASYNC_SYNC },
        { "sign", s_sign, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "Sign", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Sign_base::s_update(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Sign_base> vr;

    METHOD_INSTANCE(Sign_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_update_data, 0);
    OPT_ARG_NAMED(exlib::string, 1, "utf8", "codec");

    hr = pInst->update(v0, v1, vr);

    METHOD_RETURN();
}

inline void Sign_base::s_sign(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_sign_ret vr;

    METHOD_INSTANCE(Sign_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "privateKey");

    ARG_NAMED(obj_ptr<SignOptions>, 0, "privateKey");
    OPT_ARG_NAMED(exlib::string, 1, "buffer", "encoding");

    hr = pInst->sign((SignOptions*)v0, v1, vr);

    METHOD_OVER_NAMED(2, 1, "privateKey");

    ARG(Union_sign_privateKey, 0);
    OPT_ARG_NAMED(exlib::string, 1, "buffer", "encoding");

    hr = pInst->sign(v0, v1, vr);

    METHOD_RETURN();
}
}
