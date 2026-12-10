/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "xml.h"


namespace fibjs {
inline ClassInfo& xml_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "parse", s_static_parse, true, ClassData::ASYNC_SYNC },
        { "serialize", s_static_serialize, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "Document", XmlDocument_base::class_info },
        { "DOMParser", DOMParser_base::class_info }
    };

    static ClassData::ClassConst s_const[] = {
        { "ELEMENT_NODE", ClassData::CONST_Integer, { .intValue = C_ELEMENT_NODE } },
        { "ATTRIBUTE_NODE", ClassData::CONST_Integer, { .intValue = C_ATTRIBUTE_NODE } },
        { "TEXT_NODE", ClassData::CONST_Integer, { .intValue = C_TEXT_NODE } },
        { "CDATA_SECTION_NODE", ClassData::CONST_Integer, { .intValue = C_CDATA_SECTION_NODE } },
        { "ENTITY_REFERENCE_NODE", ClassData::CONST_Integer, { .intValue = C_ENTITY_REFERENCE_NODE } },
        { "ENTITY_NODE", ClassData::CONST_Integer, { .intValue = C_ENTITY_NODE } },
        { "PROCESSING_INSTRUCTION_NODE", ClassData::CONST_Integer, { .intValue = C_PROCESSING_INSTRUCTION_NODE } },
        { "COMMENT_NODE", ClassData::CONST_Integer, { .intValue = C_COMMENT_NODE } },
        { "DOCUMENT_NODE", ClassData::CONST_Integer, { .intValue = C_DOCUMENT_NODE } },
        { "DOCUMENT_TYPE_NODE", ClassData::CONST_Integer, { .intValue = C_DOCUMENT_TYPE_NODE } },
        { "DOCUMENT_FRAGMENT_NODE", ClassData::CONST_Integer, { .intValue = C_DOCUMENT_FRAGMENT_NODE } },
        { "NOTATION_NODE", ClassData::CONST_Integer, { .intValue = C_NOTATION_NODE } }
    };

    static ClassData s_cd = {
        "xml", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, 0, NULL, ARRAYSIZE(s_const), s_const, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void xml_base::s_static_parse(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlDocument_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 1, "source");

    ARG(Union_parse_source, 0);
    OPT_ARG_NAMED(exlib::string, 1, "text/xml", "type");
    OPT_ARG_NAMED(obj_ptr<XmlParseOptions>, 2, new XmlParseOptions(), "options");

    hr = parse(v0, v1, (XmlParseOptions*)v2, vr);

    METHOD_RETURN();
}

inline void xml_base::s_static_serialize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "node");

    ARG_NAMED(obj_ptr<XmlNode_base>, 0, "node");

    hr = serialize(v0.get(), vr);

    METHOD_RETURN();
}

}
