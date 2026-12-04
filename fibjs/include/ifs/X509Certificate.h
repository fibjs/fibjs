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
#include "../OrderedMap.h"
#include "ifs/MapTypes.h"

namespace fibjs {

class Buffer_base;
class KeyObject_base;
class X509CheckEmailOptions;
class X509CheckHostOptions;

class X509Certificate_base : public object_base {
    DECLARE_CLASS(X509Certificate_base);

public:
    using Union_X509Certificate_cert = std::variant<obj_ptr<Buffer_base>, exlib::string>;
    using Union_get_serialNumber_ret = std::variant<exlib::string, std::monostate>;
    using Union_get_subjectAltName_ret = std::variant<exlib::string, std::monostate>;
    using Union_get_infoAccess_ret = std::variant<exlib::string, std::monostate>;
    using Union_get_keyUsage_ret = std::variant<std::vector<exlib::string>, std::monostate>;
    using Union_get_keyUsageBits_ret = std::variant<std::vector<exlib::string>, std::monostate>;
    using Union_get_type_ret = std::variant<std::vector<exlib::string>, std::monostate>;
    using Union_get_signatureAlgorithm_ret = std::variant<exlib::string, std::monostate>;
    using Union_get_signatureAlgorithmOid_ret = std::variant<exlib::string, std::monostate>;
    using Union_get_issuerCertificate_ret = std::variant<obj_ptr<X509Certificate_base>, std::monostate>;
    using Union_checkEmail_ret = std::variant<exlib::string, std::monostate>;
    using Union_checkHost_ret = std::variant<exlib::string, std::monostate>;
    using Union_checkIP_ret = std::variant<exlib::string, std::monostate>;
    using Union_checkIssued_issuer = std::variant<obj_ptr<X509Certificate_base>, obj_ptr<Buffer_base>, exlib::string>;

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
    class IssuerNameType_rdns : public NType {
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
    class IssuerNameType : public NType {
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
        std::vector<std::vector<obj_ptr<IssuerNameType_rdns>>> rdns;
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
    class ToLegacyObjectType : public NType {
    public:
        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("subject"), GetReturnValue(isolate, subject)).Check();
            retVal->Set(context, isolate->NewStringLiteral("issuer"), GetReturnValue(isolate, issuer)).Check();
            retVal->Set(context, isolate->NewStringLiteral("subjectaltname"), GetReturnValue(isolate, subjectaltname)).Check();
            retVal->Set(context, isolate->NewStringLiteral("infoAccess"), GetReturnValue(isolate, infoAccess)).Check();
            retVal->Set(context, isolate->NewStringLiteral("ca"), GetReturnValue(isolate, ca)).Check();
            retVal->Set(context, isolate->NewStringLiteral("modulus"), GetReturnValue(isolate, modulus)).Check();
            retVal->Set(context, isolate->NewStringLiteral("exponent"), GetReturnValue(isolate, exponent)).Check();
            retVal->Set(context, isolate->NewStringLiteral("pubkey"), GetReturnValue(isolate, pubkey)).Check();
            retVal->Set(context, isolate->NewStringLiteral("bits"), GetReturnValue(isolate, bits)).Check();
            retVal->Set(context, isolate->NewStringLiteral("valid_from"), GetReturnValue(isolate, valid_from)).Check();
            retVal->Set(context, isolate->NewStringLiteral("valid_to"), GetReturnValue(isolate, valid_to)).Check();
            retVal->Set(context, isolate->NewStringLiteral("fingerprint"), GetReturnValue(isolate, fingerprint)).Check();
            retVal->Set(context, isolate->NewStringLiteral("fingerprint256"), GetReturnValue(isolate, fingerprint256)).Check();
            retVal->Set(context, isolate->NewStringLiteral("fingerprint512"), GetReturnValue(isolate, fingerprint512)).Check();
            retVal->Set(context, isolate->NewStringLiteral("ext_key_usage"), GetReturnValue(isolate, ext_key_usage)).Check();
            retVal->Set(context, isolate->NewStringLiteral("serialNumber"), GetReturnValue(isolate, serialNumber)).Check();
            retVal->Set(context, isolate->NewStringLiteral("raw"), GetReturnValue(isolate, raw)).Check();
            retVal->Set(context, isolate->NewStringLiteral("asn1Curve"), GetReturnValue(isolate, asn1Curve)).Check();
            retVal->Set(context, isolate->NewStringLiteral("nistCurve"), GetReturnValue(isolate, nistCurve)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, subject));
            args.push_back(GetReturnValue(isolate, issuer));
            args.push_back(GetReturnValue(isolate, subjectaltname));
            args.push_back(GetReturnValue(isolate, infoAccess));
            args.push_back(GetReturnValue(isolate, ca));
            args.push_back(GetReturnValue(isolate, modulus));
            args.push_back(GetReturnValue(isolate, exponent));
            args.push_back(GetReturnValue(isolate, pubkey));
            args.push_back(GetReturnValue(isolate, bits));
            args.push_back(GetReturnValue(isolate, valid_from));
            args.push_back(GetReturnValue(isolate, valid_to));
            args.push_back(GetReturnValue(isolate, fingerprint));
            args.push_back(GetReturnValue(isolate, fingerprint256));
            args.push_back(GetReturnValue(isolate, fingerprint512));
            args.push_back(GetReturnValue(isolate, ext_key_usage));
            args.push_back(GetReturnValue(isolate, serialNumber));
            args.push_back(GetReturnValue(isolate, raw));
            args.push_back(GetReturnValue(isolate, asn1Curve));
            args.push_back(GetReturnValue(isolate, nistCurve));
        }

