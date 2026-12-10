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
#include "FileHandle.inl.h"
