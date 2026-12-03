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
#include "ifs/WebSocket.h"

namespace fibjs {

class WebSocketCloseEvent : public obj_base {
public:
    LOAD_OPTIONS(WebSocketCloseEvent, (type)(target)(code)(reason));

public:
    exlib::string type{};
    obj_ptr<WebSocket_base> target{};
    int32_t code{};
    std::optional<exlib::string> reason = "";
};
}
