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

class TTYOutputStream_base : public Stream_base {
    DECLARE_CLASS(TTYOutputStream_base);

public:
    using Union_TTYOutputStream_fd = std::variant<int32_t, obj_ptr<FileHandle_base>>;

public:
    // TTYOutputStream_base
    static result_t _new(Union_TTYOutputStream_fd fd, v8::Local<v8::Object> opts, obj_ptr<TTYOutputStream_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_isTTY(bool& retVal) = 0;
    virtual result_t get_columns(int32_t& retVal) = 0;
    virtual result_t get_rows(int32_t& retVal) = 0;
    virtual result_t clearLine(int32_t dir) = 0;
    virtual result_t clearScreenDown() = 0;
    virtual result_t cursorTo(int32_t x, int32_t y, AsyncHandle ac) = 0;
    virtual result_t moveCursor(int32_t dx, int32_t dy, AsyncHandle ac) = 0;
    virtual result_t getWindowSize(std::vector<double>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<TTYOutputStream_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_isTTY(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_columns(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_rows(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_clearLine(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_clearScreenDown(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_cursorTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_moveCursor(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getWindowSize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_onresize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_set_onresize(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBER2(TTYOutputStream_base, cursorTo, int32_t, int32_t);
    ASYNC_MEMBER2(TTYOutputStream_base, moveCursor, int32_t, int32_t);
};
}

#include "ifs/FileHandle.h"
#include "TTYOutputStream.inl.h"
