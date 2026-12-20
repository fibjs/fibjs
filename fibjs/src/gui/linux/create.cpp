/*
 * WebView.cpp
 *
 *  Created on: Sep 22, 2024
 *      Author: lion
 */

#include <exlib/include/osconfig.h>
#if defined(Linux) && defined(OS_DESKTOP)

#define _GLIB_TEST_OVERFLOW_FALLBACK
#include <glib.h>
#include <gtk/gtk.h>
#include <webkit2/webkit2.h>
#include <JavaScriptCore/JavaScript.h>

#include "object.h"
#include "ifs/gui.h"
#include "ifs/encoding.h"
#include "WebView.h"
#include "EventInfo.h"
#include "../gui.h"
#include <regex>

namespace fibjs {

static const gchar* s_bridge_code
    = "window.app = (function(){"
      "    function postRequest(req) { window.webkit.messageHandlers.command.postMessage(JSON.stringify(req)); }"
      "    const pending = {};"
      "    function generateId() {"
      "        while(true) { const id = Math.random().toString(36).substring(2); if(!pending[id]) return id; }"
      "    }"
      "    function wrap(m, fn) {"
      "        return new Proxy(fn, {"
      "            get: function(target, prop) {"
      "                const method = m === '' ? prop : m + '.' + prop;"
      "                return wrap(method, function(...params) { return new Promise((resolve, reject) => {"
      "                    const id = generateId(); pending[id] = {resolve, reject};"
      "                    postRequest({id, method, params});"
      "                });});"
      "            },"
      "            set: function(target, method, value) { throw new Error('not allowed'); }"
      "        });"
      "    }"
      "    return wrap('', function(res) {"
      "        const p = pending[res.id];"
      "        if (p) {"
      "            delete pending[res.id];"
      "            if (res.error) { p.reject(new Error(res.error)); } else { p.resolve(res.result); }"
      "        }"
      "    });"
      "})();"
      "window.postMessage = function(message) { window.webkit.messageHandlers.message.postMessage(message); };"
      "window.close = function() { window.webkit.messageHandlers.command.postMessage('close'); };"
      "window.minimize = function() { window.webkit.messageHandlers.command.postMessage('minimize'); };"
      "window.maximize = function() { window.webkit.messageHandlers.command.postMessage('maximize'); };"
      "window.drag = function() { window.webkit.messageHandlers.command.postMessage('drag'); };";

static char* get_string_from_js_result(WebKitJavascriptResult* r)
{
    char* s;

    JSCValue* value = webkit_javascript_result_get_js_value(r);
    s = jsc_value_to_string(value);

    return s;
}

static void handle_message(WebKitUserContentManager* manager, WebKitJavascriptResult* js_result,
    gpointer user_data)
{
    gchar* value_str = get_string_from_js_result(js_result);

    WebView* _webView = (WebView*)user_data;
    if (!_webView || _webView->m_closed || !_webView->m_window) {
        g_free(value_str);
        return;
    }

    obj_ptr<EventInfo> ei = new EventInfo(_webView, "message");
    ei->add("data", (char*)value_str);
    _webView->postEvent("message", Variant(ei));

    g_free(value_str);
}

static void handle_command(WebKitUserContentManager* manager, WebKitJavascriptResult* js_result,
    gpointer user_data)
{
    gchar* value_str = get_string_from_js_result(js_result);
    WebView* _webView = (WebView*)user_data;

    if (!_webView || _webView->m_closed || !_webView->m_window) {
        g_free(value_str);
        return;
    }

    if (strcmp(value_str, "close") == 0)
        _webView->internal_close();
    else if (strcmp(value_str, "minimize") == 0)
        _webView->internal_minimize();
    else if (strcmp(value_str, "maximize") == 0)
        _webView->internal_maximize();
    else if (strcmp(value_str, "drag") == 0) {
        GdkDisplay* display = gdk_display_get_default();
        GdkSeat* seat = gdk_display_get_default_seat(display);
        GdkDevice* device = gdk_seat_get_pointer(seat);

        gint x, y;
        gdk_device_get_position(device, NULL, &x, &y);

        gtk_window_begin_move_drag(GTK_WINDOW(_webView->m_window), 1, x, y, 0);
    } else
        _webView->app_rpc(value_str);

    g_free(value_str);
}

std::string filterUserAgent(const std::string& userAgent)
{
    std::regex androidRegex("; like Android [0-9]+\\.[0-9]+");
    std::regex mobileRegex(" Mobile");

    std::string filteredAgent = std::regex_replace(userAgent, androidRegex, "");
    filteredAgent = std::regex_replace(filteredAgent, mobileRegex, "");

    return filteredAgent;
}

static void handle_title_change(WebKitWebView* webview, GParamSpec* pspec, gpointer user_data)
{
    WebView* _webView = (WebView*)user_data;
    const char* title = webkit_web_view_get_title(webview);
    gtk_window_set_title(GTK_WINDOW(_webView->m_window), title);
}

static void handle_load_changed(WebKitWebView* webview, WebKitLoadEvent load_event, gpointer user_data)
{
    WebView* _webView = (WebView*)user_data;
    const char* uri = webkit_web_view_get_uri(webview);

    switch (load_event) {
    case WEBKIT_LOAD_STARTED: {
        _webView->postLoading(uri ? uri : "");

        break;
    }
    case WEBKIT_LOAD_FINISHED: {
        _webView->postLoad(uri ? uri : "");

        break;
    }
    default:
        break;
    }
}

static gboolean handle_load_failed(WebKitWebView* webview, WebKitLoadEvent load_event, gchar* failing_uri, GError* error, gpointer user_data)
{
    WebView* _webView = (WebView*)user_data;

    // A navigation replaced by a newer one is not a failure of the window.
    if (g_error_matches(error, WEBKIT_NETWORK_ERROR, WEBKIT_NETWORK_ERROR_CANCELLED))
        return FALSE;

    // The caller is blocked on this navigation: the failure is the answer, so
    // handle the signal and keep WebKit from loading its stock error page over
    // it. Without a waiter the page is welcome to show one.
    bool handled = _webView->handles_load_failure();

    exlib::string message = error && error->message ? error->message : "navigation failed";

    _webView->postLoad(failing_uri ? failing_uri : "",
        result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kError)
            .with_code("ERR_GUI_LOAD_FAILED")
            .with_message(message),
        message);

