/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "File.h"


namespace fibjs {
inline ClassInfo& File_base::class_info()
{
    static ClassData::ClassProperty s_property[] = {
        { "name", s_get_name, block_set, false },
        { "lastModified", s_get_lastModified, block_set, false }
    };

    static ClassData s_cd = {
        "File", false, s__new, NULL,
        0, NULL, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &Blob_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void File_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void File_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<File_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(3, 2, "name");

    ARG_NAMED(v8::Local<v8::Array>, 0, "blobParts");
    ARG_NAMED(exlib::string, 1, "name");
    OPT_ARG_NAMED(obj_ptr<FileOptions>, 2, new FileOptions(), "options");

    hr = _new(v0, v1, (FileOptions*)v2, vr, args.This());

    METHOD_OVER_NAMED(3, 2, "name");

    ARG(Union_File_blobData, 0);
    ARG_NAMED(exlib::string, 1, "name");
    OPT_ARG_NAMED(obj_ptr<FileOptions>, 2, new FileOptions(), "options");

    hr = _new(v0, v1, (FileOptions*)v2, vr, args.This());

    METHOD_OVER_NAMED(1, 1, "options");

    ARG_NAMED(obj_ptr<FileInit>, 0, "options");

    hr = _new((FileInit*)v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t File_base::load(v8::Local<v8::Value> v, obj_ptr<File_base>& retVal)
{
    obj_ptr<File_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "options");

    ARG_NAMED(obj_ptr<FileInit>, 0, "options");

    hr = _new((FileInit*)v0, vr, args.This());

    LOAD_RETURN();
}

inline void File_base::s_get_name(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(File_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_name(vr);

    METHOD_RETURN();
}

inline void File_base::s_get_lastModified(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    double vr;

    METHOD_INSTANCE(File_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_lastModified(vr);

    METHOD_RETURN();
}

}
