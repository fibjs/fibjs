/*
 * KeyObject_json.cpp
 *
 *  Created on: Feb 19, 2024
 *      Author: lion
 */

#include "encoding.h"
#include "ifs/crypto.h"
#include "ifs/JwkOtherPrime.h"
#include "KeyObject.h"
#include "Buffer.h"
#include <crypto/evp.h>
#include <crypto/asn1.h>

namespace fibjs {

static result_t GetJwkString(const Jwk& jwk, const char* key, exlib::string& retVal)
{
    const JwkValue* v = jwk.find(key);
    if (!v)
        return setRuntimeError(CALL_E_PARAMNOTOPTIONAL, key);

    const exlib::string* s = std::get_if<exlib::string>(v);
    if (!s)
        return result_t::bad_vartype();

    retVal = *s;
    return result_t();
}

static result_t GetJwkValue(const Jwk& jwk, const char* key, exlib::string& retVal)
{
    exlib::string s;
    result_t hr = GetJwkString(jwk, key, s);
    if (hr.failed())
        return hr;

    base64Decode(s.c_str(), s.length(), retVal);
    return result_t();
}

static result_t GetJwkValue(const Jwk& jwk, const char* key, BIGNUM*& n)
{
    exlib::string s;
    result_t hr = GetJwkValue(jwk, key, s);
    if (hr.failed())
        return hr;

    n = BN_bin2bn((const unsigned char*)s.c_str(), s.length(), nullptr);
    return result_t();
}

result_t KeyObject::ImportJWKRsaKey(const Jwk& key, KeyType type)
{
    result_t hr;

    BignumPointer n;
    BignumPointer e;

    hr = GetJwkValue(key, "e", e);
    if (hr.failed())
        return hr;

    hr = GetJwkValue(key, "n", n);
    if (hr.failed())
        return hr;

    RsaPointer rsa = RSA_new();
    if (RSA_set0_key(rsa, n, e, nullptr) != 1)
        return openssl_error();

    n.release();
    e.release();

    if (type == kKeyTypePrivate || type == kKeyTypeUnknown) {
        int32_t he = 0;

        BignumPointer d;
        BignumPointer p;
        BignumPointer q;
        BignumPointer dp;
        BignumPointer dq;
        BignumPointer qi;

        hr = GetJwkValue(key, "d", d);
        if (hr.is_param_missing() && type == kKeyTypeUnknown)
            he = 1;
        else if (hr.failed())
            return hr;

        hr = GetJwkValue(key, "p", p);
        if (hr.is_param_missing() && type == kKeyTypeUnknown) {
            if (he++ != 1)
                return hr;
        } else if (hr.failed())
            return hr;

        hr = GetJwkValue(key, "q", q);
        if (hr.is_param_missing() && type == kKeyTypeUnknown) {
            if (he++ != 2)
                return hr;
        } else if (hr.failed())
            return hr;

        hr = GetJwkValue(key, "dp", dp);
        if (hr.is_param_missing() && type == kKeyTypeUnknown) {
            if (he++ != 3)
                return hr;
        } else if (hr.failed())
            return hr;

        hr = GetJwkValue(key, "dq", dq);
        if (hr.is_param_missing() && type == kKeyTypeUnknown) {
            if (he++ != 4)
                return hr;
        } else if (hr.failed())
            return hr;

        hr = GetJwkValue(key, "qi", qi);
        if (hr.is_param_missing() && type == kKeyTypeUnknown) {
            if (he++ != 5)
                return hr;
        } else if (hr.failed())
            return hr;

        if (he == 0) {
            if (RSA_set0_key(rsa, nullptr, nullptr, d) != 1)
                return openssl_error();

            if (RSA_set0_factors(rsa, p, q) != 1)
                return openssl_error();

            if (RSA_set0_crt_params(rsa, dp, dq, qi) != 1)
                return openssl_error();

            d.release();
            p.release();
            q.release();
            dp.release();
            dq.release();
            qi.release();

            type = kKeyTypePrivate;
        } else
            type = kKeyTypePublic;
    }

    m_pkey = EVP_PKEY_new();
    if (EVP_PKEY_set1_RSA(m_pkey, rsa) != 1)
        return openssl_error();

    if (type == kKeyTypePrivate)
        if (m_pkey->ameth->pkey_check(m_pkey) != 1)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_OSSL_UNSUPPORTED").with_message("Invalid private key");

    m_keyType = type;

    return result_t();
}

int GetCurveFromName(const char* name)
{
    if (qstricmp(name, "secp256r1") == 0)
        return NID_X9_62_prime256v1;
    if (qstricmp(name, "sm2") == 0)
        return NID_sm2;

    int nid = EC_curve_nist2nid(name);
    if (nid == NID_undef)
        nid = OBJ_sn2nid(name);
    return nid;
}

result_t KeyObject::ImportJWKEcKey(const Jwk& key, KeyType type)
{
    result_t hr;

    exlib::string crv_name;
    hr = GetJwkString(key, "crv", crv_name);
    if (hr.failed())
        return hr;

    int nid = GetCurveFromName(crv_name.c_str());
    if (nid == NID_undef)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_OSSL_UNSUPPORTED").with_format("Invalid JWK EC key: unsupported curve '%s'.", crv_name.c_str());

    BignumPointer x;
    BignumPointer y;

    hr = GetJwkValue(key, "x", x);
    if (hr.failed())
        return hr;

    hr = GetJwkValue(key, "y", y);
    if (hr.failed())
        return hr;

    ECKeyPointer ec = EC_KEY_new_by_curve_name(nid);
    if (EC_KEY_set_public_key_affine_coordinates(ec, x, y) != 1)
        return openssl_error();

    x.release();
    y.release();

    if (type == kKeyTypePrivate || type == kKeyTypeUnknown) {
        BignumPointer d;
        hr = GetJwkValue(key, "d", d);
        if (hr.failed() && type == kKeyTypePrivate)
            return hr;

        if (hr.ok()) {
            if (EC_KEY_set_private_key(ec, d) != 1)
                return openssl_error();

            d.release();

            type = kKeyTypePrivate;
        } else
            type = kKeyTypePublic;
    }

    m_pkey = EVP_PKEY_new();
    if (EVP_PKEY_set1_EC_KEY(m_pkey, ec) != 1)
        return openssl_error();

    if (type == kKeyTypePrivate)
        if (m_pkey->ameth->pkey_check(m_pkey) != 1)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_OSSL_UNSUPPORTED").with_message("Invalid private key");

    m_keyType = type;

    return result_t();
}

result_t KeyObject::ImportJWKOKPKey(const Jwk& key, KeyType type)
{
    result_t hr;

    exlib::string crv_name;
    hr = GetJwkString(key, "crv", crv_name);
    if (hr.failed())
        return hr;

    int nid = okp_curve_nid(crv_name.c_str());
    if (nid == NID_undef)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_OSSL_UNSUPPORTED").with_format("Invalid JWK OKP key: unsupported curve '%s'.", crv_name.c_str());

    // BLS keys are provider keys and cannot be created from a legacy NID;
    // resolve every OKP curve by name instead.
    const char* curve_name = okp_curve_name(nid);
    if (curve_name == nullptr)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_OSSL_UNSUPPORTED").with_format("Invalid JWK OKP key: unsupported curve '%s'.", crv_name.c_str());

    if (type == kKeyTypeUnknown) {
        exlib::string d;
        hr = GetJwkValue(key, "d", d);
        if (hr.is_param_missing()) {
            // No private key component, this is a public key
            exlib::string x;
            hr = GetJwkValue(key, "x", x);
            if (hr.failed())
                return hr;

            m_pkey = EVP_PKEY_new_raw_public_key_ex(nullptr, curve_name, nullptr, (const unsigned char*)x.c_str(), x.length());
            if (!m_pkey)
                return openssl_error();

            type = kKeyTypePublic;
        } else {
            // Has private key component
            if (hr.failed())
                return hr;

            m_pkey = EVP_PKEY_new_raw_private_key_ex(nullptr, curve_name, nullptr, (const unsigned char*)d.c_str(), d.length());
            if (!m_pkey)
                return openssl_error();

            type = kKeyTypePrivate;
        }
    } else if (type == kKeyTypePrivate) {
        exlib::string d;
        hr = GetJwkValue(key, "d", d);
        if (hr.failed())
            return hr;

        m_pkey = EVP_PKEY_new_raw_private_key_ex(nullptr, curve_name, nullptr, (const unsigned char*)d.c_str(), d.length());
        if (!m_pkey)
            return openssl_error();
    } else {
        exlib::string x;
        hr = GetJwkValue(key, "x", x);
        if (hr.failed())
            return hr;

        m_pkey = EVP_PKEY_new_raw_public_key_ex(nullptr, curve_name, nullptr, (const unsigned char*)x.c_str(), x.length());
        if (!m_pkey)
            return openssl_error();
    }

    m_keyType = type;

    return result_t();
}

result_t KeyObject::ImportJWKKey(v8::Local<v8::Object> jwk, KeyType type)
{
    Jwk key;
    result_t hr = GetArgumentValue(Isolate::current(jwk), jwk, key);
    if (hr.failed())
        return hr;
    return ImportJWKKey(key, type);
}

result_t KeyObject::ImportJWKAKPKey(const Jwk& jwk, KeyType type)
{
    result_t hr;

    exlib::string alg;
    hr = GetJwkString(jwk, "alg", alg);
    if (hr.failed())
        return hr;

    const PqcKeyInfo* info = pqc_key_info_by_jwk_alg(alg.c_str());
    if (info == nullptr)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("Invalid JWK alg: '%s'.", alg.c_str());

    exlib::string pub;
    hr = GetJwkValue(jwk, "pub", pub);
    if (hr.failed())
        return hr;

    obj_ptr<Buffer> pub_buf = new Buffer((const unsigned char*)pub.c_str(), pub.length());
    hr = ParseRawKey("raw-public", info->node_name, "", pub_buf, kKeyTypePublic);
    if (hr.failed())
        return hr;

    if (type == kKeyTypePublic)
        return result_t();

    exlib::string priv;
    hr = GetJwkValue(jwk, "priv", priv);
    if (hr.is_param_missing()) {
        if (type == kKeyTypeUnknown)
            return result_t();
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("AKP private JWK requires 'priv'.");
    }
    if (hr.failed())
        return hr;

    const char* format = info->seed_len > 0 ? "raw-seed" : "raw-private";
    obj_ptr<Buffer> priv_buf = new Buffer((const unsigned char*)priv.c_str(), priv.length());
    hr = ParseRawKey(format, info->node_name, "", priv_buf, kKeyTypePrivate);
    if (hr.failed())
        return hr;

    size_t pub_len = 0;
    if (EVP_PKEY_get_raw_public_key(m_pkey, nullptr, &pub_len) != 1
        || pub_len != info->pub_len)
        return openssl_error();

    std::vector<unsigned char> derived(pub_len);
    if (EVP_PKEY_get_raw_public_key(m_pkey, derived.data(), &pub_len) != 1)
        return openssl_error();

    if (CRYPTO_memcmp(derived.data(), pub.data(), pub_len) != 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("JWK 'pub' does not match 'priv'.");

    m_keyType = kKeyTypePrivate;
    return result_t();
}

result_t KeyObject::ImportJWKKey(const Jwk& jwk, KeyType type)
{
    result_t hr;

    exlib::string kty;
    hr = GetJwkString(jwk, "kty", kty);
    if (hr.failed())
        return hr;

    if (kty == "RSA")
        return ImportJWKRsaKey(jwk, type);
    else if (kty == "EC")
        return ImportJWKEcKey(jwk, type);
    else if (kty == "OKP")
        return ImportJWKOKPKey(jwk, type);
    else if (kty == "AKP")
        return ImportJWKAKPKey(jwk, type);
    else if (kty == "oct") {
        // Handle symmetric key (HMAC) import
        exlib::string k;
        hr = GetJwkString(jwk, "k", k);
        if (hr.failed())
            return hr;

        // Decode base64url key data
        exlib::string keyData;
        base64Decode(k.c_str(), k.length(), keyData);

        return createSecretKey((const unsigned char*)keyData.c_str(), keyData.length());
    }

    return result_t::invalid_call();
}

static exlib::string base64Encode(const char* data, size_t size)
{
    exlib::string oct;
    base64Encode(data, size, true, oct);
    return oct;
}

static exlib::string base64Encode(const BIGNUM* n, size_t size = 0)
{
    if (size == 0)
        size = BN_num_bytes(n);
    std::vector<unsigned char> public_exponent(size);
    BN_bn2binpad(n, public_exponent.data(), size);
    return base64Encode((const char*)public_exponent.data(), size);
}

result_t KeyObject::ExportJWKSecretKey(Variant& retVal)
{
    obj_ptr<NObject> jwk = new NObject();

    jwk->add("kty", "oct");
    jwk->add("k", base64Encode((const char*)m_key.data(), m_key.size()));

    retVal = jwk;

    return result_t();
}

result_t KeyObject::ExportJWKRsaKey(Variant& retVal)
{
    obj_ptr<NObject> jwk = new NObject();
    jwk->add("kty", "RSA");

    const RSA* rsa = EVP_PKEY_get0_RSA(m_pkey);

    const BIGNUM* n;
    const BIGNUM* e;
    const BIGNUM* d;

    RSA_get0_key(rsa, &n, &e, &d);
    jwk->add("e", base64Encode(e));
    jwk->add("n", base64Encode(n));

    if (m_keyType == kKeyTypePrivate) {
        const BIGNUM* p;
        const BIGNUM* q;
        const BIGNUM* dp;
        const BIGNUM* dq;
        const BIGNUM* qi;

        RSA_get0_factors(rsa, &p, &q);
        RSA_get0_crt_params(rsa, &dp, &dq, &qi);
        jwk->add("d", base64Encode(d));
        jwk->add("p", base64Encode(p));
        jwk->add("q", base64Encode(q));
        jwk->add("dp", base64Encode(dp));
        jwk->add("dq", base64Encode(dq));
        jwk->add("qi", base64Encode(qi));
    }

    retVal = jwk;

    return result_t();
}

result_t KeyObject::ExportJWKEcKey(Variant& retVal)
{
    const char* crv = namedCurve();
    if (crv == nullptr)
        return openssl_error();

    obj_ptr<NObject> jwk = new NObject();

    jwk->add("kty", "EC");
    jwk->add("crv", crv);

    int degree_bits = EVP_PKEY_bits(m_pkey);
    int degree_bytes = (degree_bits / CHAR_BIT) + (7 + (degree_bits % CHAR_BIT)) / 8;

    BIGNUM* px = nullptr;
    BIGNUM* py = nullptr;
    if (!EVP_PKEY_get_bn_param(m_pkey, OSSL_PKEY_PARAM_EC_PUB_X, &px)
        || !EVP_PKEY_get_bn_param(m_pkey, OSSL_PKEY_PARAM_EC_PUB_Y, &py)) {
        BN_free(px);
        BN_free(py);
        return openssl_error();
    }
    BignumPointer x(px);
    BignumPointer y(py);

    jwk->add("x", base64Encode(x, degree_bytes));
    jwk->add("y", base64Encode(y, degree_bytes));

    if (m_keyType == kKeyTypePrivate) {
        BIGNUM* pd = nullptr;
        if (!EVP_PKEY_get_bn_param(m_pkey, OSSL_PKEY_PARAM_PRIV_KEY, &pd))
            return openssl_error();
        BignumPointer d(pd);
        jwk->add("d", base64Encode(d, degree_bytes));
    }

    retVal = jwk;

    return result_t();
}

result_t KeyObject::ExportJWKOKPKey(Variant& retVal)
{
    obj_ptr<NObject> jwk = new NObject();

    jwk->add("kty", "OKP");
    jwk->add("crv", pkey_curve_name(m_pkey));

    size_t len = 0;
    std::vector<unsigned char> key;

    EVP_PKEY_get_raw_public_key(m_pkey, nullptr, &len);
    key.resize(len);
    EVP_PKEY_get_raw_public_key(m_pkey, key.data(), &len);
    jwk->add("x", base64Encode((const char*)key.data(), len));

    if (m_keyType == kKeyTypePrivate) {
        EVP_PKEY_get_raw_private_key(m_pkey, nullptr, &len);
        key.resize(len);
        EVP_PKEY_get_raw_private_key(m_pkey, key.data(), &len);
        jwk->add("d", base64Encode((const char*)key.data(), len));
    }

    retVal = jwk;

    return result_t();
}

result_t KeyObject::ExportJWKAKPKey(Variant& retVal)
{
    const PqcKeyInfo* info = pqc_key_info(m_pkey);
    if (info == nullptr)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Not a PQC key.");

    obj_ptr<NObject> jwk = new NObject();

    jwk->add("kty", "AKP");
    jwk->add("alg", info->jwk_alg);

    size_t pub_len = 0;
    if (EVP_PKEY_get_raw_public_key(m_pkey, nullptr, &pub_len) != 1)
        return openssl_error();

    std::vector<unsigned char> pub(pub_len);
    if (EVP_PKEY_get_raw_public_key(m_pkey, pub.data(), &pub_len) != 1)
        return openssl_error();
    jwk->add("pub", base64Encode((const char*)pub.data(), pub_len));

    if (m_keyType == kKeyTypePrivate) {
        if (info->seed_len > 0) {
            size_t seed_len = 0;
            if (EVP_PKEY_get_octet_string_param(m_pkey, info->seed_param,
                    nullptr, 0, &seed_len)
                    != 1
                || seed_len != info->seed_len)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE").with_message("This key has no retained seed; JWK private export is unavailable.");

            std::vector<unsigned char> seed(seed_len);
            if (EVP_PKEY_get_octet_string_param(m_pkey, info->seed_param,
                    seed.data(), seed_len, &seed_len)
                != 1)
                return openssl_error();
            jwk->add("priv", base64Encode((const char*)seed.data(), seed_len));
        } else {
            size_t priv_len = 0;
            if (EVP_PKEY_get_raw_private_key(m_pkey, nullptr, &priv_len) != 1)
                return openssl_error();

            std::vector<unsigned char> priv(priv_len);
            if (EVP_PKEY_get_raw_private_key(m_pkey, priv.data(), &priv_len) != 1)
                return openssl_error();
            jwk->add("priv", base64Encode((const char*)priv.data(), priv_len));
        }
    }

    retVal = jwk;

    return result_t();
}

result_t KeyObject::export_json(Variant& retVal)
{
    if (m_keyType == kKeyTypeSecret)
        return ExportJWKSecretKey(retVal);
    else if (pkey_is_pqc(m_pkey))
        return ExportJWKAKPKey(retVal);
    else if (is_okp_pkey(m_pkey))
        return ExportJWKOKPKey(retVal);
    else if (pkey_is_ec_or_sm2(m_pkey))
        return ExportJWKEcKey(retVal);
    else if (pkey_is_rsa(m_pkey) && !pkey_is_rsa_pss(m_pkey))
        return ExportJWKRsaKey(retVal);

    const char* type_name = EVP_PKEY_get0_type_name(m_pkey);
    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("Not supported key type: %s.", type_name ? type_name : "unknown");
}

}
