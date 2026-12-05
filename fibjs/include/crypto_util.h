/*
 * crypto.h
 *
 *  Created on: Feb 11, 2024
 *      Author: lion
 */

#pragma once

#include "utils.h"
#include "encoding.h"
#include "Buffer.h"
#include "pqc.h"
#include "ifs/KeyObject.h"
#include "ifs/MapTypes.h"
#include "ifs/SubjectAttribute.h"
#include <openssl/rand.h>
#include <openssl/ssl.h>
#include <openssl/err.h>
#include <openssl/core_names.h>

extern "C" {
#include <crypto/evp.h>
#include <crypto/ec.h>

void ossl_x25519_public_from_ed25519(uint8_t out_public_value[32], const uint8_t public_value[32]);
void ossl_x25519_private_from_ed25519(uint8_t out_private_key[32], const uint8_t private_key[32]);
}

#define NID_BLS12_381_G1 1301
#define EVP_PKEY_BLS12_381_G1 NID_BLS12_381_G1
#define NID_BLS12_381_G2 1302
#define EVP_PKEY_BLS12_381_G2 NID_BLS12_381_G2

// Key type names exposed by the built-in BLS provider.  They are also the
// JWK "crv" values and the string accepted by createPrivateKey/createPublicKey
// with format "raw".
#define BLS12_381_G1_NAME "Bls12381G1"
#define BLS12_381_G2_NAME "Bls12381G2"

namespace fibjs {

struct EmbedCert {
    int32_t size;
    const char* data;
};

extern EmbedCert g_root_ca[];

template <typename T, void (*deleter)(T*)>
class AutoPointer {
public:
    AutoPointer(T* ptr = NULL)
        : m_ptr(ptr)
    {
    }

    ~AutoPointer()
    {
        if (m_ptr)
            deleter(m_ptr);
    }

public:
    T* operator=(T* ptr)
    {
        if (m_ptr)
            deleter(m_ptr);
        m_ptr = ptr;

        return m_ptr;
    }

    operator T*() const
    {
        return m_ptr;
    }

    T* operator->() const
    {
        return m_ptr;
    }

    operator T*&()
    {
        return m_ptr;
    }

