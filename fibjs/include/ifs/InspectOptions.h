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

class InspectOptions : public obj_base {
public:
    LOAD_OPTIONS(InspectOptions, (colors)(depth)(table)(encode_string)(maxArrayLength)(maxStringLength)(fields));

public:
    std::optional<bool> colors;
    std::optional<std::optional<int32_t>> depth;
    std::optional<bool> table;
    std::optional<bool> encode_string;
    std::optional<int32_t> maxArrayLength;
    std::optional<int32_t> maxStringLength;
    std::optional<std::vector<exlib::string>> fields;
};
}
