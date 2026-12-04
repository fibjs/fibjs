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
#include "ifs/MenuItem.h"

namespace fibjs {

class MenuItemClickEvent : public obj_base {
public:
    LOAD_OPTIONS(MenuItemClickEvent, (type)(target));

public:
    exlib::string type{};
    obj_ptr<MenuItem_base> target{};
};
}
