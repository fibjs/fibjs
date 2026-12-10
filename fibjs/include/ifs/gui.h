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

namespace fibjs {

class GuiCapabilities;
class WebView_base;
class WebViewOptions;
class Menu_base;
class MenuItemOptions;
class Tray_base;
class TrayOptions;
class ChooseFileOptions;

class gui_base : public object_base {
    DECLARE_CLASS(gui_base);

public:
    // gui_base
    static result_t get_capabilities(obj_ptr<GuiCapabilities>& retVal);
    static result_t quit();
    static result_t open(exlib::string url, WebViewOptions* opt, obj_ptr<WebView_base>& retVal);
    static result_t open(WebViewOptions* opt, obj_ptr<WebView_base>& retVal);
    static result_t openFile(exlib::string file, WebViewOptions* opt, obj_ptr<WebView_base>& retVal);
    static result_t createMenu(std::vector<obj_ptr<MenuItemOptions>>& items, obj_ptr<Menu_base>& retVal);
    static result_t createTray(TrayOptions* opt, obj_ptr<Tray_base>& retVal);
    static result_t alert(exlib::string message);
    static result_t alert(exlib::string title, exlib::string message);
    static result_t confirm(exlib::string message, bool& retVal);
    static result_t confirm(exlib::string title, exlib::string message, bool& retVal);
    static result_t input(exlib::string message, bool password, exlib::string& retVal);
    static result_t input(exlib::string title, exlib::string message, bool password, exlib::string& retVal);
    static result_t chooseFile(ChooseFileOptions* options, std::vector<exlib::string>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<gui_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_get_capabilities(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_quit(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_open(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_openFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createMenu(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_createTray(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_alert(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_confirm(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_input(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_chooseFile(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/GuiCapabilities.h"
#include "ifs/WebView.h"
#include "ifs/WebViewOptions.h"
#include "ifs/Menu.h"
#include "ifs/MenuItemOptions.h"
#include "ifs/Tray.h"
#include "ifs/TrayOptions.h"
#include "ifs/ChooseFileOptions.h"
#include "gui.inl.h"
