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

class RedisSet_base : public object_base {
    DECLARE_CLASS(RedisSet_base);

public:
    using Union_exists_member = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // RedisSet_base
    virtual result_t add(v8::Local<v8::Array> members, int32_t& retVal) = 0;
    virtual result_t add(OptArgs members, int32_t& retVal) = 0;
    virtual result_t remove(v8::Local<v8::Array> members, int32_t& retVal) = 0;
    virtual result_t remove(OptArgs members, int32_t& retVal) = 0;
    virtual result_t len(int32_t& retVal) = 0;
    virtual result_t exists(Union_exists_member member, bool& retVal) = 0;
    virtual result_t members(std::vector<obj_ptr<Buffer_base>>& retVal) = 0;
    virtual result_t pop(obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t randMember(obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t randMember(int32_t count, std::vector<obj_ptr<Buffer_base>>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<RedisSet_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_add(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_remove(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_len(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_exists(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_members(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_pop(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_randMember(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "RedisSet.inl.h"
