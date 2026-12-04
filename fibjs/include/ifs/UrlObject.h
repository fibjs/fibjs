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

class URLSearchParams_base;

class UrlObject_base : public object_base {
    DECLARE_CLASS(UrlObject_base);

public:
    using Union_UrlObject_base = std::variant<exlib::string, obj_ptr<UrlObject_base>, v8::Local<v8::Object>>;
    using Union_get_auth_ret = std::variant<exlib::string, std::nullptr_t>;
    using Union_get_searchParams_ret = std::variant<obj_ptr<URLSearchParams_base>, std::monostate>;

public:
    // UrlObject_base
    static result_t _new(v8::Local<v8::Object> args, obj_ptr<UrlObject_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string url, Union_UrlObject_base base, obj_ptr<UrlObject_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t parse(exlib::string url, exlib::string base, obj_ptr<UrlObject_base>& retVal);
    static result_t canParse(exlib::string url, exlib::string base, bool& retVal);
    virtual result_t resolve(exlib::string url, obj_ptr<UrlObject_base>& retVal) = 0;
    virtual result_t get_href(exlib::string& retVal) = 0;
    virtual result_t set_href(exlib::string newVal) = 0;
    virtual result_t get_protocol(exlib::string& retVal) = 0;
    virtual result_t set_protocol(exlib::string newVal) = 0;
    virtual result_t get_slashes(bool& retVal) = 0;
    virtual result_t set_slashes(bool newVal) = 0;
    virtual result_t get_origin(exlib::string& retVal) = 0;
    virtual result_t get_auth(Union_get_auth_ret& retVal) = 0;
    virtual result_t get_username(exlib::string& retVal) = 0;
    virtual result_t set_username(exlib::string newVal) = 0;
    virtual result_t get_password(exlib::string& retVal) = 0;
    virtual result_t set_password(exlib::string newVal) = 0;
    virtual result_t get__host(exlib::string& retVal) = 0;
    virtual result_t set__host(exlib::string newVal) = 0;
    virtual result_t get_hostname(exlib::string& retVal) = 0;
    virtual result_t set_hostname(exlib::string newVal) = 0;
    virtual result_t get_port(exlib::string& retVal) = 0;
    virtual result_t set_port(exlib::string newVal) = 0;
    virtual result_t get_path(exlib::string& retVal) = 0;
    virtual result_t get_pathname(exlib::string& retVal) = 0;
    virtual result_t set_pathname(exlib::string newVal) = 0;
    virtual result_t get_search(exlib::string& retVal) = 0;
    virtual result_t set_search(exlib::string newVal) = 0;
    virtual result_t get_query(v8::Local<v8::Value>& retVal) = 0;
    virtual result_t set_query(v8::Local<v8::Value> newVal) = 0;
    virtual result_t get_hash(exlib::string& retVal) = 0;
    virtual result_t set_hash(exlib::string newVal) = 0;
    virtual result_t get_searchParams(Union_get_searchParams_ret& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<UrlObject_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_parse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_canParse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_resolve(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_href(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_href(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_protocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_protocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_slashes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_slashes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_origin(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_auth(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_username(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_username(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_password(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_password(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get__host(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set__host(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_hostname(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_hostname(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_port(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_port(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_path(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_pathname(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_pathname(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_search(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_search(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_query(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_query(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_hash(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_hash(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_searchParams(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/URLSearchParams.h"

namespace fibjs {
inline ClassInfo& UrlObject_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "parse", s_static_parse, true, ClassData::ASYNC_SYNC },
        { "canParse", s_static_canParse, true, ClassData::ASYNC_SYNC },
        { "resolve", s_resolve, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "href", s_get_href, s_set_href, false },
        { "protocol", s_get_protocol, s_set_protocol, false },
        { "slashes", s_get_slashes, s_set_slashes, false },
        { "origin", s_get_origin, block_set, false },
        { "auth", s_get_auth, block_set, false },
        { "username", s_get_username, s_set_username, false },
        { "password", s_get_password, s_set_password, false },
        { "host", s_get__host, s_set__host, false },
        { "hostname", s_get_hostname, s_set_hostname, false },
        { "port", s_get_port, s_set_port, false },
        { "path", s_get_path, block_set, false },
        { "pathname", s_get_pathname, s_set_pathname, false },
        { "search", s_get_search, s_set_search, false },
        { "query", s_get_query, s_set_query, false },
        { "hash", s_get_hash, s_set_hash, false },
        { "searchParams", s_get_searchParams, block_set, false }
    };

    static ClassData s_cd = {
        "UrlObject", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void UrlObject_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void UrlObject_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<UrlObject_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(v8::Local<v8::Object>, 0, v8::Object::New(isolate->m_isolate), "args");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(Union_UrlObject_base, 1, exlib::string(""), "base");

    hr = _new(v0, v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t UrlObject_base::load(v8::Local<v8::Value> v, obj_ptr<UrlObject_base>& retVal)
{
    obj_ptr<UrlObject_base> vr;

    LOAD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(v8::Local<v8::Object>, 0, v8::Object::New(isolate->m_isolate), "args");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(Union_UrlObject_base, 1, exlib::string(""), "base");

    hr = _new(v0, v1, vr, args.This());

    LOAD_RETURN();
}

inline void UrlObject_base::s_static_parse(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<UrlObject_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(exlib::string, 1, "", "base");

    hr = parse(v0, v1, vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_static_canParse(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");
    OPT_ARG_NAMED(exlib::string, 1, "", "base");

    hr = canParse(v0, v1, vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_resolve(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<UrlObject_base> vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");

    hr = pInst->resolve(v0, vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_get_href(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_href(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_set_href(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "href");

    hr = pInst->set_href(v0);

    METHOD_VOID();
}

inline void UrlObject_base::s_get_protocol(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_protocol(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_set_protocol(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "protocol");

    hr = pInst->set_protocol(v0);

    METHOD_VOID();
}

inline void UrlObject_base::s_get_slashes(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_slashes(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_set_slashes(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "slashes");

    hr = pInst->set_slashes(v0);

    METHOD_VOID();
}

inline void UrlObject_base::s_get_origin(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_origin(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_get_auth(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_auth_ret vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_auth(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_get_username(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_username(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_set_username(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "username");

    hr = pInst->set_username(v0);

    METHOD_VOID();
}

inline void UrlObject_base::s_get_password(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_password(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_set_password(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "password");

    hr = pInst->set_password(v0);

    METHOD_VOID();
}

inline void UrlObject_base::s_get__host(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get__host(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_set__host(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "host");

    hr = pInst->set__host(v0);

    METHOD_VOID();
}

inline void UrlObject_base::s_get_hostname(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_hostname(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_set_hostname(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "hostname");

    hr = pInst->set_hostname(v0);

    METHOD_VOID();
}

inline void UrlObject_base::s_get_port(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_port(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_set_port(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "port");

    hr = pInst->set_port(v0);

    METHOD_VOID();
}

inline void UrlObject_base::s_get_path(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_path(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_get_pathname(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_pathname(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_set_pathname(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "pathname");

    hr = pInst->set_pathname(v0);

    METHOD_VOID();
}

inline void UrlObject_base::s_get_search(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_search(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_set_search(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "search");

    hr = pInst->set_search(v0);

    METHOD_VOID();
}

inline void UrlObject_base::s_get_query(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_query(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_set_query(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Value>, 0, "query");

    hr = pInst->set_query(v0);

    METHOD_VOID();
}

inline void UrlObject_base::s_get_hash(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_hash(vr);

    METHOD_RETURN();
}

inline void UrlObject_base::s_set_hash(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "hash");

    hr = pInst->set_hash(v0);

    METHOD_VOID();
}

inline void UrlObject_base::s_get_searchParams(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_searchParams_ret vr;

    METHOD_INSTANCE(UrlObject_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_searchParams(vr);

    METHOD_RETURN();
}
}
