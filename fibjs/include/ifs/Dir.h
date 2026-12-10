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
#include "ifs/Iterator.h"

namespace fibjs {

class Iterator_base;
class DirEntry_base;

class Dir_base : public Iterator_base {
    DECLARE_CLASS(Dir_base);

public:
    // Dir_base
    static result_t _new(exlib::string path, obj_ptr<Dir_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_path(exlib::string& retVal) = 0;
    virtual result_t read(obj_ptr<DirEntry_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t close(AsyncHandle ac) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Dir_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_path(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_read(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE1(Dir_base, read, obj_ptr<DirEntry_base>);
    ASYNC_MEMBER0(Dir_base, close);
};
}

#include "ifs/DirEntry.h"
#include "Dir.inl.h"
