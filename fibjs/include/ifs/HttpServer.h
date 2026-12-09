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
#include "ifs/TcpServer.h"

namespace fibjs {

class TcpServer_base;
class Handler_base;
class CorsOptions;

class HttpServer_base : public TcpServer_base {
    DECLARE_CLASS(HttpServer_base);

public:
    using Union_HttpServer_hdlr = std::variant<obj_ptr<Handler_base>, HttpRouteMap, exlib::string, v8::Local<v8::Function>, std::vector<std::variant<obj_ptr<Handler_base>, HttpRouteMap, exlib::string, v8::Local<v8::Function>>>>;

public:
    // HttpServer_base
    static result_t _new(int32_t port, Union_HttpServer_hdlr hdlr, obj_ptr<HttpServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string addr, int32_t port, Union_HttpServer_hdlr hdlr, obj_ptr<HttpServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(exlib::string addr, Union_HttpServer_hdlr hdlr, obj_ptr<HttpServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    static result_t _new(Union_HttpServer_hdlr hdlr, obj_ptr<HttpServer_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t enableCrossOrigin(exlib::string allowHeaders, CorsOptions* options) = 0;
    virtual result_t get_maxHeadersCount(int32_t& retVal) = 0;
    virtual result_t set_maxHeadersCount(int32_t newVal) = 0;
    virtual result_t get_maxHeaderSize(int32_t& retVal) = 0;
    virtual result_t set_maxHeaderSize(int32_t newVal) = 0;
    virtual result_t get_maxBodySize(int32_t& retVal) = 0;
    virtual result_t set_maxBodySize(int32_t newVal) = 0;
    virtual result_t get_enableEncoding(bool& retVal) = 0;
    virtual result_t set_enableEncoding(bool newVal) = 0;
    virtual result_t get_serverName(exlib::string& retVal) = 0;
    virtual result_t set_serverName(exlib::string newVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<HttpServer_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_enableCrossOrigin(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxHeadersCount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxHeaderSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_maxBodySize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_enableEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_enableEncoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_serverName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_serverName(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Handler.h"
#include "ifs/CorsOptions.h"

namespace fibjs {
inline ClassInfo& HttpServer_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "enableCrossOrigin", s_enableCrossOrigin, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "maxHeadersCount", s_get_maxHeadersCount, s_set_maxHeadersCount, false },
        { "maxHeaderSize", s_get_maxHeaderSize, s_set_maxHeaderSize, false },
        { "maxBodySize", s_get_maxBodySize, s_set_maxBodySize, false },
        { "enableEncoding", s_get_enableEncoding, s_set_enableEncoding, false },
        { "serverName", s_get_serverName, s_set_serverName, false }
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
}
