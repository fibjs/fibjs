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

class Buffer_base;
class SignOptions;
class KeyObject_base;

class Verify_base : public object_base {
    DECLARE_CLASS(Verify_base);

public:
    using Union_update_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_verify_signature = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_verify_privateKey = std::variant<obj_ptr<Buffer_base>, obj_ptr<KeyObject_base>, exlib::string>;

public:
    // Verify_base
    virtual result_t update(Union_update_data data, exlib::string codec, obj_ptr<Verify_base>& retVal) = 0;
    virtual result_t verify(SignOptions* privateKey, Union_verify_signature signature, exlib::string encoding, bool& retVal) = 0;
    virtual result_t verify(Union_verify_privateKey privateKey, Union_verify_signature signature, exlib::string encoding, bool& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<Verify_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_update(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_verify(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "ifs/SignOptions.h"
#include "ifs/KeyObject.h"
#include "Verify.inl.h"
