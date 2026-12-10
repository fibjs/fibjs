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
#include "ifs/XmlCharacterData.h"

namespace fibjs {

class XmlCharacterData_base;

class XmlText_base : public XmlCharacterData_base {
    DECLARE_CLASS(XmlText_base);

public:
    // XmlText_base
    virtual result_t splitText(int32_t offset, obj_ptr<XmlText_base>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<XmlText_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_splitText(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "XmlText.inl.h"
