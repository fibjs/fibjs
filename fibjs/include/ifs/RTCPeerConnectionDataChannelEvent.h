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
#include "ifs/RTCDataChannel.h"

namespace fibjs {

class RTCPeerConnectionDataChannelEvent : public obj_base {
public:
    LOAD_OPTIONS(RTCPeerConnectionDataChannelEvent, (channel));

public:
    obj_ptr<RTCDataChannel_base> channel{};
};
}
