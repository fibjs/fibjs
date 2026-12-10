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

class Buffer_base;

class RedisList_base : public object_base {
    DECLARE_CLASS(RedisList_base);

public:
    using Union_set_value = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_insertBefore_pivot = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_insertBefore_value = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_insertAfter_pivot = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_insertAfter_value = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_remove_value = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // RedisList_base
    virtual result_t push(v8::Local<v8::Array> values, int32_t& retVal) = 0;
    virtual result_t push(OptArgs values, int32_t& retVal) = 0;
    virtual result_t pop(obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t rpush(v8::Local<v8::Array> values, int32_t& retVal) = 0;
    virtual result_t rpush(OptArgs values, int32_t& retVal) = 0;
    virtual result_t rpop(obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t set(int32_t index, Union_set_value value) = 0;
    virtual result_t get(int32_t index, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t insertBefore(Union_insertBefore_pivot pivot, Union_insertBefore_value value, int32_t& retVal) = 0;
    virtual result_t insertAfter(Union_insertAfter_pivot pivot, Union_insertAfter_value value, int32_t& retVal) = 0;
    virtual result_t remove(int32_t count, Union_remove_value value, int32_t& retVal) = 0;
    virtual result_t trim(int32_t start, int32_t stop) = 0;
    virtual result_t len(int32_t& retVal) = 0;
    virtual result_t range(int32_t start, int32_t stop, std::vector<obj_ptr<Buffer_base>>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<RedisList_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_push(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_pop(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_rpush(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_rpop(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_insertBefore(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_insertAfter(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_remove(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_trim(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_len(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_range(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "RedisList.inl.h"
