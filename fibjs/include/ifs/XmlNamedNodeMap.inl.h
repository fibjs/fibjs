/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "XmlNamedNodeMap.h"


namespace fibjs {
inline ClassInfo& XmlNamedNodeMap_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "item", s_item, false, ClassData::ASYNC_SYNC },
        { "getNamedItem", s_getNamedItem, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "length", s_get_length, block_set, false }
    };

    static ClassData::ClassIndexed s_indexed = {
        i_IndexedGetter, i_IndexedSetter
    };

    static ClassData s_cd = {
        "XmlNamedNodeMap", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, &s_indexed, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void XmlNamedNodeMap_base::s_get_length(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(XmlNamedNodeMap_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_length(vr);

    METHOD_RETURN();
}

inline void XmlNamedNodeMap_base::s_item(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlAttr_base> vr;

    METHOD_INSTANCE(XmlNamedNodeMap_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "index");

    ARG_NAMED(int32_t, 0, "index");

    hr = pInst->item(v0, vr);

    METHOD_RETURN();
}

inline v8::Intercepted XmlNamedNodeMap_base::i_IndexedGetter(uint32_t index, const v8::PropertyCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlAttr_base> vr;

    NAMED_METHOD_INSTANCE(XmlNamedNodeMap_base);
    PROPERTY_ENTER();

    hr = pInst->_indexed_getter(index, vr);
    if (hr.is_return_null())
        return v8::Intercepted::kNo;

    NAMED_METHOD_RETURN();
}

inline void XmlNamedNodeMap_base::s_getNamedItem(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlAttr_base> vr;

    METHOD_INSTANCE(XmlNamedNodeMap_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->getNamedItem(v0, vr);

    METHOD_RETURN();
}

}
