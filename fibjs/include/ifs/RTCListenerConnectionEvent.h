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
#include "ifs/RTCListenerRequest.h"

namespace fibjs {

class RTCListenerConnectionEvent : public obj_base {
public:
    LOAD_OPTIONS(RTCListenerConnectionEvent, (peerConnection)(request));

public:
    obj_ptr<RTCPeerConnection_base> peerConnection{};
    obj_ptr<RTCListenerRequest> request{};
};
}
