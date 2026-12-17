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

class Http2Settings : public obj_base {
public:
    LOAD_OPTIONS(Http2Settings, (headerTableSize)(enablePush)(maxConcurrentStreams)(initialWindowSize)(maxFrameSize)(maxHeaderListSize)(enableConnectProtocol));

public:
    std::optional<int32_t> headerTableSize;
    std::optional<std::variant<int32_t, bool>> enablePush;
    std::optional<int32_t> maxConcurrentStreams;
    std::optional<int32_t> initialWindowSize;
    std::optional<int32_t> maxFrameSize;
    std::optional<int32_t> maxHeaderListSize;
    std::optional<bool> enableConnectProtocol;
};
}
