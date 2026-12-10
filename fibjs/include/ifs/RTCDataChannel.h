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
#include "ifs/EventEmitter.h"

namespace fibjs {

class EventEmitter_base;
class Buffer_base;

class RTCDataChannel_base : public EventEmitter_base {
    DECLARE_CLASS(RTCDataChannel_base);
    EVENT_SUPPORT();

public:
    using Union_send_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // RTCDataChannel_base
    virtual result_t send(Union_send_data data) = 0;
    virtual result_t close() = 0;
    virtual result_t get_id(int32_t& retVal) = 0;
    virtual result_t get_label(exlib::string& retVal) = 0;
    virtual result_t get_protocol(exlib::string& retVal) = 0;
    virtual result_t get_bufferedAmount(double& retVal) = 0;
    virtual result_t get_bufferedAmountLowThreshold(double& retVal) = 0;
    virtual result_t set_bufferedAmountLowThreshold(double newVal) = 0;
    virtual result_t get_readyState(exlib::string& retVal) = 0;
    virtual result_t get_ordered(bool& retVal) = 0;
    virtual result_t get_maxPacketLifeTime(int32_t& retVal) = 0;
    virtual result_t get_maxRetransmits(int32_t& retVal) = 0;
    virtual result_t get_negotiated(bool& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<RTCDataChannel_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_send(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_id(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_label(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_protocol(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_bufferedAmount(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_bufferedAmountLowThreshold(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_bufferedAmountLowThreshold(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_readyState(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ordered(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxPacketLifeTime(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_maxRetransmits(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_negotiated(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onopen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onopen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onbufferedamountlow(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onbufferedamountlow(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "RTCDataChannel.inl.h"
