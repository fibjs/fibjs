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
    using Union_get_namespaceURI_ret = std::variant<exlib::string, std::nullptr_t>;
    using Union_get_prefix_ret = std::variant<exlib::string, std::nullptr_t>;
    using Union_get_content_ret = std::variant<obj_ptr<XmlDocumentFragment_base>, std::nullptr_t>;
    using Union_getAttribute_ret = std::variant<exlib::string, std::nullptr_t>;
    using Union_getAttributeNS_ret = std::variant<exlib::string, std::nullptr_t>;
    using Union_getAttributeNode_ret = std::variant<obj_ptr<XmlAttr_base>, std::nullptr_t>;
    using Union_getAttributeNodeNS_ret = std::variant<obj_ptr<XmlAttr_base>, std::nullptr_t>;
    using Union_getElementById_ret = std::variant<obj_ptr<XmlElement_base>, std::nullptr_t>;
    using Union_querySelector_ret = std::variant<obj_ptr<XmlElement_base>, std::nullptr_t>;
    using Union_querySelectorAll_ret = std::variant<obj_ptr<XmlNodeList_base>, std::nullptr_t>;
    using Union_closest_ret = std::variant<obj_ptr<XmlElement_base>, std::nullptr_t>;
    using Union_insertAdjacentElement_ret = std::variant<obj_ptr<XmlElement_base>, std::nullptr_t>;

public:
    // XmlElement_base
    virtual result_t get_namespaceURI(Union_get_namespaceURI_ret& retVal) = 0;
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
    virtual result_t get_content(Union_get_content_ret& retVal) = 0;
    virtual result_t get_attributes(obj_ptr<XmlNamedNodeMap_base>& retVal) = 0;
    virtual result_t hasAttributes(bool& retVal) = 0;
    virtual result_t getAttribute(exlib::string name, Union_getAttribute_ret& retVal) = 0;
    virtual result_t getAttributeNS(exlib::string namespaceURI, exlib::string localName, Union_getAttributeNS_ret& retVal) = 0;
    virtual result_t getAttributeNode(exlib::string name, Union_getAttributeNode_ret& retVal) = 0;
    virtual result_t getAttributeNodeNS(exlib::string namespaceURI, exlib::string localName, Union_getAttributeNodeNS_ret& retVal) = 0;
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
    virtual result_t getElementById(exlib::string id, Union_getElementById_ret& retVal) = 0;
    virtual result_t getElementsByClassName(exlib::string className, obj_ptr<XmlNodeList_base>& retVal) = 0;
    virtual result_t querySelector(exlib::string selectors, Union_querySelector_ret& retVal) = 0;
    virtual result_t querySelectorAll(exlib::string selectors, Union_querySelectorAll_ret& retVal) = 0;
    virtual result_t matches(exlib::string selectors, bool& retVal) = 0;
    virtual result_t closest(exlib::string selectors, Union_closest_ret& retVal) = 0;
    virtual result_t append(OptArgs nodes) = 0;
    virtual result_t prepend(OptArgs nodes) = 0;
    virtual result_t replaceChildren(OptArgs nodes) = 0;
    virtual result_t insertAdjacentElement(exlib::string position, XmlElement_base* element, Union_insertAdjacentElement_ret& retVal) = 0;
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

