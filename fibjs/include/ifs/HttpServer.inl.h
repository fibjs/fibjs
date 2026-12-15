/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "HttpServer.h"


namespace fibjs {
inline ClassInfo& HttpServer_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "enableCrossOrigin", s_enableCrossOrigin, false, ClassData::ASYNC_SYNC },
        { "closeAllConnections", s_closeAllConnections, false, ClassData::ASYNC_SYNC },
        { "closeIdleConnections", s_closeIdleConnections, false, ClassData::ASYNC_SYNC },
        { "setTimeout", s_setTimeout, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "maxHeadersCount", s_get_maxHeadersCount, s_set_maxHeadersCount, false },
        { "maxHeaderSize", s_get_maxHeaderSize, s_set_maxHeaderSize, false },
        { "maxBodySize", s_get_maxBodySize, s_set_maxBodySize, false },
        { "enableEncoding", s_get_enableEncoding, s_set_enableEncoding, false },
        { "serverName", s_get_serverName, s_set_serverName, false },
        { "listening", s_get_listening, block_set, false },
        { "connections", s_get_connections, block_set, false }
    };

    static ClassData s_cd = {
        "HttpServer", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &TcpServer_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void HttpServer_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void HttpServer_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpServer_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(2, 2, "hdlr");

    ARG_NAMED(int32_t, 0, "port");
    ARG(Union_HttpServer_hdlr, 1);

    hr = _new(v0, v1, vr, args.This());

    METHOD_OVER_NAMED(3, 3, "hdlr");

    ARG_NAMED(exlib::string, 0, "addr");
    ARG_NAMED(int32_t, 1, "port");
    ARG(Union_HttpServer_hdlr, 2);

    hr = _new(v0, v1, v2, vr, args.This());

    METHOD_OVER_NAMED(2, 2, "hdlr");

    ARG_NAMED(exlib::string, 0, "addr");
    ARG(Union_HttpServer_hdlr, 1);

    hr = _new(v0, v1, vr, args.This());

    METHOD_OVER_NAMED(1, 1, "hdlr");

    ARG(Union_HttpServer_hdlr, 0);

    hr = _new(v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t HttpServer_base::load(v8::Local<v8::Value> v, obj_ptr<HttpServer_base>& retVal)
{
    obj_ptr<HttpServer_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "hdlr");

    ARG(Union_HttpServer_hdlr, 0);

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void HttpServer_base::s_enableCrossOrigin(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(exlib::string, 0, "Content-Type", "allowHeaders");
    OPT_ARG_NAMED(obj_ptr<CorsOptions>, 1, new CorsOptions(), "options");

    hr = pInst->enableCrossOrigin(v0, (CorsOptions*)v1);

    METHOD_VOID();
}

inline void HttpServer_base::s_get_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxHeadersCount(vr);

    METHOD_RETURN();
}

inline void HttpServer_base::s_set_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxHeadersCount");

    hr = pInst->set_maxHeadersCount(v0);

    METHOD_VOID();
}

inline void HttpServer_base::s_get_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxHeaderSize(vr);

    METHOD_RETURN();
}

inline void HttpServer_base::s_set_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxHeaderSize");

    hr = pInst->set_maxHeaderSize(v0);

    METHOD_VOID();
}

inline void HttpServer_base::s_get_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxBodySize(vr);

    METHOD_RETURN();
}

inline void HttpServer_base::s_set_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxBodySize");

    hr = pInst->set_maxBodySize(v0);

    METHOD_VOID();
}

inline void HttpServer_base::s_get_enableEncoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_enableEncoding(vr);

    METHOD_RETURN();
}

inline void HttpServer_base::s_set_enableEncoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "enableEncoding");

    hr = pInst->set_enableEncoding(v0);

    METHOD_VOID();
}

inline void HttpServer_base::s_get_serverName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_serverName(vr);

    METHOD_RETURN();
}

inline void HttpServer_base::s_set_serverName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "serverName");

    hr = pInst->set_serverName(v0);

    METHOD_VOID();
}

inline void HttpServer_base::s_get_listening(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_listening(vr);

    METHOD_RETURN();
}

inline void HttpServer_base::s_get_connections(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_connections(vr);

    METHOD_RETURN();
}

inline void HttpServer_base::s_closeAllConnections(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->closeAllConnections();

    METHOD_VOID();
}

inline void HttpServer_base::s_closeIdleConnections(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->closeIdleConnections();

    METHOD_VOID();
}

inline void HttpServer_base::s_setTimeout(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<HttpServer_base> vr;

    METHOD_INSTANCE(HttpServer_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "msecs");

    ARG_NAMED(int32_t, 0, "msecs");
    OPT_ARG_NAMED(v8::Local<v8::Function>, 1, v8::Local<v8::Function>(), "callback");

    hr = pInst->setTimeout(v0, v1, vr);

    METHOD_RETURN();
}

}
