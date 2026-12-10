/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "FileHandle.h"


namespace fibjs {
inline ClassInfo& FileHandle_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "chmod", s_chmod, false, ClassData::ASYNC_ASYNC },
        { "stat", s_stat, false, ClassData::ASYNC_ASYNC },
        { "read", s_read, false, ClassData::ASYNC_ASYNC },
        { "write", s_write, false, ClassData::ASYNC_ASYNC },
        { "readFile", s_readFile, false, ClassData::ASYNC_ASYNC },
        { "writeFile", s_writeFile, false, ClassData::ASYNC_ASYNC },
        { "utimes", s_utimes, false, ClassData::ASYNC_ASYNC },
        { "chown", s_chown, false, ClassData::ASYNC_ASYNC },
        { "sync", s_sync, false, ClassData::ASYNC_ASYNC },
        { "datasync", s_datasync, false, ClassData::ASYNC_ASYNC },
        { "truncate", s_truncate, false, ClassData::ASYNC_ASYNC },
        { "appendFile", s_appendFile, false, ClassData::ASYNC_ASYNC },
        { "close", s_close, false, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "fd", s_get_fd, block_set, false }
    };

    static ClassData s_cd = {
        "FileHandle", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void FileHandle_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void FileHandle_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<FileHandle_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(1, 1, "fd");

    ARG_NAMED(int32_t, 0, "fd");

    hr = _new(v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t FileHandle_base::load(v8::Local<v8::Value> v, obj_ptr<FileHandle_base>& retVal)
{
    obj_ptr<FileHandle_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "fd");

    ARG_NAMED(int32_t, 0, "fd");

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void FileHandle_base::s_get_fd(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(FileHandle_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_fd(vr);

    METHOD_RETURN();
}

inline void FileHandle_base::s_chmod(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(FileHandle_base);
    ASYNC_METHOD_ENTER("FileHandle.chmod");

    METHOD_OVER_NAMED(1, 1, "mode");

    ARG_NAMED(int32_t, 0, "mode");

    if (!cb.IsEmpty())
        hr = pInst->acb_chmod(v0, cb, args);
    else
        hr = pInst->ac_chmod(v0);

    ASYNC_METHOD_VOID();
}

inline void FileHandle_base::s_stat(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stat_base> vr;

    ASYNC_METHOD_INSTANCE(FileHandle_base);
    ASYNC_METHOD_ENTER("FileHandle.stat");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_stat(cb, args);
    else
        hr = pInst->ac_stat(vr);

    ASYNC_METHOD_RETURN();
}

inline void FileHandle_base::s_read(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ReadType> vr;

    ASYNC_METHOD_INSTANCE(FileHandle_base);
    ASYNC_METHOD_ENTER("FileHandle.read");

    METHOD_OVER_NAMED(4, 1, "buffer");

    ARG_NAMED(obj_ptr<Buffer_base>, 0, "buffer");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");
    OPT_ARG_NAMED(int32_t, 2, 0, "length");
    OPT_ARG_NAMED(int32_t, 3, -1, "position");

    if (!cb.IsEmpty())
        hr = pInst->acb_read(v0.get(), v1, v2, v3, cb, args);
    else
        hr = pInst->ac_read(v0.get(), v1, v2, v3, vr);

    METHOD_OVER_NAMED(1, 1, "options");

    ARG_NAMED(obj_ptr<FileHandleReadOptions>, 0, "options");

    if (!cb.IsEmpty())
        hr = pInst->acb_read(v0, cb, args);
    else
        hr = pInst->ac_read(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void FileHandle_base::s_write(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<WriteType> vr;

    ASYNC_METHOD_INSTANCE(FileHandle_base);
    ASYNC_METHOD_ENTER("FileHandle.write");

    METHOD_OVER_NAMED(4, 1, "buffer");

    ARG_NAMED(obj_ptr<Buffer_base>, 0, "buffer");
    OPT_ARG_NAMED(int32_t, 1, 0, "offset");
    OPT_ARG_NAMED(int32_t, 2, -1, "length");
    OPT_ARG_NAMED(int32_t, 3, -1, "position");

    if (!cb.IsEmpty())
        hr = pInst->acb_write(v0.get(), v1, v2, v3, cb, args);
    else
        hr = pInst->ac_write(v0.get(), v1, v2, v3, vr);

    METHOD_OVER_NAMED(3, 1, "string");

    ARG_NAMED(exlib::string, 0, "string");
    OPT_ARG_NAMED(int32_t, 1, -1, "position");
    OPT_ARG_NAMED(exlib::string, 2, "utf8", "encoding");

    if (!cb.IsEmpty())
        hr = pInst->acb_write(v0, v1, v2, cb, args);
    else
        hr = pInst->ac_write(v0, v1, v2, vr);

    ASYNC_METHOD_RETURN();
}

inline void FileHandle_base::s_readFile(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_readFile_ret vr;

    ASYNC_METHOD_INSTANCE(FileHandle_base);
    ASYNC_METHOD_ENTER("FileHandle.readFile");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<FileHandleReadFileOptions>, 0, new FileHandleReadFileOptions(), "options");

    if (!cb.IsEmpty())
        hr = pInst->acb_readFile(v0, cb, args);
    else
        hr = pInst->ac_readFile(v0, vr);

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "options");

    if (!cb.IsEmpty())
        hr = pInst->acb_readFile(v0, cb, args);
    else
        hr = pInst->ac_readFile(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void FileHandle_base::s_writeFile(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    ASYNC_METHOD_INSTANCE(FileHandle_base);
    ASYNC_METHOD_ENTER("FileHandle.writeFile");

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_writeFile_data, 0);
    OPT_ARG_NAMED(obj_ptr<FileHandleWriteFileOptions>, 1, new FileHandleWriteFileOptions(), "opt");

    if (!cb.IsEmpty())
        hr = pInst->acb_writeFile(v0, v1, cb, args);
    else
        hr = pInst->ac_writeFile(v0, v1, vr);

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_writeFile_data, 0);
    OPT_ARG_NAMED(exlib::string, 1, "utf8", "opt");

    if (!cb.IsEmpty())
        hr = pInst->acb_writeFile(v0, v1, cb, args);
    else
        hr = pInst->ac_writeFile(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void FileHandle_base::s_utimes(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(FileHandle_base);
    ASYNC_METHOD_ENTER("FileHandle.utimes");

    METHOD_OVER_NAMED(2, 2, "mtime");

    ARG(Union_utimes_atime, 0);
    ARG(Union_utimes_mtime, 1);

    if (!cb.IsEmpty())
        hr = pInst->acb_utimes(v0, v1, cb, args);
    else
        hr = pInst->ac_utimes(v0, v1);

    ASYNC_METHOD_VOID();
}

inline void FileHandle_base::s_chown(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(FileHandle_base);
    ASYNC_METHOD_ENTER("FileHandle.chown");

    METHOD_OVER_NAMED(2, 2, "gid");

    ARG_NAMED(int32_t, 0, "uid");
    ARG_NAMED(int32_t, 1, "gid");

    if (!cb.IsEmpty())
        hr = pInst->acb_chown(v0, v1, cb, args);
    else
        hr = pInst->ac_chown(v0, v1);

    ASYNC_METHOD_VOID();
}

inline void FileHandle_base::s_sync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(FileHandle_base);
    ASYNC_METHOD_ENTER("FileHandle.sync");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = async_callback(cb, args, pInst, static_cast<result_t (FileHandle_base::*)(AsyncHandle)>(&FileHandle_base::sync));
    else
        hr = async_member(pInst, static_cast<result_t (FileHandle_base::*)(AsyncHandle)>(&FileHandle_base::sync));

    ASYNC_METHOD_VOID();
}

inline void FileHandle_base::s_datasync(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(FileHandle_base);
    ASYNC_METHOD_ENTER("FileHandle.datasync");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_datasync(cb, args);
    else
        hr = pInst->ac_datasync();

    ASYNC_METHOD_VOID();
}

inline void FileHandle_base::s_truncate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(FileHandle_base);
    ASYNC_METHOD_ENTER("FileHandle.truncate");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "len");

    if (!cb.IsEmpty())
        hr = pInst->acb_truncate(v0, cb, args);
    else
        hr = pInst->ac_truncate(v0);

    ASYNC_METHOD_VOID();
}

inline void FileHandle_base::s_appendFile(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    ASYNC_METHOD_INSTANCE(FileHandle_base);
    ASYNC_METHOD_ENTER("FileHandle.appendFile");

    METHOD_OVER_NAMED(1, 1, "data");

    ARG(Union_appendFile_data, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_appendFile(v0, cb, args);
    else
        hr = pInst->ac_appendFile(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void FileHandle_base::s_close(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(FileHandle_base);
    ASYNC_METHOD_ENTER("FileHandle.close");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_close(cb, args);
    else
        hr = pInst->ac_close();

    ASYNC_METHOD_VOID();
}

}
