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

class WebViewLoadEvent : public obj_base {
public:
    LOAD_OPTIONS(WebViewLoadEvent, (type)(target)(url));

public:
    exlib::string type{};
    obj_ptr<WebView_base> target{};
    exlib::string url{};
};
}
