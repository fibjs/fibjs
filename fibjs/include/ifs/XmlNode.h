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
    using Union_get_nodeValue_ret = std::variant<exlib::string, std::nullptr_t>;
    using Union_get_ownerDocument_ret = std::variant<obj_ptr<XmlDocument_base>, std::nullptr_t>;
    using Union_get_parentNode_ret = std::variant<obj_ptr<XmlNode_base>, std::nullptr_t>;
    using Union_get_parentElement_ret = std::variant<obj_ptr<XmlElement_base>, std::nullptr_t>;
    using Union_get_firstChild_ret = std::variant<obj_ptr<XmlNode_base>, std::nullptr_t>;
    using Union_get_lastChild_ret = std::variant<obj_ptr<XmlNode_base>, std::nullptr_t>;
    using Union_get_previousSibling_ret = std::variant<obj_ptr<XmlNode_base>, std::nullptr_t>;
    using Union_get_nextSibling_ret = std::variant<obj_ptr<XmlNode_base>, std::nullptr_t>;
    using Union_get_firstElementChild_ret = std::variant<obj_ptr<XmlNode_base>, std::nullptr_t>;
    using Union_get_lastElementChild_ret = std::variant<obj_ptr<XmlNode_base>, std::nullptr_t>;
    using Union_get_previousElementSibling_ret = std::variant<obj_ptr<XmlNode_base>, std::nullptr_t>;
    using Union_get_nextElementSibling_ret = std::variant<obj_ptr<XmlNode_base>, std::nullptr_t>;
    using Union_lookupPrefix_ret = std::variant<exlib::string, std::nullptr_t>;
    using Union_lookupNamespaceURI_ret = std::variant<exlib::string, std::nullptr_t>;

public:
    // XmlNode_base
    virtual result_t get_nodeType(int32_t& retVal) = 0;
    virtual result_t get_nodeName(exlib::string& retVal) = 0;
    virtual result_t get_nodeValue(exlib::string& retVal) = 0;
    virtual result_t set_nodeValue(exlib::string newVal) = 0;
    virtual result_t get_ownerDocument(Union_get_ownerDocument_ret& retVal) = 0;
    virtual result_t get_parentNode(Union_get_parentNode_ret& retVal) = 0;
    virtual result_t get_parentElement(Union_get_parentElement_ret& retVal) = 0;
    virtual result_t hasChildNodes(bool& retVal) = 0;
    virtual result_t get_childNodes(obj_ptr<XmlNodeList_base>& retVal) = 0;
    virtual result_t get_children(obj_ptr<XmlNodeList_base>& retVal) = 0;
    virtual result_t get_firstChild(Union_get_firstChild_ret& retVal) = 0;
    virtual result_t get_lastChild(Union_get_lastChild_ret& retVal) = 0;
    virtual result_t get_previousSibling(Union_get_previousSibling_ret& retVal) = 0;
    virtual result_t get_nextSibling(Union_get_nextSibling_ret& retVal) = 0;
    virtual result_t get_firstElementChild(Union_get_firstElementChild_ret& retVal) = 0;
    virtual result_t get_lastElementChild(Union_get_lastElementChild_ret& retVal) = 0;
    virtual result_t get_previousElementSibling(Union_get_previousElementSibling_ret& retVal) = 0;
    virtual result_t get_nextElementSibling(Union_get_nextElementSibling_ret& retVal) = 0;
    virtual result_t get_textContent(exlib::string& retVal) = 0;
    virtual result_t set_textContent(exlib::string newVal) = 0;
    virtual result_t normalize() = 0;
    virtual result_t cloneNode(bool deep, obj_ptr<XmlNode_base>& retVal) = 0;
    virtual result_t lookupPrefix(exlib::string namespaceURI, Union_lookupPrefix_ret& retVal) = 0;
    virtual result_t lookupNamespaceURI(exlib::string prefix, Union_lookupNamespaceURI_ret& retVal) = 0;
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

