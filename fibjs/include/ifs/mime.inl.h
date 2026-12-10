/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "mime.h"


namespace fibjs {
inline ClassInfo& mime_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "getType", s_static_getType, true, ClassData::ASYNC_SYNC },
        { "addType", s_static_addType, true, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "mime", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void mime_base::s_static_getType(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "fname");

    ARG_NAMED(exlib::string, 0, "fname");

    hr = getType(v0, vr);

    METHOD_RETURN();
}

inline void mime_base::s_static_addType(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "type");

    ARG_NAMED(exlib::string, 0, "ext");
    ARG_NAMED(exlib::string, 1, "type");

    hr = addType(v0, v1);

    METHOD_VOID();
}

}
