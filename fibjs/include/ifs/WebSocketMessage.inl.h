/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "WebSocketMessage.h"


namespace fibjs {
inline ClassInfo& WebSocketMessage_base::class_info()
{
    static ClassData::ClassProperty s_property[] = {
        { "masked", s_get_masked, s_set_masked, false },
        { "compress", s_get_compress, s_set_compress, false },
        { "maxSize", s_get_maxSize, s_set_maxSize, false },
        { "type", s_get_type, s_set_type, false },
        { "data", s_get_data, block_set, false }
    };

    static ClassData s_cd = {
        "WebSocketMessage", false, s__new, NULL,
        0, NULL, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &Message_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void WebSocketMessage_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void WebSocketMessage_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<WebSocketMessage_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(4, 0);

    OPT_ARG_NAMED(int32_t, 0, WebSocket_base::C_BINARY, "type");
    OPT_ARG_NAMED(bool, 1, true, "masked");
    OPT_ARG_NAMED(bool, 2, false, "compress");
    OPT_ARG_NAMED(int32_t, 3, 67108864, "maxSize");

    hr = _new(v0, v1, v2, v3, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t WebSocketMessage_base::load(v8::Local<v8::Value> v, obj_ptr<WebSocketMessage_base>& retVal)
{
    obj_ptr<WebSocketMessage_base> vr;

    LOAD_ENTER();

    METHOD_OVER(4, 0);

    OPT_ARG_NAMED(int32_t, 0, WebSocket_base::C_BINARY, "type");
    OPT_ARG_NAMED(bool, 1, true, "masked");
    OPT_ARG_NAMED(bool, 2, false, "compress");
    OPT_ARG_NAMED(int32_t, 3, 67108864, "maxSize");

    hr = _new(v0, v1, v2, v3, vr, args.This());

    LOAD_RETURN();
}

inline void WebSocketMessage_base::s_get_masked(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(WebSocketMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_masked(vr);

    METHOD_RETURN();
}

inline void WebSocketMessage_base::s_set_masked(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(WebSocketMessage_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "masked");

    hr = pInst->set_masked(v0);

    METHOD_VOID();
}

inline void WebSocketMessage_base::s_get_compress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(WebSocketMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_compress(vr);

    METHOD_RETURN();
}

inline void WebSocketMessage_base::s_set_compress(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(WebSocketMessage_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(bool, 0, "compress");

    hr = pInst->set_compress(v0);

    METHOD_VOID();
}

inline void WebSocketMessage_base::s_get_maxSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(WebSocketMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxSize(vr);

    METHOD_RETURN();
}

inline void WebSocketMessage_base::s_set_maxSize(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(WebSocketMessage_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "maxSize");

    hr = pInst->set_maxSize(v0);

    METHOD_VOID();
}

inline void WebSocketMessage_base::s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(WebSocketMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_type(vr);

    METHOD_RETURN();
}

inline void WebSocketMessage_base::s_set_type(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(WebSocketMessage_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "type");

    hr = pInst->set_type(v0);

    METHOD_VOID();
}

inline void WebSocketMessage_base::s_get_data(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_data_ret vr;

    METHOD_INSTANCE(WebSocketMessage_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_data(vr);

    METHOD_RETURN();
}

}