namespace fibjs {
inline ClassInfo& XmlNode_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "hasChildNodes", s_hasChildNodes, false, ClassData::ASYNC_SYNC },
        { "normalize", s_normalize, false, ClassData::ASYNC_SYNC },
        { "cloneNode", s_cloneNode, false, ClassData::ASYNC_SYNC },
        { "lookupPrefix", s_lookupPrefix, false, ClassData::ASYNC_SYNC },
        { "lookupNamespaceURI", s_lookupNamespaceURI, false, ClassData::ASYNC_SYNC },
        { "insertBefore", s_insertBefore, false, ClassData::ASYNC_SYNC },
        { "insertAfter", s_insertAfter, false, ClassData::ASYNC_SYNC },
        { "appendChild", s_appendChild, false, ClassData::ASYNC_SYNC },
        { "replaceChild", s_replaceChild, false, ClassData::ASYNC_SYNC },
        { "removeChild", s_removeChild, false, ClassData::ASYNC_SYNC },
        { "remove", s_remove, false, ClassData::ASYNC_SYNC },
        { "replaceWith", s_replaceWith, false, ClassData::ASYNC_SYNC },
        { "before", s_before, false, ClassData::ASYNC_SYNC },
        { "after", s_after, false, ClassData::ASYNC_SYNC },
        { "contains", s_contains, false, ClassData::ASYNC_SYNC },
        { "getRootNode", s_getRootNode, false, ClassData::ASYNC_SYNC },
        { "compareDocumentPosition", s_compareDocumentPosition, false, ClassData::ASYNC_SYNC },
        { "isEqualNode", s_isEqualNode, false, ClassData::ASYNC_SYNC },
        { "isSameNode", s_isSameNode, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "nodeType", s_get_nodeType, block_set, false },
        { "nodeName", s_get_nodeName, block_set, false },
        { "nodeValue", s_get_nodeValue, s_set_nodeValue, false },
        { "ownerDocument", s_get_ownerDocument, block_set, false },
        { "parentNode", s_get_parentNode, block_set, false },
        { "parentElement", s_get_parentElement, block_set, false },
        { "childNodes", s_get_childNodes, block_set, false },
        { "children", s_get_children, block_set, false },
        { "firstChild", s_get_firstChild, block_set, false },
        { "lastChild", s_get_lastChild, block_set, false },
        { "previousSibling", s_get_previousSibling, block_set, false },
        { "nextSibling", s_get_nextSibling, block_set, false },
        { "firstElementChild", s_get_firstElementChild, block_set, false },
        { "lastElementChild", s_get_lastElementChild, block_set, false },
        { "previousElementSibling", s_get_previousElementSibling, block_set, false },
        { "nextElementSibling", s_get_nextElementSibling, block_set, false },
        { "textContent", s_get_textContent, s_set_textContent, false },
        { "isConnected", s_get_isConnected, block_set, false }
    };

    static ClassData s_cd = {
        "XmlNode", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void XmlNode_base::s_get_nodeType(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_nodeType(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_nodeName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_nodeName(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_nodeValue(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_nodeValue(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_set_nodeValue(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "nodeValue");

    hr = pInst->set_nodeValue(v0);

    METHOD_VOID();
}

inline void XmlNode_base::s_get_ownerDocument(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_ownerDocument_ret vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_ownerDocument(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_parentNode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_parentNode_ret vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_parentNode(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_parentElement(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_parentElement_ret vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_parentElement(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_hasChildNodes(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->hasChildNodes(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_childNodes(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNodeList_base> vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_childNodes(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_children(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNodeList_base> vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_children(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_firstChild(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_firstChild_ret vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_firstChild(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_lastChild(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_lastChild_ret vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_lastChild(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_previousSibling(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_previousSibling_ret vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_previousSibling(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_nextSibling(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_nextSibling_ret vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_nextSibling(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_firstElementChild(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_firstElementChild_ret vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_firstElementChild(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_lastElementChild(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_lastElementChild_ret vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_lastElementChild(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_previousElementSibling(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_previousElementSibling_ret vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_previousElementSibling(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_nextElementSibling(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_nextElementSibling_ret vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_nextElementSibling(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_textContent(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_textContent(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_set_textContent(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "textContent");

    hr = pInst->set_textContent(v0);

    METHOD_VOID();
}

inline void XmlNode_base::s_normalize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->normalize();

    METHOD_VOID();
}

inline void XmlNode_base::s_cloneNode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNode_base> vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(bool, 0, true, "deep");

    hr = pInst->cloneNode(v0, vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_lookupPrefix(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_lookupPrefix_ret vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "namespaceURI");

    ARG_NAMED(exlib::string, 0, "namespaceURI");

    hr = pInst->lookupPrefix(v0, vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_lookupNamespaceURI(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_lookupNamespaceURI_ret vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "prefix");

    ARG_NAMED(exlib::string, 0, "prefix");

    hr = pInst->lookupNamespaceURI(v0, vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_insertBefore(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNode_base> vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "refChild");

    ARG_NAMED(obj_ptr<XmlNode_base>, 0, "newChild");
    ARG_NAMED(obj_ptr<XmlNode_base>, 1, "refChild");

    hr = pInst->insertBefore(v0.get(), v1.get(), vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_insertAfter(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNode_base> vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "refChild");

    ARG_NAMED(obj_ptr<XmlNode_base>, 0, "newChild");
    ARG_NAMED(obj_ptr<XmlNode_base>, 1, "refChild");

    hr = pInst->insertAfter(v0.get(), v1.get(), vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_appendChild(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNode_base> vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "newChild");

    ARG_NAMED(obj_ptr<XmlNode_base>, 0, "newChild");

    hr = pInst->appendChild(v0.get(), vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_replaceChild(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNode_base> vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "oldChild");

    ARG_NAMED(obj_ptr<XmlNode_base>, 0, "newChild");
    ARG_NAMED(obj_ptr<XmlNode_base>, 1, "oldChild");

    hr = pInst->replaceChild(v0.get(), v1.get(), vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_removeChild(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNode_base> vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "oldChild");

    ARG_NAMED(obj_ptr<XmlNode_base>, 0, "oldChild");

    hr = pInst->removeChild(v0.get(), vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_remove(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNode_base> vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->remove(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_replaceWith(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->replaceWith(v0);

    METHOD_VOID();
}

inline void XmlNode_base::s_before(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->before(v0);

    METHOD_VOID();
}

inline void XmlNode_base::s_after(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(-1, 0);

    ARG_LIST(0);

    hr = pInst->after(v0);

    METHOD_VOID();
}

inline void XmlNode_base::s_contains(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "node");

    ARG_NAMED(obj_ptr<XmlNode_base>, 0, "node");

    hr = pInst->contains(v0.get(), vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_getRootNode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<XmlNode_base> vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getRootNode(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_get_isConnected(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_isConnected(vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_compareDocumentPosition(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "other");

    ARG_NAMED(obj_ptr<XmlNode_base>, 0, "other");

    hr = pInst->compareDocumentPosition(v0.get(), vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_isEqualNode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "other");

    ARG_NAMED(obj_ptr<XmlNode_base>, 0, "other");

    hr = pInst->isEqualNode(v0.get(), vr);

    METHOD_RETURN();
}

inline void XmlNode_base::s_isSameNode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(XmlNode_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "other");

    ARG_NAMED(obj_ptr<XmlNode_base>, 0, "other");

    hr = pInst->isSameNode(v0.get(), vr);

    METHOD_RETURN();
}
}