    public:
        StringMap subject;
        StringMap issuer;
        std::variant<exlib::string, std::monostate> subjectaltname{std::monostate{}};
        std::variant<exlib::string, std::monostate> infoAccess{std::monostate{}};
        bool ca;
        std::variant<exlib::string, std::monostate> modulus{std::monostate{}};
        std::variant<exlib::string, std::monostate> exponent{std::monostate{}};
        std::variant<obj_ptr<Buffer_base>, std::monostate> pubkey{std::monostate{}};
        std::variant<int32_t, std::monostate> bits{std::monostate{}};
        exlib::string valid_from;
        exlib::string valid_to;
        exlib::string fingerprint;
        exlib::string fingerprint256;
        exlib::string fingerprint512;
        std::variant<std::vector<exlib::string>, std::monostate> ext_key_usage{std::monostate{}};
        exlib::string serialNumber;
        obj_ptr<Buffer_base> raw;
        std::variant<exlib::string, std::monostate> asn1Curve{std::monostate{}};
        std::variant<exlib::string, std::monostate> nistCurve{std::monostate{}};
    };

public:
    // X509Certificate_base
    static result_t _new(Union_X509Certificate_cert cert, obj_ptr<X509Certificate_base>& retVal, v8::Local<v8::Object> This = v8::Local<v8::Object>());
    virtual result_t get_subject(exlib::string& retVal) = 0;
    virtual result_t get_serialNumber(Union_get_serialNumber_ret& retVal) = 0;
    virtual result_t get_publicKey(obj_ptr<KeyObject_base>& retVal) = 0;
    virtual result_t get_subjectAltName(Union_get_subjectAltName_ret& retVal) = 0;
    virtual result_t get_infoAccess(Union_get_infoAccess_ret& retVal) = 0;
    virtual result_t get_issuer(exlib::string& retVal) = 0;
    virtual result_t get_ca(bool& retVal) = 0;
    virtual result_t get_pathlen(int32_t& retVal) = 0;
    virtual result_t get_keyUsage(Union_get_keyUsage_ret& retVal) = 0;
    virtual result_t get_keyUsageBits(Union_get_keyUsageBits_ret& retVal) = 0;
    virtual result_t get_type(Union_get_type_ret& retVal) = 0;
    virtual result_t get_validFrom(exlib::string& retVal) = 0;
    virtual result_t get_validTo(exlib::string& retVal) = 0;
    virtual result_t get_raw(obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t get_subjectName(obj_ptr<SubjectNameType>& retVal) = 0;
    virtual result_t get_issuerName(obj_ptr<IssuerNameType>& retVal) = 0;
    virtual result_t get_version(int32_t& retVal) = 0;
    virtual result_t get_validFromDate(date_t& retVal) = 0;
    virtual result_t get_validToDate(date_t& retVal) = 0;
    virtual result_t get_signature(obj_ptr<SignatureType>& retVal) = 0;
    virtual result_t get_signatureAlgorithm(Union_get_signatureAlgorithm_ret& retVal) = 0;
    virtual result_t get_signatureAlgorithmOid(Union_get_signatureAlgorithmOid_ret& retVal) = 0;
    virtual result_t get_extensions(std::vector<obj_ptr<ExtensionsType>>& retVal) = 0;
    virtual result_t get_tbs(obj_ptr<Buffer_base>& retVal) = 0;
    virtual result_t get_issuerCertificate(Union_get_issuerCertificate_ret& retVal) = 0;
    virtual result_t get_fingerprint(exlib::string& retVal) = 0;
    virtual result_t get_fingerprint256(exlib::string& retVal) = 0;
    virtual result_t get_fingerprint512(exlib::string& retVal) = 0;
    virtual result_t checkEmail(exlib::string email, X509CheckEmailOptions* options, Union_checkEmail_ret& retVal) = 0;
    virtual result_t checkHost(exlib::string name, X509CheckHostOptions* options, Union_checkHost_ret& retVal) = 0;
    virtual result_t checkIP(exlib::string ip, Union_checkIP_ret& retVal) = 0;
    virtual result_t checkIssued(Union_checkIssued_issuer issuer, bool& retVal) = 0;
    virtual result_t checkPrivateKey(KeyObject_base* privateKey, bool& retVal) = 0;
    virtual result_t verify(KeyObject_base* publicKey, bool& retVal) = 0;
    virtual result_t toLegacyObject(obj_ptr<ToLegacyObjectType>& retVal) = 0;

public:
    static void __new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static result_t load(v8::Local<v8::Value> v, obj_ptr<X509Certificate_base>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_subject(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_serialNumber(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_publicKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_subjectAltName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_infoAccess(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_issuer(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_ca(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_pathlen(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_keyUsage(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_keyUsageBits(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_validFrom(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_validTo(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_raw(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_subjectName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_issuerName(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_version(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_validFromDate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_validToDate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_signature(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_signatureAlgorithm(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_signatureAlgorithmOid(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_extensions(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_tbs(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_issuerCertificate(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_fingerprint(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_fingerprint256(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_get_fingerprint512(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_checkEmail(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_checkHost(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_checkIP(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_checkIssued(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_checkPrivateKey(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_verify(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_toLegacyObject(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/Buffer.h"
#include "ifs/KeyObject.h"
#include "ifs/X509CheckEmailOptions.h"
#include "ifs/X509CheckHostOptions.h"

namespace fibjs {
inline ClassInfo& X509Certificate_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "checkEmail", s_checkEmail, false, ClassData::ASYNC_SYNC },
        { "checkHost", s_checkHost, false, ClassData::ASYNC_SYNC },
        { "checkIP", s_checkIP, false, ClassData::ASYNC_SYNC },
        { "checkIssued", s_checkIssued, false, ClassData::ASYNC_SYNC },
        { "checkPrivateKey", s_checkPrivateKey, false, ClassData::ASYNC_SYNC },
        { "verify", s_verify, false, ClassData::ASYNC_SYNC },
        { "toLegacyObject", s_toLegacyObject, false, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "subject", s_get_subject, block_set, false },
        { "serialNumber", s_get_serialNumber, block_set, false },
        { "publicKey", s_get_publicKey, block_set, false },
        { "subjectAltName", s_get_subjectAltName, block_set, false },
        { "infoAccess", s_get_infoAccess, block_set, false },
        { "issuer", s_get_issuer, block_set, false },
        { "ca", s_get_ca, block_set, false },
        { "pathlen", s_get_pathlen, block_set, false },
        { "keyUsage", s_get_keyUsage, block_set, false },
        { "keyUsageBits", s_get_keyUsageBits, block_set, false },
        { "type", s_get_type, block_set, false },
        { "validFrom", s_get_validFrom, block_set, false },
        { "validTo", s_get_validTo, block_set, false },
        { "raw", s_get_raw, block_set, false },
        { "subjectName", s_get_subjectName, block_set, false },
        { "issuerName", s_get_issuerName, block_set, false },
        { "version", s_get_version, block_set, false },
        { "validFromDate", s_get_validFromDate, block_set, false },
        { "validToDate", s_get_validToDate, block_set, false },
        { "signature", s_get_signature, block_set, false },
        { "signatureAlgorithm", s_get_signatureAlgorithm, block_set, false },
        { "signatureAlgorithmOid", s_get_signatureAlgorithmOid, block_set, false },
        { "extensions", s_get_extensions, block_set, false },
        { "tbs", s_get_tbs, block_set, false },
        { "issuerCertificate", s_get_issuerCertificate, block_set, false },
        { "fingerprint", s_get_fingerprint, block_set, false },
        { "fingerprint256", s_get_fingerprint256, block_set, false },
        { "fingerprint512", s_get_fingerprint512, block_set, false }
    };

    static ClassData s_cd = {
        "X509Certificate", false, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void X509Certificate_base::s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    CONSTRUCT_INIT();
    __new(args);
}

inline void X509Certificate_base::__new(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<X509Certificate_base> vr;

    CONSTRUCT_ENTER();

    METHOD_OVER_NAMED(1, 1, "cert");

    ARG(Union_X509Certificate_cert, 0);

    hr = _new(v0, vr, args.This());

    CONSTRUCT_RETURN();
}

inline result_t X509Certificate_base::load(v8::Local<v8::Value> v, obj_ptr<X509Certificate_base>& retVal)
{
    obj_ptr<X509Certificate_base> vr;

    LOAD_ENTER();

    METHOD_OVER_NAMED(1, 1, "cert");

    ARG(Union_X509Certificate_cert, 0);

    hr = _new(v0, vr, args.This());

    LOAD_RETURN();
}

inline void X509Certificate_base::s_get_subject(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_subject(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_serialNumber(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_serialNumber_ret vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_serialNumber(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_publicKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<KeyObject_base> vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_publicKey(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_subjectAltName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_subjectAltName_ret vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_subjectAltName(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_infoAccess(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_infoAccess_ret vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_infoAccess(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_issuer(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_issuer(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_ca(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_ca(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_pathlen(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_pathlen(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_keyUsage(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_keyUsage_ret vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_keyUsage(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_keyUsageBits(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_keyUsageBits_ret vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_keyUsageBits(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_type_ret vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_type(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_validFrom(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_validFrom(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_validTo(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_validTo(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_raw(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_raw(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_subjectName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SubjectNameType> vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_subjectName(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_issuerName(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<IssuerNameType> vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_issuerName(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_version(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_version(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_validFromDate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    date_t vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_validFromDate(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_validToDate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    date_t vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_validToDate(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_signature(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<SignatureType> vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_signature(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_signatureAlgorithm(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_signatureAlgorithm_ret vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_signatureAlgorithm(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_signatureAlgorithmOid(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_signatureAlgorithmOid_ret vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_signatureAlgorithmOid(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_extensions(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<obj_ptr<ExtensionsType>> vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_extensions(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_tbs(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<Buffer_base> vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_tbs(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_issuerCertificate(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_get_issuerCertificate_ret vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_issuerCertificate(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_fingerprint(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_fingerprint(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_fingerprint256(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_fingerprint256(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_fingerprint512(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_fingerprint512(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_checkEmail(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_checkEmail_ret vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "email");

    ARG_NAMED(exlib::string, 0, "email");
    OPT_ARG_NAMED(obj_ptr<X509CheckEmailOptions>, 1, new X509CheckEmailOptions(), "options");

    hr = pInst->checkEmail(v0, (X509CheckEmailOptions*)v1, vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_checkHost(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_checkHost_ret vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "name");

    ARG_NAMED(exlib::string, 0, "name");
    OPT_ARG_NAMED(obj_ptr<X509CheckHostOptions>, 1, new X509CheckHostOptions(), "options");

    hr = pInst->checkHost(v0, (X509CheckHostOptions*)v1, vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_checkIP(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    Union_checkIP_ret vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "ip");

    ARG_NAMED(exlib::string, 0, "ip");

    hr = pInst->checkIP(v0, vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_checkIssued(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "issuer");

    ARG(Union_checkIssued_issuer, 0);

    hr = pInst->checkIssued(v0, vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_checkPrivateKey(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "privateKey");

    ARG_NAMED(obj_ptr<KeyObject_base>, 0, "privateKey");

    hr = pInst->checkPrivateKey(v0.get(), vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_verify(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER_NAMED(1, 1, "publicKey");

    ARG_NAMED(obj_ptr<KeyObject_base>, 0, "publicKey");

    hr = pInst->verify(v0.get(), vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_toLegacyObject(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ToLegacyObjectType> vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->toLegacyObject(vr);

    METHOD_RETURN();
}
}
