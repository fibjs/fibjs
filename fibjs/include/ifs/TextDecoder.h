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
class Options_TextDecoder_TextDecoder_opts;
class Options_TextDecoder_decode_opts;

class TextDecoder_base : public object_base {
    DECLARE_CLASS(TextDecoder_base);

public:
    using Union_decode_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // TextDecoder_base
    static result_t _new(exlib::string codec, Options_TextDecoder_TextDecoder_opts* opts, obj_ptr<TextDecoder_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t decode(Union_decode_data data, Options_TextDecoder_decode_opts* opts, exlib::string& retVal) = 0;
    virtual result_t decode(exlib::string& retVal) = 0;
    virtual result_t get_encoding(exlib::string& retVal) = 0;
    virtual result_t get_fatal(bool& retVal) = 0;
    virtual result_t get_ignoreBOM(bool& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<TextDecoder_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_decode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_encoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_fatal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ignoreBOM(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "TextDecoder.inl.h"
