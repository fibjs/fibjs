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

class SubjectAttribute : public obj_base {
public:
    LOAD_OPTIONS(SubjectAttribute, (name)(value));

public:
    exlib::string name{};
    exlib::string value{};
};
}
