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

class XmlProcessingInstruction_base : public XmlNode_base {
    DECLARE_CLASS(XmlProcessingInstruction_base);

public:
    // XmlProcessingInstruction_base
    virtual result_t get_target(exlib::string& retVal) = 0;
    virtual result_t get_data(exlib::string& retVal) = 0;
    virtual result_t set_data(exlib::string newVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<XmlProcessingInstruction_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_target(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_data(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_data(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "XmlProcessingInstruction.inl.h"
