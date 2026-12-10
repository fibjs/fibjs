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
class SeekableStream_base;

class ZipFile_base : public object_base {
    DECLARE_CLASS(ZipFile_base);

public:
    class InfolistType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("filename"), GetReturnValue(isolate, filename)).Check();
            retVal->Set(context, isolate->NewStringLiteral("date"), GetReturnValue(isolate, date)).Check();
            retVal->Set(context, isolate->NewStringLiteral("compress_type"), GetReturnValue(isolate, compress_type)).Check();
            retVal->Set(context, isolate->NewStringLiteral("compress_size"), GetReturnValue(isolate, compress_size)).Check();
            retVal->Set(context, isolate->NewStringLiteral("file_size"), GetReturnValue(isolate, file_size)).Check();
            retVal->Set(context, isolate->NewStringLiteral("password"), GetReturnValue(isolate, password)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, filename));
            args.push_back(GetReturnValue(isolate, date));
            args.push_back(GetReturnValue(isolate, compress_type));
            args.push_back(GetReturnValue(isolate, compress_size));
            args.push_back(GetReturnValue(isolate, file_size));
            args.push_back(GetReturnValue(isolate, password));
        }

    public:
        exlib::string filename;
        date_t date;
        exlib::string compress_type;
        int64_t compress_size;
        int64_t file_size;
        bool password;
    };
    class GetinfoType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("filename"), GetReturnValue(isolate, filename)).Check();
            retVal->Set(context, isolate->NewStringLiteral("date"), GetReturnValue(isolate, date)).Check();
            retVal->Set(context, isolate->NewStringLiteral("compress_type"), GetReturnValue(isolate, compress_type)).Check();
            retVal->Set(context, isolate->NewStringLiteral("compress_size"), GetReturnValue(isolate, compress_size)).Check();
            retVal->Set(context, isolate->NewStringLiteral("file_size"), GetReturnValue(isolate, file_size)).Check();
            retVal->Set(context, isolate->NewStringLiteral("password"), GetReturnValue(isolate, password)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, filename));
            args.push_back(GetReturnValue(isolate, date));
            args.push_back(GetReturnValue(isolate, compress_type));
            args.push_back(GetReturnValue(isolate, compress_size));
            args.push_back(GetReturnValue(isolate, file_size));
            args.push_back(GetReturnValue(isolate, password));
        }

    public:
        exlib::string filename;
        date_t date;
        exlib::string compress_type;
        int64_t compress_size;
        int64_t file_size;
        bool password;
    };
    class ReadAllType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("filename"), GetReturnValue(isolate, filename)).Check();
            retVal->Set(context, isolate->NewStringLiteral("date"), GetReturnValue(isolate, date)).Check();
            retVal->Set(context, isolate->NewStringLiteral("compress_type"), GetReturnValue(isolate, compress_type)).Check();
            retVal->Set(context, isolate->NewStringLiteral("compress_size"), GetReturnValue(isolate, compress_size)).Check();
            retVal->Set(context, isolate->NewStringLiteral("file_size"), GetReturnValue(isolate, file_size)).Check();
            retVal->Set(context, isolate->NewStringLiteral("password"), GetReturnValue(isolate, password)).Check();
            retVal->Set(context, isolate->NewStringLiteral("data"), GetReturnValue(isolate, data)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, filename));
            args.push_back(GetReturnValue(isolate, date));
            args.push_back(GetReturnValue(isolate, compress_type));
            args.push_back(GetReturnValue(isolate, compress_size));
            args.push_back(GetReturnValue(isolate, file_size));
            args.push_back(GetReturnValue(isolate, password));
            args.push_back(GetReturnValue(isolate, data));
        }

    public:
        exlib::string filename;
        date_t date;
        exlib::string compress_type;
        int64_t compress_size;
        int64_t file_size;
        bool password;
        obj_ptr<Buffer_base> data;
    };

public:
    // ZipFile_base
    virtual result_t namelist(std::vector<exlib::string>& retVal, AsyncHandle ac) = 0;
    virtual result_t infolist(std::vector<obj_ptr<InfolistType>>& retVal, AsyncHandle ac) = 0;
    virtual result_t getinfo(exlib::string member, obj_ptr<GetinfoType>& retVal, AsyncHandle ac) = 0;
    virtual result_t read(exlib::string member, exlib::string password, obj_ptr<Buffer_base>& retVal, AsyncHandle ac) = 0;
    virtual result_t readAll(exlib::string password, std::vector<obj_ptr<ReadAllType>>& retVal, AsyncHandle ac) = 0;
    virtual result_t extract(exlib::string member, SeekableStream_base* strm, exlib::string password, AsyncHandle ac) = 0;
    virtual result_t extract(exlib::string member, exlib::string path, exlib::string password, AsyncHandle ac) = 0;
    virtual result_t extractAll(exlib::string path, exlib::string password, AsyncHandle ac) = 0;
    virtual result_t write(Buffer_base* data, exlib::string inZipName, exlib::string password, AsyncHandle ac) = 0;
    virtual result_t write(SeekableStream_base* strm, exlib::string inZipName, exlib::string password, AsyncHandle ac) = 0;
    virtual result_t write(exlib::string filename, exlib::string inZipName, exlib::string password, AsyncHandle ac) = 0;
    virtual result_t close(AsyncHandle ac) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<ZipFile_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_namelist(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_infolist(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_getinfo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_read(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_readAll(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_extract(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_extractAll(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_write(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_close(const v8::FunctionCallbackInfo<v8::Value>& args);

public:
    ASYNC_MEMBERVALUE1(ZipFile_base, namelist, std::vector<exlib::string>);
    ASYNC_MEMBERVALUE1(ZipFile_base, infolist, std::vector<obj_ptr<InfolistType>>);
    ASYNC_MEMBERVALUE2(ZipFile_base, getinfo, exlib::string, obj_ptr<GetinfoType>);
    ASYNC_MEMBERVALUE3(ZipFile_base, read, exlib::string, exlib::string, obj_ptr<Buffer_base>);
    ASYNC_MEMBERVALUE2(ZipFile_base, readAll, exlib::string, std::vector<obj_ptr<ReadAllType>>);
    ASYNC_MEMBER3(ZipFile_base, extract, exlib::string, SeekableStream_base*, exlib::string);
    ASYNC_MEMBER3(ZipFile_base, extract, exlib::string, exlib::string, exlib::string);
    ASYNC_MEMBER2(ZipFile_base, extractAll, exlib::string, exlib::string);
    ASYNC_MEMBER3(ZipFile_base, write, Buffer_base*, exlib::string, exlib::string);
    ASYNC_MEMBER3(ZipFile_base, write, SeekableStream_base*, exlib::string, exlib::string);
    ASYNC_MEMBER3(ZipFile_base, write, exlib::string, exlib::string, exlib::string);
    ASYNC_MEMBER0(ZipFile_base, close);
};
}

#include "ifs/Buffer.h"
#include "ifs/SeekableStream.h"
#include "ZipFile.inl.h"
