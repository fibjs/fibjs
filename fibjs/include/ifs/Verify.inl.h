/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Verify.h"


namespace fibjs {
inline ClassInfo& Verify_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "update", s_update, false, ClassData::ASYNC_SYNC },
        { "verify", s_verify, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "Verify", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Verify_base::s_update(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Verify_base> vr;

    METHOD_INSTANCE(Verify_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_update_data, 0);
    OPT_ARG_NAMED(exlib::string, 1, "utf8", "codec");

    hr = pInst->update(v0, v1, vr);

    METHOD_RETURN();
}

inline void Verify_base::s_verify(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Verify_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "signature");

    ARG_NAMED(obj_ptr<SignOptions>, 0, "privateKey");
    ARG(Union_verify_signature, 1);
    OPT_ARG_NAMED(exlib::string, 2, "buffer", "encoding");

    hr = pInst->verify((SignOptions*)v0, v1, v2, vr);

    METHOD_OVER_NAMED(3, 2, "signature");

    ARG(Union_verify_privateKey, 0);
    ARG(Union_verify_signature, 1);
    OPT_ARG_NAMED(exlib::string, 2, "buffer", "encoding");

    hr = pInst->verify(v0, v1, v2, vr);

    METHOD_RETURN();
}

}
