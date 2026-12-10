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
class DOMTokenList_base;
class DOMStringMap_base;
class CSSStyleDeclaration_base;
class XmlDocumentFragment_base;
class XmlNamedNodeMap_base;
class XmlAttr_base;
class XmlNodeList_base;

class XmlElement_base : public XmlNode_base {
    DECLARE_CLASS(XmlElement_base);

public:
    // XmlElement_base
    virtual result_t get_namespaceURI(exlib::string& retVal) = 0;
    virtual result_t get_prefix(exlib::string& retVal) = 0;
    virtual result_t set_prefix(exlib::string newVal) = 0;
    virtual result_t get_localName(exlib::string& retVal) = 0;
    virtual result_t get_tagName(exlib::string& retVal) = 0;
    virtual result_t get_id(exlib::string& retVal) = 0;
    virtual result_t set_id(exlib::string newVal) = 0;
    virtual result_t get_src(exlib::string& retVal) = 0;
    virtual result_t set_src(exlib::string newVal) = 0;
    virtual result_t get_alt(exlib::string& retVal) = 0;
    virtual result_t set_alt(exlib::string newVal) = 0;
    virtual result_t get_href(exlib::string& retVal) = 0;
    virtual result_t set_href(exlib::string newVal) = 0;
    virtual result_t get_title(exlib::string& retVal) = 0;
    virtual result_t set_title(exlib::string newVal) = 0;
    virtual result_t get_value(exlib::string& retVal) = 0;
    virtual result_t set_value(exlib::string newVal) = 0;
    virtual result_t get_name(exlib::string& retVal) = 0;
    virtual result_t set_name(exlib::string newVal) = 0;
    virtual result_t get_type(exlib::string& retVal) = 0;
    virtual result_t set_type(exlib::string newVal) = 0;
    virtual result_t get_rel(exlib::string& retVal) = 0;
    virtual result_t set_rel(exlib::string newVal) = 0;
    virtual result_t get_target(exlib::string& retVal) = 0;
    virtual result_t set_target(exlib::string newVal) = 0;
    virtual result_t get_placeholder(exlib::string& retVal) = 0;
    virtual result_t set_placeholder(exlib::string newVal) = 0;
    virtual result_t get_innerHTML(exlib::string& retVal) = 0;
    virtual result_t set_innerHTML(exlib::string newVal) = 0;
    virtual result_t get_outerHTML(exlib::string& retVal) = 0;
    virtual result_t set_outerHTML(exlib::string newVal) = 0;
    virtual result_t get_className(exlib::string& retVal) = 0;
    virtual result_t set_className(exlib::string newVal) = 0;
    virtual result_t get_classList(obj_ptr<DOMTokenList_base>& retVal) = 0;
    virtual result_t get_dataset(obj_ptr<DOMStringMap_base>& retVal) = 0;
    virtual result_t get_style(obj_ptr<CSSStyleDeclaration_base>& retVal) = 0;
    virtual result_t get_content(obj_ptr<XmlDocumentFragment_base>& retVal) = 0;
    virtual result_t get_attributes(obj_ptr<XmlNamedNodeMap_base>& retVal) = 0;
    virtual result_t hasAttributes(bool& retVal) = 0;
    virtual result_t getAttribute(exlib::string name, exlib::string& retVal) = 0;
    virtual result_t getAttributeNS(exlib::string namespaceURI, exlib::string localName, exlib::string& retVal) = 0;
    virtual result_t getAttributeNode(exlib::string name, obj_ptr<XmlAttr_base>& retVal) = 0;
    virtual result_t getAttributeNodeNS(exlib::string namespaceURI, exlib::string localName, obj_ptr<XmlAttr_base>& retVal) = 0;
    virtual result_t setAttribute(exlib::string name, exlib::string value) = 0;
    virtual result_t setAttributeNS(exlib::string namespaceURI, exlib::string qualifiedName, exlib::string value) = 0;
    virtual result_t setAttributeNode(XmlAttr_base* attr, obj_ptr<XmlAttr_base>& retVal) = 0;
    virtual result_t removeAttribute(exlib::string name) = 0;
    virtual result_t removeAttributeNS(exlib::string namespaceURI, exlib::string localName) = 0;
    virtual result_t removeAttributeNode(XmlAttr_base* attr, obj_ptr<XmlAttr_base>& retVal) = 0;
    virtual result_t hasAttribute(exlib::string name, bool& retVal) = 0;
    virtual result_t hasAttributeNS(exlib::string namespaceURI, exlib::string localName, bool& retVal) = 0;
    virtual result_t getElementsByTagName(exlib::string tagName, obj_ptr<XmlNodeList_base>& retVal) = 0;
    virtual result_t getElementsByTagNameNS(exlib::string namespaceURI, exlib::string localName, obj_ptr<XmlNodeList_base>& retVal) = 0;
    virtual result_t getElementById(exlib::string id, obj_ptr<XmlElement_base>& retVal) = 0;
    virtual result_t getElementsByClassName(exlib::string className, obj_ptr<XmlNodeList_base>& retVal) = 0;
    virtual result_t querySelector(exlib::string selectors, obj_ptr<XmlElement_base>& retVal) = 0;
    virtual result_t querySelectorAll(exlib::string selectors, obj_ptr<XmlNodeList_base>& retVal) = 0;
    virtual result_t matches(exlib::string selectors, bool& retVal) = 0;
    virtual result_t closest(exlib::string selectors, obj_ptr<XmlElement_base>& retVal) = 0;
    virtual result_t append(OptArgs nodes) = 0;
    virtual result_t prepend(OptArgs nodes) = 0;
    virtual result_t replaceChildren(OptArgs nodes) = 0;
    virtual result_t insertAdjacentElement(exlib::string position, XmlElement_base* element, obj_ptr<XmlElement_base>& retVal) = 0;
    virtual result_t insertAdjacentHTML(exlib::string position, exlib::string html) = 0;
    virtual result_t insertAdjacentText(exlib::string position, exlib::string text) = 0;
    virtual result_t toggleAttribute(exlib::string name, bool& retVal) = 0;
    virtual result_t toggleAttribute(exlib::string name, bool force, bool& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<XmlElement_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_namespaceURI(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_prefix(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_prefix(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_localName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_tagName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_id(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_id(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_src(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_src(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_alt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_alt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_href(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_href(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_title(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_title(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_value(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_value(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_rel(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_rel(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_target(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_target(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_placeholder(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_placeholder(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_innerHTML(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_innerHTML(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_outerHTML(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_outerHTML(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_className(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_className(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_classList(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_dataset(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_style(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_content(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_attributes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_hasAttributes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getAttribute(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getAttributeNS(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getAttributeNode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getAttributeNodeNS(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setAttribute(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setAttributeNS(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setAttributeNode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_removeAttribute(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_removeAttributeNS(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_removeAttributeNode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_hasAttribute(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_hasAttributeNS(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getElementsByTagName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getElementsByTagNameNS(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getElementById(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getElementsByClassName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_querySelector(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_querySelectorAll(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_matches(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_closest(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_append(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_prepend(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_replaceChildren(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_insertAdjacentElement(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_insertAdjacentHTML(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_insertAdjacentText(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_toggleAttribute(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/DOMTokenList.h"
#include "ifs/DOMStringMap.h"
#include "ifs/CSSStyleDeclaration.h"
#include "ifs/XmlDocumentFragment.h"
#include "ifs/XmlNamedNodeMap.h"
#include "ifs/XmlAttr.h"
#include "ifs/XmlNodeList.h"
#include "XmlElement.inl.h"
