/*
 * RTCPeerConnection.h
 *
 *  Created on: Apr 27, 2024
 *      Author: lion
 */

#pragma once

#ifndef RTC_STATIC
#define RTC_STATIC
#endif

#include "ifs/RTCPeerConnection.h"
#include "datachannel/include/rtc/rtc.hpp"
#include "RTCDataChannel.h"
#include "EventScope.h"
#include <functional>
#include <list>
#include <optional>

namespace fibjs {

class RTCPeerConnection : public RTCPeerConnection_base {
public:
    ~RTCPeerConnection();

public:
    virtual result_t stop()
    {
        return close();
    }

    // RTCPeerConnection_base
    virtual result_t createDataChannel(exlib::string label, RTCDataChannelOptions* options, obj_ptr<RTCDataChannel_base>& retVal);
    virtual result_t setLocalDescription(AsyncHandle ac);
    virtual result_t setLocalDescription(Union_setLocalDescription_description description, AsyncHandle ac);
    virtual result_t setRemoteDescription(Union_setRemoteDescription_description description, AsyncHandle ac);
    virtual result_t addIceCandidate(Union_addIceCandidate_candidate candidate, AsyncHandle ac);
    virtual result_t createOffer(v8::Local<v8::Object> options, obj_ptr<CreateOfferType>& retVal, AsyncHandle ac);
    virtual result_t createAnswer(v8::Local<v8::Object> options, obj_ptr<CreateAnswerType>& retVal, AsyncHandle ac);
    virtual result_t getStats(obj_ptr<NMap>& retVal, AsyncHandle ac);
    virtual result_t close();
    virtual result_t get_connectionState(exlib::string& retVal);
    virtual result_t get_iceConnectionState(exlib::string& retVal);
    virtual result_t get_iceGatheringState(exlib::string& retVal);
    virtual result_t get_localDescription(obj_ptr<RTCSessionDescriptionInfo>& retVal);
    virtual result_t get_remoteDescription(obj_ptr<RTCSessionDescriptionInfo>& retVal);
    virtual result_t get_remoteFingerprint(obj_ptr<RTCFingerprint>& retVal);
    virtual result_t get_signalingState(exlib::string& retVal);
    virtual result_t onEventChange(exlib::string type, exlib::string ev, v8::Local<v8::Function> func) override;

public:
    result_t create(RTCPeerConnectionOptions* options);
    obj_ptr<NObject> description_to_object(rtc::Description description);

    // Internal entry used by RTCListener: applies a synthetic remote offer and
    // generates the answer with the ICE credentials derived from the incoming
    // STUN request. Not exposed to JavaScript.
    //
    // Split in two phases so the listener can post its 'connection' event
    // after the remote offer has been applied but before gathering starts:
    // the handler then installs its peer connection listeners before any
    // early datachannel/secure event can be queued.
    result_t prepareAccept(std::shared_ptr<rtc::PeerConnection> peer,
        rtc::LocalDescriptionInit init, exlib::string remoteSdp,
        std::function<void()> onClose);
    result_t startAccept();

private:
    result_t init(std::shared_ptr<rtc::PeerConnection> peer,
        std::optional<rtc::LocalDescriptionInit> localInit);
    obj_ptr<NObject> fingerprint_to_object(rtc::CertificateFingerprint fingerprint);
    void dispatch_to_js(std::function<void()> fn);
    void ensureEventScope();
    void finishEventScope();
    void cancelEventScope();
    void postEvent(const char* ev, Variant* args = nullptr, int32_t argCount = 0);

    void onStateChange(rtc::PeerConnection::State state);
    void onLocalCandidate(rtc::Candidate candidate);
    void onLocalDescription(rtc::Description description);
    void onDataChannel(obj_ptr<RTCDataChannel> channel);
    void onIceStateChange(rtc::PeerConnection::IceState state);
    void onGatheringStateChange(rtc::PeerConnection::GatheringState state);
    void onSignalingStateChange(rtc::PeerConnection::SignalingState state);
    void onTrack();

private:
    std::shared_ptr<rtc::PeerConnection> m_peerConnection;
    exlib::string m_local_id, m_remote_id;

    // libdatachannel applies forced ICE credentials only when the local
    // description is set explicitly; keep them here instead of adding fields
    // to the library Configuration. Set only when both iceUfrag and icePwd
    // are supplied, which also turns off the implicit negotiation below.
    std::optional<rtc::LocalDescriptionInit> m_local_description_init;

    shared_ptr<EventScope> m_scope;

    exlib::spinlock m_lock;

    obj_ptr<CreateOfferType> m_offer_record;
    std::list<std::pair<obj_ptr<CreateOfferType>&, AsyncHandle>> m_offers;

    obj_ptr<CreateAnswerType> m_answer_record;
    std::list<std::pair<obj_ptr<CreateAnswerType>&, AsyncHandle>> m_answers;

    std::list<obj_ptr<RTCDataChannel>> m_dataChannels;

    std::function<void()> m_on_close;
    bool m_secure_emitted = false;

    // close() sets this before it tears the library down: the async phase of a
    // createOffer/createAnswer can still be on its way after the pending lists
    // were swept, and only this flag can tell that late call it is too late.
    bool m_closed = false;
};

} /* namespace fibjs */