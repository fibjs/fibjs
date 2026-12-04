/*
 * XmlNodeMixin.h
 *
 *  Created on: Jan 5, 2026
 *      Author: lion
 *
 * CRTP mixin class that provides default implementations for XmlNode_base methods.
 * This eliminates the need for repetitive forwarding code in each XML node class.
 *
 * Usage:
 *   class XmlElement : public XmlNodeMixin<XmlElement, XmlElement_base> {
 *       // Only implement Element-specific methods
 *   };
 */

#pragma once

#include "XmlNodeImpl.h"

namespace fibjs {

template <typename Derived, typename BaseInterface>
class XmlNodeMixin : public BaseInterface, public XmlNodeImpl {
public:
    // Constructor with 2 arguments - automatically uses CRTP to get node pointer
    XmlNodeMixin(XmlDocument_base* document, int32_t type)
        : XmlNodeImpl(document, static_cast<Derived*>(this), type)
    {
    }

    // Constructor with explicit node pointer (for compatibility with existing code)
    XmlNodeMixin(XmlDocument_base* document, XmlNode_base* node, int32_t type)
        : XmlNodeImpl(document, node, type)
    {
    }

    XmlNodeMixin(const XmlNodeMixin& from)
        : XmlNodeImpl(from.m_document, static_cast<Derived*>(this), from.m_type)
    {
    }

public:
    // XmlNode_base forwarding methods - these delegate to XmlNodeImpl

    // The nine navigation properties all answer "the node, or null": the
    // implementation keeps the empty-pointer form, so the override unpacks the
    // union once. The aliases are the same std::variant, hence one helper.
    typedef BaseInterface::Union_get_firstChild_ret node_prop_ret;

    typedef BaseInterface::Union_get_parentElement_ret parent_element_ret;
    typedef BaseInterface::Union_get_ownerDocument_ret owner_document_ret;

    static result_t node_prop(result_t hr, obj_ptr<XmlNode_base>& node, node_prop_ret& retVal)
    {
        if (hr.failed() || hr.is_return_null())
            return hr;

        retVal = node;
        return result_t();
    }

    static result_t node_prop(result_t hr, obj_ptr<XmlElement_base>& node, parent_element_ret& retVal)
    {
        if (hr.failed() || hr.is_return_null())
            return hr;

        retVal = node;
        return result_t();
    }

    static result_t node_prop(result_t hr, obj_ptr<XmlDocument_base>& node, owner_document_ret& retVal)
    {
        if (hr.failed() || hr.is_return_null())
            return hr;

        retVal = node;
        return result_t();
    }

    virtual result_t get_nodeType(int32_t& retVal) override
    {
        return XmlNodeImpl::get_nodeType(retVal);
    }

    virtual result_t get_parentNode(node_prop_ret& retVal) override
    {
        obj_ptr<XmlNode_base> node;
        return node_prop(XmlNodeImpl::get_parentNode(node), node, retVal);
    }

    virtual result_t get_parentElement(parent_element_ret& retVal) override
    {
        obj_ptr<XmlElement_base> node;
        return node_prop(XmlNodeImpl::get_parentElement(node), node, retVal);
    }

    virtual result_t get_childNodes(obj_ptr<XmlNodeList_base>& retVal) override
    {
        return XmlNodeImpl::get_childNodes(retVal);
    }

    virtual result_t get_children(obj_ptr<XmlNodeList_base>& retVal) override
    {
        return XmlNodeImpl::get_children(retVal);
    }

    virtual result_t get_firstChild(node_prop_ret& retVal) override
    {
        obj_ptr<XmlNode_base> node;
        return node_prop(XmlNodeImpl::m_childs->firstChild(node), node, retVal);
    }

    virtual result_t get_lastChild(node_prop_ret& retVal) override
    {
        obj_ptr<XmlNode_base> node;
        return node_prop(XmlNodeImpl::m_childs->lastChild(node), node, retVal);
    }

    virtual result_t get_previousSibling(node_prop_ret& retVal) override
    {
        obj_ptr<XmlNode_base> node;
        return node_prop(XmlNodeImpl::get_previousSibling(node), node, retVal);
    }

    virtual result_t get_nextSibling(node_prop_ret& retVal) override
    {
        obj_ptr<XmlNode_base> node;
        return node_prop(XmlNodeImpl::get_nextSibling(node), node, retVal);
    }

    virtual result_t get_firstElementChild(node_prop_ret& retVal) override
    {
        obj_ptr<XmlNode_base> node;
        return node_prop(XmlNodeImpl::get_firstElementChild(node), node, retVal);
    }

    virtual result_t get_lastElementChild(node_prop_ret& retVal) override
    {
        obj_ptr<XmlNode_base> node;
        return node_prop(XmlNodeImpl::get_lastElementChild(node), node, retVal);
    }

    virtual result_t get_previousElementSibling(node_prop_ret& retVal) override
    {
        obj_ptr<XmlNode_base> node;
        return node_prop(XmlNodeImpl::get_previousElementSibling(node), node, retVal);
    }

    virtual result_t get_nextElementSibling(node_prop_ret& retVal) override
    {
        obj_ptr<XmlNode_base> node;
        return node_prop(XmlNodeImpl::get_nextElementSibling(node), node, retVal);
    }

