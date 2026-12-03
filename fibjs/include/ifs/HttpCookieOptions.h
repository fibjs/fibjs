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

class HttpCookieOptions : public obj_base {
public:
    LOAD_OPTIONS(HttpCookieOptions, (name)(value)(expires)(domain)(path)(secure)(httpOnly));

public:
    std::optional<exlib::string> name;
    std::optional<exlib::string> value;
    std::optional<std::variant<date_t, exlib::string, double>> expires;
    std::optional<exlib::string> domain;
    std::optional<exlib::string> path;
    std::optional<std::variant<exlib::string, double, bool>> secure;
    std::optional<std::variant<exlib::string, double, bool>> httpOnly;
};
}
