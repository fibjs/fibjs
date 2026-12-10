/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "X509CertificateRequest.h"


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
    exlib::string vr;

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
    exlib::string vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_signatureAlgorithm(vr);

    METHOD_RETURN();
}

inline void X509CertificateRequest_base::s_get_signatureAlgorithmOid(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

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
    exlib::string vr;

    METHOD_INSTANCE(X509CertificateRequest_base);
    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = pInst->get_subjectAltName(vr);

    METHOD_RETURN();
}

inline void X509CertificateRequest_base::s_get_infoAccess(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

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
