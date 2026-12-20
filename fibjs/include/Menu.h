/*
 * Menu.h
 *
 *  Created on: Oct 11, 2024
 *      Author: lion
 */

#pragma once

#include <boost/preprocessor.hpp>

#include "ifs/Menu.h"
#include "Buffer.h"
#include "Event.h"

namespace fibjs {

class Menu;

class MenuItem : public MenuItem_base {
public:
    // MenuItem_base
    virtual result_t get_id(exlib::string& retVal);
    virtual result_t set_id(exlib::string newVal);
    virtual result_t get_type(exlib::string& retVal);
    virtual result_t get_icon(exlib::string& retVal);
    virtual result_t set_icon(exlib::string newVal);
    virtual result_t get_label(exlib::string& retVal);
    virtual result_t set_label(exlib::string newVal);
    virtual result_t get_tooltip(exlib::string& retVal);
    virtual result_t set_tooltip(exlib::string newVal);
    virtual result_t get_enabled(bool& retVal);
    virtual result_t set_enabled(bool newVal);
    virtual result_t get_checked(bool& retVal);
    virtual result_t set_checked(bool newVal);
    virtual result_t get_submenu(obj_ptr<Menu_base>& retVal);

public:
    // object_base
    virtual result_t toJSON(exlib::string key, v8::Local<v8::Value>& retVal);

public:
    LOAD_OPTIONS(MenuItem, (id)(type)(icon)(label)(tooltip)(enabled)(checked)(submenu)(onclick));
    static result_t create(MenuItemOptions* item, obj_ptr<MenuItem>& retVal);

public:
    void update_os_menu_item();
    void post_click();
    void update_menu_item()
    {
        if (m_menu_item) {
            obj_ptr<MenuItem> self = this;
            async([self]() {
                if (self->m_menu_item)
                    self->update_os_menu_item();
            },
                result_t::guiloop());
        }
    }

public:
    std::optional<exlib::string> id = "";
    std::optional<exlib::string> type;
    std::optional<exlib::string> icon;
    std::optional<exlib::string> label;
    std::optional<exlib::string> tooltip;
    std::optional<bool> enabled = true;
    std::optional<bool> checked;
    std::optional<obj_ptr<Menu>> submenu;

    std::optional<v8::Local<v8::Function>> onclick;

    uint32_t m_id = 0;
    obj_ptr<Buffer> m_icon;
    obj_ptr<ValueHolder> m_submenu;

    void* m_menu_item = nullptr;
};

class Menu : public Menu_base {
public:
    ~Menu()
    {
        release_os_menu();
    }

public:
    // Menu_base
    virtual result_t append(MenuItemOptions* item);
    virtual result_t insert(int32_t pos, MenuItemOptions* item);
    virtual result_t remove(int32_t pos);
    virtual result_t get_length(int32_t& retVal);
    virtual result_t getMenuItemById(exlib::string id, obj_ptr<MenuItem_base>& retVal);
    virtual result_t _indexed_getter(uint32_t index, obj_ptr<MenuItem_base>& retVal);

public:
    // object_base
    virtual result_t toJSON(exlib::string key, v8::Local<v8::Value>& retVal);

public:
    static result_t create(std::vector<obj_ptr<MenuItemOptions>>& items, obj_ptr<Menu>& retVal);
    void* create_os_menu(bool is_popup = true);
    void release_os_menu();

public:
    result_t _append_items(std::vector<obj_ptr<MenuItemOptions>>& items);

public:
    std::vector<obj_ptr<MenuItem>> m_items;
    std::vector<obj_ptr<ValueHolder>> m_itemholders;

    void* m_menu = nullptr;
    void* m_event_handler = nullptr;
};

result_t GetArgumentValue(Isolate* isolate, v8::Local<v8::Value> v, obj_ptr<Menu>& vr, bool bStrict = false);

// A `Menu` field of an options record (the `submenu` of a menu descriptor) goes
// through the same conversion, so a template array is accepted there too.
result_t GetArgumentValue(Isolate* isolate, v8::Local<v8::Value> v, obj_ptr<Menu_base>& vr, bool bStrict = false);

}
