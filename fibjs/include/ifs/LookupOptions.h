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

class LookupOptions : public obj_base {
public:
    LOAD_OPTIONS(LookupOptions, (family)(all)(hints)(verbatim)(order));

public:
    std::optional<std::variant<exlib::string, int32_t>> family;
    std::optional<bool> all;
    std::optional<int32_t> hints;
    std::optional<bool> verbatim;
    std::optional<exlib::string> order;
};
}
