/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "ZipFile.h"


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
