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

class AbortEvent : public obj_base {
public:
    LOAD_OPTIONS(AbortEvent, (type)(target)(reason));

public:
    exlib::string type{};
    obj_ptr<AbortSignal_base> target{};
    std::optional<exlib::string> reason = "";
};
}
