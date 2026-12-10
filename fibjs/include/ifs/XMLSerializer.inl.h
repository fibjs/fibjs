/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "XMLSerializer.h"


namespace fibjs {
inline ClassInfo& XMLSerializer_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "serializeToString", s_serializeToString, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "XMLSerializer", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void XMLSerializer_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void XMLSerializer_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XMLSerializer_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t XMLSerializer_base::load(v8::Local<v8::Value> v, obj_ptr<XMLSerializer_base>& retVal)
{
    return result_t::type_mismatch();
}

inline void XMLSerializer_base::s_serializeToString(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XMLSerializer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "node");

    ARG_NAMED(obj_ptr<XmlNode_base>, 0, "node");

    hr = pInst->serializeToString(v0.get(), vr);

    METHOD_RETURN();
}

}
