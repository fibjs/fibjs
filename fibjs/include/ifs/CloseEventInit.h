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

class CloseEventInit : public obj_base {
public:
    LOAD_OPTIONS(CloseEventInit, (bubbles)(cancelable)(composed)(code)(reason)(wasClean));

public:
    std::optional<bool> bubbles;
    std::optional<bool> cancelable;
    std::optional<bool> composed;
    std::optional<int32_t> code;
    std::optional<exlib::string> reason;
    std::optional<bool> wasClean;
};
}
