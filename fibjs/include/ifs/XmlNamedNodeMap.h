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

class XmlAttr_base;

class XmlNamedNodeMap_base : public object_base {
    DECLARE_CLASS(XmlNamedNodeMap_base);

public:
    // XmlNamedNodeMap_base
    virtual result_t get_length(int32_t& retVal) = 0;
    virtual result_t item(int32_t index, obj_ptr<XmlAttr_base>& retVal) = 0;
    virtual result_t _indexed_getter(uint32_t index, obj_ptr<XmlAttr_base>& retVal) = 0;
    virtual result_t getNamedItem(exlib::string name, obj_ptr<XmlAttr_base>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<XmlNamedNodeMap_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_length(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_item(const v8::FunctionCallbackInfo<v8::Value>& args);
    static v8::Intercepted i_IndexedGetter(uint32_t index, const v8::PropertyCallbackInfo<v8::Value>& args);
    static void s_getNamedItem(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/XmlAttr.h"
#include "XmlNamedNodeMap.inl.h"
