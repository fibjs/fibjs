/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Stream.h"


namespace fibjs {
inline ClassInfo& Stream_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "read", s_read, false, ClassData::ASYNC_ASYNC },
        { "readBuffer", s_readBuffer, false, ClassData::ASYNC_ASYNC },
        { "readAll", s_readAll, false, ClassData::ASYNC_ASYNC },
        { "setEncoding", s_setEncoding, false, ClassData::ASYNC_SYNC },
        { "writeBuffer", s_writeBuffer, false, ClassData::ASYNC_ASYNC },
        { "write", s_write, false, ClassData::ASYNC_ASYNC },
        { "resume", s_resume, false, ClassData::ASYNC_SYNC },
        { "pause", s_pause, false, ClassData::ASYNC_SYNC },
        { "pipe", s_pipe, false, ClassData::ASYNC_SYNC },
        { "unpipe", s_unpipe, false, ClassData::ASYNC_SYNC },
        { "end", s_end, false, ClassData::ASYNC_ASYNC },
        { "flush", s_flush, false, ClassData::ASYNC_ASYNC },
        { "close", s_close, false, ClassData::ASYNC_ASYNC },
        { "copyTo", s_copyTo, false, ClassData::ASYNC_ASYNC },
        { "getReader", s_getReader, false, ClassData::ASYNC_SYNC },
        { "ref", s_ref, false, ClassData::ASYNC_SYNC },
        { "unref", s_unref, false, ClassData::ASYNC_SYNC },
        { "destroy", s_destroy, false, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "fd", s_get_fd, block_set, false },
        { "writable", s_get_writable, block_set, false },
        { "readable", s_get_readable, block_set, false },
        { "_readableState", s_get__readableState, block_set, false },
        { "_writableState", s_get__writableState, block_set, false },
        { "ondata", s_get_ondata, s_set_ondata, false },
        { "onclose", s_get_onclose, s_set_onclose, false },
        { "onerror", s_get_onerror, s_set_onerror, false }
    };

    static ClassData s_cd = {
        "Stream", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &EventEmitter_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Stream_base::s_get_fd(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_fd(vr);

    METHOD_RETURN();
}

inline void Stream_base::s_get_writable(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_writable(vr);

    METHOD_RETURN();
}

inline void Stream_base::s_get_readable(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_readable(vr);

    METHOD_RETURN();
}

inline void Stream_base::s_get__readableState(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get__readableState(vr);

    METHOD_RETURN();
}

inline void Stream_base::s_get__writableState(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Object> vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get__writableState(vr);

    METHOD_RETURN();
}

inline void Stream_base::s_read(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_read_ret vr;

    ASYNC_METHOD_INSTANCE(Stream_base);
    ASYNC_METHOD_ENTER("Stream.read");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, -1, "bytes");

    if (!cb.IsEmpty())
        hr = pInst->acb_read(v0, cb, args);
    else
        hr = pInst->ac_read(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Stream_base::s_readBuffer(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_INSTANCE(Stream_base);
    ASYNC_METHOD_ENTER("Stream.readBuffer");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, -1, "bytes");

    if (!cb.IsEmpty())
        hr = pInst->acb_readBuffer(v0, cb, args);
    else
        hr = pInst->ac_readBuffer(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Stream_base::s_readAll(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_INSTANCE(Stream_base);
    ASYNC_METHOD_ENTER("Stream.readAll");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_readAll(cb, args);
    else
        hr = pInst->ac_readAll(vr);

    ASYNC_METHOD_RETURN();
}

inline void Stream_base::s_setEncoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "encoding");

    ARG_NAMED(exlib::string, 0, "encoding");

    hr = pInst->setEncoding(v0, vr);

    METHOD_RETURN();
}

inline void Stream_base::s_writeBuffer(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Stream_base);
    ASYNC_METHOD_ENTER("Stream.writeBuffer");

    METHOD_OVER_NAMED(1, 1, "data");

    ARG_NAMED(obj_ptr<Buffer_base>, 0, "data");

    if (!cb.IsEmpty())
        hr = pInst->acb_writeBuffer(v0.get(), cb, args);
    else
        hr = pInst->ac_writeBuffer(v0.get());

    METHOD_OVER_NAMED(1, 1, "data");

    ARG_NAMED(exlib::string, 0, "data");

    if (!cb.IsEmpty())
        hr = pInst->acb_writeBuffer(v0, cb, args);
    else
        hr = pInst->ac_writeBuffer(v0);

    ASYNC_METHOD_VOID();
}

