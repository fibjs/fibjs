/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "Message.h"


namespace fibjs {
class Options_Message_sendTo_options : public obj_base {
public:
    LOAD_OPTIONS(Options_Message_sendTo_options, (header_only)(content_length));

public:
    std::optional<bool> header_only = false;
    std::optional<bool> content_length;
};

class Options_Message_readFrom_options : public obj_base {
public:
    LOAD_OPTIONS(Options_Message_readFrom_options, (header_only));

public:
    std::optional<bool> header_only = false;
};

inline ClassInfo& Message_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "read", s_read, false, ClassData::ASYNC_ASYNC },
        { "readAll", s_readAll, false, ClassData::ASYNC_ASYNC },
        { "setEncoding", s_setEncoding, false, ClassData::ASYNC_SYNC },
        { "write", s_write, false, ClassData::ASYNC_ASYNC },
        { "text", s_text, false, ClassData::ASYNC_ASYNC },
        { "arrayBuffer", s_arrayBuffer, false, ClassData::ASYNC_ASYNC },
        { "blob", s_blob, false, ClassData::ASYNC_ASYNC },
        { "bytes", s_bytes, false, ClassData::ASYNC_ASYNC },
        { "json", s_json, false, ClassData::ASYNC_ASYNC },
        { "pack", s_pack, false, ClassData::ASYNC_ASYNC },
        { "end", s_end, false, ClassData::ASYNC_ASYNC },
        { "isEnded", s_isEnded, false, ClassData::ASYNC_SYNC },
        { "clear", s_clear, false, ClassData::ASYNC_SYNC },
        { "sendTo", s_sendTo, false, ClassData::ASYNC_ASYNC },
        { "readFrom", s_readFrom, false, ClassData::ASYNC_ASYNC },
        { "clone", s_clone, false, ClassData::ASYNC_SYNC },
        { "resume", s_resume, false, ClassData::ASYNC_SYNC },
        { "pause", s_pause, false, ClassData::ASYNC_SYNC },
        { "pipe", s_pipe, false, ClassData::ASYNC_SYNC },
        { "unpipe", s_unpipe, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "sent", s_get_sent, block_set, false },
        { "value", s_get_value, s_set_value, false },
        { "params", s_get_params, block_set, false },
        { "type", s_get_type, s_set_type, false },
        { "body", s_get_body, s_set_body, false },
        { "bodyUsed", s_get_bodyUsed, block_set, false },
        { "length", s_get_length, block_set, false },
        { "stream", s_get_stream, block_set, false },
        { "lastError", s_get_lastError, s_set_lastError, false },
        { "ondata", s_get_ondata, s_set_ondata, false },
        { "onclose", s_get_onclose, s_set_onclose, false },
        { "onerror", s_get_onerror, s_set_onerror, false }
    };

    static ClassData::ClassConst s_const[] = {
        { "TEXT", ClassData::CONST_Integer, { .intValue = C_TEXT } },
        { "BINARY", ClassData::CONST_Integer, { .intValue = C_BINARY } }
    };

    static ClassData s_cd = {
        "Message", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, ARRAYSIZE(s_const), s_const, NULL, NULL,
        &EventEmitter_base::class_info(),
        true
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void Message_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void Message_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Message_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(0, 0);

    hr = _new(vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t Message_base::load(v8::Local<v8::Value> v, obj_ptr<Message_base>& retVal)
{
    return result_t::type_mismatch();
}

inline void Message_base::s_get_sent(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_sent(vr);

    METHOD_RETURN();
}

inline void Message_base::s_get_value(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_value(vr);

    METHOD_RETURN();
}

inline void Message_base::s_set_value(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "value");

    hr = pInst->set_value(v0);

    METHOD_VOID();
}

inline void Message_base::s_get_params(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<NArray> vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_params(vr);

    METHOD_RETURN();
}

inline void Message_base::s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_type(vr);

    METHOD_RETURN();
}

inline void Message_base::s_set_type(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(int32_t, 0, "type");

    hr = pInst->set_type(v0);

    METHOD_VOID();
}

inline void Message_base::s_get_body(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_body(vr);

    METHOD_RETURN();
}

inline void Message_base::s_set_body(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(obj_ptr<Stream_base>, 0, "body");

    hr = pInst->set_body(v0);

    METHOD_VOID();
}

inline void Message_base::s_get_bodyUsed(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_bodyUsed(vr);

    METHOD_RETURN();
}

