/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Http2Session.h"


namespace fibjs {
inline ClassInfo& Http2Session_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "request", s_request, false, ClassData::ASYNC_SYNC },
        { "goaway", s_goaway, false, ClassData::ASYNC_SYNC },
        { "ping", s_ping, false, ClassData::ASYNC_ASYNC },
        { "settings", s_settings, false, ClassData::ASYNC_SYNC },
        { "close", s_close, false, ClassData::ASYNC_ASYNC },
        { "destroy", s_destroy, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "remoteSettings", s_get_remoteSettings, block_set, false },
        { "localSettings", s_get_localSettings, block_set, false },
        { "destroyed", s_get_destroyed, block_set, false },
        { "closed", s_get_closed, block_set, false },
        { "alpnProtocol", s_get_alpnProtocol, block_set, false },
        { "socket", s_get_socket, block_set, false },
        { "onstream", s_get_onstream, s_set_onstream, false },
        { "ongoaway", s_get_ongoaway, s_set_ongoaway, false },
        { "onerror", s_get_onerror, s_set_onerror, false },
        { "onclose", s_get_onclose, s_set_onclose, false }
    };

    static ClassData s_cd = {
        "Http2Session", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &EventEmitter_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Http2Session_base::s_get_remoteSettings(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<RemoteSettingsType> vr;

    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_remoteSettings(vr);

    METHOD_RETURN();
}

inline void Http2Session_base::s_get_localSettings(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<LocalSettingsType> vr;

    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_localSettings(vr);

    METHOD_RETURN();
}

inline void Http2Session_base::s_get_destroyed(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_destroyed(vr);

    METHOD_RETURN();
}

inline void Http2Session_base::s_get_closed(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_closed(vr);

    METHOD_RETURN();
}

inline void Http2Session_base::s_get_alpnProtocol(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_alpnProtocol(vr);

    METHOD_RETURN();
}

inline void Http2Session_base::s_get_socket(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_socket(vr);

    METHOD_RETURN();
}

inline void Http2Session_base::s_request(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Http2Stream_base> vr;

    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "headers");

    ARG_NAMED(HeaderMap, 0, "headers");
    OPT_ARG_NAMED(obj_ptr<Http2RequestOptions>, 1, new Http2RequestOptions(), "options");

    hr = pInst->request(v0, (Http2RequestOptions*)v1, vr);

    METHOD_RETURN();
}

inline void Http2Session_base::s_goaway(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "code");
    OPT_ARG_NAMED(int32_t, 1, 0, "lastStreamId");

    hr = pInst->goaway(v0, v1);

    METHOD_OVER_NAMED(3, 3, "opaqueData");

    ARG_NAMED(int32_t, 0, "code");
    ARG_NAMED(int32_t, 1, "lastStreamId");
    ARG_NAMED(obj_ptr<Buffer_base>, 2, "opaqueData");

    hr = pInst->goaway(v0, v1, v2.get());

    METHOD_VOID();
}

inline void Http2Session_base::s_ping(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    ASYNC_METHOD_INSTANCE(Http2Session_base);
    ASYNC_METHOD_ENTER("Http2Session.ping");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_ping(cb, args);
    else
        hr = pInst->ac_ping(vr);

    ASYNC_METHOD_RETURN();
}

inline void Http2Session_base::s_settings(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "settings");

    ARG_NAMED(obj_ptr<Http2Settings>, 0, "settings");

    hr = pInst->settings((Http2Settings*)v0);

    METHOD_VOID();
}

inline void Http2Session_base::s_close(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Http2Session_base);
    ASYNC_METHOD_ENTER("Http2Session.close");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_close(cb, args);
    else
        hr = pInst->ac_close();

    ASYNC_METHOD_VOID();
}

inline void Http2Session_base::s_destroy(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->destroy();

    METHOD_VOID();
}

inline void Http2Session_base::s_get_onstream(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("stream", vr);

    METHOD_RETURN();
}

inline void Http2Session_base::s_set_onstream(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onstream");

    hr = pInst->setListener("stream", v0);

    METHOD_VOID();
}

inline void Http2Session_base::s_get_ongoaway(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("goaway", vr);

    METHOD_RETURN();
}

inline void Http2Session_base::s_set_ongoaway(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "ongoaway");

    hr = pInst->setListener("goaway", v0);

    METHOD_VOID();
}

inline void Http2Session_base::s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("error", vr);

    METHOD_RETURN();
}

inline void Http2Session_base::s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onerror");

    hr = pInst->setListener("error", v0);

    METHOD_VOID();
}

inline void Http2Session_base::s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("close", vr);

    METHOD_RETURN();
}

inline void Http2Session_base::s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Http2Session_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onclose");

    hr = pInst->setListener("close", v0);

    METHOD_VOID();
}

}
