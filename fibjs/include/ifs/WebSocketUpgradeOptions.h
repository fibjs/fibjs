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

class WebSocketUpgradeOptions : public obj_base {
public:
    LOAD_OPTIONS(WebSocketUpgradeOptions, (protocol)(protocols)(perMessageDeflate)(maxPayload));

public:
    std::optional<exlib::string> protocol;
    std::optional<std::vector<exlib::string>> protocols;
    std::optional<bool> perMessageDeflate;
    std::optional<int32_t> maxPayload;
};
}
