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

class RedisSortedSet_base : public object_base {
    DECLARE_CLASS(RedisSortedSet_base);

public:
    using Union_score_member = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_incr_member = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_rank_member = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_rankRev_member = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // RedisSortedSet_base
    virtual result_t add(RedisScoreMap& sms, int32_t& retVal) = 0;
    virtual result_t add(OptArgs sms, int32_t& retVal) = 0;
    virtual result_t score(Union_score_member member, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t incr(Union_incr_member member, int64_t num, obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t remove(v8::Local<v8::Array> members, int32_t& retVal) = 0;
    virtual result_t remove(OptArgs members, int32_t& retVal) = 0;
    virtual result_t len(int32_t& retVal) = 0;
    virtual result_t count(int32_t min, int32_t max, int32_t& retVal) = 0;
    virtual result_t range(int32_t start, int32_t stop, bool withScores, std::vector<obj_ptr<Buffer_base>>& retVal) = 0;
    virtual result_t rangeRev(int32_t start, int32_t stop, bool withScores, std::vector<obj_ptr<Buffer_base>>& retVal) = 0;
    virtual result_t rank(Union_rank_member member, int32_t& retVal) = 0;
    virtual result_t rankRev(Union_rankRev_member member, int32_t& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<RedisSortedSet_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_add(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_score(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_incr(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_remove(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_len(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_count(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_range(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_rangeRev(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_rank(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_rankRev(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "RedisSortedSet.inl.h"
