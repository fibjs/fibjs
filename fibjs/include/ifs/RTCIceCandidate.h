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

class RTCIceCandidateInit;

class RTCIceCandidate_base : public object_base {
    DECLARE_CLASS(RTCIceCandidate_base);

public:
    // RTCIceCandidate_base
    static result_t _new(RTCIceCandidateInit* description, obj_ptr<RTCIceCandidate_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_candidate(exlib::string& retVal) = 0;
    virtual result_t get_sdpMid(exlib::string& retVal) = 0;
    virtual result_t get_priority(int32_t& retVal) = 0;
    virtual result_t get_transport(exlib::string& retVal) = 0;
    virtual result_t get_address(exlib::string& retVal) = 0;
    virtual result_t get_port(int32_t& retVal) = 0;
    virtual result_t get_type(exlib::string& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<RTCIceCandidate_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_candidate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_sdpMid(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_priority(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_transport(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_address(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_port(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/RTCIceCandidateInit.h"
#include "RTCIceCandidate.inl.h"
