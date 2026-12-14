/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "HttpMessage.h"


namespace fibjs {
inline ClassInfo& HttpMessage_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "hasHeader", s_hasHeader, false, ClassData::ASYNC_SYNC },
        { "firstHeader", s_firstHeader, false, ClassData::ASYNC_SYNC },
        { "allHeader", s_allHeader, false, ClassData::ASYNC_SYNC },
        { "appendHeader", s_appendHeader, false, ClassData::ASYNC_SYNC },
        { "setHeader", s_setHeader, false, ClassData::ASYNC_SYNC },
        { "removeHeader", s_removeHeader, false, ClassData::ASYNC_SYNC },
        { "getHeader", s_getHeader, false, ClassData::ASYNC_SYNC },
        { "getHeaders", s_getHeaders, false, ClassData::ASYNC_SYNC },
        { "addTrailers", s_addTrailers, false, ClassData::ASYNC_SYNC },
        { "formData", s_formData, false, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "protocol", s_get_protocol, s_set_protocol, false },
        { "headers", s_get_headers, block_set, false },
        { "keepAlive", s_get_keepAlive, s_set_keepAlive, false },
        { "upgrade", s_get_upgrade, s_set_upgrade, false },
        { "maxHeadersCount", s_get_maxHeadersCount, s_set_maxHeadersCount, false },
        { "maxHeaderSize", s_get_maxHeaderSize, s_set_maxHeaderSize, false },
        { "maxChunkSize", s_get_maxChunkSize, s_set_maxChunkSize, false },
        { "maxBodySize", s_get_maxBodySize, s_set_maxBodySize, false },
        { "socket", s_get_socket, block_set, false },
        { "headersSent", s_get_headersSent, block_set, false },
        { "trailers", s_get_trailers, block_set, false }
    };

    static ClassData s_cd = {
        "HttpMessage", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &Message_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void HttpMessage_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void HttpMessage_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpMessage_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t HttpMessage_base::load(v8::Local<v8::Value> v, obj_ptr<HttpMessage_base>& retVal)
{
    return result_t::type_mismatch();
}

inline void HttpMessage_base::s_get_protocol(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_protocol(vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_set_protocol(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "protocol");

    hr = pInst->set_protocol(v0);

    METHOD_VOID();
}

inline void HttpMessage_base::s_get_headers(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Headers_base> vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_headers(vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_get_keepAlive(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_keepAlive(vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_set_keepAlive(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "keepAlive");

    hr = pInst->set_keepAlive(v0);

    METHOD_VOID();
}

inline void HttpMessage_base::s_get_upgrade(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_upgrade(vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_set_upgrade(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "upgrade");

    hr = pInst->set_upgrade(v0);

    METHOD_VOID();
}

inline void HttpMessage_base::s_get_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxHeadersCount(vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_set_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxHeadersCount");

    hr = pInst->set_maxHeadersCount(v0);

    METHOD_VOID();
}

inline void HttpMessage_base::s_get_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxHeaderSize(vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_set_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxHeaderSize");

    hr = pInst->set_maxHeaderSize(v0);

    METHOD_VOID();
}

inline void HttpMessage_base::s_get_maxChunkSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxChunkSize(vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_set_maxChunkSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxChunkSize");

    hr = pInst->set_maxChunkSize(v0);

    METHOD_VOID();
}

inline void HttpMessage_base::s_get_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxBodySize(vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_set_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxBodySize");

    hr = pInst->set_maxBodySize(v0);

    METHOD_VOID();
}

inline void HttpMessage_base::s_get_socket(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_socket(vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_hasHeader(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->hasHeader(v0, vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_firstHeader(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->firstHeader(v0, vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_allHeader(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_allHeader_ret vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "name");

    hr = pInst->allHeader(v0, vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_appendHeader(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpMessage_base> vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(HeaderMap, 0, "map");

    hr = pInst->appendHeader(v0, vr);

    METHOD_OVER_NAMED(1, 1, "headers");

    ARG_NAMED(obj_ptr<Headers_base>, 0, "headers");

    hr = pInst->appendHeader(v0.get(), vr);

    METHOD_OVER_NAMED(2, 2, "values");

    ARG_NAMED(exlib::string, 0, "name");
    ARG(std::vector<Union_appendHeader_values>, 1);

    hr = pInst->appendHeader(v0, v1, vr);

    METHOD_OVER_NAMED(2, 2, "value");

    ARG_NAMED(exlib::string, 0, "name");
    ARG(Union_appendHeader_value, 1);

    hr = pInst->appendHeader(v0, v1, vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_setHeader(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpMessage_base> vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(HeaderMap, 0, "map");

    hr = pInst->setHeader(v0, vr);

    METHOD_OVER_NAMED(1, 1, "headers");

    ARG_NAMED(obj_ptr<Headers_base>, 0, "headers");

    hr = pInst->setHeader(v0.get(), vr);

    METHOD_OVER_NAMED(2, 2, "values");

    ARG_NAMED(exlib::string, 0, "name");
    ARG(std::vector<Union_setHeader_values>, 1);

    hr = pInst->setHeader(v0, v1, vr);

    METHOD_OVER_NAMED(2, 2, "value");

    ARG_NAMED(exlib::string, 0, "name");
    ARG(Union_setHeader_value, 1);

    hr = pInst->setHeader(v0, v1, vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_removeHeader(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->removeHeader(v0);

    METHOD_VOID();
}

inline void HttpMessage_base::s_getHeader(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");

    hr = pInst->getHeader(v0, vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_getHeaders(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    HeaderMap vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getHeaders(vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_get_headersSent(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_headersSent(vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_get_trailers(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Headers_base> vr;

    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_trailers(vr);

    METHOD_RETURN();
}

inline void HttpMessage_base::s_addTrailers(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpMessage_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "headers");

    ARG_NAMED(HeaderMap, 0, "headers");

    hr = pInst->addTrailers(v0);

    METHOD_VOID();
}

inline void HttpMessage_base::s_formData(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<FormData_base> vr;

    ASYNC_METHOD_INSTANCE(HttpMessage_base);
    ASYNC_METHOD_ENTER("HttpMessage.formData");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_formData(cb, args);
    else
        hr = pInst->ac_formData(vr);

    ASYNC_METHOD_RETURN();
}

}
