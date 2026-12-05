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

class SharedKeyParams : public obj_base {
public:
    LOAD_OPTIONS(SharedKeyParams, (name)(hash)(length));

public:
    exlib::string name{};
    std::optional<exlib::string> hash;
    std::optional<int32_t> length;
};
}
