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
#include "../OrderedMap.h"
#include "ifs/MapTypes.h"

namespace fibjs {

class Buffer_base;

class RedisHash_base : public object_base {
    DECLARE_CLASS(RedisHash_base);

public:
    using Union_set_field = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_set_value = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_setNX_field = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_setNX_value = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_get_field = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_incr_field = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_exists_field = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // RedisHash_base
    virtual result_t set(Union_set_field field, Union_set_value value) = 0;
    virtual result_t setNX(Union_setNX_field field, Union_setNX_value value) = 0;
    virtual result_t mset(KVMap& kvs) = 0;
    virtual result_t mset(OptArgs kvs) = 0;
    virtual result_t get(Union_get_field field, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t mget(v8::Local<v8::Array> fields, std::vector<obj_ptr<Buffer_base>>& retVal) = 0;
    virtual result_t mget(OptArgs fields, std::vector<obj_ptr<Buffer_base>>& retVal) = 0;
    virtual result_t incr(Union_incr_field field, int64_t num, int64_t& retVal) = 0;
    virtual result_t getAll(std::vector<obj_ptr<Buffer_base>>& retVal) = 0;
    virtual result_t keys(std::vector<obj_ptr<Buffer_base>>& retVal) = 0;
    virtual result_t len(int32_t& retVal) = 0;
    virtual result_t exists(Union_exists_field field, bool& retVal) = 0;
    virtual result_t del(v8::Local<v8::Array> fields, int32_t& retVal) = 0;
    virtual result_t del(OptArgs fields, int32_t& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<RedisHash_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_set(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setNX(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_mset(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_mget(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_incr(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getAll(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_keys(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_len(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_exists(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_del(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "RedisHash.inl.h"
