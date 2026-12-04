/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

/**
 @author Leo Hoo <lion@9465.net>
 */

#include "../object.h"
#include "ifs/XmlNode.h"

namespace fibjs {

class XmlNode_base;
class Buffer_base;
class XmlParseOptions;
class XmlDocumentType_base;
class XmlElement_base;
class XmlNodeList_base;
class XmlText_base;
class XmlComment_base;
class XmlCDATASection_base;
class XmlProcessingInstruction_base;
class XmlDocumentFragment_base;

class XmlDocument_base : public XmlNode_base {
    DECLARE_CLASS(XmlDocument_base);

public:
    using Union_load_source = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_get_inputEncoding_ret = std::variant<exlib::string, std::nullptr_t>;
    using Union_get_doctype_ret = std::variant<obj_ptr<XmlDocumentType_base>, std::nullptr_t>;
    using Union_get_documentElement_ret = std::variant<obj_ptr<XmlElement_base>, std::nullptr_t>;
    using Union_get_head_ret = std::variant<obj_ptr<XmlElement_base>, std::nullptr_t>;
    using Union_get_body_ret = std::variant<obj_ptr<XmlElement_base>, std::nullptr_t>;
    using Union_getElementById_ret = std::variant<obj_ptr<XmlElement_base>, std::nullptr_t>;
    using Union_querySelector_ret = std::variant<obj_ptr<XmlElement_base>, std::nullptr_t>;
    using Union_querySelectorAll_ret = std::variant<obj_ptr<XmlNodeList_base>, std::nullptr_t>;

public:
    // XmlDocument_base
    static result_t _new(exlib::string type, obj_ptr<XmlDocument_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t load(Union_load_source source, XmlParseOptions* options) = 0;
    virtual result_t get_inputEncoding(Union_get_inputEncoding_ret& retVal) = 0;
    virtual result_t get_xmlStandalone(bool& retVal) = 0;
    virtual result_t set_xmlStandalone(bool newVal) = 0;
    virtual result_t get_xmlVersion(exlib::string& retVal) = 0;
    virtual result_t set_xmlVersion(exlib::string newVal) = 0;
    virtual result_t get_doctype(Union_get_doctype_ret& retVal) = 0;
    virtual result_t get_documentElement(Union_get_documentElement_ret& retVal) = 0;
    virtual result_t get_head(Union_get_head_ret& retVal) = 0;
    virtual result_t get_title(exlib::string& retVal) = 0;
    virtual result_t get_body(Union_get_body_ret& retVal) = 0;
    virtual result_t getElementsByTagName(exlib::string tagName, obj_ptr<XmlNodeList_base>& retVal) = 0;
    virtual result_t getElementsByTagNameNS(exlib::string namespaceURI, exlib::string localName, obj_ptr<XmlNodeList_base>& retVal) = 0;
    virtual result_t getElementById(exlib::string id, Union_getElementById_ret& retVal) = 0;
    virtual result_t getElementsByClassName(exlib::string className, obj_ptr<XmlNodeList_base>& retVal) = 0;
    virtual result_t createElement(exlib::string tagName, obj_ptr<XmlElement_base>& retVal) = 0;
    virtual result_t createElementNS(exlib::string namespaceURI, exlib::string qualifiedName, obj_ptr<XmlElement_base>& retVal) = 0;
    virtual result_t createTextNode(exlib::string data, obj_ptr<XmlText_base>& retVal) = 0;
    virtual result_t createComment(exlib::string data, obj_ptr<XmlComment_base>& retVal) = 0;
    virtual result_t createCDATASection(exlib::string data, obj_ptr<XmlCDATASection_base>& retVal) = 0;
    virtual result_t createProcessingInstruction(exlib::string target, exlib::string data, obj_ptr<XmlProcessingInstruction_base>& retVal) = 0;
    virtual result_t createDocumentFragment(obj_ptr<XmlDocumentFragment_base>& retVal) = 0;
    virtual result_t importNode(XmlNode_base* importedNode, bool deep, obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t adoptNode(XmlNode_base* adoptedNode, obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t querySelector(exlib::string selectors, Union_querySelector_ret& retVal) = 0;
    virtual result_t querySelectorAll(exlib::string selectors, Union_querySelectorAll_ret& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<XmlDocument_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_load(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_inputEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_xmlStandalone(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_xmlStandalone(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_xmlVersion(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_xmlVersion(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_doctype(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_documentElement(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_head(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_title(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_body(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getElementsByTagName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getElementsByTagNameNS(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getElementById(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getElementsByClassName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_createElement(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_createElementNS(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_createTextNode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_createComment(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_createCDATASection(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_createProcessingInstruction(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_createDocumentFragment(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_importNode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_adoptNode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_querySelector(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_querySelectorAll(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "ifs/XmlParseOptions.h"
#include "ifs/XmlDocumentType.h"
#include "ifs/XmlElement.h"
#include "ifs/XmlNodeList.h"
#include "ifs/XmlText.h"
#include "ifs/XmlComment.h"
#include "ifs/XmlCDATASection.h"
#include "ifs/XmlProcessingInstruction.h"
#include "ifs/XmlDocumentFragment.h"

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
    Union_get_inputEncoding_ret vr;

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
    Union_get_doctype_ret vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_doctype(vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_get_documentElement(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_documentElement_ret vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_documentElement(vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_get_head(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_head_ret vr;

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
    Union_get_body_ret vr;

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
    Union_getElementById_ret vr;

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
    Union_querySelector_ret vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "selectors");

    ARG_NAMED(exlib::string, 0, "selectors");

    hr = pInst->querySelector(v0, vr);

    METHOD_RETURN();
}

inline void XmlDocument_base::s_querySelectorAll(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_querySelectorAll_ret vr;

    METHOD_INSTANCE(XmlDocument_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "selectors");

    ARG_NAMED(exlib::string, 0, "selectors");

    hr = pInst->querySelectorAll(v0, vr);

    METHOD_RETURN();
}
}
