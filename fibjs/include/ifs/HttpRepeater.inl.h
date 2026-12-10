/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "HttpRepeater.h"


namespace fibjs {
inline ClassInfo& HttpRepeater_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "load", s_load, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "urls", s_get_urls, block_set, false },
        { "client", s_get_client, block_set, false }
    };

    static ClassData s_cd = {
        "HttpRepeater", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &Handler_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void HttpRepeater_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void HttpRepeater_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpRepeater_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(1, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(1, 1, "urls");

    ARG_NAMED(std::vector<exlib::string>, 0, "urls");

    hr = _new(v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t HttpRepeater_base::load(v8::Local<v8::Value> v, obj_ptr<HttpRepeater_base>& retVal)
{
    obj_ptr<HttpRepeater_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "url");

    ARG_NAMED(exlib::string, 0, "url");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(1, 1, "urls");

    ARG_NAMED(std::vector<exlib::string>, 0, "urls");

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void HttpRepeater_base::s_load(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpRepeater_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "urls");

    ARG_NAMED(std::vector<exlib::string>, 0, "urls");

    hr = pInst->load(v0);

    METHOD_VOID();
}

inline void HttpRepeater_base::s_get_urls(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_INSTANCE(HttpRepeater_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_urls(vr);

    METHOD_RETURN();
}

inline void HttpRepeater_base::s_get_client(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpClient_base> vr;

    METHOD_INSTANCE(HttpRepeater_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_client(vr);

    METHOD_RETURN();
}

}
