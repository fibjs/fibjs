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
class UuidV1Options;
class UuidV4Options;
class UuidV7Options;

class uuid_base : public object_base {
    DECLARE_CLASS(uuid_base);

public:
    using Union_stringify_arr = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_v3_ns = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_v5_ns = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    enum {
        C_DNS = 0,
        C_URL = 1,
        C_OID = 2,
        C_X509 = 3
    };

public:
    // uuid_base
    static result_t parse(exlib::string uuid, obj_ptr<Buffer_base>& retVal);
    static result_t stringify(Union_stringify_arr arr, int32_t offset, exlib::string& retVal);
    static result_t v1(UuidV1Options* options, exlib::string& retVal);
    static result_t v3(exlib::string name, Union_v3_ns ns, exlib::string& retVal);
    static result_t v4(UuidV4Options* options, exlib::string& retVal);
    static result_t v5(exlib::string name, Union_v5_ns ns, exlib::string& retVal);
    static result_t version(exlib::string uuid, int32_t& retVal);
    static result_t v6(UuidV1Options* options, exlib::string& retVal);
    static result_t v7(UuidV7Options* options, exlib::string& retVal);
    static result_t v1ToV6(exlib::string uuid, exlib::string& retVal);
    static result_t v6ToV1(exlib::string uuid, exlib::string& retVal);
    static result_t validate(exlib::string uuid, bool& retVal);
    static result_t node(obj_ptr<Buffer_base>& retVal);
    static result_t md5(int32_t ns, exlib::string name, obj_ptr<Buffer_base>& retVal);
    static result_t random(obj_ptr<Buffer_base>& retVal);
    static result_t sha1(int32_t ns, exlib::string name, obj_ptr<Buffer_base>& retVal);
    static result_t snowflake(obj_ptr<Buffer_base>& retVal);
    static result_t get_hostID(int32_t& retVal);
    static result_t set_hostID(int32_t newVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<uuid_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_parse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_stringify(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_v1(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_v3(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_v4(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_v5(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_version(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_v6(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_v7(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_v1ToV6(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_v6ToV1(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_validate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_node(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_md5(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_random(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_sha1(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_snowflake(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_hostID(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_set_hostID(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "ifs/UuidV1Options.h"
#include "ifs/UuidV4Options.h"
#include "ifs/UuidV7Options.h"
#include "uuid.inl.h"
