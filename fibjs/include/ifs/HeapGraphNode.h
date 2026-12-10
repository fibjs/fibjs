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

class HeapGraphEdge_base;

class HeapGraphNode_base : public object_base {
    DECLARE_CLASS(HeapGraphNode_base);

public:
    // HeapGraphNode_base
    virtual result_t get_type(int32_t& retVal) = 0;
    virtual result_t get_name(exlib::string& retVal) = 0;
    virtual result_t get_description(exlib::string& retVal) = 0;
    virtual result_t get_id(int32_t& retVal) = 0;
    virtual result_t get_shallowSize(int32_t& retVal) = 0;
    virtual result_t get_childs(std::vector<obj_ptr<HeapGraphEdge_base>>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<HeapGraphNode_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_description(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_id(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_shallowSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_childs(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/HeapGraphEdge.h"
#include "HeapGraphNode.inl.h"
