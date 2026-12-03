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
#include "ifs/TitlebarOptions.h"
#include "ifs/Menu.h"

namespace fibjs {

class WebViewOptions : public obj_base {
public:
    LOAD_OPTIONS(WebViewOptions, (url)(file)(icon)(left)(top)(width)(height)(visible)(hideOnClose)(minWidth)(minHeight)(maxWidth)(maxHeight)(frame)(titlebar)(resizable)(fullscreen)(maximize)(menu)(app)(devtools)(onloading)(onload)(onclose)(onmove)(onresize)(onfocus)(onblur)(onmessage));

public:
    std::optional<exlib::string> url;
    std::optional<exlib::string> file;
    std::optional<exlib::string> icon;
    std::optional<int32_t> left;
    std::optional<int32_t> top;
    std::optional<int32_t> width;
    std::optional<int32_t> height;
    std::optional<bool> visible = true;
    std::optional<bool> hideOnClose = false;
    std::optional<int32_t> minWidth = 0;
    std::optional<int32_t> minHeight = 0;
    std::optional<int32_t> maxWidth;
    std::optional<int32_t> maxHeight;
    std::optional<bool> frame = true;
    std::optional<std::variant<exlib::string, obj_ptr<TitlebarOptions>>> titlebar;
    std::optional<bool> resizable = true;
    std::optional<bool> fullscreen = false;
    std::optional<bool> maximize = false;
    std::optional<obj_ptr<Menu_base>> menu;
    std::optional<v8::Local<v8::Object>> app;
    std::optional<bool> devtools = false;
    std::optional<v8::Local<v8::Function>> onloading;
    std::optional<v8::Local<v8::Function>> onload;
    std::optional<v8::Local<v8::Function>> onclose;
    std::optional<v8::Local<v8::Function>> onmove;
    std::optional<v8::Local<v8::Function>> onresize;
    std::optional<v8::Local<v8::Function>> onfocus;
    std::optional<v8::Local<v8::Function>> onblur;
    std::optional<v8::Local<v8::Function>> onmessage;
};
}
