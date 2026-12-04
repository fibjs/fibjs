/*
 * RTCIceCandidate.cpp
 *
 *  Created on: Apr 27, 2024
 */

#include "object.h"
#include "RTCIceCandidate.h"

namespace fibjs {

result_t RTCIceCandidate_base::_new(RTCIceCandidateInit* description,
    obj_ptr<RTCIceCandidate_base>& retVal, v8::Local<v8::Object> This)
{
    // The record defaults `candidate` to an empty string (the
    // end-of-candidates marker) and leaves `sdpMid` disengaged when absent,
    // so neither field is required.
    exlib::string candidate = description->candidate.value_or("");

    try {
        if (candidate.empty())
            retVal = new RTCIceCandidate();
        else if (description->sdpMid.has_value())
            retVal = new RTCIceCandidate(candidate, description->sdpMid.value());
        else
            retVal = new RTCIceCandidate(candidate);
    } catch (std::exception& e) {
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_RTC_ERROR").with_message(e.what());
    }

    return result_t();
}

result_t RTCIceCandidate::get_candidate(exlib::string& retVal)
{
    if (m_empty)
        retVal.clear();
    else
        retVal = m_candidate.candidate();

    return result_t();
}

result_t RTCIceCandidate::get_sdpMid(Union_get_sdpMid_ret& retVal)
{
    // A candidate built without a media line reports the bundle media line
    // (`0`), the only one a data-channel-only session has.
    if (m_empty)
        return result_t::return_null();

    retVal = m_candidate.mid();
    return result_t();
}

result_t RTCIceCandidate::get_priority(int32_t& retVal)
{
    retVal = m_candidate.priority();
    return result_t();
}

result_t RTCIceCandidate::get_transport(Union_get_transport_ret& retVal)
{
    if (!m_candidate.isResolved())
        return result_t::return_undefined();

    switch (m_candidate.transportType()) {
    case rtc::Candidate::TransportType::Udp:
        retVal = exlib::string("udp");
        break;
    case rtc::Candidate::TransportType::TcpActive:
        retVal = exlib::string("tcp-active");
        break;
    case rtc::Candidate::TransportType::TcpPassive:
        retVal = exlib::string("tcp-passive");
        break;
    case rtc::Candidate::TransportType::TcpSo:
        retVal = exlib::string("tcp-so");
        break;
    case rtc::Candidate::TransportType::TcpUnknown:
        retVal = exlib::string("tcp-unknown");
        break;
    default:
        retVal = exlib::string("unknown");
        break;
    }

    return result_t();
}

result_t RTCIceCandidate::get_address(Union_get_address_ret& retVal)
{
    if (!m_candidate.isResolved())
        return result_t::return_undefined();

    retVal = exlib::string(m_candidate.address().value());
    return result_t();
}

result_t RTCIceCandidate::get_port(Union_get_port_ret& retVal)
{
    if (!m_candidate.isResolved())
        return result_t::return_undefined();

    retVal = (int32_t)m_candidate.port().value();
    return result_t();
}

result_t RTCIceCandidate::get_type(exlib::string& retVal)
{
    switch (m_candidate.type()) {
    case rtc::Candidate::Type::Host:
        retVal = "host";
        break;
    case rtc::Candidate::Type::ServerReflexive:
        retVal = "srflx";
        break;
    case rtc::Candidate::Type::PeerReflexive:
        retVal = "prflx";
        break;
    case rtc::Candidate::Type::Relayed:
        retVal = "relay";
        break;
    default:
        retVal = "unknown";
        break;
    }

    return result_t();
}

} /* namespace fibjs */
