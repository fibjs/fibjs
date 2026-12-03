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

namespace fibjs {
inline ClassInfo& Menu_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "append", s_append, false, ClassData::ASYNC_SYNC },
        { "insert", s_insert, false, ClassData::ASYNC_SYNC },
        { "remove", s_remove, false, ClassData::ASYNC_SYNC },
        { "getMenuItemById", s_getMenuItemById, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "length", s_get_length, block_set, false }
    };

    static ClassData::ClassIndexed s_indexed = {
        i_IndexedGetter, i_IndexedSetter
    };

    static ClassData s_cd = {
        "Menu", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, &s_indexed, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Menu_base::s_append(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Menu_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "item");

    ARG_NAMED(obj_ptr<MenuItemOptions>, 0, "item");

    hr = pInst->append((MenuItemOptions*)v0);

    METHOD_VOID();
}

inline void Menu_base::s_insert(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Menu_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "item");

    ARG_NAMED(int32_t, 0, "pos");
    ARG_NAMED(obj_ptr<MenuItemOptions>, 1, "item");

    hr = pInst->insert(v0, (MenuItemOptions*)v1);

    METHOD_VOID();
}

inline void Menu_base::s_remove(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Menu_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "pos");

    ARG_NAMED(int32_t, 0, "pos");

    hr = pInst->remove(v0);

    METHOD_VOID();
}

inline void Menu_base::s_get_length(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Menu_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_length(vr);

    METHOD_RETURN();
}

inline void Menu_base::s_getMenuItemById(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<MenuItem_base> vr;

    METHOD_INSTANCE(Menu_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "id");

    ARG_NAMED(exlib::string, 0, "id");

    hr = pInst->getMenuItemById(v0, vr);

    METHOD_RETURN();
}

inline v8::Intercepted Menu_base::i_IndexedGetter(uint32_t index, const v8::PropertyCallbackInfo<v8::Value>& args)
{
    obj_ptr<MenuItem_base> vr;

    NAMED_METHOD_INSTANCE(Menu_base);
    PROPERTY_ENTER();

    hr = pInst->_indexed_getter(index, vr);
    if (hr.is_return_null())
        return v8::Intercepted::kNo;

    NAMED_METHOD_RETURN();
}
}
