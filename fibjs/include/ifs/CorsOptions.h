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

class CorsOptions : public obj_base {
public:
    LOAD_OPTIONS(CorsOptions, (origins)(credentials));

public:
    std::optional<std::variant<exlib::string, std::vector<exlib::string>>> origins;
    std::optional<std::variant<exlib::string, double, bool>> credentials;
};
}
