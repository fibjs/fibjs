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

public:
    // XmlDocument_base
    static result_t _new(exlib::string type, obj_ptr<XmlDocument_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t load(Union_load_source source, XmlParseOptions* options) = 0;
    virtual result_t get_inputEncoding(exlib::string& retVal) = 0;
    virtual result_t get_xmlStandalone(bool& retVal) = 0;
    virtual result_t set_xmlStandalone(bool newVal) = 0;
    virtual result_t get_xmlVersion(exlib::string& retVal) = 0;
    virtual result_t set_xmlVersion(exlib::string newVal) = 0;
    virtual result_t get_doctype(obj_ptr<XmlDocumentType_base>& retVal) = 0;
    virtual result_t get_documentElement(obj_ptr<XmlElement_base>& retVal) = 0;
    virtual result_t get_head(obj_ptr<XmlElement_base>& retVal) = 0;
    virtual result_t get_title(exlib::string& retVal) = 0;
    virtual result_t get_body(obj_ptr<XmlElement_base>& retVal) = 0;
    virtual result_t getElementsByTagName(exlib::string tagName, obj_ptr<XmlNodeList_base>& retVal) = 0;
    virtual result_t getElementsByTagNameNS(exlib::string namespaceURI, exlib::string localName, obj_ptr<XmlNodeList_base>& retVal) = 0;
    virtual result_t getElementById(exlib::string id, obj_ptr<XmlElement_base>& retVal) = 0;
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
    virtual result_t querySelector(exlib::string selectors, obj_ptr<XmlElement_base>& retVal) = 0;
    virtual result_t querySelectorAll(exlib::string selectors, obj_ptr<XmlNodeList_base>& retVal) = 0;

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
#include "XmlDocument.inl.h"
