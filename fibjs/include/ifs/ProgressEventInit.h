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

class ProgressEventInit : public obj_base {
public:
    LOAD_OPTIONS(ProgressEventInit, (bubbles)(cancelable)(composed)(lengthComputable)(loaded)(total));

public:
    std::optional<bool> bubbles;
    std::optional<bool> cancelable;
    std::optional<bool> composed;
    std::optional<bool> lengthComputable;
    std::optional<int64_t> loaded;
    std::optional<int64_t> total;
};
}
