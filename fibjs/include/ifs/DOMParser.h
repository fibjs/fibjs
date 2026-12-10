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
class XmlParseOptions;

class DOMParser_base : public object_base {
    DECLARE_CLASS(DOMParser_base);

public:
    // DOMParser_base
    static result_t _new(obj_ptr<DOMParser_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t parseFromString(exlib::string string, exlib::string mimeType, XmlParseOptions* options, obj_ptr<XmlDocument_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<DOMParser_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_parseFromString(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/XmlDocument.h"
#include "ifs/XmlParseOptions.h"
#include "DOMParser.inl.h"
