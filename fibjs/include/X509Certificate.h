/*
 * X509Certificate.h
 *
 *  Created on: Fec 26, 2024
 *      Author: lion
 */

#pragma once

#include "crypto_util.h"
#include "ifs/X509Certificate.h"
#include "KeyObject.h"

namespace fibjs {

class X509Certificate : public X509Certificate_base {
public:
    X509Certificate(X509* cert = nullptr)
        : m_cert(cert)
    {
    }

public:
    // X509Certificate_base
    virtual result_t get_subject(exlib::string& retVal);
    virtual result_t get_serialNumber(Union_get_serialNumber_ret& retVal);
    virtual result_t get_publicKey(obj_ptr<KeyObject_base>& retVal);
    virtual result_t get_subjectAltName(Union_get_subjectAltName_ret& retVal);
    virtual result_t get_infoAccess(Union_get_infoAccess_ret& retVal);
    virtual result_t get_issuer(exlib::string& retVal);
    virtual result_t get_ca(bool& retVal);
    virtual result_t get_pathlen(int32_t& retVal);
    virtual result_t get_keyUsage(Union_get_keyUsage_ret& retVal);
    virtual result_t get_keyUsageBits(Union_get_keyUsageBits_ret& retVal);
    virtual result_t get_type(Union_get_type_ret& retVal);
    virtual result_t get_validFrom(exlib::string& retVal);
    virtual result_t get_validTo(exlib::string& retVal);
    virtual result_t get_raw(obj_ptr<Buffer_base>& retVal);
    virtual result_t get_subjectName(obj_ptr<SubjectNameType>& retVal);
    virtual result_t get_issuerName(obj_ptr<IssuerNameType>& retVal);
    virtual result_t get_version(int32_t& retVal);
    virtual result_t get_validFromDate(date_t& retVal);
    virtual result_t get_validToDate(date_t& retVal);
    virtual result_t get_signature(obj_ptr<SignatureType>& retVal);
    virtual result_t get_signatureAlgorithm(Union_get_signatureAlgorithm_ret& retVal);
    virtual result_t get_signatureAlgorithmOid(Union_get_signatureAlgorithmOid_ret& retVal);
    virtual result_t get_extensions(std::vector<obj_ptr<ExtensionsType>>& retVal);
    virtual result_t get_tbs(obj_ptr<Buffer_base>& retVal);
    virtual result_t get_issuerCertificate(Union_get_issuerCertificate_ret& retVal);
    virtual result_t get_fingerprint(exlib::string& retVal);
    virtual result_t get_fingerprint256(exlib::string& retVal);
    virtual result_t get_fingerprint512(exlib::string& retVal);
    virtual result_t checkEmail(exlib::string email, X509CheckEmailOptions* options, Union_checkEmail_ret& retVal);
    virtual result_t checkHost(exlib::string name, X509CheckHostOptions* options, Union_checkHost_ret& retVal);
    virtual result_t checkIP(exlib::string ip, Union_checkIP_ret& retVal);
    virtual result_t checkIssued(Union_checkIssued_issuer issuer, bool& retVal);
    virtual result_t checkPrivateKey(KeyObject_base* privateKey, bool& retVal);
    virtual result_t verify(KeyObject_base* publicKey, bool& retVal);
    virtual result_t toLegacyObject(obj_ptr<ToLegacyObjectType>& retVal);

public:
    // object_base
    virtual result_t toString(exlib::string& retVal);
    virtual result_t toJSON(exlib::string key, v8::Local<v8::Value>& retVal);

public:
    void LoadRootCerts();
    result_t load_cert(Buffer_base* cert);
    result_t load_cert_buffer(Buffer_base* cert, X509Certificate*& now);
    result_t get_x509_array(int32_t nid, const char** names, std::vector<exlib::string>& retVal);

    X509Certificate* next()
    {
        return m_next;
    }

    void mark_chain()
    {
        m_chain = true;
    }

    void set_chain_next(obj_ptr<X509Certificate> next)
    {
        m_next = next;
        m_chain = true;
        if (m_next)
            m_next->mark_chain();
    }

    X509* cert()
    {
        return m_cert;
    }

private:
    X509Pointer m_cert;
    obj_ptr<X509Certificate> m_next;
    obj_ptr<KeyObject_base> m_publicKey;
    obj_ptr<Buffer_base> m_raw;
    bool m_chain = false;
};

}
