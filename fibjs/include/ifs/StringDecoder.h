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

class StringDecoder_base : public object_base {
    DECLARE_CLASS(StringDecoder_base);

public:
    using Union_end_buf = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_write_buf = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_text_buf = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_fillLast_buf = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // StringDecoder_base
    static result_t _new(exlib::string encoding, obj_ptr<StringDecoder_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t end(Union_end_buf buf, exlib::string& retVal) = 0;
    virtual result_t write(Union_write_buf buf, exlib::string& retVal) = 0;
    virtual result_t text(Union_text_buf buf, int32_t offset, exlib::string& retVal) = 0;
    virtual result_t fillLast(Union_fillLast_buf buf, exlib::string& retVal) = 0;
    virtual result_t get_lastNeed(int32_t& retVal) = 0;
    virtual result_t set_lastNeed(int32_t newVal) = 0;
    virtual result_t get_lastTotal(int32_t& retVal) = 0;
    virtual result_t set_lastTotal(int32_t newVal) = 0;
    virtual result_t get_lastChar(obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t set_lastChar(Buffer_base* newVal) = 0;
    virtual result_t get_encoding(exlib::string& retVal) = 0;
    virtual result_t set_encoding(exlib::string newVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<StringDecoder_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_end(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_write(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_text(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_fillLast(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_lastNeed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_lastNeed(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_lastTotal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_lastTotal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_lastChar(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_lastChar(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_encoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_encoding(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "StringDecoder.inl.h"
