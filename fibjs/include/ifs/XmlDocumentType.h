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

class XmlDocumentType_base : public XmlNode_base {
    DECLARE_CLASS(XmlDocumentType_base);

public:
    // XmlDocumentType_base
    virtual result_t get_name(exlib::string& retVal) = 0;
    virtual result_t get_publicId(exlib::string& retVal) = 0;
    virtual result_t get_systemId(exlib::string& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<XmlDocumentType_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_publicId(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_systemId(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "XmlDocumentType.inl.h"
