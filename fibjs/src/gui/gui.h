/*
 * gui.h
 *
 *  Created on: Oct 25, 2024
 *      Author: lion
 */

#include "object.h"
#include "ifs/gui.h"
#include "ifs/fs.h"
#include "ifs/DialogFilter.h"

#include <stdlib.h>

namespace fibjs {

// Native host loop hooks. os_prepare_host() must create the wakeup source used
// by os_wake_host() before the main JS service is attached; the caller then
// enters os_run_host() (normally never returns). Backend-dependent resources
// (AppKit on macOS) are created lazily by ensure_os_gui_initialized(), i.e. on
// the first GUI operation or when the loop starts, so a native addon can claim
// the platform application object first and a GUI-less script never pays for it.
void os_prepare_host();
void os_wake_host();
void os_run_host();

// True when called on the thread run_gui() attached as the GUI host thread.
bool is_gui_host_thread();

// Ensures the current thread is the GUI host thread. Returns ERR_GUI_UNAVAILABLE
// otherwise; debug builds assert on violation.
result_t ensure_gui_host_thread();

// Returns an ERR_GUI_UNAVAILABLE error with the given message.
inline result_t gui_unavailable_error(const char* message)
{
    return result_t::make(CALL_E_INVALID_CALL)
        .with_type_name(errtype::kError)
        .with_code("ERR_GUI_UNAVAILABLE")
        .with_message(message);
}

// Returns an ERR_GUI_ERROR for a failed backend operation.
inline result_t gui_backend_error(const char* message)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(errtype::kError)
        .with_code("ERR_GUI_ERROR")
        .with_message(message);
}

// Returns ERR_GUI_CLOSED once gui.quit() started shutting the host down.
inline result_t gui_quitting_error()
{
    return result_t::make(CALL_E_INVALID_CALL)
        .with_type_name(errtype::kError)
        .with_code("ERR_GUI_CLOSED")
        .with_message("gui is shutting down");
}

bool gui_is_quitting();

// Ensure the native GUI backend is initialized on the host thread. The result
// is cached; a failed backend initialization is reported again to later callers.
result_t ensure_os_gui_initialized();

// Drain the platform-independent GUI event queue on the host thread.
void gui_dispatch_pending();

// True when a GUI event is queued and waiting for the host loop. Host loops use
// it to decide whether the platform toolkit is actually needed (macOS starts
// AppKit lazily so a native addon can own NSApplication first).
bool gui_has_pending();

void putGuiPool(AsyncEvent* ac);

// Whether the process has a display session to draw in. On Linux a missing
// DISPLAY/WAYLAND_DISPLAY means GTK cannot connect, and the same condition is
// reported as an absent `session` by gui.capabilities.
inline bool has_gui_session()
{
#if defined(Linux) && defined(OS_DESKTOP)
    const char* wayland = getenv("WAYLAND_DISPLAY");
    const char* display = getenv("DISPLAY");

    return (wayland && *wayland) || (display && *display);
#else
    return true;
#endif
}

// GUI objects live on the main isolate, whose fibers run on the GUI host
// thread. Worker isolates run on their own OS threads and cannot own or call
// GUI objects; capabilities is the only isolate-independent entry point.
inline result_t check_gui_thread()
{
    Isolate* main = Isolate::main();
    if (main && Isolate::safe_current() == main)
        return result_t();

    return gui_unavailable_error("gui is only available on the main isolate");
}

// Object-level owner check for GUI JS methods: the object must belong to the
// main isolate and the current JS turn must be on that isolate.
inline result_t ensure_gui_owner(object_base* obj)
{
    result_t hr = check_gui_thread();
    if (hr.failed())
        return hr;

    if (!obj || obj->holder() != Isolate::main())
        return gui_unavailable_error("gui is only available on the main isolate");

    return result_t();
}

// Windows, tray icons and dialogs also need a desktop to draw in. The check runs
// before any toolkit library is loaded, so a CLI or server process on a headless
// machine never touches GTK.
inline result_t check_gui_available()
{
    result_t hr = check_gui_thread();
    if (hr.failed() || has_gui_session())
        return hr;

    return gui_unavailable_error("gui is not available: no display server (DISPLAY and WAYLAND_DISPLAY are both unset)");
}

} // namespace fibjs
