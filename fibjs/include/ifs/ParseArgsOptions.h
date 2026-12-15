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

class ParseArgsOptions : public obj_base {
public:
    LOAD_OPTIONS(ParseArgsOptions, (args)(options)(strict)(allowPositionals)(tokens));

public:
    std::optional<std::vector<exlib::string>> args;
    std::optional<v8::Local<v8::Object>> options;
    std::optional<bool> strict = true;
    std::optional<bool> allowPositionals = false;
    std::optional<bool> tokens = false;
};
}
