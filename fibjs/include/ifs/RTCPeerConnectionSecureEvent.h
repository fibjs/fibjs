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
#include <boost/preprocessor.hpp>

namespace fibjs {

class RTCPeerConnectionSecureEvent_fingerprint : public obj_base {
public:
    LOAD_OPTIONS(RTCPeerConnectionSecureEvent_fingerprint, (algorithm)(fingerprint));

public:
    exlib::string algorithm{};
    exlib::string fingerprint{};
};

class RTCPeerConnectionSecureEvent : public obj_base {
public:
    LOAD_OPTIONS(RTCPeerConnectionSecureEvent, (fingerprint));

public:
    obj_ptr<RTCPeerConnectionSecureEvent_fingerprint> fingerprint{};
};
}
