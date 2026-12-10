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

class MenuItemOptions;
class MenuItem_base;

class Menu_base : public object_base {
    DECLARE_CLASS(Menu_base);

public:
    // Menu_base
    virtual result_t append(MenuItemOptions* item) = 0;
    virtual result_t insert(int32_t pos, MenuItemOptions* item) = 0;
    virtual result_t remove(int32_t pos) = 0;
    virtual result_t get_length(int32_t& retVal) = 0;
    virtual result_t getMenuItemById(exlib::string id, obj_ptr<MenuItem_base>& retVal) = 0;
    virtual result_t _indexed_getter(uint32_t index, obj_ptr<MenuItem_base>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<Menu_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_append(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_insert(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_remove(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_length(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getMenuItemById(const v8::FunctionCallbackInfo<v8::Value>& args);
    static v8::Intercepted i_IndexedGetter(uint32_t index, const v8::PropertyCallbackInfo<v8::Value>& args);
};
}

#include "ifs/MenuItemOptions.h"
#include "ifs/MenuItem.h"
#include "Menu.inl.h"
