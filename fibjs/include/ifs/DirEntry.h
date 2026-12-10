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

class DirEntry_base : public object_base {
    DECLARE_CLASS(DirEntry_base);

public:
    // DirEntry_base
    virtual result_t get_name(exlib::string& retVal) = 0;
    virtual result_t get_parentPath(exlib::string& retVal) = 0;
    virtual result_t isBlockDevice(bool& retVal) = 0;
    virtual result_t isCharacterDevice(bool& retVal) = 0;
    virtual result_t isDirectory(bool& retVal) = 0;
    virtual result_t isFIFO(bool& retVal) = 0;
    virtual result_t isFile(bool& retVal) = 0;
    virtual result_t isSymbolicLink(bool& retVal) = 0;
    virtual result_t isSocket(bool& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<DirEntry_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_parentPath(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isBlockDevice(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isCharacterDevice(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isDirectory(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isFIFO(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isSymbolicLink(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isSocket(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "DirEntry.inl.h"
