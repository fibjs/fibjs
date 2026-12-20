/*
 * gui.cpp
 *
 *  Created on: Feb 24, 2021
 *      Author: lion
 */

#ifndef OS_DESKTOP

#include "object.h"
#include "ifs/gui.h"
#include "gui.h"

namespace fibjs {

DECLARE_MODULE(gui);

// A non-main isolate is rejected before the platform check so every build
// reports the same ERR_GUI_UNAVAILABLE there (the desktop entry points gate on
// it the same way). On the main isolate the call keeps its historical platform
// error.
static result_t no_gui_error(const char* message)
{
    result_t gui_hr = check_gui_thread();
    if (gui_hr.failed())
        return gui_hr;

    return result_t::make(CALL_E_INVALID_CALL)
        .with_type_name(errtype::kError)
        .with_code("ERR_NOT_SUPPORTED")
        .with_message(message);
}

static const char* platform_name()
{
#if defined(__APPLE__)
    return "darwin";
#elif defined(_WIN32)
    return "win32";
#else
    return "linux";
#endif
}

void gui_prepare_main_service()
{
}

result_t gui_prepare_call()
{
    return result_t();
}

bool is_gui_host_thread()
{
    return false;
}

result_t ensure_gui_host_thread()
{
    return gui_unavailable_error("gui is not supported in this platform");
}

result_t ensure_os_gui_initialized()
{
    return gui_unavailable_error("gui is not supported in this platform");
}

bool gui_has_pending()
{
    return false;
}

void run_gui(int argc, char* argv[])
{
    exlib::OSThread th;
    th.bindCurrent();

    th.suspend();
}

void putGuiPool(AsyncEvent* ac)
{
}

result_t gui_base::open(exlib::string url, WebViewOptions* opt, obj_ptr<WebView_base>& retVal)
{
    return no_gui_error("Webview not supported in this platform");
}

result_t gui_base::openFile(exlib::string file, WebViewOptions* opt, obj_ptr<WebView_base>& retVal)
{
    return no_gui_error("Webview not supported in this platform");
}

result_t gui_base::open(WebViewOptions* opt, obj_ptr<WebView_base>& retVal)
{
    return no_gui_error("Webview not supported in this platform");
}

result_t gui_base::createMenu(std::vector<obj_ptr<MenuItemOptions>>& items, obj_ptr<Menu_base>& retVal)
{
    return no_gui_error("Menu not supported in this platform");
}

result_t gui_base::createTray(TrayOptions* opt, obj_ptr<Tray_base>& retVal)
{
    return no_gui_error("Tray not supported in this platform");
}

result_t gui_base::alert(exlib::string message)
{
    return no_gui_error("Alert not supported in this platform");
}

result_t gui_base::alert(exlib::string title, exlib::string message)
{
    return no_gui_error("Alert not supported in this platform");
}

result_t gui_base::input(exlib::string message, bool password, exlib::string& retVal)
{
    return no_gui_error("Input not supported in this platform");
}

result_t gui_base::input(exlib::string title, exlib::string message, bool password, exlib::string& retVal)
{
    return no_gui_error("Input not supported in this platform");
}
result_t gui_base::confirm(exlib::string message, bool& retVal)
{
    return no_gui_error("Confirm not supported in this platform");
}

result_t gui_base::confirm(exlib::string title, exlib::string message, bool& retVal)
{
    return no_gui_error("Confirm not supported in this platform");
}

result_t gui_base::chooseFile(ChooseFileOptions* options, std::vector<exlib::string>& retVal)
{
    return no_gui_error("ChooseFile not supported in this platform");
}

result_t gui_base::get_capabilities(obj_ptr<GuiCapabilities>& retVal)
{
    obj_ptr<GuiCapabilities_window> window = new GuiCapabilities_window();
    window->position = false;
    window->focusRequest = false;
    window->state = false;
    window->alwaysOnTop = false;
    window->transparency = false;
    window->clientFrame = false;

    obj_ptr<GuiCapabilities_webview> webview = new GuiCapabilities_webview();
    webview->screenshot = false;
    webview->devTools = false;

    obj_ptr<GuiCapabilities_tray> tray = new GuiCapabilities_tray();
    tray->title = false;
    tray->tooltip = false;
    tray->click = false;

    obj_ptr<GuiCapabilities_dialog> dialog = new GuiCapabilities_dialog();
    dialog->parent = false;
    dialog->sheet = false;

    obj_ptr<GuiCapabilities_menu> menu = new GuiCapabilities_menu();
    menu->mutable_ = false;

    obj_ptr<GuiCapabilities> caps = new GuiCapabilities();
    caps->platform = exlib::string(platform_name());
    caps->session = nullptr;

    caps->window = window;
    caps->webview = webview;
    caps->tray = tray;
    caps->dialog = dialog;
    caps->menu = menu;

    retVal = caps;
    return result_t();
}

result_t gui_base::quit()
{
    return no_gui_error("gui is not supported in this platform");
}

}

#endif
