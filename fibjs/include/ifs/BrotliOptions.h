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

namespace fibjs {

class BrotliOptions : public obj_base {
public:
    LOAD_OPTIONS(BrotliOptions, (level)(params));

public:
    std::optional<int32_t> level = 11;
    std::optional<CodecParams> params;
};
}
