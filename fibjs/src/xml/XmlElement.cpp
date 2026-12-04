/*
 * XmlElement.cpp
 *
 *  Created on: Sep 9, 2014
 *      Author: lion
 */

#include "object.h"
#include "ifs/xml.h"
#include "XmlElement.h"
#include "XmlAttr.h"
#include "XmlText.h"
#include "XmlDocument.h"
#include "XmlDocumentFragment.h"
#include "StringBuffer.h"
#include "parse.h"
#include <algorithm>
#include "errhelp.h"

namespace fibjs {

result_t XmlElement::get_nodeName(exlib::string& retVal)
{
    retVal = m_tagName;
    return result_t();
}

result_t XmlElement::get_nodeValue(exlib::string& retVal)
{
    return result_t::return_null();
}

result_t XmlElement::set_nodeValue(exlib::string newVal)
{
    return result_t();
}

result_t XmlElement::get_namespaceURI(Union_get_namespaceURI_ret& retVal)
{
    if (m_namespaceURI.empty())
        return result_t::return_null();

    retVal = m_namespaceURI;
    return result_t();
}

result_t XmlElement::get_prefix(exlib::string& retVal)
{
    if (m_prefix.empty())
        return result_t::return_null();

    retVal = m_prefix;
    return result_t();
}

result_t XmlElement::set_prefix(exlib::string newVal)
{
    m_prefix = newVal;
    return result_t();
}

result_t XmlElement::get_localName(exlib::string& retVal)
{
    retVal = m_localName;
    return result_t();
}

result_t XmlElement::get_textContent(exlib::string& retVal)
{
    StringBuffer strs;
    getTextContent(strs);
    retVal = strs.str();

    return result_t();
}

result_t XmlElement::set_textContent(exlib::string newVal)
{
    m_childs->removeAll();

    obj_ptr<XmlText> text = new XmlText(m_document, newVal);

    obj_ptr<XmlNode_base> out;
    appendChild(text, out);

    return result_t();
}

// Both lookups walk up the ancestor chain looking for an xmlns declaration.
// The walk is iterative on purpose: the previous form
// (XmlElement -> XmlNodeImpl -> parent node -> XmlElement) spent 2+ C++ frames
// per level, and the parser resolves every undeclared prefix this way while
// opening a tag, so a deep prefixed document (~2700 levels) overflowed the
// native stack and killed the process with no JS error at all.
// Non-element ancestors (document, document fragment) carry no namespace
// declarations and end the walk, which is what the recursive form did through
// their own lookupNamespaceURI() implementations.
result_t XmlElement::lookupPrefix(exlib::string namespaceURI, Union_lookupPrefix_ret& retVal)
{
    exlib::string prefix;

    if (globalPrefix(namespaceURI, prefix)) {
        retVal = prefix;
        return result_t();
    }

    XmlNodeImpl* p = this;

    while (p->m_type == xml_base::C_ELEMENT_NODE) {
        XmlElement* el = (XmlElement*)p->m_node;
        exlib::string found;
        result_t hr = el->m_attrs->lookupPrefix(namespaceURI, found);

        if (hr.failed())
            return hr;
        if (!hr.is_return_null()) {
            if (found.empty())
                return result_t::return_null();

            retVal = found;
            return result_t();
        }

        p = p->m_parent;
        if (!p)
            break;
    }

    return result_t::return_null();
}

result_t XmlElement::lookupNamespaceURI(exlib::string prefix, Union_lookupNamespaceURI_ret& retVal)
{
    exlib::string uri;

    if (globalNamespaceURI(prefix, uri)) {
        retVal = uri;
        return result_t();
    }

    XmlNodeImpl* p = this;

    while (p->m_type == xml_base::C_ELEMENT_NODE) {
        XmlElement* el = (XmlElement*)p->m_node;
        exlib::string found;
        result_t hr = el->m_attrs->lookupNamespaceURI(prefix, found);

        if (hr.failed())
            return hr;
        if (!hr.is_return_null()) {
            if (found.empty())
                return result_t::return_null();

            retVal = found;
            return result_t();
        }

        p = p->m_parent;
        if (!p)
            break;
    }

    return result_t::return_null();
}

result_t XmlElement::cloneNode(bool deep, obj_ptr<XmlNode_base>& retVal)
{
    obj_ptr<XmlElement> el = new XmlElement(*this);
    result_t hr = m_attrs->cloneAttrs(el->m_attrs, el);
    if (hr.failed())
        return hr;

    return XmlNodeImpl::cloneNode(el, deep, retVal);
}

result_t XmlElement::get_tagName(exlib::string& retVal)
{
    retVal = m_tagName;
    // HTML tag names should be uppercase
    if (!m_isXml) {
        exlib::qstrupr(retVal);
    }
    return result_t();
}

result_t XmlElement::get_id(exlib::string& retVal)
{
    retVal = get_attribute_or_empty("id");
    return result_t();
}

result_t XmlElement::set_id(exlib::string newVal)
{
    if (newVal.empty())
        return removeAttribute("id");

    return setAttribute("id", newVal);
}

// HTML attribute reflection for common element attributes: reading returns the
// attribute value (or empty string), writing syncs to the attribute (empty
// string removes it), mirroring browser behavior for e.g. img.src / input.value.
#define IMPL_ATTR_REFLECT(name)                           \
    result_t XmlElement::get_##name(exlib::string& retVal) \
    {                                                      \
        retVal = get_attribute_or_empty(#name);            \
        return result_t();                                 \
    }                                                      \
    result_t XmlElement::set_##name(exlib::string newVal)   \
    {                                                      \
        if (newVal.empty())                                \
            return removeAttribute(#name);                 \
        return setAttribute(#name, newVal);                \
    }

IMPL_ATTR_REFLECT(src)
IMPL_ATTR_REFLECT(alt)
IMPL_ATTR_REFLECT(href)
IMPL_ATTR_REFLECT(title)
IMPL_ATTR_REFLECT(value)
IMPL_ATTR_REFLECT(name)
IMPL_ATTR_REFLECT(type)
IMPL_ATTR_REFLECT(rel)
IMPL_ATTR_REFLECT(target)
IMPL_ATTR_REFLECT(placeholder)

#undef IMPL_ATTR_REFLECT

result_t XmlElement::get_innerHTML(exlib::string& retVal)
{
    // For template elements, innerHTML reflects the content's children
    if (!m_isXml && qstricmp(m_tagName.c_str(), "TEMPLATE") == 0 && m_content) {
        obj_ptr<XmlNodeList_base> childNodes;
        m_content->get_childNodes(childNodes);
        bool hasChildren;
        m_content->hasChildNodes(hasChildren);
        if (hasChildren)
            ((XmlNodeList*)(XmlNodeList_base*)childNodes)->toString(retVal);
        return result_t();
    }

    if (m_childs->hasChildNodes())
        m_childs->toString(retVal);

    return result_t();
}

result_t XmlElement::set_innerHTML(exlib::string newVal)
{
    result_t hr;

    m_childs->removeAll();

    if (newVal.empty())
        return result_t();

    if (m_isXml) {
        // For XML documents, wrap content in a root element for parsing
        exlib::string wrappedContent = "<root>" + newVal + "</root>";
        obj_ptr<XmlDocument> doc = new XmlDocument(true);
        hr = doc->load(wrappedContent);
        if (hr.failed())
            return hr;

        // Move children from document element's root
        XmlDocument_base::Union_get_documentElement_ret docElRes;
        hr = doc->get_documentElement(docElRes);
        if (hr.has_value()) {
            obj_ptr<XmlElement_base> docElement = std::get<obj_ptr<XmlElement_base>>(docElRes);
            obj_ptr<XmlNode_base> node;
            obj_ptr<XmlNode_base> out;
            Union_get_firstChild_ret childRes;
            while (docElement->get_firstChild(childRes).has_value()) {
                node = std::get<obj_ptr<XmlNode_base>>(childRes);
                appendChild(node, out);
            }
        }
    } else {
        // For HTML documents, parse as HTML
        obj_ptr<XmlDocument> doc = new XmlDocument(false);
        hr = doc->load(newVal);
        if (hr.failed())
            return hr;

        // Move children from body element
        XmlDocument_base::Union_get_body_ret bodyRes;
        hr = doc->get_body(bodyRes);
        if (hr.has_value()) {
            obj_ptr<XmlElement_base> body = std::get<obj_ptr<XmlElement_base>>(bodyRes);
            obj_ptr<XmlNode_base> node;
            obj_ptr<XmlNode_base> out;
            Union_get_firstChild_ret childRes;
            while (body->get_firstChild(childRes).has_value()) {
                node = std::get<obj_ptr<XmlNode_base>>(childRes);
                appendChild(node, out);
            }
        }
    }

    return result_t();
}

result_t XmlElement::get_outerHTML(exlib::string& retVal)
{
    if (m_isXml)
        return result_t::invalid_call();

    return toString(retVal);
}

result_t XmlElement::set_outerHTML(exlib::string newVal)
{
    if (m_isXml)
        return result_t::invalid_call();

    // WHATWG HTML 8.5.5: if the element has no parent, the setter silently
    // does nothing; only a Document parent throws NoModificationAllowedError.
    obj_ptr<XmlNode_base> parent;
    Union_get_parentNode_ret parentRes;
    result_t hr = get_parentNode(parentRes);
    if (hr.failed() || hr.is_return_null())
        return result_t();
    parent = std::get<obj_ptr<XmlNode_base>>(parentRes);

    int32_t parentType;
    parent->get_nodeType(parentType);
    if (parentType == xml_base::C_DOCUMENT_NODE)
        return errhelp::dom_error("NoModificationAllowedError", "XmlElement: The element is a direct child of a document.");

    // Parse the new HTML content
    obj_ptr<XmlDocument> doc = new XmlDocument(false);
    hr = doc->load(newVal);
    if (hr.failed())
        return hr;

    // Get the body element which contains the parsed nodes
    XmlDocument_base::Union_get_body_ret bodyRes;
    hr = doc->get_body(bodyRes);
    if (hr.failed() || hr.is_return_null())
        return hr;
    obj_ptr<XmlElement_base> body = std::get<obj_ptr<XmlElement_base>>(bodyRes);

    // Insert all new nodes before this element, then remove this element
    obj_ptr<XmlNode_base> node;
    obj_ptr<XmlNode_base> out;
    Union_get_firstChild_ret childRes;
    while (body->get_firstChild(childRes).has_value()) {
        node = std::get<obj_ptr<XmlNode_base>>(childRes);
        parent->insertBefore(node, this, out);
    }

    // Remove this element from parent
    parent->removeChild(this, out);

    return result_t();
}

result_t XmlElement::get_className(exlib::string& retVal)
{
    retVal = get_attribute_or_empty("class");
    return result_t();
}

result_t XmlElement::set_className(exlib::string newVal)
{
    if (newVal.empty())
        return removeAttribute("class");

    return setAttribute("class", newVal);
}

result_t XmlElement::get_classList(obj_ptr<DOMTokenList_base>& retVal)
{
    if (m_isXml)
        return result_t::invalid_call();

    if (!m_classList)
        m_classList = new DOMTokenList(this);

    retVal = m_classList;
    return result_t();
}

result_t XmlElement::get_style(obj_ptr<CSSStyleDeclaration_base>& retVal)
{
    if (m_isXml)
        return result_t::invalid_call();

    if (!m_style)
        m_style = new CSSStyleDeclaration(this);

    retVal = m_style;
    return result_t();
}

result_t XmlElement::get_dataset(obj_ptr<DOMStringMap_base>& retVal)
{
    if (m_isXml)
        return result_t::invalid_call();

    if (!m_dataset)
        m_dataset = new DOMStringMap(this);

    retVal = m_dataset;
    return result_t();
}

result_t XmlElement::get_content(obj_ptr<XmlDocumentFragment_base>& retVal)
{
    // content property is only valid for <template> elements in HTML mode
    if (m_isXml)
        return result_t::return_null();

    // Check if this is a template element (case-insensitive for HTML)
    if (qstricmp(m_tagName.c_str(), "TEMPLATE") != 0)
        return result_t::return_null();

    // Return cached content if available
    if (m_content) {
        retVal = m_content;
        return result_t();
    }

    // Create a persistent DocumentFragment for template content
    // According to DOM spec, template.content returns a DocumentFragment
    // that contains the template's actual children (not clones)
    obj_ptr<XmlDocumentFragment> fragment = new XmlDocumentFragment(m_document);

    // Move all children from template to the content fragment
    while (m_childs->m_childs.size() > 0) {
        XmlNodeImpl* child = m_childs->m_childs[0];
        obj_ptr<XmlNode_base> childRef = child->m_node;
        obj_ptr<XmlNode_base> tmp;
        m_childs->removeChild(child->m_node, tmp);
        fragment->appendChild(childRef, tmp);
    }

    m_content = fragment;
    retVal = fragment;
    return result_t();
}

result_t XmlElement::get_attributes(obj_ptr<XmlNamedNodeMap_base>& retVal)
{
    retVal = m_attrs;
    return result_t();
}

result_t XmlElement::hasAttributes(bool& retVal)
{
    int32_t len;
    m_attrs->get_length(len);
    retVal = len > 0;
    return result_t();
}

result_t XmlElement::getAttribute(exlib::string name, Union_getAttribute_ret& retVal)
{
    result_t hr;
    XmlNamedNodeMap::Union_getNamedItem_ret found;

    hr = m_attrs->getNamedItem(name, found);
    if (hr.failed() || hr.is_return_null())
        return hr;

    return std::get<obj_ptr<XmlAttr_base>>(found)->get_value(std::get<exlib::string>(retVal));
}

result_t XmlElement::getAttributeNS(exlib::string namespaceURI, exlib::string localName,
    Union_getAttributeNS_ret& retVal)
{
    result_t hr;
    obj_ptr<XmlAttr_base> node;

    hr = m_attrs->getNamedItemNS(namespaceURI, localName, node);
    if (hr.failed() || hr.is_return_null())
        return hr;

    return node->get_value(std::get<exlib::string>(retVal));
}

result_t XmlElement::getAttributeNode(exlib::string name, Union_getAttributeNode_ret& retVal)
{
    return m_attrs->getNamedItem(name, retVal);
}

result_t XmlElement::getAttributeNodeNS(exlib::string namespaceURI, exlib::string localName, Union_getAttributeNodeNS_ret& retVal)
{
    obj_ptr<XmlAttr_base> node;
    result_t hr = m_attrs->getNamedItemNS(namespaceURI, localName, node);
    if (hr.failed() || hr.is_return_null())
        return hr;

    retVal = node;
    return result_t();
}

result_t XmlElement::setAttribute(exlib::string name, exlib::string value)
{
    // In HTML mode, normalize attribute names to lowercase
    if (!m_isXml)
        exlib::qstrlwr(name);

    obj_ptr<XmlAttr> attr = new XmlAttr(this, name, value);
    obj_ptr<XmlAttr_base> retVal;
    return m_attrs->setNamedItem(attr, retVal);
}

result_t XmlElement::setAttributeNS(exlib::string namespaceURI, exlib::string qualifiedName,
    exlib::string value)
{
    const char* c_str = qualifiedName.c_str();
    if (!qstrcmp(c_str, "xmlns:", 6)) {
        int32_t i;

        for (i = 0; s_nss[i][0]; i++)
            if (!qstrcmp(c_str + 6, s_nss[i][0]))
                return result_t();
    }

    obj_ptr<XmlAttr> attr = new XmlAttr(this, namespaceURI, qualifiedName, value);
    obj_ptr<XmlAttr_base> retVal;
    return m_attrs->setNamedItem(attr, retVal);
}

result_t XmlElement::setAttributeNode(XmlAttr_base* attr, obj_ptr<XmlAttr_base>& retVal)
{
    XmlAttr* _attr = (XmlAttr*)attr;
    if (_attr->m_owner != NULL && _attr->m_owner != this) {
        return errhelp::dom_error("InUseAttributeError", "The attribute already belongs to another element");
    }

    if (_attr->m_owner == this) {
        retVal = _attr;
        return result_t();
    }

    return m_attrs->setNamedItem((XmlAttr*)attr, retVal);
}

result_t XmlElement::removeAttribute(exlib::string name)
{
    return m_attrs->removeNamedItem(name);
}

result_t XmlElement::removeAttributeNS(exlib::string namespaceURI, exlib::string localName)
{
    return m_attrs->removeNamedItemNS(namespaceURI, localName);
}

result_t XmlElement::removeAttributeNode(XmlAttr_base* attr, obj_ptr<XmlAttr_base>& retVal)
{
    retVal = attr;
    return m_attrs->removeNode(attr);
}

result_t XmlElement::getElementsByTagName(exlib::string tagName, obj_ptr<XmlNodeList_base>& retVal)
{
    obj_ptr<XmlNodeList> ret = new XmlNodeList(NULL);
    getElementsByTagName(tagName, ret);

    retVal = ret;
    return result_t();
}

result_t XmlElement::getElementsByTagNameNS(exlib::string namespaceURI, exlib::string localName,
    obj_ptr<XmlNodeList_base>& retVal)
{
    obj_ptr<XmlNodeList> ret = new XmlNodeList(NULL);
    getElementsByTagNameNS(namespaceURI, localName, ret);

    retVal = ret;
    return result_t();
}

result_t XmlElement::getElementById(exlib::string id, Union_getElementById_ret& retVal)
{
    if (id.empty())
        return result_t::return_null();

    result_t hr = getElementByIdImpl(id, false, retVal);
    if (!hr.is_return_null())
        return hr;

    return result_t::return_null();
}

result_t XmlElement::getElementsByClassName(exlib::string className, obj_ptr<XmlNodeList_base>& retVal)
{
    std::vector<exlib::string> classNames;

    parseClassNames(className, classNames);

    obj_ptr<XmlNodeList> ret = new XmlNodeList(NULL);

    if (classNames.size() > 0)
        getElementsByClassName(classNames, ret);

    retVal = ret;
    return result_t();
}

result_t XmlElement::hasAttribute(exlib::string name, bool& retVal)
{
    result_t hr;
    XmlNamedNodeMap::Union_getNamedItem_ret found;

    hr = m_attrs->getNamedItem(name, found);
    if (hr.failed())
        return hr;

    retVal = !hr.is_return_null();
    return result_t();
}

result_t XmlElement::hasAttributeNS(exlib::string namespaceURI, exlib::string localName, bool& retVal)
{
    result_t hr;
    obj_ptr<XmlAttr_base> node;

    hr = m_attrs->getNamedItemNS(namespaceURI, localName, node);
    if (hr.failed())
        return hr;

    retVal = !hr.is_return_null();
    return result_t();
}

void XmlElement::fix_prefix(exlib::string namespaceURI, exlib::string& prefix)
{
    exlib::string _namespaceURI;
    Union_lookupNamespaceURI_ret found;
    bool declared = false;
    int32_t i;

    if (!prefix.empty()) {
        // a prefix without a declaration gets one right here, and the walk
        // below is skipped (the declaration now covers this prefix)
        declared = lookupNamespaceURI(prefix, found).is_return_null();
        if (declared)
            setAttributeNS("http://www.w3.org/2000/xmlns/", ("xmlns:" + prefix), namespaceURI);
        else
            _namespaceURI = std::get<exlib::string>(found);
    }

    if (!declared && _namespaceURI != namespaceURI) {
        char buf[64];

        for (i = 0; i < 65536; i++) {
            snprintf(buf, sizeof(buf), "a%d", i);
            if (lookupNamespaceURI(buf, found).is_return_null()) {
                prefix = buf;
                setAttributeNS("http://www.w3.org/2000/xmlns/", ("xmlns:" + prefix), namespaceURI);
                return;
            }
        }
    }
}

static bool is_self_closing_tag(const char* tagName)
{
    static const char* self_closing_tags[] = {
        "area",
        "base",
        "br",
        "col",
        "command",
        "embed",
        "hr",
        "img",
        "input",
        "keygen",
        "link",
        "meta",
        "param",
        "source",
        "track",
        "wbr",
        NULL
    };

    for (int32_t i = 0; self_closing_tags[i]; i++)
        if (!qstrcmp(tagName, self_closing_tags[i]))
            return true;

    return false;
}

// Both entry points serialize through XmlNodeImpl::serializeTo(), which walks
// the subtree with an explicit stack; the recursive form overflowed the native
// stack on a deep document (see writeOpen below).  They differ only in how a
// childless HTML element is closed.
result_t XmlElement::toString(exlib::string& retVal)
{
    retVal.clear();
    serializeTo(retVal, false);

    return result_t();
}

result_t XmlElement::toXmlString(exlib::string& retVal)
{
    retVal.clear();
    serializeTo(retVal, true);

    return result_t();
}

// Markup before the children: the open tag, its attributes and -- for a
// childless element -- the complete element, so that the driver only calls
// writeClose() for elements it actually descended into.
void XmlElement::writeOpen(exlib::string& out, bool xmlMode)
{
    exlib::string tagName(m_tagName);

    if (!m_isXml)
        exlib::qstrlwr(tagName);

    out += '<';

    if (m_prefix.empty()) {
        if (!m_namespaceURI.empty()) {
            bool skip_def_ns = false;

            if (m_parent) {
                int32_t type;

                m_parent->get_nodeType(type);
                if (type == xml_base::C_ELEMENT_NODE) {
                    exlib::string def_ns;
                    ((XmlElement*)m_parent->m_node)->get_defaultNamespace(def_ns);

                    if (def_ns == m_namespaceURI)
                        skip_def_ns = true;
                }
            }

            if (!skip_def_ns)
                setAttribute("xmlns", m_namespaceURI);
        }
        out.append(tagName);
    } else {
        fix_prefix(m_namespaceURI, m_prefix);

        out.append(m_prefix);
        out += ':';
        out.append(m_localName);
    }

    exlib::string strAttr;
    m_attrs->toString(strAttr);
    out.append(strAttr);

    if (m_childs->hasChildNodes())
        out += '>';
    else if (m_isXml)
        out.append("/>");
    else if (xmlMode)
        out.append(" />");
    else {
        out += '>';
        if (!is_self_closing_tag(tagName.c_str())) {
            out.append("</");
            out.append(tagName);
            out += '>';
        }
    }
}

// Markup after the children of an element that has them.
void XmlElement::writeClose(exlib::string& out)
{
    exlib::string tagName(m_tagName);

    if (!m_isXml)
        exlib::qstrlwr(tagName);

    out.append("</");
    out.append(tagName);
    out += '>';
}

result_t XmlElement::append(OptArgs nodes)
{
    int32_t len = nodes.Length();
    for (int32_t i = 0; i < len; i++) {
        Variant v = nodes[i];
        obj_ptr<XmlNode_base> node;
        if (v.type() == Variant::VT_String) {
            obj_ptr<XmlText_base> textNode;
            m_document->createTextNode(v.string(), textNode);
            node = textNode;
        } else {
            node = XmlNode_base::getInstance(v.object());
        }
        if (node) {
            obj_ptr<XmlNode_base> retVal;
            result_t hr = m_childs->appendChild(node, retVal);
            if (hr.failed())
                return hr;
        }
    }
    return result_t();
}

result_t XmlElement::prepend(OptArgs nodes)
{
    obj_ptr<XmlNode_base> firstChild;
    m_childs->firstChild(firstChild);

    int32_t len = nodes.Length();
    for (int32_t i = 0; i < len; i++) {
        Variant v = nodes[i];
        obj_ptr<XmlNode_base> node;
        if (v.type() == Variant::VT_String) {
            obj_ptr<XmlText_base> textNode;
            m_document->createTextNode(v.string(), textNode);
            node = textNode;
        } else {
            node = XmlNode_base::getInstance(v.object());
        }
        if (node) {
            obj_ptr<XmlNode_base> retVal;
            result_t hr;
            if (firstChild) {
                hr = m_childs->insertBefore(node, firstChild, retVal);
            } else {
                hr = m_childs->appendChild(node, retVal);
            }
            if (hr.failed())
                return hr;
        }
    }
    return result_t();
}

result_t XmlElement::replaceChildren(OptArgs nodes)
{
    // Remove all existing children
    m_childs->removeAll();

    // Append new nodes
    return append(nodes);
}

// Helper function to parse position string
static int32_t parsePosition(exlib::string position)
{
    // Convert to lowercase for case-insensitive comparison
    exlib::string lower = position;
    std::transform(lower.begin(), lower.end(), lower.begin(), ::tolower);

    if (lower == "beforebegin")
        return 0;
    else if (lower == "afterbegin")
        return 1;
    else if (lower == "beforeend")
        return 2;
    else if (lower == "afterend")
        return 3;
    return -1;
}

result_t XmlElement::insertAdjacentElement(exlib::string position, XmlElement_base* element, Union_insertAdjacentElement_ret& retVal)
{
    int32_t pos = parsePosition(position);
    if (pos < 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("XmlElement: Invalid position argument");

    obj_ptr<XmlNode_base> result;
    result_t hr;

    switch (pos) {
    case 0: // beforebegin - insert before this element
        if (!m_parent)
            return result_t::return_null();
        hr = m_parent->m_childs->insertBefore(element, this, result);
        break;
    case 1: // afterbegin - insert as first child
        {
            obj_ptr<XmlNode_base> firstChild;
            m_childs->firstChild(firstChild);
            if (firstChild)
                hr = m_childs->insertBefore(element, firstChild, result);
            else
                hr = m_childs->appendChild(element, result);
        }
        break;
    case 2: // beforeend - insert as last child
        hr = m_childs->appendChild(element, result);
        break;
    case 3: // afterend - insert after this element
        if (!m_parent)
            return result_t::return_null();
        hr = m_parent->m_childs->insertAfter(element, this, result);
        break;
    }

    if (hr.failed())
        return hr;

    retVal = element;
    return result_t();
}

result_t XmlElement::insertAdjacentHTML(exlib::string position, exlib::string html)
{
    int32_t pos = parsePosition(position);
    if (pos < 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("XmlElement: Invalid position argument");

    if (html.empty())
        return result_t();

    result_t hr;
    obj_ptr<XmlNode_base> result;

    if (m_isXml) {
        // For XML documents, wrap content in a root element for parsing
        exlib::string wrappedContent = "<root>" + html + "</root>";
        obj_ptr<XmlDocument> doc = new XmlDocument(true);
        hr = doc->load(wrappedContent);
        if (hr.failed())
            return hr;

        XmlDocument_base::Union_get_documentElement_ret docElRes;
        hr = doc->get_documentElement(docElRes);
        if (hr.failed() || hr.is_return_null())
            return hr;
        obj_ptr<XmlElement_base> docElement = std::get<obj_ptr<XmlElement_base>>(docElRes);

        // Track the reference node for afterend position
        XmlNode_base* refNode = this;

        obj_ptr<XmlNode_base> node;
        Union_get_firstChild_ret childRes;
        while (docElement->get_firstChild(childRes).has_value()) {
            node = std::get<obj_ptr<XmlNode_base>>(childRes);
            switch (pos) {
            case 0: // beforebegin
                if (!m_parent)
                    continue;
                hr = m_parent->m_childs->insertBefore(node, this, result);
                break;
            case 1: // afterbegin
                {
                    obj_ptr<XmlNode_base> firstChild;
                    m_childs->firstChild(firstChild);
                    if (firstChild)
                        hr = m_childs->insertBefore(node, firstChild, result);
                    else
                        hr = m_childs->appendChild(node, result);
                }
                break;
            case 2: // beforeend
                hr = m_childs->appendChild(node, result);
                break;
            case 3: // afterend
                if (!m_parent)
                    continue;
                hr = m_parent->m_childs->insertAfter(node, refNode, result);
                if (hr.ok())
                    refNode = node;
                break;
            }
            if (hr.failed())
                return hr;
        }
    } else {
        // For HTML documents, parse as HTML
        obj_ptr<XmlDocument> doc = new XmlDocument(false);
        hr = doc->load(html);
        if (hr.failed())
            return hr;

        XmlDocument_base::Union_get_body_ret bodyRes;
        hr = doc->get_body(bodyRes);
        if (hr.failed() || hr.is_return_null())
            return hr;
        obj_ptr<XmlElement_base> body = std::get<obj_ptr<XmlElement_base>>(bodyRes);

        // Track the reference node for afterend position
        XmlNode_base* refNode = this;

        obj_ptr<XmlNode_base> node;
        Union_get_firstChild_ret childRes;
        while (body->get_firstChild(childRes).has_value()) {
            node = std::get<obj_ptr<XmlNode_base>>(childRes);
            switch (pos) {
            case 0: // beforebegin
                if (!m_parent)
                    continue;
                hr = m_parent->m_childs->insertBefore(node, this, result);
                break;
            case 1: // afterbegin
                {
                    obj_ptr<XmlNode_base> firstChild;
                    m_childs->firstChild(firstChild);
                    if (firstChild)
                        hr = m_childs->insertBefore(node, firstChild, result);
                    else
                        hr = m_childs->appendChild(node, result);
                }
                break;
            case 2: // beforeend
                hr = m_childs->appendChild(node, result);
                break;
            case 3: // afterend
                if (!m_parent)
                    continue;
                hr = m_parent->m_childs->insertAfter(node, refNode, result);
                if (hr.ok())
                    refNode = node;
                break;
            }
            if (hr.failed())
                return hr;
        }
    }

    return result_t();
}

result_t XmlElement::insertAdjacentText(exlib::string position, exlib::string text)
{
    int32_t pos = parsePosition(position);
    if (pos < 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("XmlElement: Invalid position argument");

    // Create text node
    obj_ptr<XmlText_base> textNode;
    m_document->createTextNode(text, textNode);

    obj_ptr<XmlNode_base> result;
    result_t hr;

    switch (pos) {
    case 0: // beforebegin
        if (!m_parent)
            return result_t::return_null();
        hr = m_parent->m_childs->insertBefore(textNode, this, result);
        break;
    case 1: // afterbegin
        {
            obj_ptr<XmlNode_base> firstChild;
            m_childs->firstChild(firstChild);
            if (firstChild)
                hr = m_childs->insertBefore(textNode, firstChild, result);
            else
                hr = m_childs->appendChild(textNode, result);
        }
        break;
    case 2: // beforeend
        hr = m_childs->appendChild(textNode, result);
        break;
    case 3: // afterend
        if (!m_parent)
            return result_t::return_null();
        hr = m_parent->m_childs->insertAfter(textNode, this, result);
        break;
    }

    return hr;
}

result_t XmlElement::toggleAttribute(exlib::string name, bool& retVal)
{
    // In HTML mode, normalize attribute names to lowercase
    if (!m_isXml)
        exlib::qstrlwr(name);

    bool has;
    result_t hr = hasAttribute(name, has);
    if (hr.failed())
        return hr;

    if (has) {
        // Attribute exists - remove it
        hr = removeAttribute(name);
        if (hr.failed())
            return hr;
        retVal = false;
    } else {
        // Attribute does not exist - add it with empty value
        hr = setAttribute(name, "");
        if (hr.failed())
            return hr;
        retVal = true;
    }

    return result_t();
}

result_t XmlElement::toggleAttribute(exlib::string name, bool force, bool& retVal)
{
    // In HTML mode, normalize attribute names to lowercase
    if (!m_isXml)
        exlib::qstrlwr(name);

    bool has;
    result_t hr = hasAttribute(name, has);
    if (hr.failed())
        return hr;

    if (force) {
        // force is true - ensure attribute exists
        if (!has) {
            hr = setAttribute(name, "");
            if (hr.failed())
                return hr;
        }
        retVal = true;
    } else {
        // force is false - ensure attribute does not exist
        if (has) {
            hr = removeAttribute(name);
            if (hr.failed())
                return hr;
        }
        retVal = false;
    }

    return result_t();
}
}
