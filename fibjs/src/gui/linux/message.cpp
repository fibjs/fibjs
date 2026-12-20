/*
 * message.cpp
 *
 *  Created on: Oct 25, 2024
 *      Author: lion
 */

#include <exlib/include/osconfig.h>
#if defined(Linux) && defined(OS_DESKTOP)

#include "object.h"
#include "ifs/gui.h"
#include "../gui.h"

#define _GLIB_TEST_OVERFLOW_FALLBACK
#include <gtk/gtk.h>

extern "C" GtkWidget* gtk_message_dialog_new_(GtkWindow* parent, GtkDialogFlags flags, GtkMessageType type,
    GtkButtonsType buttons, const gchar* message);

namespace fibjs {

result_t gui_base::alert(exlib::string message)
{
    return alert("", message);
}

result_t gui_base::alert(exlib::string title, exlib::string message)
{
    result_t gui_hr = check_gui_available();
    if (gui_hr.failed())
        return gui_hr;

    gui_hr = gui_prepare_call();
    if (gui_hr.failed())
        return gui_hr;

    GtkWidget* dialog = gtk_message_dialog_new_(NULL,
        GTK_DIALOG_MODAL,
        GTK_MESSAGE_INFO,
        GTK_BUTTONS_OK,
        message.c_str());
    gtk_window_set_title(GTK_WINDOW(dialog), title.c_str());

    gtk_dialog_run(GTK_DIALOG(dialog));
    gtk_widget_destroy(dialog);

    return result_t();
}

result_t gui_base::confirm(exlib::string message, bool& retVal)
{
    return confirm("", message, retVal);
}

result_t gui_base::confirm(exlib::string title, exlib::string message, bool& retVal)
{
    result_t gui_hr = check_gui_available();
    if (gui_hr.failed())
        return gui_hr;

    gui_hr = gui_prepare_call();
    if (gui_hr.failed())
        return gui_hr;

    GtkWidget* dialog = gtk_message_dialog_new_(NULL,
        GTK_DIALOG_MODAL,
        GTK_MESSAGE_QUESTION,
        GTK_BUTTONS_OK_CANCEL,
        message.c_str());
    gtk_window_set_title(GTK_WINDOW(dialog), title.c_str());

    g_signal_connect(G_OBJECT(dialog), "key-press-event",
        G_CALLBACK(+[](GtkWidget* widget, GdkEventKey* event, gpointer) -> gboolean {
            if (event->keyval == GDK_KEY_Return || event->keyval == GDK_KEY_KP_Enter) {
                gtk_dialog_response(GTK_DIALOG(widget), GTK_RESPONSE_OK);
                return TRUE;
            }
            return FALSE;
        }),
        NULL);

    int result = gtk_dialog_run(GTK_DIALOG(dialog));
    gtk_widget_destroy(dialog);

    retVal = result == GTK_RESPONSE_OK;
    return result_t();
}

}

#endif
