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
#include <boost/preprocessor.hpp>

namespace fibjs {

class Buffer_base;
class Options_TextDecoder_TextDecoder_opts;
class Options_TextDecoder_decode_opts;

class TextDecoder_base : public object_base {
    DECLARE_CLASS(TextDecoder_base);

public:
    using Union_decode_data = std::variant<obj_ptr<Buffer_base>, exlib::string>;

public:
    // TextDecoder_base
    static result_t _new(exlib::string codec, Options_TextDecoder_TextDecoder_opts* opts, obj_ptr<TextDecoder_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t decode(Union_decode_data data, Options_TextDecoder_decode_opts* opts, exlib::string& retVal) = 0;
    virtual result_t decode(exlib::string& retVal) = 0;
    virtual result_t get_encoding(exlib::string& retVal) = 0;
    virtual result_t get_fatal(bool& retVal) = 0;
    virtual result_t get_ignoreBOM(bool& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<TextDecoder_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_decode(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_encoding(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_fatal(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ignoreBOM(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"

namespace fibjs {
class Options_TextDecoder_TextDecoder_opts : public obj_base {
public:
    enum { kFibjsOptions = 1 };
    static Options_TextDecoder_TextDecoder_opts* getInstance(v8::Local<v8::Value> v) { return nullptr; }
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Options_TextDecoder_TextDecoder_opts>& retVal)
    {
        if (!IsJSObject(v))
            return result_t::type_mismatch();
        v8::Local<v8::Object> opt = v.As<v8::Object>();
        obj_ptr<Options_TextDecoder_TextDecoder_opts> o = new Options_TextDecoder_TextDecoder_opts();
        result_t hr;
        hr = GetConfigValue(opt, "fatal", o->fatal, false);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        hr = GetConfigValue(opt, "ignoreBOM", o->ignoreBOM, false);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        retVal = o;
        return result_t();
    }

public:
    std::optional<bool> fatal;
    std::optional<bool> ignoreBOM;
};

class Options_TextDecoder_decode_opts : public obj_base {
public:
    enum { kFibjsOptions = 1 };
    static Options_TextDecoder_decode_opts* getInstance(v8::Local<v8::Value> v) { return nullptr; }
    static result_t load(v8::Local<v8::Value> v, obj_ptr<Options_TextDecoder_decode_opts>& retVal)
    {
        if (!IsJSObject(v))
            return result_t::type_mismatch();
        v8::Local<v8::Object> opt = v.As<v8::Object>();
        obj_ptr<Options_TextDecoder_decode_opts> o = new Options_TextDecoder_decode_opts();
        result_t hr;
        hr = GetConfigValue(opt, "stream", o->stream, false);
        if (hr.failed())
            return errhelp::from_options_record(hr);
        retVal = o;
        return result_t();
    }

public:
    std::optional<bool> stream;
};

inline ClassInfo& TextDecoder_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "decode", s_decode, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "encoding", s_get_encoding, block_set, false },
        { "fatal", s_get_fatal, block_set, false },
        { "ignoreBOM", s_get_ignoreBOM, block_set, false }
    };

    static ClassData s_cd = {
        "TextDecoder", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void TextDecoder_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void TextDecoder_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<TextDecoder_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(exlib::string, 0, "utf8", "codec");
    OPT_ARG_NAMED(obj_ptr<Options_TextDecoder_TextDecoder_opts>, 1, new Options_TextDecoder_TextDecoder_opts(), "opts");

    hr = _new(v0, (Options_TextDecoder_TextDecoder_opts*)v1, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t TextDecoder_base::load(v8::Local<v8::Value> v, obj_ptr<TextDecoder_base>& retVal)
{
    obj_ptr<TextDecoder_base> vr;

    LOAD_ENTER();

    METHOD_OVER(2, 0);

    OPT_ARG_NAMED(exlib::string, 0, "utf8", "codec");
    OPT_ARG_NAMED(obj_ptr<Options_TextDecoder_TextDecoder_opts>, 1, new Options_TextDecoder_TextDecoder_opts(), "opts");

    hr = _new(v0, (Options_TextDecoder_TextDecoder_opts*)v1, vr, args.This());

    LOAD_RETURN();
}

inline void TextDecoder_base::s_decode(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(TextDecoder_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "data");

    ARG(Union_decode_data, 0);
    OPT_ARG_NAMED(obj_ptr<Options_TextDecoder_decode_opts>, 1, new Options_TextDecoder_decode_opts(), "opts");

    hr = pInst->decode(v0, (Options_TextDecoder_decode_opts*)v1, vr);

    METHOD_OVER(0, 0);

    hr = pInst->decode(vr);

    METHOD_RETURN();
}

inline void TextDecoder_base::s_get_encoding(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(TextDecoder_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_encoding(vr);

    METHOD_RETURN();
}

inline void TextDecoder_base::s_get_fatal(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(TextDecoder_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_fatal(vr);

    METHOD_RETURN();
}

inline void TextDecoder_base::s_get_ignoreBOM(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(TextDecoder_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_ignoreBOM(vr);

    METHOD_RETURN();
}
}
