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
#include "ifs/AbortSignal.h"

namespace fibjs {

class EventIteratorOptions : public obj_base {
public:
    LOAD_OPTIONS(EventIteratorOptions, (signal)(close));

public:
    std::optional<obj_ptr<AbortSignal_base>> signal;
    std::optional<std::vector<exlib::string>> close;
};
}
