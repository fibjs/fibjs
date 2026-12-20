/*
 * Tray.cpp
 *
 *  Created on: Nov 2, 2024
 *      Author: lion
 */

#ifdef OS_DESKTOP

#include "object.h"
#include "ifs/gui.h"
#include "gui.h"

#include "Tray.h"

namespace fibjs {

static std::vector<obj_ptr<Tray>> s_open_trays;

void Tray::register_open()
{
    if (m_registered)
        return;

    m_registered = true;
    obj_ptr<Tray> self = this;
    s_open_trays.push_back(self);
}

void Tray::unregister_open()
{
    if (!m_registered)
        return;

    m_registered = false;
    for (auto it = s_open_trays.begin(); it != s_open_trays.end(); ++it) {
        if (it->get() == this) {
            s_open_trays.erase(it);
            break;
        }
    }
}

void Tray::shutdown_all()
{
    std::vector<obj_ptr<Tray>> trays = s_open_trays;
    for (auto& tray : trays) {
        if (tray->m_released || !tray->m_tray)
            continue;

        tray->close();
    }
}

result_t Tray::getMenu(obj_ptr<Menu_base>& retVal)
{
    result_t hr = ensure_gui_owner(this);
    if (hr.failed())
        return hr;

    if (m_menu_obj) {
        retVal = m_menu_obj;
        return result_t();
    }

    return result_t::return_null();
}

result_t Tray::async_open()
{
    isolate_ref();
    m_isolate_held = true;
    wrap();

    obj_ptr<EventScope> scope = EventScope::start(this);
    if (!scope) {
        release_isolate_ref();
        return result_t::invalid_call();
    }
    m_scope = scope;
    register_open();

    obj_ptr<Tray> self = this;
    async([self]() {
        result_t hr = self->createTray();
        self->finish_open(hr);
    },
        result_t::guiloop());

    // The icon exists when the call returns: the creation task runs on the host
    // loop while this fiber is parked.
    m_ready->ac_wait();

    if (m_open_hr.failed()) {
        result_t hr = m_open_hr;
        cleanup_failed_open();
        return hr;
    }

    return ensure_ready();
}

void Tray::postEvent(exlib::string ev)
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->post(std::move(ev));
}

void Tray::postEvent(exlib::string ev, Variant arg)
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->post(std::move(ev), std::move(arg));
}

void Tray::finishEventScope()
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->finish();
}

void Tray::cancelEventScope()
{
    obj_ptr<EventScope> scope = m_scope.load();
    if (scope && !scope->closed())
        scope->cancel();
}

void Tray::release_isolate_ref()
{
    if (!m_isolate_held)
        return;

    m_isolate_held = false;
    isolate_unref();
}

void Tray::finish_open(result_t hr)
{
    if (m_open_done)
        return;

    m_open_done = true;
    m_open_hr = hr;
    m_ready->set();
}

void Tray::cleanup_failed_open()
{
    if (m_released)
        return;

    m_released = true;
    unregister_open();
    m_tray = nullptr;
    cancelEventScope();
    release_isolate_ref();
}

void Tray::release()
{
    if (m_released)
        return;

    m_released = true;
    unregister_open();
    m_tray = nullptr;
    postEvent("close");
    finishEventScope();
    release_isolate_ref();
}

result_t gui_base::createTray(TrayOptions* opt, obj_ptr<Tray_base>& retVal)
{
    result_t gui_hr = check_gui_available();
    if (gui_hr.failed())
        return gui_hr;

    if (!opt)
        return result_t(CALL_E_PARAMNOTOPTIONAL);

    gui_hr = gui_prepare_call();
    if (gui_hr.failed())
        return gui_hr;

    obj_ptr<Tray> tray = new Tray();
    retVal = tray;

    tray->m_options = opt;

    result_t hr;
    if (opt->menu.has_value()) {
        obj_ptr<Menu> menu;
        hr = GetArgumentValue(Isolate::current(), opt->menu.value(), menu);
        if (hr.failed())
            return hr;
        tray->m_menu_obj = menu;
    }

    fs_base::Union_readFile_ret var;
    hr = fs_base::ac_readFile(opt->icon, "", var);
    if (hr.failed())
        return hr;

    tray->m_icon = (Buffer*)std::get<obj_ptr<Buffer_base>>(var).operator->();
    if (!tray->m_icon)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Tray icon is empty");

    if (tray->m_menu_obj)
        tray->m_menu = new ValueHolder(tray->m_menu_obj->wrap());

    return tray->async_open();
}
}

#endif