    return handled ? TRUE : FALSE;
}

result_t WebView::createWebView()
{
    GtkWidget* window = gtk_window_new(GTK_WINDOW_TOPLEVEL);
    m_window = window;

    WebKitUserContentManager* manager = webkit_user_content_manager_new();

    webkit_user_content_manager_register_script_message_handler(manager, "message");
    g_signal_connect(manager, "script-message-received::message", G_CALLBACK(handle_message), this);

    webkit_user_content_manager_register_script_message_handler(manager, "command");
    g_signal_connect(manager, "script-message-received::command", G_CALLBACK(handle_command), this);

    webkit_user_content_manager_add_script(manager,
        webkit_user_script_new(s_bridge_code, WEBKIT_USER_CONTENT_INJECT_ALL_FRAMES,
            WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_START, NULL, NULL));

    GtkWidget* webview = webkit_web_view_new_with_user_content_manager(manager);
    m_webview = webview;

    WebKitSettings* settings = webkit_web_view_get_settings(WEBKIT_WEB_VIEW(webview));

    const char* current_agent = webkit_settings_get_user_agent(settings);
    std::string filtered_agent = filterUserAgent(current_agent);
    webkit_settings_set_user_agent(settings, filtered_agent.c_str());

    g_signal_connect(webview, "notify::title", G_CALLBACK(handle_title_change), this);
    g_signal_connect(webview, "load-changed", G_CALLBACK(handle_load_changed), this);
    g_signal_connect(webview, "load-failed", G_CALLBACK(handle_load_failed), this);

    GtkWidget* vbox = gtk_box_new(GTK_ORIENTATION_VERTICAL, 0);
    gtk_box_pack_start(GTK_BOX(vbox), webview, TRUE, TRUE, 0);
    gtk_container_add(GTK_CONTAINER(window), vbox);

    if (m_options->devtools.value()) {
        webkit_settings_set_enable_developer_extras(settings, TRUE);
    }

    exlib::string url;
    if (m_options->url.has_value())
        url = m_options->url.value();
    else if (m_options->file.has_value()) {
        obj_ptr<UrlObject_base> u;
        result_t hr = url_base::pathToFileURL(m_options->file.value(), nullptr, u);
        if (hr.failed())
            return hr;

        u->get_href(url);

        url = "fs:" + url.substr(5);
    } else
        url = "about:blank";

    begin_load();
    webkit_web_view_load_uri(WEBKIT_WEB_VIEW(webview), url.c_str());

    config();

    return result_t();
}

void WebView::detach_platform()
{
    if (m_window)
        g_signal_handlers_disconnect_by_data(GTK_WIDGET(m_window), this);

    if (m_webview) {
        g_signal_handlers_disconnect_by_data(m_webview, this);
        WebKitUserContentManager* manager =
            webkit_web_view_get_user_content_manager(WEBKIT_WEB_VIEW(m_webview));
        if (manager)
            g_signal_handlers_disconnect_by_data(manager, this);
    }
}

void WebView::destroy_platform()
{
    detach_platform();

    if (m_window) {
        GtkWidget* window = GTK_WIDGET(m_window);
        m_window = nullptr;
        gtk_widget_destroy(window);
    }
    m_webview = nullptr;
}

}

#endif
