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
#include <boost/preprocessor.hpp>

namespace fibjs {

class Buffer_base;
class Options_LevelDB_forEach_opt;

class LevelDB_base : public object_base {
    DECLARE_CLASS(LevelDB_base);

public:
    using Union_has_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_get_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_set_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_set_value = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_remove_key = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_forEach_from = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_forEach_to = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // LevelDB_base
    virtual result_t has(Union_has_key key, bool& retVal, AsyncHandle ac) = 0;
    virtual result_t get(Union_get_key key, obj_ptr<Buffer_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t mget(v8::Local<v8::Array> keys, std::vector<obj_ptr<Buffer_base>>& retVal) = 0;
    virtual result_t set(Union_set_key key, Union_set_value value, AsyncHandle ac) = 0;
    virtual result_t mset(KVMap& map) = 0;
    virtual result_t mremove(v8::Local<v8::Array> keys) = 0;
    virtual result_t remove(Union_remove_key key, AsyncHandle ac) = 0;
    virtual result_t firstKey(obj_ptr<Buffer_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t lastKey(obj_ptr<Buffer_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t forEach(v8::Local<v8::Function> func) = 0;
    virtual result_t forEach(Union_forEach_from from, v8::Local<v8::Function> func) = 0;
    virtual result_t forEach(Options_LevelDB_forEach_opt* opt, v8::Local<v8::Function> func) = 0;
    virtual result_t forEach(Union_forEach_from from, Options_LevelDB_forEach_opt* opt, v8::Local<v8::Function> func) = 0;
    virtual result_t forEach(Union_forEach_from from, Union_forEach_to to, v8::Local<v8::Function> func) = 0;
    virtual result_t forEach(Union_forEach_from from, Union_forEach_to to, Options_LevelDB_forEach_opt* opt, v8::Local<v8::Function> func) = 0;
    virtual result_t begin(obj_ptr<LevelDB_base>& retVal) = 0;
    virtual result_t commit() = 0;
    virtual result_t close(AsyncHandle ac) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<LevelDB_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_has(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_mget(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_mset(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_mremove(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_remove(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_firstKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_lastKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_forEach(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_begin(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_commit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE2(LevelDB_base, has, Union_has_key, bool);
    ASYNC_MEMBERVALUE2(LevelDB_base, get, Union_get_key, obj_ptr<Buffer_base>);
    ASYNC_MEMBER2(LevelDB_base, set, Union_set_key, Union_set_value);
    ASYNC_MEMBER1(LevelDB_base, remove, Union_remove_key);
    ASYNC_MEMBERVALUE1(LevelDB_base, firstKey, obj_ptr<Buffer_base>);
    ASYNC_MEMBERVALUE1(LevelDB_base, lastKey, obj_ptr<Buffer_base>);
    ASYNC_MEMBER0(LevelDB_base, close);
};
}

#include "ifs/Buffer.h"
#include "LevelDB.inl.h"
