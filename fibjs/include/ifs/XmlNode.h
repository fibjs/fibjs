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

namespace fibjs {

class XmlDocument_base;
class XmlElement_base;
class XmlNodeList_base;

class XmlNode_base : public object_base {
    DECLARE_CLASS(XmlNode_base);

public:
    // XmlNode_base
    virtual result_t get_nodeType(int32_t& retVal) = 0;
    virtual result_t get_nodeName(exlib::string& retVal) = 0;
    virtual result_t get_nodeValue(exlib::string& retVal) = 0;
    virtual result_t set_nodeValue(exlib::string newVal) = 0;
    virtual result_t get_ownerDocument(obj_ptr<XmlDocument_base>& retVal) = 0;
    virtual result_t get_parentNode(obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t get_parentElement(obj_ptr<XmlElement_base>& retVal) = 0;
    virtual result_t hasChildNodes(bool& retVal) = 0;
    virtual result_t get_childNodes(obj_ptr<XmlNodeList_base>& retVal) = 0;
    virtual result_t get_children(obj_ptr<XmlNodeList_base>& retVal) = 0;
    virtual result_t get_firstChild(obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t get_lastChild(obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t get_previousSibling(obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t get_nextSibling(obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t get_firstElementChild(obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t get_lastElementChild(obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t get_previousElementSibling(obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t get_nextElementSibling(obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t get_textContent(exlib::string& retVal) = 0;
    virtual result_t set_textContent(exlib::string newVal) = 0;
    virtual result_t normalize() = 0;
    virtual result_t cloneNode(bool deep, obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t lookupPrefix(exlib::string namespaceURI, exlib::string& retVal) = 0;
    virtual result_t lookupNamespaceURI(exlib::string prefix, exlib::string& retVal) = 0;
    virtual result_t insertBefore(XmlNode_base* newChild, XmlNode_base* refChild, obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t insertAfter(XmlNode_base* newChild, XmlNode_base* refChild, obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t appendChild(XmlNode_base* newChild, obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t replaceChild(XmlNode_base* newChild, XmlNode_base* oldChild, obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t removeChild(XmlNode_base* oldChild, obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t remove(obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t replaceWith(OptArgs nodes) = 0;
    virtual result_t before(OptArgs nodes) = 0;
    virtual result_t after(OptArgs nodes) = 0;
    virtual result_t contains(XmlNode_base* node, bool& retVal) = 0;
    virtual result_t getRootNode(obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t get_isConnected(bool& retVal) = 0;
    virtual result_t compareDocumentPosition(XmlNode_base* other, int32_t& retVal) = 0;
    virtual result_t isEqualNode(XmlNode_base* other, bool& retVal) = 0;
    virtual result_t isSameNode(XmlNode_base* other, bool& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<XmlNode_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_nodeType(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_nodeName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_nodeValue(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_nodeValue(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ownerDocument(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_parentNode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_parentElement(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_hasChildNodes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_childNodes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_children(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_firstChild(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_lastChild(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_previousSibling(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_nextSibling(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_firstElementChild(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_lastElementChild(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_previousElementSibling(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_nextElementSibling(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_textContent(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_textContent(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_normalize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_cloneNode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_lookupPrefix(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_lookupNamespaceURI(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_insertBefore(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_insertAfter(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_appendChild(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_replaceChild(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_removeChild(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_remove(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_replaceWith(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_before(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_after(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_contains(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getRootNode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_isConnected(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_compareDocumentPosition(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isEqualNode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isSameNode(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/XmlDocument.h"
#include "ifs/XmlElement.h"
#include "ifs/XmlNodeList.h"
#include "XmlNode.inl.h"
