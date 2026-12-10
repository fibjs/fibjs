/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "zip.h"


namespace fibjs {
inline ClassInfo& zip_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "isZipFile", s_static_isZipFile, true, ClassData::ASYNC_ASYNC },
        { "open", s_static_open, true, ClassData::ASYNC_ASYNC }
    };

    static ClassData s_cd = {
        "zip", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void zip_base::s_static_isZipFile(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    ASYNC_METHOD_ENTER("zip.isZipFile");

    METHOD_OVER_NAMED(1, 1, "filename");

    ARG_NAMED(exlib::string, 0, "filename");

    if (!cb.IsEmpty())
        hr = acb_isZipFile(v0, cb, args);
    else
        hr = ac_isZipFile(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void zip_base::s_static_open(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ZipFile_base> vr;

    ASYNC_METHOD_ENTER("zip.open");

    METHOD_OVER_NAMED(3, 1, "data");

    ARG(Union_open_data, 0);
    OPT_ARG_NAMED(exlib::string, 1, "r", "mod");
    OPT_ARG_NAMED(exlib::string, 2, "utf8", "codec");

    if (!cb.IsEmpty())
        hr = acb_open(v0, v1, v2, cb, args);
    else
        hr = ac_open(v0, v1, v2, vr);

    ASYNC_METHOD_RETURN();
}

}
