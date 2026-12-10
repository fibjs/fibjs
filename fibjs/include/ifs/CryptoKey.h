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

class CryptoKey_base : public object_base {
    DECLARE_CLASS(CryptoKey_base);

public:
    class AlgorithmType_hash : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("name"), GetReturnValue(isolate, name)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, name));
        }

    public:
        exlib::string name;
    };
    class AlgorithmType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("name"), GetReturnValue(isolate, name)).Check();
            if (namedCurve.has_value())
                retVal->Set(context, isolate->NewStringLiteral("namedCurve"), GetReturnValue(isolate, *namedCurve)).Check();
            if (length.has_value())
                retVal->Set(context, isolate->NewStringLiteral("length"), GetReturnValue(isolate, *length)).Check();
            if (hash.has_value())
                retVal->Set(context, isolate->NewStringLiteral("hash"), GetReturnValue(isolate, *hash)).Check();
            if (modulusLength.has_value())
                retVal->Set(context, isolate->NewStringLiteral("modulusLength"), GetReturnValue(isolate, *modulusLength)).Check();
            if (publicExponent.has_value())
                retVal->Set(context, isolate->NewStringLiteral("publicExponent"), GetReturnValue(isolate, *publicExponent)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, name));
            args.push_back(namedCurve.has_value() ? GetReturnValue(isolate, *namedCurve) : v8::Undefined(isolate->m_isolate));
            args.push_back(length.has_value() ? GetReturnValue(isolate, *length) : v8::Undefined(isolate->m_isolate));
            args.push_back(hash.has_value() ? GetReturnValue(isolate, *hash) : v8::Undefined(isolate->m_isolate));
            args.push_back(modulusLength.has_value() ? GetReturnValue(isolate, *modulusLength) : v8::Undefined(isolate->m_isolate));
            args.push_back(publicExponent.has_value() ? GetReturnValue(isolate, *publicExponent) : v8::Undefined(isolate->m_isolate));
        }

    public:
        exlib::string name;
        std::optional<exlib::string> namedCurve;
        std::optional<int32_t> length;
        std::optional<obj_ptr<AlgorithmType_hash>> hash;
        std::optional<int32_t> modulusLength;
        std::optional<obj_ptr<Buffer_base>> publicExponent;
    };

public:
    // CryptoKey_base
    virtual result_t get_type(exlib::string& retVal) = 0;
    virtual result_t get_algorithm(obj_ptr<AlgorithmType>& retVal) = 0;
    virtual result_t get_extractable(bool& retVal) = 0;
    virtual result_t get_usages(std::vector<exlib::string>& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<CryptoKey_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_algorithm(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_extractable(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_usages(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "CryptoKey.inl.h"
