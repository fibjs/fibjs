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
class RTCPeerConnectionOptions;
class RTCDataChannel_base;
class RTCDataChannelOptions;
class RTCSessionDescription_base;
class RTCSessionDescriptionInit;
class RTCIceCandidate_base;
class RTCIceCandidateInit;
class RTCSessionDescriptionInfo;
class RTCFingerprint;

class RTCPeerConnection_base : public EventEmitter_base {
    DECLARE_CLASS(RTCPeerConnection_base);
    EVENT_SUPPORT();

public:
    using Union_setLocalDescription_description = std::variant<obj_ptr<RTCSessionDescription_base>, obj_ptr<RTCSessionDescriptionInit>>;
    using Union_setRemoteDescription_description = std::variant<obj_ptr<RTCSessionDescription_base>, obj_ptr<RTCSessionDescriptionInit>>;
    using Union_addIceCandidate_candidate = std::variant<obj_ptr<RTCIceCandidate_base>, obj_ptr<RTCIceCandidateInit>>;

public:
    class CreateOfferType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("type"), GetReturnValue(isolate, type)).Check();
            retVal->Set(context, isolate->NewStringLiteral("sdp"), GetReturnValue(isolate, sdp)).Check();
            if (usernameFragment.has_value())
                retVal->Set(context, isolate->NewStringLiteral("usernameFragment"), GetReturnValue(isolate, *usernameFragment)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, type));
            args.push_back(GetReturnValue(isolate, sdp));
            args.push_back(usernameFragment.has_value() ? GetReturnValue(isolate, *usernameFragment) : v8::Undefined(isolate->m_isolate));
        }

    public:
        exlib::string type;
        exlib::string sdp;
        std::optional<exlib::string> usernameFragment;
    };
    class CreateAnswerType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("type"), GetReturnValue(isolate, type)).Check();
            retVal->Set(context, isolate->NewStringLiteral("sdp"), GetReturnValue(isolate, sdp)).Check();
            if (usernameFragment.has_value())
                retVal->Set(context, isolate->NewStringLiteral("usernameFragment"), GetReturnValue(isolate, *usernameFragment)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, type));
            args.push_back(GetReturnValue(isolate, sdp));
            args.push_back(usernameFragment.has_value() ? GetReturnValue(isolate, *usernameFragment) : v8::Undefined(isolate->m_isolate));
        }

    public:
        exlib::string type;
        exlib::string sdp;
        std::optional<exlib::string> usernameFragment;
    };

public:
    // RTCPeerConnection_base
    static result_t _new(RTCPeerConnectionOptions* options, obj_ptr<RTCPeerConnection_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t createDataChannel(exlib::string label, RTCDataChannelOptions* options, obj_ptr<RTCDataChannel_base>& retVal) = 0;
    virtual result_t setLocalDescription(AsyncHandle ac) = 0;
    virtual result_t setLocalDescription(Union_setLocalDescription_description description, AsyncHandle ac) = 0;
    virtual result_t setRemoteDescription(Union_setRemoteDescription_description description, AsyncHandle ac) = 0;
    virtual result_t addIceCandidate(Union_addIceCandidate_candidate candidate, AsyncHandle ac) = 0;
    virtual result_t createOffer(v8::Local<v8::Object> options, obj_ptr<CreateOfferType>& retVal, AsyncHandle ac) = 0;
    virtual result_t createAnswer(v8::Local<v8::Object> options, obj_ptr<CreateAnswerType>& retVal, AsyncHandle ac) = 0;
    virtual result_t getStats(obj_ptr<NMap>& retVal, AsyncHandle ac) = 0;
    virtual result_t close() = 0;
    virtual result_t get_connectionState(exlib::string& retVal) = 0;
    virtual result_t get_iceConnectionState(exlib::string& retVal) = 0;
    virtual result_t get_iceGatheringState(exlib::string& retVal) = 0;
    virtual result_t get_localDescription(obj_ptr<RTCSessionDescriptionInfo>& retVal) = 0;
    virtual result_t get_remoteDescription(obj_ptr<RTCSessionDescriptionInfo>& retVal) = 0;
    virtual result_t get_remoteFingerprint(obj_ptr<RTCFingerprint>& retVal) = 0;
    virtual result_t get_signalingState(exlib::string& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<RTCPeerConnection_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_createDataChannel(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setLocalDescription(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setRemoteDescription(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_addIceCandidate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_createOffer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_createAnswer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getStats(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_connectionState(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_iceConnectionState(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_iceGatheringState(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_localDescription(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_remoteDescription(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_remoteFingerprint(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_signalingState(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onconnectionstatechange(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onconnectionstatechange(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ondatachannel(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_ondatachannel(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onicecandidate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onicecandidate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_oniceconnectionstatechange(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_oniceconnectionstatechange(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onicegatheringstatechange(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onicegatheringstatechange(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onlocaldescription(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onlocaldescription(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onsignalingstatechange(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onsignalingstatechange(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onsecure(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onsecure(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ontrack(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_ontrack(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBER0(RTCPeerConnection_base, setLocalDescription);
    ASYNC_MEMBER1(RTCPeerConnection_base, setLocalDescription, Union_setLocalDescription_description);
    ASYNC_MEMBER1(RTCPeerConnection_base, setRemoteDescription, Union_setRemoteDescription_description);
    ASYNC_MEMBER1(RTCPeerConnection_base, addIceCandidate, Union_addIceCandidate_candidate);
    ASYNC_MEMBERVALUE2(RTCPeerConnection_base, createOffer, v8::Local<v8::Object>, obj_ptr<CreateOfferType>);
    ASYNC_MEMBERVALUE2(RTCPeerConnection_base, createAnswer, v8::Local<v8::Object>, obj_ptr<CreateAnswerType>);
    ASYNC_MEMBERVALUE1(RTCPeerConnection_base, getStats, obj_ptr<NMap>);
};
}

#include "ifs/RTCPeerConnectionOptions.h"
#include "ifs/RTCDataChannel.h"
#include "ifs/RTCDataChannelOptions.h"
#include "ifs/RTCSessionDescription.h"
#include "ifs/RTCSessionDescriptionInit.h"
#include "ifs/RTCIceCandidate.h"
#include "ifs/RTCIceCandidateInit.h"
#include "ifs/RTCSessionDescriptionInfo.h"
#include "ifs/RTCFingerprint.h"
#include "RTCPeerConnection.inl.h"
