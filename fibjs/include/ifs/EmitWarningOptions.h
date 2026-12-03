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

class EmitWarningOptions : public obj_base {
public:
    LOAD_OPTIONS(EmitWarningOptions, (type)(code)(detail));

public:
    std::optional<exlib::string> type;
    std::optional<exlib::string> code;
    std::optional<exlib::string> detail;
};
}