inline void Message_base::s_read(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_INSTANCE(Message_base);
    ASYNC_METHOD_ENTER("Message.read");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(int32_t, 0, -1, "bytes");

    if (!cb.IsEmpty())
        hr = pInst->acb_read(v0, cb, args);
    else
        hr = pInst->ac_read(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Message_base::s_readAll(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_INSTANCE(Message_base);
    ASYNC_METHOD_ENTER("Message.readAll");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_readAll(cb, args);
    else
        hr = pInst->ac_readAll(vr);

    ASYNC_METHOD_RETURN();
}

inline void Message_base::s_setEncoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Message_base> vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "encoding");

    ARG_NAMED(exlib::string, 0, "encoding");

    hr = pInst->setEncoding(v0, vr);

    METHOD_RETURN();
}

inline void Message_base::s_write(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    ASYNC_METHOD_INSTANCE(Message_base);
    ASYNC_METHOD_ENTER("Message.write");

    METHOD_OVER_NAMED(1, 1, "data");

    ARG(Union_write_data, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_write(v0, cb, args);
    else
        hr = pInst->ac_write(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Message_base::s_text(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    ASYNC_METHOD_INSTANCE(Message_base);
    ASYNC_METHOD_ENTER("Message.text");

    METHOD_OVER_NAMED(1, 1, "data");

    ARG_NAMED(exlib::string, 0, "data");

    if (!cb.IsEmpty())
        hr = async_callback(cb, args, pInst, static_cast<result_t (Message_base::*)(exlib::string, AsyncHandle)>(&Message_base::text), v0);
    else
        hr = async_member(pInst, static_cast<result_t (Message_base::*)(exlib::string, AsyncHandle)>(&Message_base::text), v0);

    if (hr.ok())
        hr = result_t::return_undefined();

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = async_callback_value<exlib::string>(cb, args, pInst, static_cast<result_t (Message_base::*)(exlib::string&, AsyncHandle)>(&Message_base::text));
    else
        hr = async_member_value(pInst, static_cast<result_t (Message_base::*)(exlib::string&, AsyncHandle)>(&Message_base::text), vr);

    ASYNC_METHOD_RETURN();
}

inline void Message_base::s_arrayBuffer(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::shared_ptr<v8::BackingStore> vr;

    ASYNC_METHOD_INSTANCE(Message_base);
    ASYNC_METHOD_ENTER("Message.arrayBuffer");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_arrayBuffer(cb, args);
    else
        hr = pInst->ac_arrayBuffer(vr);

    ASYNC_METHOD_RETURN();
}

inline void Message_base::s_blob(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Blob_base> vr;

    ASYNC_METHOD_INSTANCE(Message_base);
    ASYNC_METHOD_ENTER("Message.blob");

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(exlib::string, 0, "", "type");

    if (!cb.IsEmpty())
        hr = pInst->acb_blob(v0, cb, args);
    else
        hr = pInst->ac_blob(v0, vr);

    ASYNC_METHOD_RETURN();
}

inline void Message_base::s_bytes(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    ASYNC_METHOD_INSTANCE(Message_base);
    ASYNC_METHOD_ENTER("Message.bytes");

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acb_bytes(cb, args);
    else
        hr = pInst->ac_bytes(vr);

    ASYNC_METHOD_RETURN();
}

inline void Message_base::s_json(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Variant vr;

    ASYNC_METHOD_INSTANCE(Message_base);
    ASYNC_METHOD_ENTER("Message.json");

    METHOD_OVER_NAMED(1, 1, "data");

    ARG_NAMED(v8::Local<v8::Value>, 0, "data");

    if (!cb.IsEmpty())
        hr = pInst->acbv_json(v0, cb, args);
    else
        hr = pInst->acv_json(v0);

    if (hr.ok())
        hr = result_t::return_undefined();

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acbp_json(cb, args);
    else
        hr = pInst->acp_json(vr);

    ASYNC_METHOD_RETURN();
}

inline void Message_base::s_pack(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Variant vr;

    ASYNC_METHOD_INSTANCE(Message_base);
    ASYNC_METHOD_ENTER("Message.pack");

    METHOD_OVER_NAMED(1, 1, "data");

    ARG_NAMED(v8::Local<v8::Value>, 0, "data");

    if (!cb.IsEmpty())
        hr = pInst->acbv_pack(v0, cb, args);
    else
        hr = pInst->acv_pack(v0);

    if (hr.ok())
        hr = result_t::return_undefined();

    METHOD_OVER(0, 0);

    if (!cb.IsEmpty())
        hr = pInst->acbp_pack(cb, args);
    else
        hr = pInst->acp_pack(vr);

    ASYNC_METHOD_RETURN();
}

inline void Message_base::s_get_length(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_length(vr);

    METHOD_RETURN();
}

inline void Message_base::s_end(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Message_base> vr;

    ASYNC_METHOD_INSTANCE(Message_base);
    ASYNC_METHOD_ENTER("Message.end");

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

inline void Message_base::s_isEnded(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->isEnded(vr);

    METHOD_RETURN();
}

inline void Message_base::s_clear(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->clear();

    METHOD_VOID();
}

inline void Message_base::s_sendTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Message_base);
    ASYNC_METHOD_ENTER("Message.sendTo");

    METHOD_OVER_NAMED(2, 1, "stm");

    ARG_NAMED(obj_ptr<Stream_base>, 0, "stm");
    OPT_ARG_NAMED(obj_ptr<Options_Message_sendTo_options>, 1, new Options_Message_sendTo_options(), "options");

    if (!cb.IsEmpty())
        hr = pInst->acb_sendTo(v0.get(), v1, cb, args);
    else
        hr = pInst->ac_sendTo(v0.get(), v1);

    ASYNC_METHOD_VOID();
}

inline void Message_base::s_readFrom(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    ASYNC_METHOD_INSTANCE(Message_base);
    ASYNC_METHOD_ENTER("Message.readFrom");

    METHOD_OVER_NAMED(2, 1, "stm");

    ARG_NAMED(obj_ptr<Stream_base>, 0, "stm");
    OPT_ARG_NAMED(obj_ptr<Options_Message_readFrom_options>, 1, new Options_Message_readFrom_options(), "options");

    if (!cb.IsEmpty())
        hr = pInst->acb_readFrom(v0.get(), v1, cb, args);
    else
        hr = pInst->ac_readFrom(v0.get(), v1);

    ASYNC_METHOD_VOID();
}

inline void Message_base::s_get_stream(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Stream_base> vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_stream(vr);

    METHOD_RETURN();
}

inline void Message_base::s_get_lastError(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_lastError(vr);

    METHOD_RETURN();
}

inline void Message_base::s_set_lastError(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(exlib::string, 0, "lastError");

    hr = pInst->set_lastError(v0);

    METHOD_VOID();
}

inline void Message_base::s_clone(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Message_base> vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->clone(vr);

    METHOD_RETURN();
}

inline void Message_base::s_resume(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Message_base> vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->resume(vr);

    METHOD_RETURN();
}

inline void Message_base::s_pause(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Message_base> vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->pause(vr);

    METHOD_RETURN();
}

inline void Message_base::s_pipe(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Value> vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "destination");

    ARG_NAMED(v8::Local<v8::Value>, 0, "destination");
    OPT_ARG_NAMED(obj_ptr<PipeOptions>, 1, new PipeOptions(), "options");

    hr = pInst->pipe(v0, (PipeOptions*)v1, vr);

    METHOD_RETURN();
}

inline void Message_base::s_unpipe(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(1, 0);

    OPT_ARG_NAMED(obj_ptr<Stream_base>, 0, NULL, "destination");

    hr = pInst->unpipe(v0.get());

    METHOD_VOID();
}

inline void Message_base::s_get_ondata(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("data", vr);

    METHOD_RETURN();
}

inline void Message_base::s_set_ondata(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "ondata");

    hr = pInst->setListener("data", v0);

    METHOD_VOID();
}

inline void Message_base::s_get_onclose(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("close", vr);

    METHOD_RETURN();
}

inline void Message_base::s_set_onclose(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onclose");

    hr = pInst->setListener("close", v0);

    METHOD_VOID();
}

inline void Message_base::s_get_onerror(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    v8::Local<v8::Function> vr;

    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->getListener("error", vr);

    METHOD_RETURN();
}

inline void Message_base::s_set_onerror(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    METHOD_INSTANCE(Message_base);
    METHOD_ENTER();

    METHOD_OVER(1, 1);

    ARG_NAMED(v8::Local<v8::Function>, 0, "onerror");

    hr = pInst->setListener("error", v0);

    METHOD_VOID();
}

}
