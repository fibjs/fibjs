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
#include "../OrderedMap.h"
#include "ifs/MapTypes.h"
#include "ifs/Stream.h"

namespace fibjs {

class Stream_base;

class Http2Stream_base : public Stream_base {
    DECLARE_CLASS(Http2Stream_base);

public:
    // Http2Stream_base
    virtual result_t get_id(int32_t& retVal) = 0;
    virtual result_t get_closed(bool& retVal) = 0;
    virtual result_t get_destroyed(bool& retVal) = 0;
    virtual result_t get_headers(HeaderMap& retVal) = 0;
    virtual result_t respond(HeaderMap& headers) = 0;
    virtual result_t additionalHeaders(HeaderMap& headers) = 0;
    virtual result_t sendTrailers(HeaderMap& headers) = 0;
    virtual result_t rstStream(int32_t code) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<Http2Stream_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_id(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_closed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_destroyed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_headers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_respond(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_additionalHeaders(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_sendTrailers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_rstStream(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onheaders(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onheaders(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ontrailers(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_ontrailers(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "Http2Stream.inl.h"
