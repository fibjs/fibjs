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

class XmlParseOptions : public obj_base {
public:
    LOAD_OPTIONS(XmlParseOptions, (maxElementDepth)(maxNodeCount));

public:
    std::optional<std::variant<double, exlib::string, bool>> maxElementDepth;
    std::optional<std::variant<double, exlib::string, bool>> maxNodeCount;
};
}
