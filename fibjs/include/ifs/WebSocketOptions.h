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
#include "../OrderedMap.h"
#include "ifs/MapTypes.h"
#include <boost/preprocessor.hpp>
#include "ifs/HttpClient.h"
#include "ifs/Headers.h"

namespace fibjs {

class WebSocketOptions : public obj_base {
public:
    LOAD_OPTIONS(WebSocketOptions, (protocol)(protocols)(origin)(perMessageDeflate)(maxPayload)(httpClient)(headers));

public:
    std::optional<exlib::string> protocol;
    std::optional<std::vector<exlib::string>> protocols;
    std::optional<exlib::string> origin;
    std::optional<bool> perMessageDeflate;
    std::optional<int32_t> maxPayload;
    std::optional<obj_ptr<HttpClient_base>> httpClient;
    std::optional<std::variant<obj_ptr<Headers_base>, HeaderMap>> headers;
};
}
