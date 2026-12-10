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

class XmlAttr_base : public object_base {
    DECLARE_CLASS(XmlAttr_base);

public:
    // XmlAttr_base
    virtual result_t get_localName(exlib::string& retVal) = 0;
    virtual result_t get_value(exlib::string& retVal) = 0;
    virtual result_t set_value(exlib::string newVal) = 0;
    virtual result_t get_name(exlib::string& retVal) = 0;
    virtual result_t get_namespaceURI(exlib::string& retVal) = 0;
    virtual result_t get_prefix(exlib::string& retVal) = 0;
    virtual result_t set_prefix(exlib::string newVal) = 0;
    virtual result_t get_nodeName(exlib::string& retVal) = 0;
    virtual result_t get_nodeValue(exlib::string& retVal) = 0;
    virtual result_t set_nodeValue(exlib::string newVal) = 0;
    virtual result_t cloneNode(obj_ptr<XmlAttr_base>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<XmlAttr_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_localName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_value(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_value(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_namespaceURI(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_prefix(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_prefix(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_nodeName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_nodeValue(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_nodeValue(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_cloneNode(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "XmlAttr.inl.h"
