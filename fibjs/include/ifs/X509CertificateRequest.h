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
    using Union_get_subject_ret = std::variant<exlib::string, std::monostate>;
    using Union_get_signatureAlgorithm_ret = std::variant<exlib::string, std::monostate>;
    using Union_get_signatureAlgorithmOid_ret = std::variant<exlib::string, std::monostate>;
    using Union_get_subjectAltName_ret = std::variant<exlib::string, std::monostate>;
    using Union_get_infoAccess_ret = std::variant<exlib::string, std::monostate>;

public:
    class SubjectNameType_rdns : public NType {
    public:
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
    virtual result_t get_subject(Union_get_subject_ret& retVal) = 0;
    virtual result_t get_subjectName(obj_ptr<SubjectNameType>& retVal) = 0;
    virtual result_t get_version(int32_t& retVal) = 0;
    virtual result_t get_signature(obj_ptr<SignatureType>& retVal) = 0;
    virtual result_t get_signatureAlgorithm(Union_get_signatureAlgorithm_ret& retVal) = 0;
    virtual result_t get_signatureAlgorithmOid(Union_get_signatureAlgorithmOid_ret& retVal) = 0;
    virtual result_t get_extensions(std::vector<obj_ptr<ExtensionsType>>& retVal) = 0;
    virtual result_t get_tbs(obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t get_publicKey(obj_ptr<KeyObject_base>& retVal) = 0;
    virtual result_t get_subjectAltName(Union_get_subjectAltName_ret& retVal) = 0;
    virtual result_t get_infoAccess(Union_get_infoAccess_ret& retVal) = 0;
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

namespace fibjs {
inline ClassInfo& X509CertificateRequest_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "checkPrivateKey", s_checkPrivateKey, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "subject", s_get_subject, block_set, false },
        { "subjectName", s_get_subjectName, block_set, false },
        { "version", s_get_version, block_set, false },
        { "signature", s_get_signature, block_set, false },
        { "signatureAlgorithm", s_get_signatureAlgorithm, block_set, false },
        { "signatureAlgorithmOid", s_get_signatureAlgorithmOid, block_set, false },
        { "extensions", s_get_extensions, block_set, false },
        { "tbs", s_get_tbs, block_set, false },
        { "publicKey", s_get_publicKey, block_set, false },
        { "subjectAltName", s_get_subjectAltName, block_set, false },
        { "infoAccess", s_get_infoAccess, block_set, false },
        { "raw", s_get_raw, block_set, false }
    };

    static ClassData s_cd = {
        "X509CertificateRequest", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void X509CertificateRequest_base::s_get_subject(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_subject_ret vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_subject(vr);

    METHOD_RETURN();
}

inline void X509CertificateRequest_base::s_get_subjectName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SubjectNameType> vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_subjectName(vr);

    METHOD_RETURN();
}

inline void X509CertificateRequest_base::s_get_version(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_version(vr);

    METHOD_RETURN();
}

inline void X509CertificateRequest_base::s_get_signature(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SignatureType> vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_signature(vr);

    METHOD_RETURN();
}

inline void X509CertificateRequest_base::s_get_signatureAlgorithm(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_signatureAlgorithm_ret vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_signatureAlgorithm(vr);

    METHOD_RETURN();
}

inline void X509CertificateRequest_base::s_get_signatureAlgorithmOid(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_signatureAlgorithmOid_ret vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_signatureAlgorithmOid(vr);

    METHOD_RETURN();
}

inline void X509CertificateRequest_base::s_get_extensions(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<ExtensionsType>> vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_extensions(vr);

    METHOD_RETURN();
}

inline void X509CertificateRequest_base::s_get_tbs(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_tbs(vr);

    METHOD_RETURN();
}

inline void X509CertificateRequest_base::s_get_publicKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<KeyObject_base> vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_publicKey(vr);

    METHOD_RETURN();
}

inline void X509CertificateRequest_base::s_get_subjectAltName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_subjectAltName_ret vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_subjectAltName(vr);

    METHOD_RETURN();
}

inline void X509CertificateRequest_base::s_get_infoAccess(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_infoAccess_ret vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_infoAccess(vr);

    METHOD_RETURN();
}

inline void X509CertificateRequest_base::s_get_raw(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_raw(vr);

    METHOD_RETURN();
}

inline void X509CertificateRequest_base::s_checkPrivateKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "privateKey");

    ARG_NAMED(obj_ptr<KeyObject_base>, 0, "privateKey");

    hr = pInst->checkPrivateKey(v0.get(), vr);

    METHOD_RETURN();
}
}
