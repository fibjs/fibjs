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

namespace fibjs {
inline ClassInfo& ZipFile_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "namelist", s_namelist, false, ClassData::ASYNC_ASYNC },
        { "infolist", s_infolist, false, ClassData::ASYNC_ASYNC },
        { "getinfo", s_getinfo, false, ClassData::ASYNC_ASYNC },
        { "read", s_read, false, ClassData::ASYNC_ASYNC },
        { "readAll", s_readAll, false, ClassData::ASYNC_ASYNC },
        { "extract", s_extract, false, ClassData::ASYNC_ASYNC },
        { "extractAll", s_extractAll, false, ClassData::ASYNC_ASYNC },
        { "write", s_write, false, ClassData::ASYNC_ASYNC },
        { "close", s_close, false, ClassData::ASYNC_ASYNC }
    };

    static ClassData s_cd = {
        "ZipFile", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void ZipFile_base::s_namelist(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    ASYNC_METHOD_INSTANCE(ZipFile_base);
    ASYNC_METHOD_ENTER("ZipFile.namelist");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_namelist(cb, args);
    else
        hr = pInst->ac_namelist(vr);

    ASYNC_METHOD_RETURN();
}

inline void ZipFile_base::s_infolist(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<InfolistType>> vr;

    ASYNC_METHOD_INSTANCE(ZipFile_base);
    ASYNC_METHOD_ENTER("ZipFile.infolist");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_infolist(cb, args);
    else
        hr = pInst->ac_infolist(vr);

    ASYNC_METHOD_RETURN();
}

inline void ZipFile_base::s_getinfo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<GetinfoType> vr;

    ASYNC_METHOD_INSTANCE(ZipFile_base);
    ASYNC_METHOD_ENTER("ZipFile.getinfo");

    METHOD_OVER_NAMED(1, 1, "member");

    ARG_NAMED(exlib::string, 0, "member");

    if (!cb.IsEmpty())
        hr = pInst->acb_getinfo(v0, cb, args);
    else
        hr = pInst->ac_getinfo(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void ZipFile_base::s_read(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_INSTANCE(ZipFile_base);
    ASYNC_METHOD_ENTER("ZipFile.read");

    METHOD_OVER_NAMED(2, 1, "member");

    ARG_NAMED(exlib::string, 0, "member");
    OPT_ARG_NAMED(exlib::string, 1, "", "password");

    if (!cb.IsEmpty())
        hr = pInst->acb_read(v0, v1, cb, args);
    else
        hr = pInst->ac_read(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void ZipFile_base::s_readAll(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<ReadAllType>> vr;

    ASYNC_METHOD_INSTANCE(ZipFile_base);
    ASYNC_METHOD_ENTER("ZipFile.readAll");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "password");

    if (!cb.IsEmpty())
        hr = pInst->acb_readAll(v0, cb, args);
    else
        hr = pInst->ac_readAll(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void ZipFile_base::s_extract(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(ZipFile_base);
    ASYNC_METHOD_ENTER("ZipFile.extract");

    METHOD_OVER_NAMED(3, 2, "strm");

    ARG_NAMED(exlib::string, 0, "member");
    ARG_NAMED(obj_ptr<SeekableStream_base>, 1, "strm");
    OPT_ARG_NAMED(exlib::string, 2, "", "password");

    if (!cb.IsEmpty())
        hr = pInst->acb_extract(v0, v1.get(), v2, cb, args);
    else
        hr = pInst->ac_extract(v0, v1.get(), v2);

    METHOD_OVER_NAMED(3, 2, "path");

    ARG_NAMED(exlib::string, 0, "member");
    ARG_NAMED(exlib::string, 1, "path");
    OPT_ARG_NAMED(exlib::string, 2, "", "password");

    if (!cb.IsEmpty())
        hr = pInst->acb_extract(v0, v1, v2, cb, args);
    else
        hr = pInst->ac_extract(v0, v1, v2);

    ASYNC_METHOD_VOID();
}

inline void ZipFile_base::s_extractAll(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(ZipFile_base);
    ASYNC_METHOD_ENTER("ZipFile.extractAll");

    METHOD_OVER_NAMED(2, 1, "path");

    ARG_NAMED(exlib::string, 0, "path");
    OPT_ARG_NAMED(exlib::string, 1, "", "password");

    if (!cb.IsEmpty())
        hr = pInst->acb_extractAll(v0, v1, cb, args);
    else
        hr = pInst->ac_extractAll(v0, v1);

    ASYNC_METHOD_VOID();
}

inline void ZipFile_base::s_write(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(ZipFile_base);
    ASYNC_METHOD_ENTER("ZipFile.write");

    METHOD_OVER_NAMED(3, 2, "inZipName");

    ARG_NAMED(obj_ptr<Buffer_base>, 0, "data");
    ARG_NAMED(exlib::string, 1, "inZipName");
    OPT_ARG_NAMED(exlib::string, 2, "", "password");

    if (!cb.IsEmpty())
        hr = pInst->acb_write(v0.get(), v1, v2, cb, args);
    else
        hr = pInst->ac_write(v0.get(), v1, v2);

    METHOD_OVER_NAMED(3, 2, "inZipName");

    ARG_NAMED(obj_ptr<SeekableStream_base>, 0, "strm");
    ARG_NAMED(exlib::string, 1, "inZipName");
    OPT_ARG_NAMED(exlib::string, 2, "", "password");

    if (!cb.IsEmpty())
        hr = pInst->acb_write(v0.get(), v1, v2, cb, args);
    else
        hr = pInst->ac_write(v0.get(), v1, v2);

    METHOD_OVER_NAMED(3, 2, "inZipName");

    ARG_NAMED(exlib::string, 0, "filename");
    ARG_NAMED(exlib::string, 1, "inZipName");
    OPT_ARG_NAMED(exlib::string, 2, "", "password");

    if (!cb.IsEmpty())
        hr = pInst->acb_write(v0, v1, v2, cb, args);
    else
        hr = pInst->ac_write(v0, v1, v2);

    ASYNC_METHOD_VOID();
}

inline void ZipFile_base::s_close(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(ZipFile_base);
    ASYNC_METHOD_ENTER("ZipFile.close");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_close(cb, args);
    else
        hr = pInst->ac_close();

    ASYNC_METHOD_VOID();
}
}
