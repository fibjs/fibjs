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

class colors_base : public object_base {
    DECLARE_CLASS(colors_base);

public:
    // colors_base
    static result_t get_hasColors(bool& retVal);
    static result_t get_clear(exlib::string& retVal);
    static result_t get_normal(exlib::string& retVal);
    static result_t get_black(exlib::string& retVal);
    static result_t get_gray(exlib::string& retVal);
    static result_t get_red(exlib::string& retVal);
    static result_t get_green(exlib::string& retVal);
    static result_t get_yellow(exlib::string& retVal);
    static result_t get_blue(exlib::string& retVal);
    static result_t get_magenta(exlib::string& retVal);
    static result_t get_cyan(exlib::string& retVal);
    static result_t get_white(exlib::string& retVal);
    static result_t get_lightred(exlib::string& retVal);
    static result_t get_lightgreen(exlib::string& retVal);
    static result_t get_lightyellow(exlib::string& retVal);
    static result_t get_lightblue(exlib::string& retVal);
    static result_t get_lightmagenta(exlib::string& retVal);
    static result_t get_lightcyan(exlib::string& retVal);
    static result_t get_lightwhite(exlib::string& retVal);
    static result_t get_bold(exlib::string& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<colors_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_get_hasColors(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_clear(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_normal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_black(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_gray(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_red(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_green(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_yellow(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_blue(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_magenta(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_cyan(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_white(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_lightred(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_lightgreen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_lightyellow(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_lightblue(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_lightmagenta(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_lightcyan(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_lightwhite(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_get_bold(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "colors.inl.h"
