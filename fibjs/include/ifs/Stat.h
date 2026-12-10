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

class Stat_base : public object_base {
    DECLARE_CLASS(Stat_base);

public:
    // Stat_base
    virtual result_t get_name(exlib::string& retVal) = 0;
    virtual result_t get_dev(int32_t& retVal) = 0;
    virtual result_t get_ino(int32_t& retVal) = 0;
    virtual result_t get_mode(int32_t& retVal) = 0;
    virtual result_t get_nlink(int32_t& retVal) = 0;
    virtual result_t get_uid(int32_t& retVal) = 0;
    virtual result_t get_gid(int32_t& retVal) = 0;
    virtual result_t get_rdev(int32_t& retVal) = 0;
    virtual result_t get_size(double& retVal) = 0;
    virtual result_t get_blksize(int32_t& retVal) = 0;
    virtual result_t get_blocks(int32_t& retVal) = 0;
    virtual result_t get_mtime(date_t& retVal) = 0;
    virtual result_t get_mtimeMs(double& retVal) = 0;
    virtual result_t get_mtimeNs(int64_t& retVal) = 0;
    virtual result_t get_atime(date_t& retVal) = 0;
    virtual result_t get_atimeMs(double& retVal) = 0;
    virtual result_t get_atimeNs(int64_t& retVal) = 0;
    virtual result_t get_ctime(date_t& retVal) = 0;
    virtual result_t get_ctimeMs(double& retVal) = 0;
    virtual result_t get_ctimeNs(int64_t& retVal) = 0;
    virtual result_t get_birthtime(date_t& retVal) = 0;
    virtual result_t get_birthtimeMs(double& retVal) = 0;
    virtual result_t get_birthtimeNs(int64_t& retVal) = 0;
    virtual result_t isWritable(bool& retVal) = 0;
    virtual result_t isReadable(bool& retVal) = 0;
    virtual result_t isExecutable(bool& retVal) = 0;
    virtual result_t isHidden(bool& retVal) = 0;
    virtual result_t isBlockDevice(bool& retVal) = 0;
    virtual result_t isCharacterDevice(bool& retVal) = 0;
    virtual result_t isDirectory(bool& retVal) = 0;
    virtual result_t isFIFO(bool& retVal) = 0;
    virtual result_t isFile(bool& retVal) = 0;
    virtual result_t isSymbolicLink(bool& retVal) = 0;
    virtual result_t isMemory(bool& retVal) = 0;
    virtual result_t isSocket(bool& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<Stat_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_dev(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ino(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_mode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_nlink(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_uid(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_gid(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_rdev(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_size(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_blksize(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_blocks(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_mtime(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_mtimeMs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_mtimeNs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_atime(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_atimeMs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_atimeNs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ctime(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ctimeMs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ctimeNs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_birthtime(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_birthtimeMs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_birthtimeNs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isWritable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isReadable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isExecutable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isHidden(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isBlockDevice(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isCharacterDevice(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isDirectory(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isFIFO(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isSymbolicLink(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isMemory(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_isSocket(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}
#include "Stat.inl.h"