inline void Stream_base::s_write(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    ASYNC_METHOD_INSTANCE(Stream_base);
    ASYNC_METHOD_ENTER("Stream.write");

    METHOD_OVER_NAMED(1, 1, "data");

    ARG_NAMED(obj_ptr<Buffer_base>, 0, "data");

    if (!cb.IsEmpty())
        hr = pInst->acb_write(v0.get(), cb, args);
    else
        hr = pInst->ac_write(v0.get(), vr);

    METHOD_OVER_NAMED(2, 2, "encoding");

    ARG_NAMED(obj_ptr<Buffer_base>, 0, "data");
    ARG_NAMED(exlib::string, 1, "encoding");

    if (!cb.IsEmpty())
        hr = pInst->acb_write(v0.get(), v1, cb, args);
    else
        hr = pInst->ac_write(v0.get(), v1, vr);

    METHOD_OVER_NAMED(2, 1, "data");

    ARG_NAMED(exlib::string, 0, "data");
    OPT_ARG_NAMED(exlib::string, 1, "utf8", "encoding");

    if (!cb.IsEmpty())
        hr = pInst->acb_write(v0, v1, cb, args);
    else
        hr = pInst->ac_write(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void Stream_base::s_resume(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->resume(vr);

    METHOD_RETURN();
}

inline void Stream_base::s_pause(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->pause(vr);

    METHOD_RETURN();
}

inline void Stream_base::s_pipe(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "destination");

    ARG_NAMED(v8::Local<v8::Value>, 0, "destination");
    OPT_ARG_NAMED(obj_ptr<PipeOptions>, 1, new PipeOptions(), "options");

    hr = pInst->pipe(v0, (PipeOptions*)v1, vr);

    METHOD_RETURN();
}

inline void Stream_base::s_unpipe(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<Stream_base>, 0, NULL, "destination");

    hr = pInst->unpipe(v0.get());

    METHOD_VOID();
}

inline void Stream_base::s_end(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    ASYNC_METHOD_INSTANCE(Stream_base);
    ASYNC_METHOD_ENTER("Stream.end");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_end(cb, args);
    else
        hr = pInst->ac_end(vr);

    METHOD_OVER_NAMED(1, 1, "data");

    ARG_NAMED(obj_ptr<Buffer_base>, 0, "data");

    if (!cb.IsEmpty())
        hr = pInst->acb_end(v0.get(), cb, args);
    else
        hr = pInst->ac_end(v0.get(), vr);

    METHOD_OVER_NAMED(2, 2, "encoding");

    ARG_NAMED(obj_ptr<Buffer_base>, 0, "data");
    ARG_NAMED(exlib::string, 1, "encoding");

    if (!cb.IsEmpty())
        hr = pInst->acb_end(v0.get(), v1, cb, args);
    else
        hr = pInst->ac_end(v0.get(), v1, vr);

    METHOD_OVER_NAMED(2, 1, "data");

    ARG_NAMED(exlib::string, 0, "data");
    OPT_ARG_NAMED(exlib::string, 1, "utf8", "encoding");

    if (!cb.IsEmpty())
        hr = pInst->acb_end(v0, v1, cb, args);
    else
        hr = pInst->ac_end(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void Stream_base::s_flush(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Stream_base);
    ASYNC_METHOD_ENTER("Stream.flush");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_flush(cb, args);
    else
        hr = pInst->ac_flush();

    ASYNC_METHOD_VOID();
}

inline void Stream_base::s_close(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Stream_base);
    ASYNC_METHOD_ENTER("Stream.close");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_close(cb, args);
    else
        hr = pInst->ac_close();

    ASYNC_METHOD_VOID();
}

inline void Stream_base::s_copyTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    ASYNC_METHOD_INSTANCE(Stream_base);
    ASYNC_METHOD_ENTER("Stream.copyTo");

    METHOD_OVER_NAMED(2, 1, "stm");

    ARG_NAMED(obj_ptr<Stream_base>, 0, "stm");
    OPT_ARG_NAMED(int64_t, 1, -1, "bytes");

    if (!cb.IsEmpty())
        hr = pInst->acb_copyTo(v0.get(), v1, cb, args);
    else
        hr = pInst->ac_copyTo(v0.get(), v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void Stream_base::s_get_ondata(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("data", vr);

    METHOD_RETURN();
}

inline void Stream_base::s_set_ondata(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "ondata");

    hr = pInst->setListener("data", v0);

    METHOD_VOID();
}

inline void Stream_base::s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("close", vr);

    METHOD_RETURN();
}

inline void Stream_base::s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onclose");

    hr = pInst->setListener("close", v0);

    METHOD_VOID();
}

inline void Stream_base::s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("error", vr);

    METHOD_RETURN();
}

inline void Stream_base::s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onerror");

    hr = pInst->setListener("error", v0);

    METHOD_VOID();
}

inline void Stream_base::s_getReader(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<StreamReader_base> vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getReader(vr);

    METHOD_RETURN();
}

inline void Stream_base::s_ref(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->ref(vr);

    METHOD_RETURN();
}

inline void Stream_base::s_unref(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(Stream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->unref(vr);

    METHOD_RETURN();
}

inline void Stream_base::s_destroy(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    ASYNC_METHOD_INSTANCE(Stream_base);
    ASYNC_METHOD_ENTER("Stream.destroy");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(v8::Local<v8::Value>, 0, v8::Undefined(isolate->m_isolate), "err");

    if (!cb.IsEmpty())
        hr = pInst->acb_destroy(v0, cb, args);
    else
        hr = pInst->ac_destroy(v0, vr);

    ASYNC_METHOD_RETURN();
}

}
