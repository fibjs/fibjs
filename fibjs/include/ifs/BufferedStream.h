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
#include "ifs/Stream.h"

namespace fibjs {

class Stream_base;

class BufferedStream_base : public Stream_base {
    DECLARE_CLASS(BufferedStream_base);

public:
    // BufferedStream_base
    static result_t _new(Stream_base* stm, obj_ptr<BufferedStream_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t readText(int32_t size, exlib::string& retVal, AsyncHandle ac) = 0;
    virtual result_t readLine(int32_t maxlen, exlib::string& retVal, AsyncHandle ac) = 0;
    virtual result_t readLines(int32_t maxlines, std::vector<exlib::string>& retVal) = 0;
    virtual result_t readUntil(exlib::string mk, int32_t maxlen, exlib::string& retVal, AsyncHandle ac) = 0;
    virtual result_t writeText(exlib::string txt, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t writeLine(exlib::string txt, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t get_stream(obj_ptr<Stream_base>& retVal) = 0;
    virtual result_t get_charset(exlib::string& retVal) = 0;
    virtual result_t set_charset(exlib::string newVal) = 0;
    virtual result_t get_EOL(exlib::string& retVal) = 0;
    virtual result_t set_EOL(exlib::string newVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<BufferedStream_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readText(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readLine(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readLines(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readUntil(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeText(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeLine(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_stream(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_charset(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_charset(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_EOL(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_EOL(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE2(BufferedStream_base, readText, int32_t, exlib::string);
    ASYNC_MEMBERVALUE2(BufferedStream_base, readLine, int32_t, exlib::string);
    ASYNC_MEMBERVALUE3(BufferedStream_base, readUntil, exlib::string, int32_t, exlib::string);
    ASYNC_MEMBERVALUE2(BufferedStream_base, writeText, exlib::string, int32_t);
    ASYNC_MEMBERVALUE2(BufferedStream_base, writeLine, exlib::string, int32_t);
};
}
#include "BufferedStream.inl.h"
