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

class XmlCharacterData_base : public XmlNode_base {
    DECLARE_CLASS(XmlCharacterData_base);

public:
    // XmlCharacterData_base
    virtual result_t get_data(exlib::string& retVal) = 0;
    virtual result_t set_data(exlib::string newVal) = 0;
    virtual result_t get_length(int32_t& retVal) = 0;
    virtual result_t substringData(int32_t offset, int32_t count, exlib::string& retVal) = 0;
    virtual result_t appendData(exlib::string arg) = 0;
    virtual result_t insertData(int32_t offset, exlib::string arg) = 0;
    virtual result_t deleteData(int32_t offset, int32_t count) = 0;
    virtual result_t replaceData(int32_t offset, int32_t count, exlib::string arg) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<XmlCharacterData_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_data(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_data(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_length(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_substringData(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_appendData(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_insertData(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_deleteData(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_replaceData(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "XmlCharacterData.inl.h"