    virtual result_t get_ownerDocument(owner_document_ret& retVal) override
    {
        obj_ptr<XmlDocument_base> node;
        return node_prop(XmlNodeImpl::get_ownerDocument(node), node, retVal);
    }

    virtual result_t lookupPrefix(exlib::string namespaceURI, XmlNode_base::Union_lookupPrefix_ret& retVal) override
    {
        return XmlNodeImpl::lookupPrefix(namespaceURI, retVal);
    }

    virtual result_t lookupNamespaceURI(exlib::string prefix, XmlNode_base::Union_lookupNamespaceURI_ret& retVal) override
    {
        return XmlNodeImpl::lookupNamespaceURI(prefix, retVal);
    }

    virtual result_t insertBefore(XmlNode_base* newChild, XmlNode_base* refChild,
        obj_ptr<XmlNode_base>& retVal) override
    {
        return XmlNodeImpl::m_childs->insertBefore(newChild, refChild, retVal);
    }

    virtual result_t insertAfter(XmlNode_base* newChild, XmlNode_base* refChild,
        obj_ptr<XmlNode_base>& retVal) override
    {
        return XmlNodeImpl::m_childs->insertAfter(newChild, refChild, retVal);
    }

    virtual result_t replaceChild(XmlNode_base* newChild, XmlNode_base* oldChild,
        obj_ptr<XmlNode_base>& retVal) override
    {
        return XmlNodeImpl::m_childs->replaceChild(newChild, oldChild, retVal);
    }

    virtual result_t removeChild(XmlNode_base* oldChild, obj_ptr<XmlNode_base>& retVal) override
    {
        return XmlNodeImpl::m_childs->removeChild(oldChild, retVal);
    }

    virtual result_t appendChild(XmlNode_base* newChild, obj_ptr<XmlNode_base>& retVal) override
    {
        return XmlNodeImpl::m_childs->appendChild(newChild, retVal);
    }

    virtual result_t hasChildNodes(bool& retVal) override
    {
        return XmlNodeImpl::m_childs->hasChildNodes(retVal);
    }

    virtual result_t normalize() override
    {
        return XmlNodeImpl::m_childs->normalize();
    }

    virtual result_t remove(obj_ptr<XmlNode_base>& retVal) override
    {
        return XmlNodeImpl::remove(retVal);
    }

    virtual result_t replaceWith(OptArgs nodes) override
    {
        return XmlNodeImpl::replaceWith(nodes);
    }

    virtual result_t before(OptArgs nodes) override
    {
        return XmlNodeImpl::before(nodes);
    }

    virtual result_t after(OptArgs nodes) override
    {
        return XmlNodeImpl::after(nodes);
    }

    virtual result_t contains(XmlNode_base* node, bool& retVal) override
    {
        return XmlNodeImpl::contains(node, retVal);
    }

    virtual result_t getRootNode(obj_ptr<XmlNode_base>& retVal) override
    {
        return XmlNodeImpl::getRootNode(retVal);
    }

    virtual result_t get_isConnected(bool& retVal) override
    {
        return XmlNodeImpl::get_isConnected(retVal);
    }

    virtual result_t compareDocumentPosition(XmlNode_base* other, int32_t& retVal) override
    {
        return XmlNodeImpl::compareDocumentPosition(other, retVal);
    }

    virtual result_t isEqualNode(XmlNode_base* other, bool& retVal) override
    {
        return XmlNodeImpl::isEqualNode(other, retVal);
    }

    virtual result_t isSameNode(XmlNode_base* other, bool& retVal) override
    {
        return XmlNodeImpl::isSameNode(other, retVal);
    }

public:
    // object_base
    virtual result_t toJSON(exlib::string key, v8::Local<v8::Value>& retVal) override
    {
        // object_base::toJSON copies every data property into a fresh object, while
        // dom nodes reference each other: children, owner document, parent, siblings.
        // The copies never repeat an object identity, so JSON.stringify cannot detect
        // the cycle and recurses until the stack overflows; several references to the
        // same subtree would also make the snapshot grow exponentially. Node valued
        // properties are therefore left out of the snapshot, the markup stays
        // available through innerHTML / textContent / toString(). A document keeps
        // documentElement and doctype, the only children a document may hold: they are
        // the entry point of its content and, being outermost, cannot form a cycle.
        result_t hr = BaseInterface::toJSON(key, retVal);
        if (hr.failed())
            return hr;

        if (retVal.IsEmpty() || !retVal->IsObject())
            return result_t();

        Isolate* isolate = this->holder();
        v8::Local<v8::Context> context = isolate->context();
        v8::Local<v8::Object> o = retVal.As<v8::Object>();
        bool is_document = XmlNodeImpl::m_type == xml_base::C_DOCUMENT_NODE;
        JSArray ks = o->GetOwnPropertyNames(context);
        int32_t sz = ks->Length();

        for (int32_t i = 0; i < sz; i++) {
            JSValue k = ks->Get(context, i);
            if (k.IsEmpty())
                continue;

            JSValue v = o->Get(context, k);
            if (v.IsEmpty() || !XmlNode_base::getInstance(v))
                continue;

            if (is_document) {
                exlib::string name = isolate->toString(k);
                if (name == "documentElement" || name == "doctype")
                    continue;
            }

            o->Delete(context, k).IsJust();
        }

        return result_t();
    }
};

} /* namespace fibjs */
