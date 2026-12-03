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

class DgramSocketOptions : public obj_base {
public:
    LOAD_OPTIONS(DgramSocketOptions, (type)(reuseAddr)(ipv6Only)(recvBufferSize)(sendBufferSize));

public:
    std::optional<std::variant<exlib::string, double>> type;
    std::optional<std::variant<exlib::string, double, bool>> reuseAddr;
    std::optional<std::variant<exlib::string, double, bool>> ipv6Only;
    std::optional<std::variant<exlib::string, int32_t>> recvBufferSize;
    std::optional<std::variant<exlib::string, int32_t>> sendBufferSize;
};
}
