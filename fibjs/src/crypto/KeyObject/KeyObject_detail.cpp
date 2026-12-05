/*
 * KeyObject_detail.cpp
 *
 *  Created on: Feb 19, 2024
 *      Author: lion
 */

#include "encoding.h"
#include "ifs/crypto.h"
#include "KeyObject.h"
#include "Buffer.h"

namespace fibjs {

// The RSA public exponent is a BigInt on the JS side; the IDL Int64 carries it
// as a 64-bit value, which every real exponent (3, 65537, ...) fits.
static result_t bn_to_int64(const BIGNUM* bn, Int64& retVal)
{
    if (BN_num_bits(bn) > 63)
        return result_t::out_of_range();

    unsigned char buf[8] = { 0 };

    if (BN_bn2binpad(bn, buf, 8) != 8)
        return openssl_error();

    uint64_t v = 0;

    for (int i = 0; i < 8; i++)
        v = (v << 8) | buf[i];

    retVal = Int64((int64_t)v);
    return result_t();
}

result_t KeyObject::GetRsaKeyDetail(obj_ptr<AsymmetricKeyDetails>& retVal, bool is_pss)
{
    const BIGNUM* e;
    const BIGNUM* n;
    const RSA* rsa = EVP_PKEY_get0_RSA(m_pkey);

    RSA_get0_key(rsa, &n, &e, nullptr);
    retVal->modulusLength = (int32_t)BN_num_bits(n);

    Int64 public_exponent;
    result_t hr = bn_to_int64(e, public_exponent);
    if (hr.failed())
        return hr;
    retVal->publicExponent = public_exponent;

    if (is_pss) {
        const RSA_PSS_PARAMS* params = RSA_get0_pss_params(rsa);

        if (params != nullptr) {
            int hash_nid = NID_sha1;
            int mgf_nid = NID_mgf1;
            int mgf1_hash_nid = NID_sha1;
            int64_t salt_length = 20;

            if (params->hashAlgorithm != nullptr) {
                const ASN1_OBJECT* hash_obj;
                X509_ALGOR_get0(&hash_obj, nullptr, nullptr, params->hashAlgorithm);
                hash_nid = OBJ_obj2nid(hash_obj);
            }

            retVal->hashAlgorithm = exlib::string(OBJ_nid2ln(hash_nid));

            if (params->maskGenAlgorithm != nullptr) {
                const ASN1_OBJECT* mgf_obj;
                X509_ALGOR_get0(&mgf_obj, nullptr, nullptr, params->maskGenAlgorithm);
                mgf_nid = OBJ_obj2nid(mgf_obj);
                if (mgf_nid == NID_mgf1) {
                    const ASN1_OBJECT* mgf1_hash_obj;
                    X509_ALGOR_get0(&mgf1_hash_obj, nullptr, nullptr, params->maskHash);
                    mgf1_hash_nid = OBJ_obj2nid(mgf1_hash_obj);
                }
            }

            if (mgf_nid == NID_mgf1)
                retVal->mgf1HashAlgorithm = exlib::string(OBJ_nid2ln(mgf1_hash_nid));

            if (params->saltLength != nullptr) {
                if (ASN1_INTEGER_get_int64(&salt_length, params->saltLength) != 1)
                    return openssl_error();
            }

            retVal->saltLength = (int32_t)salt_length;
        }
    }

    return result_t();
}

result_t KeyObject::GetDsaKeyDetail(obj_ptr<AsymmetricKeyDetails>& retVal)
{
    const BIGNUM* p;
    const BIGNUM* q;
    const DSA* dsa = EVP_PKEY_get0_DSA(m_pkey);

    DSA_get0_pqg(dsa, &p, &q, nullptr);

    retVal->modulusLength = (int32_t)BN_num_bits(p);
    retVal->divisorLength = (int32_t)BN_num_bits(q);

    return result_t();
}

result_t KeyObject::GetEcKeyDetail(obj_ptr<AsymmetricKeyDetails>& retVal)
{
    char group[80];
    size_t len = 0;
    const char* name = nullptr;

    if (EVP_PKEY_get_utf8_string_param(m_pkey, OSSL_PKEY_PARAM_GROUP_NAME,
            group, sizeof(group), &len)) {
        int nid = OBJ_txt2nid(group);
        name = OBJ_nid2ln(nid);
    }

    // EC always reports the field, empty when the group has no long name.
    retVal->namedCurve = name ? exlib::string(name) : exlib::string();

    return result_t();
}

result_t KeyObject::GetDhKeyDetail(obj_ptr<AsymmetricKeyDetails>& retVal)
{
    return result_t();
}

result_t KeyObject::get_asymmetricKeyDetails(Union_get_asymmetricKeyDetails_ret& retVal)
{
    if (m_keyType == kKeyTypeSecret)
        return result_t::return_undefined();

    obj_ptr<AsymmetricKeyDetails> details = new AsymmetricKeyDetails();
    result_t hr;

    if (pkey_is_rsa_pss(m_pkey))
        hr = GetRsaKeyDetail(details, true);
    else if (pkey_is_rsa(m_pkey))
        hr = GetRsaKeyDetail(details, false);
    else if (pkey_is_dsa(m_pkey))
        hr = GetDsaKeyDetail(details);
    else if (pkey_is_ec_or_sm2(m_pkey))
        hr = GetEcKeyDetail(details);
    else if (pkey_is_dh(m_pkey))
        hr = GetDhKeyDetail(details);
    else if (pkey_is_pqc(m_pkey))
        retVal = details;
    else
        return result_t::return_undefined();

    if (hr.failed())
        return hr;

    retVal = details;
    return result_t();
}

}
