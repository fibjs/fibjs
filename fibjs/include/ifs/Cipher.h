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
#include <boost/preprocessor.hpp>

namespace fibjs {

class Buffer_base;
class Options_Cipher_setAAD_options;

class Cipher_base : public object_base {
    DECLARE_CLASS(Cipher_base);

public:
    using Union_setAuthTag_buffer = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_setAAD_buffer = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_update_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_update_ret = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_final_ret = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // Cipher_base
    virtual result_t setAuthTag(Union_setAuthTag_buffer buffer, exlib::string encoding, obj_ptr<Cipher_base>& retVal) = 0;
    virtual result_t getAuthTag(obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t setAAD(Union_setAAD_buffer buffer, Options_Cipher_setAAD_options* options, obj_ptr<Cipher_base>& retVal) = 0;
    virtual result_t setAutoPadding(bool autoPadding, obj_ptr<Cipher_base>& retVal) = 0;
    virtual result_t update(Union_update_data data, exlib::string inputEncoding, exlib::string outputEncoding, Union_update_ret& retVal) = 0;
    virtual result_t final(exlib::string outputEncoding, Union_final_ret& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<Cipher_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_setAuthTag(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getAuthTag(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setAAD(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setAutoPadding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_update(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_final(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "Cipher.inl.h"
