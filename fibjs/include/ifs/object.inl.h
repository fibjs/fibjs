/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "object.h"


namespace fibjs {
inline ClassInfo& object_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "toString", s_toString, false, ClassData::ASYNC_SYNC },
        { "toJSON", s_toJSON, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "object", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        NULL,
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void object_base::s_toString(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(object_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->toString(vr);

    METHOD_RETURN();
}

inline void object_base::s_toJSON(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(object_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "key");

    hr = pInst->toJSON(v0, vr);

    METHOD_RETURN();
}

}
