/*
 * X509CertificateRequest.h
 *
 *  Created on: Fec 27, 2024
 *      Author: lion
 */

#pragma once

#include "crypto_util.h"
#include "ifs/X509CertificateRequest.h"
#include "KeyObject.h"

namespace fibjs {

class X509CertificateRequest : public X509CertificateRequest_base {
public:
    // X509CertificateRequest_base
    virtual result_t get_subject(Union_get_subject_ret& retVal);
    virtual result_t get_subjectName(obj_ptr<SubjectNameType>& retVal);
    virtual result_t get_publicKey(obj_ptr<KeyObject_base>& retVal);
    virtual result_t get_subjectAltName(Union_get_subjectAltName_ret& retVal);
    virtual result_t get_infoAccess(Union_get_infoAccess_ret& retVal);
    virtual result_t get_version(int32_t& retVal);
    virtual result_t get_signature(obj_ptr<SignatureType>& retVal);
    virtual result_t get_signatureAlgorithm(Union_get_signatureAlgorithm_ret& retVal);
    virtual result_t get_signatureAlgorithmOid(Union_get_signatureAlgorithmOid_ret& retVal);
    virtual result_t get_extensions(std::vector<obj_ptr<ExtensionsType>>& retVal);
    virtual result_t get_tbs(obj_ptr<Buffer_base>& retVal);
    virtual result_t get_raw(obj_ptr<Buffer_base>& retVal);
    virtual result_t checkPrivateKey(KeyObject_base* privateKey, bool& retVal);

public:
    virtual result_t toString(exlib::string& retVal);
    virtual result_t toJSON(exlib::string key, v8::Local<v8::Value>& retVal);

public:
    result_t load_csr(Buffer_base* csr);
    result_t create(CertificateRequestOptions* options);

    // Native accessor for crypto.generateX509Certificate. The request is
    // immutable after construction, so an async worker may read it directly;
    // no V8 value is stored in this class.
    X509_REQ* csr() { return m_csr; }
    const X509_REQ* csr() const { return m_csr; }

private:
    X509ReqPointer m_csr;
    obj_ptr<KeyObject_base> m_publicKey;
    obj_ptr<Buffer_base> m_raw;
};

}
