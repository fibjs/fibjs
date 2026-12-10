/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "XmlDocument.h"


namespace fibjs {
inline ClassInfo& XmlDocument_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "load", s_load, false, ClassData::ASYNC_SYNC },
        { "getElementsByTagName", s_getElementsByTagName, false, ClassData::ASYNC_SYNC },
        { "getElementsByTagNameNS", s_getElementsByTagNameNS, false, ClassData::ASYNC_SYNC },
        { "getElementById", s_getElementById, false, ClassData::ASYNC_SYNC },
        { "getElementsByClassName", s_getElementsByClassName, false, ClassData::ASYNC_SYNC },
        { "createElement", s_createElement, false, ClassData::ASYNC_SYNC },
        { "createElementNS", s_createElementNS, false, ClassData::ASYNC_SYNC },
        { "createTextNode", s_createTextNode, false, ClassData::ASYNC_SYNC },
        { "createComment", s_createComment, false, ClassData::ASYNC_SYNC },
        { "createCDATASection", s_createCDATASection, false, ClassData::ASYNC_SYNC },
        { "createProcessingInstruction", s_createProcessingInstruction, false, ClassData::ASYNC_SYNC },
        { "createDocumentFragment", s_createDocumentFragment, false, ClassData::ASYNC_SYNC },
        { "importNode", s_importNode, false, ClassData::ASYNC_SYNC },
        { "adoptNode", s_adoptNode, false, ClassData::ASYNC_SYNC },
        { "querySelector", s_querySelector, false, ClassData::ASYNC_SYNC },
        { "querySelectorAll", s_querySelectorAll, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "inputEncoding", s_get_inputEncoding, block_set, false },
        { "xmlStandalone", s_get_xmlStandalone, s_set_xmlStandalone, false },
        { "xmlVersion", s_get_xmlVersion, s_set_xmlVersion, false },
        { "doctype", s_get_doctype, block_set, false },
        { "documentElement", s_get_documentElement, block_set, false },
        { "head", s_get_head, block_set, false },
        { "title", s_get_title, block_set, false },
        { "body", s_get_body, block_set, false }
    };

    static ClassData s_cd = {
        "XmlDocument", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &XmlNode_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void XmlDocument_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void XmlDocument_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlDocument_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "text/xml", "type");

    hr = _new(v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t XmlDocument_base::load(v8::Local<v8::Value> v, obj_ptr<XmlDocument_base>& retVal)
{
    obj_ptr<XmlDocument_base> vr;

    LOAD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "text/xml", "type");

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void XmlDocument_base::s_load(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "source");

    ARG(Union_load_source, 0);
    OPT_ARG_NAMED(obj_ptr<XmlParseOptions>, 1, new XmlParseOptions(), "options");

    hr = pInst->load(v0, (XmlParseOptions*)v1);

    METHOD_VOID();
}

inline void XmlDocument_base::s_get_inputEncoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_inputEncoding(vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_get_xmlStandalone(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_xmlStandalone(vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_set_xmlStandalone(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "xmlStandalone");

    hr = pInst->set_xmlStandalone(v0);

    METHOD_VOID();
}

inline void XmlDocument_base::s_get_xmlVersion(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_xmlVersion(vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_set_xmlVersion(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "xmlVersion");

    hr = pInst->set_xmlVersion(v0);

    METHOD_VOID();
}

inline void XmlDocument_base::s_get_doctype(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlDocumentType_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_doctype(vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_get_documentElement(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlElement_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_documentElement(vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_get_head(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlElement_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_head(vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_get_title(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_title(vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_get_body(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlElement_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_body(vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_getElementsByTagName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNodeList_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "tagName");

    ARG_NAMED(exlib::string, 0, "tagName");

    hr = pInst->getElementsByTagName(v0, vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_getElementsByTagNameNS(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNodeList_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "localName");

    ARG_NAMED(exlib::string, 0, "namespaceURI");
    ARG_NAMED(exlib::string, 1, "localName");

    hr = pInst->getElementsByTagNameNS(v0, v1, vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_getElementById(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlElement_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "id");

    ARG_NAMED(exlib::string, 0, "id");

    hr = pInst->getElementById(v0, vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_getElementsByClassName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNodeList_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "className");

    ARG_NAMED(exlib::string, 0, "className");

    hr = pInst->getElementsByClassName(v0, vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_createElement(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlElement_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "tagName");

    ARG_NAMED(exlib::string, 0, "tagName");

    hr = pInst->createElement(v0, vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_createElementNS(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlElement_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "qualifiedName");

    ARG_NAMED(exlib::string, 0, "namespaceURI");
    ARG_NAMED(exlib::string, 1, "qualifiedName");

    hr = pInst->createElementNS(v0, v1, vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_createTextNode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlText_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "data");

    ARG_NAMED(exlib::string, 0, "data");

    hr = pInst->createTextNode(v0, vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_createComment(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlComment_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "data");

    ARG_NAMED(exlib::string, 0, "data");

    hr = pInst->createComment(v0, vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_createCDATASection(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlCDATASection_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "data");

    ARG_NAMED(exlib::string, 0, "data");

    hr = pInst->createCDATASection(v0, vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_createProcessingInstruction(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlProcessingInstruction_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "data");

    ARG_NAMED(exlib::string, 0, "target");
    ARG_NAMED(exlib::string, 1, "data");

    hr = pInst->createProcessingInstruction(v0, v1, vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_createDocumentFragment(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlDocumentFragment_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->createDocumentFragment(vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_importNode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNode_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "importedNode");

    ARG_NAMED(obj_ptr<XmlNode_base>, 0, "importedNode");
    OPT_ARG_NAMED(bool, 1, true, "deep");

    hr = pInst->importNode(v0.get(), v1, vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_adoptNode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNode_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "adoptedNode");

    ARG_NAMED(obj_ptr<XmlNode_base>, 0, "adoptedNode");

    hr = pInst->adoptNode(v0.get(), vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_querySelector(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlElement_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "selectors");

    ARG_NAMED(exlib::string, 0, "selectors");

    hr = pInst->querySelector(v0, vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_querySelectorAll(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNodeList_base> vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "selectors");

    ARG_NAMED(exlib::string, 0, "selectors");

    hr = pInst->querySelectorAll(v0, vr);

    METHOD_RETURN();
}

}
