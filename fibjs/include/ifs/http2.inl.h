/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "http2.h"


namespace fibjs {
inline ClassInfo& http2_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "createServer", s_static_createServer, true, ClassData::ASYNC_SYNC },
        { "connect", s_static_connect, true, ClassData::ASYNC_ASYNC },
        { "getDefaultSettings", s_static_getDefaultSettings, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassObject s_object[] = {
        { "Server", Http2Server_base::class_info },
        { "Http2Stream", Http2Stream_base::class_info },
        { "Http2Session", Http2Session_base::class_info },
        { "constants", http2_constants_base::class_info }
    };

    static ClassData s_cd = {
        "http2", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, ARRAYSIZE(s_object), s_object, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void http2_base::s_static_createServer(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Http2Server_base> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "hdlr");

    ARG(Union_createServer_options, 0);
    ARG(Union_createServer_hdlr, 1);

    hr = createServer(v0, v1, vr);

    METHOD_RETURN();
}

inline void http2_base::s_static_connect(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Http2Session_base> vr;

    ASYNC_METHOD_ENTER("http2.connect");

    METHOD_OVER_NAMED(2, 1, "authority");

    ARG_NAMED(exlib::string, 0, "authority");
    OPT_ARG_NAMED(obj_ptr<TlsConnectOptions>, 1, new TlsConnectOptions(), "options");

    if (!cb.IsEmpty())
        hr = acb_connect(v0, v1, cb, args);
    else
        hr = ac_connect(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void http2_base::s_static_getDefaultSettings(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<GetDefaultSettingsType> vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = getDefaultSettings(vr);

    METHOD_RETURN();
}

}
