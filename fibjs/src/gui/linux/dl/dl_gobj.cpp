
/*
 * dl_gobj.cpp
 *
 *  Created on: Sep 21, 2024
 *      Author: lion
 */

#include <exlib/include/osconfig.h>
#if defined(Linux) && defined(OS_DESKTOP)

#include <exlib/include/dl_func.h>
#include "ldconfig.h"

#define _GLIB_TEST_OVERFLOW_FALLBACK
#include <glib-object.h>

const char* gobj_str()
{
    static std::string str = ldconfig("gobject-2.");
    return str.c_str();
}

static void* gobj_handle = NULL;
#define gobj_func(func) dl_def_func(gobj_handle, func, gobj_str(), "libgobject-2.0.so")

// The GLib half (main loop, idle sources) is resolved separately: the host loop
// runs in every process, while GTK (see dl_gtk.cpp) is only loaded when a GUI
// call actually needs the toolkit.
const char* glib_str()
{
    static std::string str = ldconfig("glib-2.");
    return str.c_str();
}

static void* glib_handle = NULL;
#define glib_func(func) dl_def_func(glib_handle, func, glib_str(), "libglib-2.0.so.0", "libglib-2.0.so")

extern "C" {

GMainLoop* g_main_loop_new(GMainContext* context, gboolean is_running)
{
    glib_func(g_main_loop_new);
    return s_g_main_loop_new(context, is_running);
}

void g_main_loop_run(GMainLoop* loop)
{
    glib_func(g_main_loop_run);
    s_g_main_loop_run(loop);
}

void g_main_loop_quit(GMainLoop* loop)
{
    glib_func(g_main_loop_quit);
    s_g_main_loop_quit(loop);
}

guint g_idle_add(GSourceFunc function, gpointer data)
{
    glib_func(g_idle_add);
    return s_g_idle_add(function, data);
}

GTypeInstance* g_type_check_instance_cast(GTypeInstance* instance, GType iface_type)
{
    gobj_func(g_type_check_instance_cast);
    return s_g_type_check_instance_cast(instance, iface_type);
}

void g_free(gpointer mem)
{
    gobj_func(g_free);
    s_g_free(mem);
}

void* g_malloc(gsize n_bytes)
{
    gobj_func(g_malloc);
    return s_g_malloc(n_bytes);
}

gulong g_signal_connect_data(gpointer instance, const gchar* detailed_signal, GCallback c_handler,
    gpointer data, GClosureNotify destroy_data, GConnectFlags connect_flags)
{
    gobj_func(g_signal_connect_data);
    return s_g_signal_connect_data(instance, detailed_signal, c_handler, data, destroy_data, connect_flags);
}

guint g_signal_handlers_disconnect_matched(gpointer instance, GSignalMatchType mask, guint signal_id,
    GQuark detail, GClosure* closure, gpointer func, gpointer data)
{
    gobj_func(g_signal_handlers_disconnect_matched);
    return s_g_signal_handlers_disconnect_matched(instance, mask, signal_id, detail, closure, func, data);
}

void g_object_unref(gpointer object)
{
    gobj_func(g_object_unref);
    s_g_object_unref(object);
}

void g_slist_free(GSList* list)
{
    gobj_func(g_slist_free);
    s_g_slist_free(list);
}

GError* g_error_new_valist(GQuark domain, gint code, const gchar* format, va_list args)
{
    gobj_func(g_error_new_valist);
    return s_g_error_new_valist(domain, code, format, args);
}

gboolean g_error_matches(const GError* error, GQuark domain, gint code)
{
    gobj_func(g_error_matches);
    return s_g_error_matches(error, domain, code);
}

GError* g_error_new(GQuark domain, gint code, const gchar* format, ...)
{
    gobj_func(g_error_new);
    va_list args;
    va_start(args, format);
    GError* ret = g_error_new_valist(domain, code, format, args);
    va_end(args);
    return ret;
}

void g_clear_error(GError** error)
{
    gobj_func(g_clear_error);
    s_g_clear_error(error);
}

void g_error_free(GError* error)
{
    gobj_func(g_error_free);
    s_g_error_free(error);
}

const gchar* g_get_user_cache_dir()
{
    gobj_func(g_get_user_cache_dir);
    return s_g_get_user_cache_dir();
}
}

#endif
