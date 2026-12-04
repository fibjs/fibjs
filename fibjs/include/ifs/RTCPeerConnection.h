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
    using Union_get_localDescription_ret = std::variant<obj_ptr<RTCSessionDescriptionInfo>, std::monostate>;
    using Union_get_remoteDescription_ret = std::variant<obj_ptr<RTCSessionDescriptionInfo>, std::monostate>;

public:
    class CreateOfferType : public NType {
    public:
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
    virtual result_t get_localDescription(Union_get_localDescription_ret& retVal) = 0;
    virtual result_t get_remoteDescription(Union_get_remoteDescription_ret& retVal) = 0;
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

namespace fibjs {
inline ClassInfo& RTCPeerConnection_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "createDataChannel", s_createDataChannel, false, ClassData::ASYNC_SYNC },
        { "setLocalDescription", s_setLocalDescription, false, ClassData::ASYNC_PROMISE },
        { "setRemoteDescription", s_setRemoteDescription, false, ClassData::ASYNC_PROMISE },
        { "addIceCandidate", s_addIceCandidate, false, ClassData::ASYNC_PROMISE },
        { "createOffer", s_createOffer, false, ClassData::ASYNC_PROMISE },
        { "createAnswer", s_createAnswer, false, ClassData::ASYNC_PROMISE },
        { "getStats", s_getStats, false, ClassData::ASYNC_PROMISE },
        { "close", s_close, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "connectionState", s_get_connectionState, block_set, false },
        { "iceConnectionState", s_get_iceConnectionState, block_set, false },
        { "iceGatheringState", s_get_iceGatheringState, block_set, false },
        { "localDescription", s_get_localDescription, block_set, false },
        { "remoteDescription", s_get_remoteDescription, block_set, false },
        { "remoteFingerprint", s_get_remoteFingerprint, block_set, false },
        { "signalingState", s_get_signalingState, block_set, false },
        { "onconnectionstatechange", s_get_onconnectionstatechange, s_set_onconnectionstatechange, false },
        { "ondatachannel", s_get_ondatachannel, s_set_ondatachannel, false },
        { "onicecandidate", s_get_onicecandidate, s_set_onicecandidate, false },
        { "oniceconnectionstatechange", s_get_oniceconnectionstatechange, s_set_oniceconnectionstatechange, false },
        { "onicegatheringstatechange", s_get_onicegatheringstatechange, s_set_onicegatheringstatechange, false },
        { "onlocaldescription", s_get_onlocaldescription, s_set_onlocaldescription, false },
        { "onsignalingstatechange", s_get_onsignalingstatechange, s_set_onsignalingstatechange, false },
        { "onsecure", s_get_onsecure, s_set_onsecure, false },
        { "ontrack", s_get_ontrack, s_set_ontrack, false }
    };

    static ClassData s_cd = {
        "RTCPeerConnection", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &EventEmitter_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void RTCPeerConnection_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void RTCPeerConnection_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<RTCPeerConnection_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<RTCPeerConnectionOptions>, 0, new RTCPeerConnectionOptions(), "options");

    hr = _new((RTCPeerConnectionOptions*)v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t RTCPeerConnection_base::load(v8::Local<v8::Value> v, obj_ptr<RTCPeerConnection_base>& retVal)
{
    obj_ptr<RTCPeerConnection_base> vr;

    LOAD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<RTCPeerConnectionOptions>, 0, new RTCPeerConnectionOptions(), "options");

    hr = _new((RTCPeerConnectionOptions*)v0, vr, args.This());

    LOAD_RETURN();
}

