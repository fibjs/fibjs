/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Digest.h"


namespace fibjs {
inline ClassInfo& Digest_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "update", s_update, false, ClassData::ASYNC_SYNC },
        { "digest", s_digest, false, ClassData::ASYNC_SYNC },
        { "write", s_write, false, ClassData::ASYNC_SYNC },
        { "end", s_end, false, ClassData::ASYNC_SYNC },
        { "read", s_read, false, ClassData::ASYNC_SYNC },
        { "setEncoding", s_setEncoding, false, ClassData::ASYNC_SYNC },
        { "pipe", s_pipe, false, ClassData::ASYNC_SYNC },
        { "destroy", s_destroy, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "size", s_get_size, block_set, false },
        { "writable", s_get_writable, block_set, false },
        { "readable", s_get_readable, block_set, false },
        { "_readableState", s_get__readableState, block_set, false },
        { "_writableState", s_get__writableState, block_set, false }
    };

    static ClassData s_cd = {
        "Digest", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &EventEmitter_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Digest_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void Digest_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Digest_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(1, 1, "algorithm");

    ARG_NAMED(exlib::string, 0, "algorithm");

    hr = _new(v0, vr, args.This());

    METHOD_OVER_NAMED(2, 2, "key");

    ARG_NAMED(exlib::string, 0, "algorithm");
    ARG(Union_Digest_key, 1);

    hr = _new(v0, v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t Digest_base::load(v8::Local<v8::Value> v, obj_ptr<Digest_base>& retVal)
{
    obj_ptr<Digest_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "algorithm");

    ARG_NAMED(exlib::string, 0, "algorithm");

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void Digest_base::s_update(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Digest_base> vr;

    METHOD_INSTANCE(Digest_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_update_data, 0);
    OPT_ARG_NAMED(exlib::string, 1, "utf8", "codec");

    hr = pInst->update(v0, v1, vr);

    METHOD_RETURN();
}

inline void Digest_base::s_digest(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_digest_ret vr;

    METHOD_INSTANCE(Digest_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "buffer", "codec");

    hr = pInst->digest(v0, vr);

    METHOD_RETURN();
}

inline void Digest_base::s_get_size(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Digest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_size(vr);

    METHOD_RETURN();
}

inline void Digest_base::s_write(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Digest_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_write_data, 0);
    OPT_ARG_NAMED(exlib::string, 1, "utf8", "encoding");

    hr = pInst->write(v0, v1, vr);

    METHOD_RETURN();
}

inline void Digest_base::s_end(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Digest_base> vr;

    METHOD_INSTANCE(Digest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->end(vr);

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_end_data, 0);
    OPT_ARG_NAMED(exlib::string, 1, "utf8", "encoding");

    hr = pInst->end(v0, v1, vr);

    METHOD_RETURN();
}

inline void Digest_base::s_read(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_read_ret vr;

    METHOD_INSTANCE(Digest_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, -1, "size");

    hr = pInst->read(v0, vr);

    METHOD_RETURN();
}

inline void Digest_base::s_setEncoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Digest_base> vr;

    METHOD_INSTANCE(Digest_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "encoding");

    ARG_NAMED(exlib::string, 0, "encoding");

    hr = pInst->setEncoding(v0, vr);

    METHOD_RETURN();
}

inline void Digest_base::s_pipe(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(Digest_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "destination");

    ARG_NAMED(v8::Local<v8::Value>, 0, "destination");
    OPT_ARG_NAMED(obj_ptr<PipeOptions>, 1, new PipeOptions(), "options");

    hr = pInst->pipe(v0, (PipeOptions*)v1, vr);

    METHOD_RETURN();
}

inline void Digest_base::s_get_writable(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Digest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_writable(vr);

    METHOD_RETURN();
}

inline void Digest_base::s_get_readable(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Digest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_readable(vr);

    METHOD_RETURN();
}

inline void Digest_base::s_get__readableState(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(Digest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get__readableState(vr);

    METHOD_RETURN();
}

inline void Digest_base::s_get__writableState(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(Digest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get__writableState(vr);

    METHOD_RETURN();
}

inline void Digest_base::s_destroy(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Digest_base> vr;

    METHOD_INSTANCE(Digest_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(v8::Local<v8::Value>, 0, v8::Undefined(isolate->m_isolate), "err");

    hr = pInst->destroy(v0, vr);

    METHOD_RETURN();
}

}
