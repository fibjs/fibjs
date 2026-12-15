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

class BlockList_base : public object_base {
    DECLARE_CLASS(BlockList_base);

public:
    // BlockList_base
    static result_t _new(obj_ptr<BlockList_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t addAddress(exlib::string address, exlib::string type) = 0;
    virtual result_t addRange(exlib::string start, exlib::string end, exlib::string type) = 0;
    virtual result_t addSubnet(exlib::string net, int32_t prefix, exlib::string type) = 0;
    virtual result_t check(exlib::string address, exlib::string type, bool& retVal) = 0;
    virtual result_t get_rules(std::vector<exlib::string>& retVal) = 0;
    static result_t isBlockList(v8::Local<v8::Value> value, bool& retVal);

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<BlockList_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_addAddress(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_addRange(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_addSubnet(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_check(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_rules(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_isBlockList(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "BlockList.inl.h"