inline void RTCPeerConnection_base::s_createDataChannel(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<RTCDataChannel_base> vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "label");

    ARG_NAMED(exlib::string, 0, "label");
    OPT_ARG_NAMED(obj_ptr<RTCDataChannelOptions>, 1, new RTCDataChannelOptions(), "options");

    hr = pInst->createDataChannel(v0, (RTCDataChannelOptions*)v1, vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_setLocalDescription(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(RTCPeerConnection_base);
    ASYNC_METHOD_ENTER("RTCPeerConnection.setLocalDescription");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_setLocalDescription(cb, args);
    else
        hr = pInst->ac_setLocalDescription();

    METHOD_OVER_NAMED(1, 1, "description");

    ARG(Union_setLocalDescription_description, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_setLocalDescription(v0, cb, args);
    else
        hr = pInst->ac_setLocalDescription(v0);

    ASYNC_METHOD_VOID();
}

inline void RTCPeerConnection_base::s_setRemoteDescription(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(RTCPeerConnection_base);
    ASYNC_METHOD_ENTER("RTCPeerConnection.setRemoteDescription");

    METHOD_OVER_NAMED(1, 1, "description");

    ARG(Union_setRemoteDescription_description, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_setRemoteDescription(v0, cb, args);
    else
        hr = pInst->ac_setRemoteDescription(v0);

    ASYNC_METHOD_VOID();
}

inline void RTCPeerConnection_base::s_addIceCandidate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(RTCPeerConnection_base);
    ASYNC_METHOD_ENTER("RTCPeerConnection.addIceCandidate");

    METHOD_OVER_NAMED(1, 1, "candidate");

    ARG(Union_addIceCandidate_candidate, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_addIceCandidate(v0, cb, args);
    else
        hr = pInst->ac_addIceCandidate(v0);

    ASYNC_METHOD_VOID();
}

inline void RTCPeerConnection_base::s_createOffer(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<CreateOfferType> vr;

    ASYNC_METHOD_INSTANCE(RTCPeerConnection_base);
    ASYNC_METHOD_ENTER("RTCPeerConnection.createOffer");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(v8::Local<v8::Object>, 0, v8::Object::New(isolate->m_isolate), "options");

    if (!cb.IsEmpty())
        hr = pInst->acb_createOffer(v0, cb, args);
    else
        hr = pInst->ac_createOffer(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_createAnswer(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<CreateAnswerType> vr;

    ASYNC_METHOD_INSTANCE(RTCPeerConnection_base);
    ASYNC_METHOD_ENTER("RTCPeerConnection.createAnswer");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(v8::Local<v8::Object>, 0, v8::Object::New(isolate->m_isolate), "options");

    if (!cb.IsEmpty())
        hr = pInst->acb_createAnswer(v0, cb, args);
    else
        hr = pInst->ac_createAnswer(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_getStats(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<NMap> vr;

    ASYNC_METHOD_INSTANCE(RTCPeerConnection_base);
    ASYNC_METHOD_ENTER("RTCPeerConnection.getStats");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_getStats(cb, args);
    else
        hr = pInst->ac_getStats(vr);

    ASYNC_METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_close(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->close();

    METHOD_VOID();
}

inline void RTCPeerConnection_base::s_get_connectionState(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_connectionState(vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_get_iceConnectionState(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_iceConnectionState(vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_get_iceGatheringState(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_iceGatheringState(vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_get_localDescription(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_localDescription_ret vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_localDescription(vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_get_remoteDescription(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_remoteDescription_ret vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_remoteDescription(vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_get_remoteFingerprint(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<RTCFingerprint> vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_remoteFingerprint(vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_get_signalingState(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_signalingState(vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_get_onconnectionstatechange(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("connectionstatechange", vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_set_onconnectionstatechange(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onconnectionstatechange");

    hr = pInst->setListener("connectionstatechange", v0);

    METHOD_VOID();
}

inline void RTCPeerConnection_base::s_get_ondatachannel(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("datachannel", vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_set_ondatachannel(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "ondatachannel");

    hr = pInst->setListener("datachannel", v0);

    METHOD_VOID();
}

inline void RTCPeerConnection_base::s_get_onicecandidate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("icecandidate", vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_set_onicecandidate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onicecandidate");

    hr = pInst->setListener("icecandidate", v0);

    METHOD_VOID();
}

inline void RTCPeerConnection_base::s_get_oniceconnectionstatechange(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("iceconnectionstatechange", vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_set_oniceconnectionstatechange(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "oniceconnectionstatechange");

    hr = pInst->setListener("iceconnectionstatechange", v0);

    METHOD_VOID();
}

inline void RTCPeerConnection_base::s_get_onicegatheringstatechange(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("icegatheringstatechange", vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_set_onicegatheringstatechange(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onicegatheringstatechange");

    hr = pInst->setListener("icegatheringstatechange", v0);

    METHOD_VOID();
}

inline void RTCPeerConnection_base::s_get_onlocaldescription(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("localdescription", vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_set_onlocaldescription(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onlocaldescription");

    hr = pInst->setListener("localdescription", v0);

    METHOD_VOID();
}

inline void RTCPeerConnection_base::s_get_onsignalingstatechange(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("signalingstatechange", vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_set_onsignalingstatechange(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onsignalingstatechange");

    hr = pInst->setListener("signalingstatechange", v0);

    METHOD_VOID();
}

inline void RTCPeerConnection_base::s_get_onsecure(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("secure", vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_set_onsecure(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onsecure");

    hr = pInst->setListener("secure", v0);

    METHOD_VOID();
}

inline void RTCPeerConnection_base::s_get_ontrack(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("track", vr);

    METHOD_RETURN();
}

inline void RTCPeerConnection_base::s_set_ontrack(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(RTCPeerConnection_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "ontrack");

    hr = pInst->setListener("track", v0);

    METHOD_VOID();
}
}
