/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Menu.h"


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
