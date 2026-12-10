/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "tty.h"


namespace fibjs {
inline ClassInfo& tty_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "isatty", s_static_isatty, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "ReadStream", TTYInputStream_base::class_info },
        { "WriteStream", TTYOutputStream_base::class_info }
    };

    static ClassData s_cd = {
        "tty", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void tty_base::s_static_isatty(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "fd");

    ARG(Union_isatty_fd, 0);

    hr = isatty(v0, vr);

    METHOD_RETURN();
}

}