    T* release()
    {
        T* ptr = m_ptr;
        m_ptr = NULL;
        return ptr;
    }

private:
    AutoPointer(const AutoPointer&) = delete;
    AutoPointer& operator=(const AutoPointer&) = delete;

private:
    T* m_ptr = NULL;
};

using ASN1Pointer = AutoPointer<ASN1_STRING, ASN1_STRING_free>;
using BignumCtxPointer = AutoPointer<BN_CTX, BN_CTX_free>;
using BignumPointer = AutoPointer<BIGNUM, BN_clear_free>;
using BIOPointer = AutoPointer<BIO, BIO_free_all>;
using CipherCtxPointer = AutoPointer<EVP_CIPHER_CTX, EVP_CIPHER_CTX_free>;
using DHPointer = AutoPointer<DH, DH_free>;
using DsaPointer = AutoPointer<DSA, DSA_free>;
using DsaSigPointer = AutoPointer<DSA_SIG, DSA_SIG_free>;
using ECDSASigPointer = AutoPointer<ECDSA_SIG, ECDSA_SIG_free>;
using ECGroupPointer = AutoPointer<EC_GROUP, EC_GROUP_free>;
using ECKeyPointer = AutoPointer<EC_KEY, EC_KEY_free>;
using ECPointer = AutoPointer<EC_KEY, EC_KEY_free>;
using ECPointPointer = AutoPointer<EC_POINT, EC_POINT_free>;
using EVPKeyCtxPointer = AutoPointer<EVP_PKEY_CTX, EVP_PKEY_CTX_free>;
using EVPKeyPointer = AutoPointer<EVP_PKEY, EVP_PKEY_free>;
using EVPMDPointer = AutoPointer<EVP_MD_CTX, EVP_MD_CTX_free>;
using HMACCtxPointer = AutoPointer<HMAC_CTX, HMAC_CTX_free>;
using X509NamePointer = AutoPointer<X509_NAME, X509_NAME_free>;
using NetscapeSPKIPointer = AutoPointer<NETSCAPE_SPKI, NETSCAPE_SPKI_free>;
using PKCS8Pointer = AutoPointer<PKCS8_PRIV_KEY_INFO, PKCS8_PRIV_KEY_INFO_free>;
using RsaPointer = AutoPointer<RSA, RSA_free>;
using SSLCtxPointer = AutoPointer<SSL_CTX, SSL_CTX_free>;
using SSLPointer = AutoPointer<SSL, SSL_free>;
using SSLSessionPointer = AutoPointer<SSL_SESSION, SSL_SESSION_free>;
using X509Pointer = AutoPointer<X509, X509_free>;
using X509ReqPointer = AutoPointer<X509_REQ, X509_REQ_free>;
using X509ExtPointer = AutoPointer<X509_EXTENSION, X509_EXTENSION_free>;

result_t randomBytes(uint8_t* buf, int32_t size);

// The subject of a certificate or a certificate request, in the two forms the
// IDL accepts: a name->value map, written in property order, or an array of
// SubjectAttribute records, which also keeps the array order and allows the
// same attribute type twice. An attribute name is a short name (`CN`, `O`, ...)
// or a numeric OID; the values are written as UTF-8.
using SubjectNameInput = std::variant<StringMap, std::vector<obj_ptr<SubjectAttribute>>>;
result_t build_subject_name(const SubjectNameInput& subject, X509NamePointer& retVal);

const EVP_MD* _evp_md_type(const char* algo);
int GetCurveFromName(const char* name);
// The diagnostic pair rides into the value at construction (the failing layer
// builds it; there is no upper-layer merge).
result_t openssl_error(const char* arg_name = nullptr, const exlib::string& arg_value = exlib::string());

inline result_t GetKeyBuffer(Isolate* isolate, v8::Local<v8::Object> o, obj_ptr<Buffer_base>& buf)
{
    result_t hr;
    v8::Local<v8::Value> v;
    hr = GetConfigValue(o, "key", v, true);
    if (hr.failed())
        return hr;

    if (v->IsString()) {
        exlib::string _buf;
        exlib::string encoding = "utf8";

        hr = GetArgumentValue(isolate, v, _buf);
        if (hr.failed())
            return hr;

        hr = GetConfigValue(o, "encoding", encoding, true);
        if (hr.failed_other_than(CALL_E_PARAMNOTOPTIONAL))
            return hr;

        hr = commonDecode(encoding, _buf, _buf);
        if (hr.failed())
            return hr;

        buf = new Buffer((const unsigned char*)_buf.c_str(), _buf.length());
    } else {
        obj_ptr<Buffer_base> _buf;
        hr = GetArgumentValue(isolate, v, _buf);
        if (hr.failed())
            return hr;
        buf = _buf;
    }

    return result_t();
}

inline result_t return_bio(BIO* bio, exlib::string& retVal)
{
    BUF_MEM* mem = nullptr;
    BIO_get_mem_ptr(bio, &mem);
    retVal = exlib::string(mem->data, mem->length);
    return result_t();
}

const int kX509NameFlagsMultiline = ASN1_STRFLGS_ESC_2253 | ASN1_STRFLGS_ESC_CTRL | ASN1_STRFLGS_UTF8_CONVERT | XN_FLAG_SEP_MULTILINE | XN_FLAG_FN_SN;
const int kX509NameFlagsRFC2253WithinUtf8JSON = XN_FLAG_RFC2253 & ~ASN1_STRFLGS_ESC_MSB & ~ASN1_STRFLGS_ESC_CTRL;

extern const char* xfKeyUsages[];
extern const char* xfCertTypes[];

inline int okp_curve_nid(const char* name)
{
    if (!qstricmp(name, "X25519"))
        return NID_X25519;
    if (!qstricmp(name, "X448"))
        return NID_X448;
    if (!qstricmp(name, "Ed25519"))
        return NID_ED25519;
    if (!qstricmp(name, "Ed448"))
        return NID_ED448;
    if (!qstricmp(name, "Bls12381G1"))
        return NID_BLS12_381_G1;
    if (!qstricmp(name, "Bls12381G2"))
        return NID_BLS12_381_G2;

    return NID_undef;
}

inline const char* okp_curve_name(int nid)
{
    switch (nid) {
    case NID_X25519:
        return "X25519";
    case NID_X448:
        return "X448";
    case NID_ED25519:
        return "Ed25519";
    case NID_ED448:
        return "Ed448";
    case NID_BLS12_381_G1:
        return "Bls12381G1";
    case NID_BLS12_381_G2:
        return "Bls12381G2";
    }

    return NULL;
}

inline bool is_okp_curve(int nid)
{
    return nid == NID_X25519 || nid == NID_X448
        || nid == NID_ED25519 || nid == NID_ED448
        || nid == NID_BLS12_381_G1 || nid == NID_BLS12_381_G2;
}

// Provider keys do not get a legacy NID: EVP_PKEY_id() returns
// EVP_PKEY_NONE for them.  These helpers keep the OKP paths working for both
// legacy keys and the provider-backed BLS keys.
inline bool is_bls_pkey(const EVP_PKEY* key)
{
    return EVP_PKEY_is_a(key, BLS12_381_G1_NAME)
        || EVP_PKEY_is_a(key, BLS12_381_G2_NAME);
}

inline const char* pkey_curve_name(const EVP_PKEY* key)
{
    if (EVP_PKEY_is_a(key, BLS12_381_G1_NAME))
        return BLS12_381_G1_NAME;
    if (EVP_PKEY_is_a(key, BLS12_381_G2_NAME))
        return BLS12_381_G2_NAME;
    return okp_curve_name(EVP_PKEY_id(key));
}

inline bool is_okp_pkey(const EVP_PKEY* key)
{
    return is_bls_pkey(key) || is_okp_curve(EVP_PKEY_id(key));
}

inline bool pkey_same_type(const EVP_PKEY* a, const EVP_PKEY* b)
{
    if (EVP_PKEY_id(a) != EVP_PKEY_id(b))
        return false;
    if (EVP_PKEY_id(a) == EVP_PKEY_NONE) {
        const char* na = EVP_PKEY_get0_type_name(a);
        const char* nb = EVP_PKEY_get0_type_name(b);
        return na != nullptr && nb != nullptr && strcmp(na, nb) == 0;
    }
    return true;
}

// Provider keys may report EVP_PKEY_NONE from EVP_PKEY_id().  These helpers
// ask the key management layer when the legacy NID is not available.
inline bool pkey_is_sm2(const EVP_PKEY* key)
{
    return EVP_PKEY_id(key) == EVP_PKEY_SM2 || EVP_PKEY_is_a(key, "SM2");
}

inline bool pkey_is_ec(const EVP_PKEY* key)
{
    return EVP_PKEY_id(key) == EVP_PKEY_EC || EVP_PKEY_is_a(key, "EC");
}

inline bool pkey_is_ec_or_sm2(const EVP_PKEY* key)
{
    return pkey_is_sm2(key) || pkey_is_ec(key);
}

inline bool pkey_is_rsa(const EVP_PKEY* key)
{
    int id = EVP_PKEY_id(key);
    return id == EVP_PKEY_RSA || id == EVP_PKEY_RSA2
        || EVP_PKEY_is_a(key, "RSA");
}

inline bool pkey_is_rsa_pss(const EVP_PKEY* key)
{
    return EVP_PKEY_id(key) == EVP_PKEY_RSA_PSS
        || EVP_PKEY_is_a(key, "RSA-PSS");
}

inline bool pkey_is_dsa(const EVP_PKEY* key)
{
    return EVP_PKEY_id(key) == EVP_PKEY_DSA || EVP_PKEY_is_a(key, "DSA");
}

inline bool pkey_is_dh(const EVP_PKEY* key)
{
    return EVP_PKEY_id(key) == EVP_PKEY_DH || EVP_PKEY_is_a(key, "DH");
}

enum DSASigEnc {
    kSigEncDER,
    kSigEncP1363
};

static const unsigned int kNoDsaSignature = std::numeric_limits<unsigned int>::max();
static const int DEFAULT_PADDING = std::numeric_limits<int>::max();
static const int NO_SALTLEN = std::numeric_limits<int>::max();

result_t _sign(exlib::string algorithm, Buffer_base* data, KeyObject_base* privateKey, DSASigEnc enc, int padding, int salt_len, obj_ptr<Buffer_base>& retVal, Buffer_base* context = nullptr);
result_t _verify(exlib::string algorithm, Buffer_base* data, KeyObject_base* publicKey, Buffer_base* signature,
    DSASigEnc enc, int padding, int salt_len, bool& retVal, Buffer_base* context = nullptr);

}
