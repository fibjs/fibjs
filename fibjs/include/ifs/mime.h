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

class mime_base : public object_base {
    DECLARE_CLASS(mime_base);

public:
    // mime_base
    static result_t getType(exlib::string fname, exlib::string& retVal);
    static result_t addType(exlib::string ext, exlib::string type);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<mime_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_getType(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_addType(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "mime.inl.h"
