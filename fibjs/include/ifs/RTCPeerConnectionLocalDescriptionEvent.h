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

class RTCPeerConnectionLocalDescriptionEvent_description : public obj_base {
public:
    LOAD_OPTIONS(RTCPeerConnectionLocalDescriptionEvent_description, (type)(sdp)(usernameFragment));

public:
    exlib::string type{};
    exlib::string sdp{};
    std::optional<exlib::string> usernameFragment = "";
};

class RTCPeerConnectionLocalDescriptionEvent : public obj_base {
public:
    LOAD_OPTIONS(RTCPeerConnectionLocalDescriptionEvent, (description));

public:
    obj_ptr<RTCPeerConnectionLocalDescriptionEvent_description> description{};
};
}
