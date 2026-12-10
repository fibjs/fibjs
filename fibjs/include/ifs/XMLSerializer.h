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

class XmlNode_base;

class XMLSerializer_base : public object_base {
    DECLARE_CLASS(XMLSerializer_base);

public:
    // XMLSerializer_base
    static result_t _new(obj_ptr<XMLSerializer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t serializeToString(XmlNode_base* node, exlib::string& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<XMLSerializer_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_serializeToString(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/XmlNode.h"
#include "XMLSerializer.inl.h"
