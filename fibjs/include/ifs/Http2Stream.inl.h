/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Http2Stream.h"


namespace fibjs {
inline ClassInfo& Http2Stream_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "respond", s_respond, false, ClassData::ASYNC_SYNC },
        { "additionalHeaders", s_additionalHeaders, false, ClassData::ASYNC_SYNC },
        { "sendTrailers", s_sendTrailers, false, ClassData::ASYNC_SYNC },
        { "rstStream", s_rstStream, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "id", s_get_id, block_set, false },
        { "closed", s_get_closed, block_set, false },
        { "destroyed", s_get_destroyed, block_set, false },
        { "headers", s_get_headers, block_set, false },
        { "onheaders", s_get_onheaders, s_set_onheaders, false },
        { "ontrailers", s_get_ontrailers, s_set_ontrailers, false }
    };

    static ClassData s_cd = {
        "Http2Stream", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &Stream_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Http2Stream_base::s_get_id(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Http2Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_id(vr);

    METHOD_RETURN();
}

inline void Http2Stream_base::s_get_closed(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Http2Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_closed(vr);

    METHOD_RETURN();
}

inline void Http2Stream_base::s_get_destroyed(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Http2Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_destroyed(vr);

    METHOD_RETURN();
}

inline void Http2Stream_base::s_get_headers(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    HeaderMap vr;

    METHOD_INSTANCE(Http2Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_headers(vr);

    METHOD_RETURN();
}

inline void Http2Stream_base::s_respond(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Http2Stream_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(HeaderMap, 0, HeaderMap(), "headers");

    hr = pInst->respond(v0);

    METHOD_VOID();
}

inline void Http2Stream_base::s_additionalHeaders(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Http2Stream_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "headers");

    ARG_NAMED(HeaderMap, 0, "headers");

    hr = pInst->additionalHeaders(v0);

    METHOD_VOID();
}

inline void Http2Stream_base::s_sendTrailers(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Http2Stream_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "headers");

    ARG_NAMED(HeaderMap, 0, "headers");

    hr = pInst->sendTrailers(v0);

    METHOD_VOID();
}

inline void Http2Stream_base::s_rstStream(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Http2Stream_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "code");

    hr = pInst->rstStream(v0);

    METHOD_VOID();
}

inline void Http2Stream_base::s_get_onheaders(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Http2Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("headers", vr);

    METHOD_RETURN();
}

inline void Http2Stream_base::s_set_onheaders(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Http2Stream_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onheaders");

    hr = pInst->setListener("headers", v0);

    METHOD_VOID();
}

inline void Http2Stream_base::s_get_ontrailers(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Http2Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("trailers", vr);

    METHOD_RETURN();
}

inline void Http2Stream_base::s_set_ontrailers(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Http2Stream_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "ontrailers");

    hr = pInst->setListener("trailers", v0);

    METHOD_VOID();
}

}
