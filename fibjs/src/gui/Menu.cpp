/*
 * Menu.cpp
 *
 *  Created on: Oct 11, 2024
 *      Author: lion
 */

#ifdef OS_DESKTOP

#include "object.h"
#include "ifs/gui.h"
#include "ifs/fs.h"
#include "gui.h"
#include "Menu.h"
#include "EventInfo.h"

namespace fibjs {

result_t GetArgumentValue(Isolate* isolate, v8::Local<v8::Value> v, obj_ptr<Menu>& vr, bool bStrict)
{
    vr = (Menu*)Menu_base::getInstance(v);
    if (vr == NULL) {
        if (v->IsArray()) {
            std::vector<obj_ptr<MenuItemOptions>> items;
            result_t hr = GetArgumentValue(isolate, v, items, bStrict);
            return Menu::create(items, vr);
        }

        return result_t::type_mismatch();
    }

    return result_t();
}

result_t GetArgumentValue(Isolate* isolate, v8::Local<v8::Value> v, obj_ptr<Menu_base>& vr, bool bStrict)
{
    obj_ptr<Menu> menu;
    result_t hr = GetArgumentValue(isolate, v, menu, bStrict);
    if (hr.failed())
        return hr;

    vr = menu;
    return result_t();
}

result_t gui_base::createMenu(std::vector<obj_ptr<MenuItemOptions>>& items, obj_ptr<Menu_base>& retVal)
{
    // A menu is plain data until it is attached to a window or tray, so it can
    // be built without a display and without loading the toolkit.
    result_t gui_hr = check_gui_thread();
    if (gui_hr.failed())
        return gui_hr;

    if (gui_is_quitting())
        return gui_quitting_error();

    obj_ptr<Menu> menu = new Menu();
    retVal = menu;
    return menu->_append_items(items);
}

result_t Menu::create(std::vector<obj_ptr<MenuItemOptions>>& items, obj_ptr<Menu>& retVal)
{
    obj_ptr<Menu> menu = new Menu();
    retVal = menu;
    return menu->_append_items(items);
}

void MenuItem::post_click()
{
    if (!m_menu_item)
        return;

    obj_ptr<EventInfo> ei = new EventInfo(this, "click");
    ei->emit();
}

result_t MenuItem::get_id(exlib::string& retVal)
{
    retVal = id.value();
    return result_t();
}

result_t MenuItem::set_id(exlib::string newVal)
{
    result_t hr = ensure_gui_owner(this);
    if (hr.failed())
        return hr;

    id = newVal;
    return result_t();
}

result_t MenuItem::get_type(exlib::string& retVal)
{
    retVal = type.value();
    return result_t();
}

result_t MenuItem::get_icon(exlib::string& retVal)
{
    if (!icon.has_value())
        return result_t::return_undefined();
    retVal = icon.value();
    return result_t();
}

result_t MenuItem::set_icon(exlib::string newVal)
{
    result_t hr = ensure_gui_owner(this);
    if (hr.failed())
        return hr;

    if (!icon.has_value())
        return result_t::return_undefined();
    icon = newVal;
    return result_t();
}

result_t MenuItem::get_label(exlib::string& retVal)
{
    if (!label.has_value())
        return result_t::return_undefined();
    retVal = label.value();
    return result_t();
}

result_t MenuItem::set_label(exlib::string newVal)
{
    result_t hr = ensure_gui_owner(this);
    if (hr.failed())
        return hr;

    if (!label.has_value())
        return result_t::return_undefined();
    label = newVal;
    update_os_menu_item();
    return result_t();
}

result_t MenuItem::get_tooltip(exlib::string& retVal)
{
    if (!tooltip.has_value())
        return result_t::return_undefined();
    retVal = tooltip.value();
    return result_t();
}

result_t MenuItem::set_tooltip(exlib::string newVal)
{
    result_t hr = ensure_gui_owner(this);
    if (hr.failed())
        return hr;

    if (!tooltip.has_value())
        return result_t::return_undefined();
    tooltip = newVal;
    update_os_menu_item();
    return result_t();
}

result_t MenuItem::get_enabled(bool& retVal)
{
    retVal = enabled.value();
    return result_t();
}

result_t MenuItem::set_enabled(bool newVal)
{
    result_t hr = ensure_gui_owner(this);
    if (hr.failed())
        return hr;

    enabled = newVal;
    update_os_menu_item();
    return result_t();
}

result_t MenuItem::get_checked(bool& retVal)
{
    if (!checked.has_value())
        return result_t::return_undefined();
    retVal = checked.value();
    return result_t();
}

result_t MenuItem::set_checked(bool newVal)
{
    result_t hr = ensure_gui_owner(this);
    if (hr.failed())
        return hr;

    if (!checked.has_value())
        return result_t::return_undefined();

    checked = newVal;
    update_os_menu_item();
    return result_t();
}

result_t MenuItem::get_submenu(obj_ptr<Menu_base>& retVal)
{
    if (!submenu.has_value())
        return result_t::return_null();

    obj_ptr<Menu_base> menu = submenu.value();
    retVal = menu;
    return result_t();
}

result_t MenuItem::toJSON(exlib::string key, v8::Local<v8::Value>& retVal)
{
    Isolate* isolate = holder();
    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Object> obj = v8::Object::New(isolate->m_isolate);

    if (!id.value().empty())
        obj->Set(context, isolate->NewString("id"), isolate->NewString(id.value())).IsJust();

    obj->Set(context, isolate->NewString("type"), isolate->NewString(type.value())).IsJust();

    if (icon.has_value())
        obj->Set(context, isolate->NewString("icon"), isolate->NewString(icon.value())).IsJust();

    if (label.has_value())
        obj->Set(context, isolate->NewString("label"), isolate->NewString(label.value())).IsJust();

    if (tooltip.has_value())
        obj->Set(context, isolate->NewString("tooltip"), isolate->NewString(tooltip.value())).IsJust();

    if (!enabled.value())
        obj->Set(context, isolate->NewString("enabled"), v8::False(isolate->m_isolate)).IsJust();

    if (checked.has_value())
        obj->Set(context, isolate->NewString("checked"), v8::True(isolate->m_isolate)).IsJust();

    if (submenu.has_value()) {
        v8::Local<v8::Value> v;
        submenu.value()->toJSON("", v);
        obj->Set(context, isolate->NewString("submenu"), v).IsJust();
    }

    retVal = obj;

    return result_t();
}

result_t MenuItem::create(MenuItemOptions* item, obj_ptr<MenuItem>& retVal)
{
    result_t hr;
    obj_ptr<MenuItem> mi = new MenuItem();

    // copy the descriptor into the live entry; the record applies the same
    // defaults the hand-written loader used (id "", enabled true)
    mi->id = item->id;
    mi->type = item->type;
    mi->icon = item->icon;
    mi->label = item->label;
    mi->tooltip = item->tooltip;
    mi->enabled = item->enabled;
    mi->checked = item->checked;
    if (item->submenu.has_value() && item->submenu.value().get() != NULL)
        mi->submenu = (Menu*)item->submenu.value().get();
    mi->onclick = item->onclick;

    if (!mi->type.has_value()) {
        if (mi->submenu.has_value())
            mi->type = "submenu";
        else if (mi->checked.has_value())
            mi->type = "checkbox";
        else if (mi->label.has_value())
            mi->type = "normal";
        else
            mi->type = "separator";
    } else if (mi->type != "normal" && mi->type != "separator" && mi->type != "checkbox" && mi->type != "submenu")
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("MenuItem: Invalid menu item type: " + mi->type.value());

    if (mi->type.value() == "separator") {
        if (mi->label.has_value())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("MenuItem: Separator menu item can't have label");

        if (mi->tooltip.has_value())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("MenuItem: Separator menu item can't have tooltip");

        if (mi->icon.has_value())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("MenuItem: Separator menu item can't have icon");

        if (mi->submenu.has_value())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("MenuItem: Separator menu item can't have submenu");

        if (mi->checked.has_value())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("MenuItem: Separator menu item can't have checked");
    } else {
        if (!mi->label.has_value() || mi->label.value().empty())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("MenuItem: Menu item label is empty");

        if (mi->type.value() == "submenu") {
            if (mi->checked.has_value())
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("MenuItem: Submenu menu item can't have checked");

            if (!mi->submenu.has_value())
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("MenuItem: Submenu menu item must have submenu");
        } else if (mi->type.value() == "checkbox") {
            if (!mi->checked.has_value())
                mi->checked = false;

            if (mi->submenu.has_value())
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("MenuItem: Checkbox menu item can't have submenu");
        } else {
            if (mi->checked.has_value())
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("MenuItem: Normal menu item can't have checked");

            if (mi->submenu.has_value())
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("MenuItem: Normal menu item can't have submenu");
        }
    }

    if (mi->icon.has_value()) {
        fs_base::Union_readFile_ret var;
        hr = fs_base::ac_readFile(mi->icon.value(), "", var);
        if (hr.failed())
            return hr;

        mi->m_icon = (Buffer*)std::get<obj_ptr<Buffer_base>>(var).operator->();
        if (!mi->m_icon)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Menu item icon is empty");
    }

    if (mi->submenu.has_value())
        mi->m_submenu = new ValueHolder(mi->submenu.value()->wrap());

    if (mi->onclick.has_value()) {
        mi->setListener("click", mi->onclick.value());
        // The listener now owns the function; do not keep a V8 local on the
        // native object after this JS turn.
        mi->onclick.reset();
    }

    retVal = mi;

    return result_t();
}

result_t Menu::_append_items(std::vector<obj_ptr<MenuItemOptions>>& items)
{
    for (auto& item : items) {
        result_t hr = append(item.get());
        if (hr.failed())
            return hr;
    }

    return result_t();
}

result_t Menu::append(MenuItemOptions* item)
{
    result_t owner_hr = ensure_gui_owner(this);
    if (owner_hr.failed())
        return owner_hr;

    if (m_menu)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("Menu: Menu is already attached to a window");

    obj_ptr<MenuItem> mi;
    result_t hr = MenuItem::create(item, mi);
    if (hr.failed())
        return hr;

    m_items.push_back(mi);
    m_itemholders.push_back(new ValueHolder(mi->wrap()));

    return result_t();
}

result_t Menu::insert(int32_t pos, MenuItemOptions* item)
{
    result_t owner_hr = ensure_gui_owner(this);
    if (owner_hr.failed())
        return owner_hr;

    if (m_menu)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("Menu: Menu is already attached to a window");

    if (pos < 0 || pos > m_items.size())
        return result_t::out_of_range();

    obj_ptr<MenuItem> mi;
    result_t hr = MenuItem::create(item, mi);
    if (hr.failed())
        return hr;

    m_items.insert(m_items.begin() + pos, mi);
    m_itemholders.insert(m_itemholders.begin() + pos, new ValueHolder(mi->wrap()));

    return result_t();
}

result_t Menu::remove(int32_t pos)
{
    result_t owner_hr = ensure_gui_owner(this);
    if (owner_hr.failed())
        return owner_hr;

    if (m_menu)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("Menu: Menu is already attached to a window");

    if (pos < 0 || pos >= m_items.size())
        return result_t::out_of_range();

    m_items.erase(m_items.begin() + pos);
    m_itemholders.erase(m_itemholders.begin() + pos);

    return result_t();
}

result_t Menu::get_length(int32_t& retVal)
{
    retVal = m_items.size();
    return result_t();
}

result_t Menu::getMenuItemById(exlib::string id, obj_ptr<MenuItem_base>& retVal)
{
    for (auto& item : m_items) {
        if (item->id.value() == id) {
            retVal = item;
            return result_t();
        }

        if (item->submenu.has_value()) {
            result_t hr = item->submenu.value()->getMenuItemById(id, retVal);
            // has_value() = found (0); a miss is CALL_RETURN_NULL (100000),
            // which ok() would mistake for success and return a null item.
            if (hr.has_value())
                return result_t();
        }
    }

    return result_t::return_null();
}

result_t Menu::_indexed_getter(uint32_t index, obj_ptr<MenuItem_base>& retVal)
{
    if (index >= m_items.size())
        return result_t::out_of_range();
    retVal = m_items[index];
    return result_t();
}

result_t Menu::toJSON(exlib::string key, v8::Local<v8::Value>& retVal)
{
    Isolate* isolate = holder();
    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Array> arr = v8::Array::New(isolate->m_isolate, m_items.size());

    for (int i = 0; i < m_items.size(); i++) {
        v8::Local<v8::Value> v;
        m_items[i]->toJSON("", v);
        arr->Set(context, i, v);
    }

    retVal = arr;

    return result_t();
}

}

#endif
