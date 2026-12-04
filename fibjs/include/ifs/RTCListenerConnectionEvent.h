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
#include "ifs/RTCPeerConnection.h"

namespace fibjs {

class RTCListenerConnectionEvent_request : public obj_base {
public:
    LOAD_OPTIONS(RTCListenerConnectionEvent_request, (version)(serverUfrag)(clientUfrag)(clientPwd)(remoteAddress)(remotePort)(localPort));

public:
    int32_t version{};
    exlib::string serverUfrag{};
    exlib::string clientUfrag{};
    exlib::string clientPwd{};
    exlib::string remoteAddress{};
    int32_t remotePort{};
    int32_t localPort{};
};

class RTCListenerConnectionEvent : public obj_base {
public:
    LOAD_OPTIONS(RTCListenerConnectionEvent, (peerConnection)(request));

public:
    obj_ptr<RTCPeerConnection_base> peerConnection{};
    obj_ptr<RTCListenerConnectionEvent_request> request{};
};
}
