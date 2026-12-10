/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "BufferedStream.h"


namespace fibjs {
inline ClassInfo& BufferedStream_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "readText", s_readText, false, ClassData::ASYNC_ASYNC },
        { "readLine", s_readLine, false, ClassData::ASYNC_ASYNC },
        { "readLines", s_readLines, false, ClassData::ASYNC_SYNC },
        { "readUntil", s_readUntil, false, ClassData::ASYNC_ASYNC },
        { "writeText", s_writeText, false, ClassData::ASYNC_ASYNC },
        { "writeLine", s_writeLine, false, ClassData::ASYNC_ASYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "stream", s_get_stream, block_set, false },
        { "charset", s_get_charset, s_set_charset, false },
        { "EOL", s_get_EOL, s_set_EOL, false }
    };

    static ClassData s_cd = {
        "BufferedStream", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &Stream_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void BufferedStream_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void BufferedStream_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<BufferedStream_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(1, 1, "stm");

    ARG_NAMED(obj_ptr<Stream_base>, 0, "stm");

    hr = _new(v0.get(), vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t BufferedStream_base::load(v8::Local<v8::Value> v, obj_ptr<BufferedStream_base>& retVal)
{
    obj_ptr<BufferedStream_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "stm");

    ARG_NAMED(obj_ptr<Stream_base>, 0, "stm");

    hr = _new(v0.get(), vr, args.This());

    LOAD_RETURN();
}

inline void BufferedStream_base::s_readText(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    ASYNC_METHOD_INSTANCE(BufferedStream_base);
    ASYNC_METHOD_ENTER("BufferedStream.readText");

    METHOD_OVER_NAMED(1, 1, "size");

    ARG_NAMED(int32_t, 0, "size");

    if (!cb.IsEmpty())
        hr = pInst->acb_readText(v0, cb, args);
    else
        hr = pInst->ac_readText(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void BufferedStream_base::s_readLine(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    ASYNC_METHOD_INSTANCE(BufferedStream_base);
    ASYNC_METHOD_ENTER("BufferedStream.readLine");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, -1, "maxlen");

    if (!cb.IsEmpty())
        hr = pInst->acb_readLine(v0, cb, args);
    else
        hr = pInst->ac_readLine(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void BufferedStream_base::s_readLines(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_INSTANCE(BufferedStream_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, -1, "maxlines");

    hr = pInst->readLines(v0, vr);

    METHOD_RETURN();
}

inline void BufferedStream_base::s_readUntil(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    ASYNC_METHOD_INSTANCE(BufferedStream_base);
    ASYNC_METHOD_ENTER("BufferedStream.readUntil");

    METHOD_OVER_NAMED(2, 1, "mk");

    ARG_NAMED(exlib::string, 0, "mk");
    OPT_ARG_NAMED(int32_t, 1, -1, "maxlen");

    if (!cb.IsEmpty())
        hr = pInst->acb_readUntil(v0, v1, cb, args);
    else
        hr = pInst->ac_readUntil(v0, v1, vr);

    ASYNC_METHOD_RETURN();
}

inline void BufferedStream_base::s_writeText(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    ASYNC_METHOD_INSTANCE(BufferedStream_base);
    ASYNC_METHOD_ENTER("BufferedStream.writeText");

    METHOD_OVER_NAMED(1, 1, "txt");

    ARG_NAMED(exlib::string, 0, "txt");

    if (!cb.IsEmpty())
        hr = pInst->acb_writeText(v0, cb, args);
    else
        hr = pInst->ac_writeText(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void BufferedStream_base::s_writeLine(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    ASYNC_METHOD_INSTANCE(BufferedStream_base);
    ASYNC_METHOD_ENTER("BufferedStream.writeLine");

    METHOD_OVER_NAMED(1, 1, "txt");

    ARG_NAMED(exlib::string, 0, "txt");

    if (!cb.IsEmpty())
        hr = pInst->acb_writeLine(v0, cb, args);
    else
        hr = pInst->ac_writeLine(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void BufferedStream_base::s_get_stream(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(BufferedStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_stream(vr);

    METHOD_RETURN();
}

inline void BufferedStream_base::s_get_charset(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(BufferedStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_charset(vr);

    METHOD_RETURN();
}

inline void BufferedStream_base::s_set_charset(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(BufferedStream_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "charset");

    hr = pInst->set_charset(v0);

    METHOD_VOID();
}

inline void BufferedStream_base::s_get_EOL(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(BufferedStream_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_EOL(vr);

    METHOD_RETURN();
}

inline void BufferedStream_base::s_set_EOL(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(BufferedStream_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "EOL");

    hr = pInst->set_EOL(v0);

    METHOD_VOID();
}

}
