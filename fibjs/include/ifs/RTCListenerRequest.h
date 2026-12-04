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

class RTCListenerRequest : public obj_base {
public:
    LOAD_OPTIONS(RTCListenerRequest, (version)(serverUfrag)(clientUfrag)(clientPwd)(remoteAddress)(remotePort)(localPort));

public:
    int32_t version{};
    exlib::string serverUfrag{};
    exlib::string clientUfrag{};
    exlib::string clientPwd{};
    exlib::string remoteAddress{};
    int32_t remotePort{};
    int32_t localPort{};
};
}
