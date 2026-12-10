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
class KeyObject_base;

class X509CertificateRequest_base : public object_base {
    DECLARE_CLASS(X509CertificateRequest_base);

public:
    class SubjectNameType_rdns : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("oid"), GetReturnValue(isolate, oid)).Check();
            retVal->Set(context, isolate->NewStringLiteral("value"), GetReturnValue(isolate, value)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, oid));
            args.push_back(GetReturnValue(isolate, value));
        }

    public:
        exlib::string oid;
        exlib::string value;
    };
    class SubjectNameType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("raw"), GetReturnValue(isolate, raw)).Check();
            retVal->Set(context, isolate->NewStringLiteral("rdns"), GetReturnValue(isolate, rdns)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, raw));
            args.push_back(GetReturnValue(isolate, rdns));
        }

    public:
        obj_ptr<Buffer_base> raw;
        std::vector<std::vector<obj_ptr<SubjectNameType_rdns>>> rdns;
    };
    class SignatureType_algorithm : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("oid"), GetReturnValue(isolate, oid)).Check();
            if (parameters.has_value())
                retVal->Set(context, isolate->NewStringLiteral("parameters"), GetReturnValue(isolate, *parameters)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, oid));
            args.push_back(parameters.has_value() ? GetReturnValue(isolate, *parameters) : v8::Undefined(isolate->m_isolate));
        }

    public:
        exlib::string oid;
        std::optional<obj_ptr<Buffer_base>> parameters;
    };
    class SignatureType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("algorithm"), GetReturnValue(isolate, algorithm)).Check();
            retVal->Set(context, isolate->NewStringLiteral("value"), GetReturnValue(isolate, value)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, algorithm));
            args.push_back(GetReturnValue(isolate, value));
        }

    public:
        obj_ptr<SignatureType_algorithm> algorithm;
        obj_ptr<Buffer_base> value;
    };
    class ExtensionsType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("oid"), GetReturnValue(isolate, oid)).Check();
            retVal->Set(context, isolate->NewStringLiteral("critical"), GetReturnValue(isolate, critical)).Check();
            retVal->Set(context, isolate->NewStringLiteral("value"), GetReturnValue(isolate, value)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, oid));
            args.push_back(GetReturnValue(isolate, critical));
            args.push_back(GetReturnValue(isolate, value));
        }

    public:
        exlib::string oid;
        bool critical;
        obj_ptr<Buffer_base> value;
    };

public:
    // X509CertificateRequest_base
    virtual result_t get_subject(exlib::string& retVal) = 0;
    virtual result_t get_subjectName(obj_ptr<SubjectNameType>& retVal) = 0;
    virtual result_t get_version(int32_t& retVal) = 0;
    virtual result_t get_signature(obj_ptr<SignatureType>& retVal) = 0;
    virtual result_t get_signatureAlgorithm(exlib::string& retVal) = 0;
    virtual result_t get_signatureAlgorithmOid(exlib::string& retVal) = 0;
    virtual result_t get_extensions(std::vector<obj_ptr<ExtensionsType>>& retVal) = 0;
    virtual result_t get_tbs(obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t get_publicKey(obj_ptr<KeyObject_base>& retVal) = 0;
    virtual result_t get_subjectAltName(exlib::string& retVal) = 0;
    virtual result_t get_infoAccess(exlib::string& retVal) = 0;
    virtual result_t get_raw(obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t checkPrivateKey(KeyObject_base* privateKey, bool& retVal) = 0;

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<X509CertificateRequest_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_get_subject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_subjectName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_version(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_signature(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_signatureAlgorithm(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_signatureAlgorithmOid(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_extensions(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_tbs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_publicKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_subjectAltName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_infoAccess(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_raw(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_checkPrivateKey(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "ifs/KeyObject.h"
#include "X509CertificateRequest.inl.h"
