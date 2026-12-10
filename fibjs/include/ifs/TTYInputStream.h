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
class FileHandle_base;

class TTYInputStream_base : public Stream_base {
    DECLARE_CLASS(TTYInputStream_base);

public:
    using Union_TTYInputStream_fd = std::variant<int32_t, obj_ptr<FileHandle_base>>;

public:
    // TTYInputStream_base
    static result_t _new(Union_TTYInputStream_fd fd, v8::Local<v8::Object> opts, obj_ptr<TTYInputStream_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_isTTY(bool& retVal) = 0;
    virtual result_t get_readable(bool& retVal) = 0;
    virtual result_t get_isRaw(bool& retVal) = 0;
    virtual result_t setRawMode(bool isRawMode, obj_ptr<TTYInputStream_base>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<TTYInputStream_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_isTTY(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_readable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_isRaw(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_setRawMode(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/FileHandle.h"
#include "TTYInputStream.inl.h"
