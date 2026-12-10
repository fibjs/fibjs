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

class RTCSessionDescriptionInit;

class RTCSessionDescription_base : public object_base {
    DECLARE_CLASS(RTCSessionDescription_base);

public:
    // RTCSessionDescription_base
    static result_t _new(RTCSessionDescriptionInit* description, obj_ptr<RTCSessionDescription_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_type(exlib::string& retVal) = 0;
    virtual result_t get_sdp(exlib::string& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<RTCSessionDescription_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_sdp(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/RTCSessionDescriptionInit.h"
#include "RTCSessionDescription.inl.h"
