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

class ZstdOptions : public obj_base {
public:
    LOAD_OPTIONS(ZstdOptions, (level)(windowBits)(strategy)(nbWorkers)(pledgedSrcSize)(params));

public:
    std::optional<int32_t> level = 3;
    std::optional<int32_t> windowBits = 0;
    std::optional<int32_t> strategy = -1;
    std::optional<int32_t> nbWorkers = 0;
    std::optional<int64_t> pledgedSrcSize = -1LL;
    std::optional<CodecParams> params;
};
}
