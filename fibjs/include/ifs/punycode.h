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

class punycode_base : public object_base {
    DECLARE_CLASS(punycode_base);

public:
    // punycode_base
    static result_t encode(exlib::string domain, exlib::string& retVal);
    static result_t decode(exlib::string domain, exlib::string& retVal);
    static result_t toASCII(exlib::string domain, exlib::string& retVal);
    static result_t toUnicode(exlib::string domain, exlib::string& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<punycode_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_encode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_decode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_toASCII(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_toUnicode(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "punycode.inl.h"