namespace fibjs {
inline ClassInfo& XmlElement_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "hasAttributes", s_hasAttributes, false, ClassData::ASYNC_SYNC },
        { "getAttribute", s_getAttribute, false, ClassData::ASYNC_SYNC },
        { "getAttributeNS", s_getAttributeNS, false, ClassData::ASYNC_SYNC },
        { "getAttributeNode", s_getAttributeNode, false, ClassData::ASYNC_SYNC },
        { "getAttributeNodeNS", s_getAttributeNodeNS, false, ClassData::ASYNC_SYNC },
        { "setAttribute", s_setAttribute, false, ClassData::ASYNC_SYNC },
        { "setAttributeNS", s_setAttributeNS, false, ClassData::ASYNC_SYNC },
        { "setAttributeNode", s_setAttributeNode, false, ClassData::ASYNC_SYNC },
        { "removeAttribute", s_removeAttribute, false, ClassData::ASYNC_SYNC },
        { "removeAttributeNS", s_removeAttributeNS, false, ClassData::ASYNC_SYNC },
        { "removeAttributeNode", s_removeAttributeNode, false, ClassData::ASYNC_SYNC },
        { "hasAttribute", s_hasAttribute, false, ClassData::ASYNC_SYNC },
        { "hasAttributeNS", s_hasAttributeNS, false, ClassData::ASYNC_SYNC },
        { "getElementsByTagName", s_getElementsByTagName, false, ClassData::ASYNC_SYNC },
        { "getElementsByTagNameNS", s_getElementsByTagNameNS, false, ClassData::ASYNC_SYNC },
        { "getElementById", s_getElementById, false, ClassData::ASYNC_SYNC },
        { "getElementsByClassName", s_getElementsByClassName, false, ClassData::ASYNC_SYNC },
        { "querySelector", s_querySelector, false, ClassData::ASYNC_SYNC },
        { "querySelectorAll", s_querySelectorAll, false, ClassData::ASYNC_SYNC },
        { "matches", s_matches, false, ClassData::ASYNC_SYNC },
        { "closest", s_closest, false, ClassData::ASYNC_SYNC },
        { "append", s_append, false, ClassData::ASYNC_SYNC },
        { "prepend", s_prepend, false, ClassData::ASYNC_SYNC },
        { "replaceChildren", s_replaceChildren, false, ClassData::ASYNC_SYNC },
        { "insertAdjacentElement", s_insertAdjacentElement, false, ClassData::ASYNC_SYNC },
        { "insertAdjacentHTML", s_insertAdjacentHTML, false, ClassData::ASYNC_SYNC },
        { "insertAdjacentText", s_insertAdjacentText, false, ClassData::ASYNC_SYNC },
        { "toggleAttribute", s_toggleAttribute, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "namespaceURI", s_get_namespaceURI, block_set, false },
        { "prefix", s_get_prefix, s_set_prefix, false },
        { "localName", s_get_localName, block_set, false },
        { "tagName", s_get_tagName, block_set, false },
        { "id", s_get_id, s_set_id, false },
        { "src", s_get_src, s_set_src, false },
        { "alt", s_get_alt, s_set_alt, false },
        { "href", s_get_href, s_set_href, false },
        { "title", s_get_title, s_set_title, false },
        { "value", s_get_value, s_set_value, false },
        { "name", s_get_name, s_set_name, false },
        { "type", s_get_type, s_set_type, false },
        { "rel", s_get_rel, s_set_rel, false },
        { "target", s_get_target, s_set_target, false },
        { "placeholder", s_get_placeholder, s_set_placeholder, false },
        { "innerHTML", s_get_innerHTML, s_set_innerHTML, false },
        { "outerHTML", s_get_outerHTML, s_set_outerHTML, false },
        { "className", s_get_className, s_set_className, false },
        { "classList", s_get_classList, block_set, false },
        { "dataset", s_get_dataset, block_set, false },
        { "style", s_get_style, block_set, false },
        { "content", s_get_content, block_set, false },
        { "attributes", s_get_attributes, block_set, false }
    };

    static ClassData s_cd = {
        "XmlElement", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &XmlNode_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void XmlElement_base::s_get_namespaceURI(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_namespaceURI_ret vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_namespaceURI(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_get_prefix(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_prefix(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_prefix(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "prefix");

    hr = pInst->set_prefix(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_localName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_localName(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_get_tagName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_tagName(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_get_id(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_id(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_id(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "id");

    hr = pInst->set_id(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_src(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_src(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_src(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "src");

    hr = pInst->set_src(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_alt(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_alt(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_alt(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "alt");

    hr = pInst->set_alt(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_href(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_href(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_href(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "href");

    hr = pInst->set_href(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_title(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_title(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_title(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "title");

    hr = pInst->set_title(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_value(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_value(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_value(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "value");

    hr = pInst->set_value(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_name(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_name(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->set_name(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_type(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_type(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "type");

    hr = pInst->set_type(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_rel(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_rel(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_rel(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "rel");

    hr = pInst->set_rel(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_target(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_target(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_target(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "target");

    hr = pInst->set_target(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_placeholder(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_placeholder(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_placeholder(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "placeholder");

    hr = pInst->set_placeholder(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_innerHTML(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_innerHTML(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_innerHTML(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "innerHTML");

    hr = pInst->set_innerHTML(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_outerHTML(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_outerHTML(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_outerHTML(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "outerHTML");

    hr = pInst->set_outerHTML(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_className(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_className(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_set_className(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "className");

    hr = pInst->set_className(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_get_classList(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<DOMTokenList_base> vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_classList(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_get_dataset(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<DOMStringMap_base> vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_dataset(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_get_style(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<CSSStyleDeclaration_base> vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_style(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_get_content(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_content_ret vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_content(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_get_attributes(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNamedNodeMap_base> vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_attributes(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_hasAttributes(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->hasAttributes(vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_getAttribute(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_getAttribute_ret vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->getAttribute(v0, vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_getAttributeNS(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_getAttributeNS_ret vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "localName");

    ARG_NAMED(exlib::string, 0, "namespaceURI");
    ARG_NAMED(exlib::string, 1, "localName");

    hr = pInst->getAttributeNS(v0, v1, vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_getAttributeNode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_getAttributeNode_ret vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->getAttributeNode(v0, vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_getAttributeNodeNS(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_getAttributeNodeNS_ret vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "localName");

    ARG_NAMED(exlib::string, 0, "namespaceURI");
    ARG_NAMED(exlib::string, 1, "localName");

    hr = pInst->getAttributeNodeNS(v0, v1, vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_setAttribute(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "value");

    ARG_NAMED(exlib::string, 0, "name");
    ARG_NAMED(exlib::string, 1, "value");

    hr = pInst->setAttribute(v0, v1);

    METHOD_VOID();
}

inline void XmlElement_base::s_setAttributeNS(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 3, "value");

    ARG_NAMED(exlib::string, 0, "namespaceURI");
    ARG_NAMED(exlib::string, 1, "qualifiedName");
    ARG_NAMED(exlib::string, 2, "value");

    hr = pInst->setAttributeNS(v0, v1, v2);

    METHOD_VOID();
}

inline void XmlElement_base::s_setAttributeNode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlAttr_base> vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "attr");

    ARG_NAMED(obj_ptr<XmlAttr_base>, 0, "attr");

    hr = pInst->setAttributeNode(v0.get(), vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_removeAttribute(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->removeAttribute(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_removeAttributeNS(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "localName");

    ARG_NAMED(exlib::string, 0, "namespaceURI");
    ARG_NAMED(exlib::string, 1, "localName");

    hr = pInst->removeAttributeNS(v0, v1);

    METHOD_VOID();
}

inline void XmlElement_base::s_removeAttributeNode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlAttr_base> vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "attr");

    ARG_NAMED(obj_ptr<XmlAttr_base>, 0, "attr");

    hr = pInst->removeAttributeNode(v0.get(), vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_hasAttribute(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->hasAttribute(v0, vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_hasAttributeNS(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "localName");

    ARG_NAMED(exlib::string, 0, "namespaceURI");
    ARG_NAMED(exlib::string, 1, "localName");

    hr = pInst->hasAttributeNS(v0, v1, vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_getElementsByTagName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNodeList_base> vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "tagName");

    ARG_NAMED(exlib::string, 0, "tagName");

    hr = pInst->getElementsByTagName(v0, vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_getElementsByTagNameNS(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNodeList_base> vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "localName");

    ARG_NAMED(exlib::string, 0, "namespaceURI");
    ARG_NAMED(exlib::string, 1, "localName");

    hr = pInst->getElementsByTagNameNS(v0, v1, vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_getElementById(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_getElementById_ret vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "id");

    ARG_NAMED(exlib::string, 0, "id");

    hr = pInst->getElementById(v0, vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_getElementsByClassName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNodeList_base> vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "className");

    ARG_NAMED(exlib::string, 0, "className");

    hr = pInst->getElementsByClassName(v0, vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_querySelector(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_querySelector_ret vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "selectors");

    ARG_NAMED(exlib::string, 0, "selectors");

    hr = pInst->querySelector(v0, vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_querySelectorAll(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_querySelectorAll_ret vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "selectors");

    ARG_NAMED(exlib::string, 0, "selectors");

    hr = pInst->querySelectorAll(v0, vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_matches(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "selectors");

    ARG_NAMED(exlib::string, 0, "selectors");

    hr = pInst->matches(v0, vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_closest(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_closest_ret vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "selectors");

    ARG_NAMED(exlib::string, 0, "selectors");

    hr = pInst->closest(v0, vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_append(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->append(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_prepend(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->prepend(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_replaceChildren(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->replaceChildren(v0);

    METHOD_VOID();
}

inline void XmlElement_base::s_insertAdjacentElement(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_insertAdjacentElement_ret vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "element");

    ARG_NAMED(exlib::string, 0, "position");
    ARG_NAMED(obj_ptr<XmlElement_base>, 1, "element");

    hr = pInst->insertAdjacentElement(v0, v1.get(), vr);

    METHOD_RETURN();
}

inline void XmlElement_base::s_insertAdjacentHTML(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "html");

    ARG_NAMED(exlib::string, 0, "position");
    ARG_NAMED(exlib::string, 1, "html");

    hr = pInst->insertAdjacentHTML(v0, v1);

    METHOD_VOID();
}

inline void XmlElement_base::s_insertAdjacentText(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "text");

    ARG_NAMED(exlib::string, 0, "position");
    ARG_NAMED(exlib::string, 1, "text");

    hr = pInst->insertAdjacentText(v0, v1);

    METHOD_VOID();
}

inline void XmlElement_base::s_toggleAttribute(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(XmlElement_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->toggleAttribute(v0, vr);

    METHOD_OVER_NAMED(2, 2, "force");

    ARG_NAMED(exlib::string, 0, "name");
    ARG_NAMED(bool, 1, "force");

    hr = pInst->toggleAttribute(v0, v1, vr);

    METHOD_RETURN();
}
}
