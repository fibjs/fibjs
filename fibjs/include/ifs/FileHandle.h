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

class Stat_base;
class Buffer_base;
class FileHandleReadOptions;
class FileHandleReadFileOptions;
class FileHandleWriteFileOptions;

class FileHandle_base : public object_base {
    DECLARE_CLASS(FileHandle_base);

public:
    using Union_readFile_ret = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_writeFile_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_utimes_atime = std::variant<double, date_t, exlib::string>;
    using Union_utimes_mtime = std::variant<double, date_t, exlib::string>;
    using Union_appendFile_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    class ReadType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("bytesRead"), GetReturnValue(isolate, bytesRead)).Check();
            retVal->Set(context, isolate->NewStringLiteral("buffer"), GetReturnValue(isolate, buffer)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, bytesRead));
            args.push_back(GetReturnValue(isolate, buffer));
        }

    public:
        int32_t bytesRead;
        obj_ptr<Buffer_base> buffer;
    };
    class WriteType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("bytesWritten"), GetReturnValue(isolate, bytesWritten)).Check();
            retVal->Set(context, isolate->NewStringLiteral("buffer"), GetReturnValue(isolate, buffer)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, bytesWritten));
            args.push_back(GetReturnValue(isolate, buffer));
        }

    public:
        int32_t bytesWritten;
        obj_ptr<Buffer_base> buffer;
    };

public:
    // FileHandle_base
    static result_t _new(int32_t fd, obj_ptr<FileHandle_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_fd(int32_t& retVal) = 0;
    virtual result_t chmod(int32_t mode, AsyncHandle ac) = 0;
    virtual result_t stat(obj_ptr<Stat_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t read(Buffer_base* buffer, int32_t offset, int32_t length, int32_t position, obj_ptr<ReadType>& retVal, AsyncHandle ac) = 0;
    virtual result_t read(FileHandleReadOptions* options, obj_ptr<ReadType>& retVal, AsyncHandle ac) = 0;
    virtual result_t write(Buffer_base* buffer, int32_t offset, int32_t length, int32_t position, obj_ptr<WriteType>& retVal, AsyncHandle ac) = 0;
    virtual result_t write(exlib::string string, int32_t position, exlib::string encoding, obj_ptr<WriteType>& retVal, AsyncHandle ac) = 0;
    virtual result_t readFile(FileHandleReadFileOptions* options, Union_readFile_ret& retVal, AsyncHandle ac) = 0;
    virtual result_t readFile(exlib::string options, Union_readFile_ret& retVal, AsyncHandle ac) = 0;
    virtual result_t writeFile(Union_writeFile_data data, FileHandleWriteFileOptions* opt, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t writeFile(Union_writeFile_data data, exlib::string opt, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t utimes(Union_utimes_atime atime, Union_utimes_mtime mtime, AsyncHandle ac) = 0;
    virtual result_t chown(int32_t uid, int32_t gid, AsyncHandle ac) = 0;
    virtual result_t sync(AsyncHandle ac) = 0;
    virtual result_t datasync(AsyncHandle ac) = 0;
    virtual result_t truncate(int32_t len, AsyncHandle ac) = 0;
    virtual result_t appendFile(Union_appendFile_data data, int32_t& retVal, AsyncHandle ac) = 0;
    virtual result_t close(AsyncHandle ac) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<FileHandle_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_fd(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_chmod(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_stat(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_read(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_write(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_writeFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_utimes(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_chown(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_sync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_datasync(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_truncate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_appendFile(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBER1(FileHandle_base, chmod, int32_t);
    ASYNC_MEMBERVALUE1(FileHandle_base, stat, obj_ptr<Stat_base>);
    ASYNC_MEMBERVALUE5(FileHandle_base, read, Buffer_base*, int32_t, int32_t, int32_t, obj_ptr<ReadType>);
    ASYNC_MEMBERVALUE2(FileHandle_base, read, obj_ptr<FileHandleReadOptions>, obj_ptr<ReadType>);
    ASYNC_MEMBERVALUE5(FileHandle_base, write, Buffer_base*, int32_t, int32_t, int32_t, obj_ptr<WriteType>);
    ASYNC_MEMBERVALUE4(FileHandle_base, write, exlib::string, int32_t, exlib::string, obj_ptr<WriteType>);
    ASYNC_MEMBERVALUE2(FileHandle_base, readFile, obj_ptr<FileHandleReadFileOptions>, Union_readFile_ret);
    ASYNC_MEMBERVALUE2(FileHandle_base, readFile, exlib::string, Union_readFile_ret);
    ASYNC_MEMBERVALUE3(FileHandle_base, writeFile, Union_writeFile_data, obj_ptr<FileHandleWriteFileOptions>, int32_t);
    ASYNC_MEMBERVALUE3(FileHandle_base, writeFile, Union_writeFile_data, exlib::string, int32_t);
    ASYNC_MEMBER2(FileHandle_base, utimes, Union_utimes_atime, Union_utimes_mtime);
    ASYNC_MEMBER2(FileHandle_base, chown, int32_t, int32_t);
    ASYNC_MEMBER0(FileHandle_base, sync);
    ASYNC_MEMBER0(FileHandle_base, datasync);
    ASYNC_MEMBER1(FileHandle_base, truncate, int32_t);
    ASYNC_MEMBERVALUE2(FileHandle_base, appendFile, Union_appendFile_data, int32_t);
    ASYNC_MEMBER0(FileHandle_base, close);
};
}

#include "ifs/Stat.h"
#include "ifs/Buffer.h"
#include "ifs/FileHandleReadOptions.h"
#include "ifs/FileHandleReadFileOptions.h"
#include "ifs/FileHandleWriteFileOptions.h"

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
        hr = pInst->acb_sync(cb, args);
    else
        hr = pInst->ac_sync();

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
