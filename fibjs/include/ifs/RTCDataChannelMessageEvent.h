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
#include "ifs/Buffer.h"

namespace fibjs {

class RTCDataChannelMessageEvent : public obj_base {
public:
    LOAD_OPTIONS(RTCDataChannelMessageEvent, (data));

public:
    std::variant<exlib::string, obj_ptr<Buffer_base>> data{};
};
}
