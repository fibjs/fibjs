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
#include "ifs/WebView.h"

namespace fibjs {

class WebViewMoveEvent : public obj_base {
public:
    LOAD_OPTIONS(WebViewMoveEvent, (type)(target)(left)(top));

public:
    exlib::string type{};
    obj_ptr<WebView_base> target{};
    int32_t left{};
    int32_t top{};
};
}
