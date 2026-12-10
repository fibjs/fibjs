/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "XmlText.h"


namespace fibjs {
inline ClassInfo& XmlText_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "splitText", s_splitText, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "XmlText", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &XmlCharacterData_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void XmlText_base::s_splitText(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlText_base> vr;

    METHOD_INSTANCE(XmlText_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "offset");

    ARG_NAMED(int32_t, 0, "offset");

    hr = pInst->splitText(v0, vr);

    METHOD_RETURN();
}

}
