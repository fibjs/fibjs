/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "FormData.h"


namespace fibjs {
inline ClassInfo& FormData_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "append", s_append, false, ClassData::ASYNC_SYNC },
        { "set", s_set, false, ClassData::ASYNC_SYNC },
        { "encode", s_encode, false, ClassData::ASYNC_SYNC }
    };

    static ClassData s_cd = {
        "FormData", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, 0, NULL, 0, NULL, NULL, NULL,
        &HttpCollection_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void FormData_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void FormData_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<FormData_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    METHOD_OVER_NAMED(2, 2, "boundary");

    ARG_NAMED(obj_ptr<Buffer_base>, 0, "init");
    ARG_NAMED(exlib::string, 1, "boundary");

    hr = _new(v0.get(), v1, vr, args.This());

    METHOD_OVER_NAMED(2, 1, "init");

    ARG_NAMED(obj_ptr<Blob_base>, 0, "init");
    OPT_ARG_NAMED(exlib::string, 1, "", "boundary");

    hr = _new(v0.get(), v1, vr, args.This());

    METHOD_OVER_NAMED(1, 1, "init");

    ARG(Union_FormData_init, 0);

    hr = _new(v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t FormData_base::load(v8::Local<v8::Value> v, obj_ptr<FormData_base>& retVal)
{
    obj_ptr<FormData_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(2, 1, "init");

    ARG_NAMED(obj_ptr<Blob_base>, 0, "init");
    OPT_ARG_NAMED(exlib::string, 1, "", "boundary");

    hr = _new(v0.get(), v1, vr, args.This());

    METHOD_OVER_NAMED(1, 1, "init");

    ARG(Union_FormData_init_load, 0);

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void FormData_base::s_append(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(FormData_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "value");

    ARG_NAMED(exlib::string, 0, "name");
    ARG_NAMED(obj_ptr<Blob_base>, 1, "value");

    hr = pInst->append(v0, v1.get());

    METHOD_OVER_NAMED(3, 3, "filename");

    ARG_NAMED(exlib::string, 0, "name");
    ARG_NAMED(Variant, 1, "value");
    ARG_NAMED(exlib::string, 2, "filename");

    hr = pInst->append(v0, v1, v2);

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(ValueMap, 0, "map");

    hr = pInst->append(v0);

    METHOD_OVER_NAMED(2, 2, "value");

    ARG_NAMED(exlib::string, 0, "name");
    ARG(Union_append_value, 1);

    hr = pInst->append(v0, v1);

    METHOD_OVER_NAMED(1, 1, "entries");

    ARG_NAMED(v8::Local<v8::Array>, 0, "entries");

    hr = pInst->append(v0);

    METHOD_VOID();
}

inline void FormData_base::s_set(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(FormData_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "value");

    ARG_NAMED(exlib::string, 0, "name");
    ARG_NAMED(obj_ptr<Blob_base>, 1, "value");

    hr = pInst->set(v0, v1.get());

    METHOD_OVER_NAMED(3, 3, "filename");

    ARG_NAMED(exlib::string, 0, "name");
    ARG_NAMED(Variant, 1, "value");
    ARG_NAMED(exlib::string, 2, "filename");

    hr = pInst->set(v0, v1, v2);

    METHOD_OVER_NAMED(1, 1, "map");

    ARG_NAMED(ValueMap, 0, "map");

    hr = pInst->set(v0);

    METHOD_OVER_NAMED(2, 2, "value");

    ARG_NAMED(exlib::string, 0, "name");
    ARG(Union_set_value, 1);

    hr = pInst->set(v0, v1);

    METHOD_VOID();
}

inline void FormData_base::s_encode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Blob_base> vr;

    METHOD_INSTANCE(FormData_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "application/x-www-form-urlencoded", "type");

    hr = pInst->encode(v0, vr);

    METHOD_RETURN();
}

}
