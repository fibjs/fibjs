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

class WebViewResizeEvent : public obj_base {
public:
    LOAD_OPTIONS(WebViewResizeEvent, (type)(target)(width)(height));

public:
    exlib::string type{};
    obj_ptr<WebView_base> target{};
    int32_t width{};
    int32_t height{};
};
}
