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
#include "ifs/EventEmitter.h"

namespace fibjs {

class EventEmitter_base;
class Menu_base;

class MenuItem_base : public EventEmitter_base {
    DECLARE_CLASS(MenuItem_base);
    EVENT_SUPPORT();

public:
    // MenuItem_base
    virtual result_t get_id(exlib::string& retVal) = 0;
    virtual result_t set_id(exlib::string newVal) = 0;
    virtual result_t get_type(exlib::string& retVal) = 0;
    virtual result_t get_icon(exlib::string& retVal) = 0;
    virtual result_t set_icon(exlib::string newVal) = 0;
    virtual result_t get_label(exlib::string& retVal) = 0;
    virtual result_t set_label(exlib::string newVal) = 0;
    virtual result_t get_tooltip(exlib::string& retVal) = 0;
    virtual result_t set_tooltip(exlib::string newVal) = 0;
    virtual result_t get_enabled(bool& retVal) = 0;
    virtual result_t set_enabled(bool newVal) = 0;
    virtual result_t get_checked(bool& retVal) = 0;
    virtual result_t set_checked(bool newVal) = 0;
    virtual result_t get_submenu(obj_ptr<Menu_base>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<MenuItem_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_id(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_id(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_icon(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_icon(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_label(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_label(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_tooltip(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_tooltip(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_enabled(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_enabled(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_checked(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_checked(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_submenu(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onclick(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onclick(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Menu.h"
#include "MenuItem.inl.h"
