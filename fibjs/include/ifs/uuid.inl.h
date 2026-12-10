/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "uuid.h"


namespace fibjs {
inline ClassInfo& uuid_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "parse", s_static_parse, true, ClassData::ASYNC_SYNC },
        { "stringify", s_static_stringify, true, ClassData::ASYNC_SYNC },
        { "v1", s_static_v1, true, ClassData::ASYNC_SYNC },
        { "v3", s_static_v3, true, ClassData::ASYNC_SYNC },
        { "v4", s_static_v4, true, ClassData::ASYNC_SYNC },
        { "v5", s_static_v5, true, ClassData::ASYNC_SYNC },
        { "version", s_static_version, true, ClassData::ASYNC_SYNC },
        { "v6", s_static_v6, true, ClassData::ASYNC_SYNC },
        { "v7", s_static_v7, true, ClassData::ASYNC_SYNC },
        { "v1ToV6", s_static_v1ToV6, true, ClassData::ASYNC_SYNC },
        { "v6ToV1", s_static_v6ToV1, true, ClassData::ASYNC_SYNC },
        { "validate", s_static_validate, true, ClassData::ASYNC_SYNC },
        { "node", s_static_node, true, ClassData::ASYNC_SYNC },
        { "md5", s_static_md5, true, ClassData::ASYNC_SYNC },
        { "random", s_static_random, true, ClassData::ASYNC_SYNC },
        { "sha1", s_static_sha1, true, ClassData::ASYNC_SYNC },
        { "snowflake", s_static_snowflake, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "hostID", s_static_get_hostID, s_static_set_hostID, true }
    };

    static ClassData::ClassConst s_const[] = {
        { "DNS", ClassData::CONST_Integer, { .intValue = C_DNS } },
        { "URL", ClassData::CONST_Integer, { .intValue = C_URL } },
        { "OID", ClassData::CONST_Integer, { .intValue = C_OID } },
        { "X509", ClassData::CONST_Integer, { .intValue = C_X509 } },
        { "NIL", ClassData::CONST_String, { .stringValue = "00000000-0000-0000-0000-000000000000" } },
        { "MAX", ClassData::CONST_String, { .stringValue = "ffffffff-ffff-ffff-ffff-ffffffffffff" } },
        { "DNS_NAMESPACE", ClassData::CONST_String, { .stringValue = "6ba7b810-9dad-11d1-80b4-00c04fd430c8" } },
        { "URL_NAMESPACE", ClassData::CONST_String, { .stringValue = "6ba7b811-9dad-11d1-80b4-00c04fd430c8" } }
    };

    static ClassData s_cd = {
        "uuid", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, ARRAYSIZE(s_const), s_const, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void uuid_base::s_static_parse(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "uuid");

    ARG_NAMED(exlib::string, 0, "uuid");

    hr = parse(v0, vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_stringify(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "arr");

    ARG(Union_stringify_arr, 0);
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");

    hr = stringify(v0, v1, vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_v1(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<UuidV1Options>, 0, new UuidV1Options(), "options");

    hr = v1((UuidV1Options*)v0, vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_v3(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "ns");

    ARG_NAMED(exlib::string, 0, "name");
    ARG(Union_v3_ns, 1);

    hr = v3(v0, v1, vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_v4(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<UuidV4Options>, 0, new UuidV4Options(), "options");

    hr = v4((UuidV4Options*)v0, vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_v5(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "ns");

    ARG_NAMED(exlib::string, 0, "name");
    ARG(Union_v5_ns, 1);

    hr = v5(v0, v1, vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_version(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "uuid");

    ARG_NAMED(exlib::string, 0, "uuid");

    hr = version(v0, vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_v6(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<UuidV1Options>, 0, new UuidV1Options(), "options");

    hr = v6((UuidV1Options*)v0, vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_v7(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<UuidV7Options>, 0, new UuidV7Options(), "options");

    hr = v7((UuidV7Options*)v0, vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_v1ToV6(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "uuid");

    ARG_NAMED(exlib::string, 0, "uuid");

    hr = v1ToV6(v0, vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_v6ToV1(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "uuid");

    ARG_NAMED(exlib::string, 0, "uuid");

    hr = v6ToV1(v0, vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_validate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "uuid");

    ARG_NAMED(exlib::string, 0, "uuid");

    hr = validate(v0, vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_node(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = node(vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_md5(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "name");

    ARG_NAMED(int32_t, 0, "ns");
    ARG_NAMED(exlib::string, 1, "name");

    hr = md5(v0, v1, vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_random(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = random(vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_sha1(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "name");

    ARG_NAMED(int32_t, 0, "ns");
    ARG_NAMED(exlib::string, 1, "name");

    hr = sha1(v0, v1, vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_snowflake(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = snowflake(vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_get_hostID(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_hostID(vr);

    METHOD_RETURN();
}

inline void uuid_base::s_static_set_hostID(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "hostID");

    hr = set_hostID(v0);

    METHOD_VOID();
}

}
