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
#include "ifs/Menu.h"

namespace fibjs {

class MenuItemOptions : public obj_base {
public:
    LOAD_OPTIONS(MenuItemOptions, (id)(type)(icon)(label)(tooltip)(enabled)(checked)(submenu)(onclick));

public:
    std::optional<exlib::string> id = "";
    std::optional<exlib::string> type;
    std::optional<exlib::string> icon;
    std::optional<exlib::string> label;
    std::optional<exlib::string> tooltip;
    std::optional<bool> enabled = true;
    std::optional<bool> checked;
    std::optional<obj_ptr<Menu_base>> submenu;
    std::optional<v8::Local<v8::Function>> onclick;
};
}
