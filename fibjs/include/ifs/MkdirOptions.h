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

class MkdirOptions : public obj_base {
public:
    LOAD_OPTIONS(MkdirOptions, (recursive)(mode));

public:
    std::optional<bool> recursive = false;
    std::optional<std::variant<exlib::string, int32_t>> mode = 0777;
};
}
