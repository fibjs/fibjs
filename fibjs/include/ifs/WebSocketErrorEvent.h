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

class WebSocketErrorEvent : public obj_base {
public:
    LOAD_OPTIONS(WebSocketErrorEvent, (type)(target)(code)(reason)(errno)(syscall)(hostname));

public:
    exlib::string type{};
    obj_ptr<WebSocket_base> target{};
    std::variant<exlib::string, int32_t> code{};
    std::optional<exlib::string> reason = "";
    std::optional<int32_t> errno = 0;
    std::optional<exlib::string> syscall = "";
    std::optional<exlib::string> hostname = "";
};
}
