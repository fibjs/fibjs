/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Blob.h"


namespace fibjs {
inline ClassInfo& Blob_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "slice", s_slice, false, ClassData::ASYNC_SYNC },
        { "text", s_text, false, ClassData::ASYNC_PROMISE },
        { "arrayBuffer", s_arrayBuffer, false, ClassData::ASYNC_PROMISE },
        { "bytes", s_bytes, false, ClassData::ASYNC_PROMISE }
    };

    static ClassData::ClassProperty s_property[] = {
        { "type", s_get_type, block_set, false },
        { "size", s_get_size, block_set, false }
    };

    static ClassData s_cd = {
        "Blob", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Blob_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void Blob_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Blob_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(v8::Local<v8::Array>, 0, v8::Array::New(isolate->m_isolate), "blobParts");
    OPT_ARG_NAMED(obj_ptr<BlobOptions>, 1, new BlobOptions(), "options");

    hr = _new(v0, (BlobOptions*)v1, vr, args.This());

    METHOD_OVER_NAMED(2, 1, "blobData");

    ARG(Union_Blob_blobData, 0);
    OPT_ARG_NAMED(obj_ptr<BlobOptions>, 1, new BlobOptions(), "options");

    hr = _new(v0, (BlobOptions*)v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t Blob_base::load(v8::Local<v8::Value> v, obj_ptr<Blob_base>& retVal)
{
    obj_ptr<Blob_base> vr;

    LOAD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(v8::Local<v8::Array>, 0, v8::Array::New(isolate->m_isolate), "blobParts");
    OPT_ARG_NAMED(obj_ptr<BlobOptions>, 1, new BlobOptions(), "options");

    hr = _new(v0, (BlobOptions*)v1, vr, args.This());

    METHOD_OVER_NAMED(2, 1, "blobData");

    ARG(Union_Blob_blobData, 0);
    OPT_ARG_NAMED(obj_ptr<BlobOptions>, 1, new BlobOptions(), "options");

    hr = _new(v0, (BlobOptions*)v1, vr, args.This());

    LOAD_RETURN();
}

inline void Blob_base::s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(Blob_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_type(vr);

    METHOD_RETURN();
}

inline void Blob_base::s_get_size(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Blob_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_size(vr);

    METHOD_RETURN();
}

inline void Blob_base::s_slice(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Blob_base> vr;

    METHOD_INSTANCE(Blob_base);
    METHOD_ENTER();

    METHOD_OVER(3, 0);

    OPT_ARG_NAMED(int32_t, 0, 0, "start");
    OPT_ARG_NAMED(int32_t, 1, -1, "end");
    OPT_ARG_NAMED(exlib::string, 2, "", "contentType");

    hr = pInst->slice(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void Blob_base::s_text(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    ASYNC_METHOD_INSTANCE(Blob_base);
    ASYNC_METHOD_ENTER("Blob.text");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_text(cb, args);
    else
        hr = pInst->ac_text(vr);

    ASYNC_METHOD_RETURN();
}

inline void Blob_base::s_arrayBuffer(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::shared_ptr<v8::BackingStore> vr;

    ASYNC_METHOD_INSTANCE(Blob_base);
    ASYNC_METHOD_ENTER("Blob.arrayBuffer");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_arrayBuffer(cb, args);
    else
        hr = pInst->ac_arrayBuffer(vr);

    ASYNC_METHOD_RETURN();
}

inline void Blob_base::s_bytes(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_INSTANCE(Blob_base);
    ASYNC_METHOD_ENTER("Blob.bytes");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_bytes(cb, args);
    else
        hr = pInst->ac_bytes(vr);

    ASYNC_METHOD_RETURN();
}

}
