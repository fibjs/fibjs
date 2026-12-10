/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "XmlCharacterData.h"


namespace fibjs {
inline ClassInfo& XmlCharacterData_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "substringData", s_substringData, false, ClassData::ASYNC_SYNC },
        { "appendData", s_appendData, false, ClassData::ASYNC_SYNC },
        { "insertData", s_insertData, false, ClassData::ASYNC_SYNC },
        { "deleteData", s_deleteData, false, ClassData::ASYNC_SYNC },
        { "replaceData", s_replaceData, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "data", s_get_data, s_set_data, false },
        { "length", s_get_length, block_set, false }
    };

    static ClassData s_cd = {
        "XmlCharacterData", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &XmlNode_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void XmlCharacterData_base::s_get_data(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlCharacterData_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_data(vr);

    METHOD_RETURN();
}

inline void XmlCharacterData_base::s_set_data(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlCharacterData_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "data");

    hr = pInst->set_data(v0);

    METHOD_VOID();
}

inline void XmlCharacterData_base::s_get_length(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(XmlCharacterData_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_length(vr);

    METHOD_RETURN();
}

inline void XmlCharacterData_base::s_substringData(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlCharacterData_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "count");

    ARG_NAMED(int32_t, 0, "offset");
    ARG_NAMED(int32_t, 1, "count");

    hr = pInst->substringData(v0, v1, vr);

    METHOD_RETURN();
}

inline void XmlCharacterData_base::s_appendData(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlCharacterData_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "arg");

    ARG_NAMED(exlib::string, 0, "arg");

    hr = pInst->appendData(v0);

    METHOD_VOID();
}

inline void XmlCharacterData_base::s_insertData(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlCharacterData_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "arg");

    ARG_NAMED(int32_t, 0, "offset");
    ARG_NAMED(exlib::string, 1, "arg");

    hr = pInst->insertData(v0, v1);

    METHOD_VOID();
}

inline void XmlCharacterData_base::s_deleteData(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlCharacterData_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "count");

    ARG_NAMED(int32_t, 0, "offset");
    ARG_NAMED(int32_t, 1, "count");

    hr = pInst->deleteData(v0, v1);

    METHOD_VOID();
}

inline void XmlCharacterData_base::s_replaceData(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlCharacterData_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 3, "arg");

    ARG_NAMED(int32_t, 0, "offset");
    ARG_NAMED(int32_t, 1, "count");
    ARG_NAMED(exlib::string, 2, "arg");

    hr = pInst->replaceData(v0, v1, v2);

    METHOD_VOID();
}

}
