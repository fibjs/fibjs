/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "X509Certificate.h"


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
    exlib::string vr;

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
    exlib::string vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_subjectAltName(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_infoAccess(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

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
    std::vector<exlib::string> vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_keyUsage(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_keyUsageBits(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_keyUsageBits(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_type(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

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
    exlib::string vr;

    METHOD_INSTANCE(X509Certificate_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_signatureAlgorithm(vr);

    METHOD_RETURN();
}

inline void X509Certificate_base::s_get_signatureAlgorithmOid(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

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
    obj_ptr<X509Certificate_base> vr;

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
    exlib::string vr;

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
    exlib::string vr;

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
    exlib::string vr;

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
