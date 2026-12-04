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
    using Union_get_maxPacketLifeTime_ret = std::variant<int32_t, std::nullptr_t>;
    using Union_get_maxRetransmits_ret = std::variant<int32_t, std::nullptr_t>;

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
    virtual result_t get_maxPacketLifeTime(Union_get_maxPacketLifeTime_ret& retVal) = 0;
    virtual result_t get_maxRetransmits(Union_get_maxRetransmits_ret& retVal) = 0;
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

namespace fibjs {
inline ClassInfo& RTCDataChannel_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "send", s_send, false, ClassData::ASYNC_SYNC },
        { "close", s_close, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "id", s_get_id, block_set, false },
        { "label", s_get_label, block_set, false },
        { "protocol", s_get_protocol, block_set, false },
        { "bufferedAmount", s_get_bufferedAmount, block_set, false },
        { "bufferedAmountLowThreshold", s_get_bufferedAmountLowThreshold, s_set_bufferedAmountLowThreshold, false },
        { "readyState", s_get_readyState, block_set, false },
        { "ordered", s_get_ordered, block_set, false },
        { "maxPacketLifeTime", s_get_maxPacketLifeTime, block_set, false },
        { "maxRetransmits", s_get_maxRetransmits, block_set, false },
        { "negotiated", s_get_negotiated, block_set, false },
        { "onopen", s_get_onopen, s_set_onopen, false },
        { "onmessage", s_get_onmessage, s_set_onmessage, false },
        { "onclose", s_get_onclose, s_set_onclose, false },
        { "onerror", s_get_onerror, s_set_onerror, false },
        { "onbufferedamountlow", s_get_onbufferedamountlow, s_set_onbufferedamountlow, false }
    };

    static ClassData s_cd = {
        "RTCDataChannel", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &EventEmitter_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void RTCDataChannel_base::s_send(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "data");

    ARG(Union_send_data, 0);

    hr = pInst->send(v0);

    METHOD_VOID();
}

inline void RTCDataChannel_base::s_close(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->close();

    METHOD_VOID();
}

inline void RTCDataChannel_base::s_get_id(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_id(vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_get_label(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_label(vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_get_protocol(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_protocol(vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_get_bufferedAmount(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_bufferedAmount(vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_get_bufferedAmountLowThreshold(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_bufferedAmountLowThreshold(vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_set_bufferedAmountLowThreshold(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(double, 0, "bufferedAmountLowThreshold");

    hr = pInst->set_bufferedAmountLowThreshold(v0);

    METHOD_VOID();
}

inline void RTCDataChannel_base::s_get_readyState(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_readyState(vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_get_ordered(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_ordered(vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_get_maxPacketLifeTime(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_maxPacketLifeTime_ret vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxPacketLifeTime(vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_get_maxRetransmits(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_maxRetransmits_ret vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_maxRetransmits(vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_get_negotiated(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_negotiated(vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_get_onopen(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("open", vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_set_onopen(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onopen");

    hr = pInst->setListener("open", v0);

    METHOD_VOID();
}

inline void RTCDataChannel_base::s_get_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("message", vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_set_onmessage(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onmessage");

    hr = pInst->setListener("message", v0);

    METHOD_VOID();
}

inline void RTCDataChannel_base::s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("close", vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onclose");

    hr = pInst->setListener("close", v0);

    METHOD_VOID();
}

inline void RTCDataChannel_base::s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("error", vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onerror");

    hr = pInst->setListener("error", v0);

    METHOD_VOID();
}

inline void RTCDataChannel_base::s_get_onbufferedamountlow(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("bufferedamountlow", vr);

    METHOD_RETURN();
}

inline void RTCDataChannel_base::s_set_onbufferedamountlow(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCDataChannel_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onbufferedamountlow");

    hr = pInst->setListener("bufferedamountlow", v0);

    METHOD_VOID();
}
}
