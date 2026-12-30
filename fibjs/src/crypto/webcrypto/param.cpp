/*
 * param.cpp
 *
 *  Created on: Aug 25, 2014
 *      Author: lion
 */

#include "object.h"
#include "errhelp.h"
#include "CryptoKey.h"
#include "webcrypto_util.h"

namespace fibjs {

result_t CryptoKey::get_param(v8::Local<v8::Object> params, bool extractable, std::vector<exlib::string>& usages)
{
    result_t hr;
    exlib::string name;

    m_extractable = extractable;

    for (const exlib::string& usage : usages) {
        if (qstrcmp(usage.c_str(), "sign")
            && qstrcmp(usage.c_str(), "verify")
            && qstrcmp(usage.c_str(), "encrypt")
            && qstrcmp(usage.c_str(), "decrypt")
            && qstrcmp(usage.c_str(), "wrapKey")
            && qstrcmp(usage.c_str(), "unwrapKey")
            && qstrcmp(usage.c_str(), "deriveKey")
            && qstrcmp(usage.c_str(), "deriveBits")
            && qstrcmp(usage.c_str(), "encapsulateBits")
            && qstrcmp(usage.c_str(), "encapsulateKey")
            && qstrcmp(usage.c_str(), "decapsulateBits")
            && qstrcmp(usage.c_str(), "decapsulateKey"))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: unknown key usage: " + usage);

        add_usage(usage);
    }

    hr = GetConfigValue(params, "name", name, true);
    if (hr.failed())
        return hr;

    if (qstricmp(name.c_str(), "ECDSA") == 0)
        return get_ecdsa_param(params);

    if (qstricmp(name.c_str(), "Ed25519") == 0)
        return get_ed25519_param(params);

    if (qstricmp(name.c_str(), "X25519") == 0)
        return get_x25519_param(params);

    if (qstricmp(name.c_str(), "ECDH") == 0)
        return get_ecdh_param(params);

    if (qstricmp(name.c_str(), "HMAC") == 0)
        return get_hmac_param(params);

    if (qstricmp(name.c_str(), "AES-CTR") == 0 || qstricmp(name.c_str(), "AES-CBC") == 0
        || qstricmp(name.c_str(), "AES-GCM") == 0 || qstricmp(name.c_str(), "AES-KW") == 0)
        return get_aes_param(params);

    if (qstricmp(name.c_str(), "RSASSA-PKCS1-v1_5") == 0 || qstricmp(name.c_str(), "RSA-PSS") == 0
        || qstricmp(name.c_str(), "RSA-OAEP") == 0)
        return get_rsa_param(params);

    if (qstricmp(name.c_str(), "PBKDF2") == 0 || qstricmp(name.c_str(), "HKDF") == 0)
        return get_kdf_param(params);

    if (qstricmp(name.c_str(), "ML-DSA-44") == 0
        || qstricmp(name.c_str(), "ML-DSA-65") == 0
        || qstricmp(name.c_str(), "ML-DSA-87") == 0)
        return get_ml_dsa_param(name, params);

    if (qstricmp(name.c_str(), "ML-KEM-512") == 0
        || qstricmp(name.c_str(), "ML-KEM-768") == 0
        || qstricmp(name.c_str(), "ML-KEM-1024") == 0)
        return get_ml_kem_param(name, params);

    exlib::string hybrid_name;
    if (hybrid_kem_lookup(name, hybrid_name))
        return get_hybrid_kem_param(hybrid_name);

    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: unknown key name: " + name);
}

result_t CryptoKey::check_ml_kem_usage()
{
    for (auto& it : m_usageMap) {
        if (qstrcmp(it.first.c_str(), "encapsulateBits")
            && qstrcmp(it.first.c_str(), "encapsulateKey")
            && qstrcmp(it.first.c_str(), "decapsulateBits")
            && qstrcmp(it.first.c_str(), "decapsulateKey"))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: usage " + it.first + " is not allowed for ML-KEM key");
    }

    return result_t();
}

result_t CryptoKey::get_ml_dsa_param(exlib::string name, v8::Local<v8::Object> params)
{
    const PqcKeyInfo* info = pqc_key_info_by_type(name.c_str());

    if (info == nullptr || info->kind != PqcKind::kMlDsa)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: unknown key name: " + name);

    m_key_type = kKeyNameMLDsa;
    m_algorithm->add("name", info->ossl_name);

    return check_asymmetric_usage("ML-DSA");
}

result_t CryptoKey::get_ml_kem_param(exlib::string name, v8::Local<v8::Object> params)
{
    const PqcKeyInfo* info = pqc_key_info_by_type(name.c_str());

    if (info == nullptr || info->kind != PqcKind::kMlKem)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: unknown key name: " + name);

    m_key_type = kKeyNameMLKem;
    m_algorithm->add("name", info->ossl_name);

    return check_ml_kem_usage();
}

result_t CryptoKey::get_hybrid_kem_param(exlib::string name)
{
    m_key_type = kKeyNameHybridKem;
    m_algorithm->add("name", name);

    return check_ml_kem_usage();
}

result_t CryptoKey::check_asymmetric_usage(const char* algorithm)
{
    for (auto& it : m_usageMap) {
        if (qstrcmp(it.first.c_str(), "sign")
            && qstrcmp(it.first.c_str(), "verify"))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: usage " + it.first + " is not allowed for " + algorithm + " key");
    }

    return result_t();
}

static result_t get_named_curve(v8::Local<v8::Object> params, obj_ptr<NObject>& algorithm)
{
    exlib::string namedCurve;
    result_t hr = GetConfigValue(params, "namedCurve", namedCurve, true);
    if (hr.failed())
        return hr;

    if (qstricmp(namedCurve.c_str(), "P-256") == 0)
        algorithm->add("namedCurve", "P-256");
    else if (qstricmp(namedCurve.c_str(), "P-384") == 0)
        algorithm->add("namedCurve", "P-384");
    else if (qstricmp(namedCurve.c_str(), "P-521") == 0)
        algorithm->add("namedCurve", "P-521");
    else
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: unknown curve name: " + namedCurve);

    return result_t();
}

result_t CryptoKey::get_ecdsa_param(v8::Local<v8::Object> params)
{
    m_key_type = kKeyNameECDSA;
    m_algorithm->add("name", "ECDSA");

    result_t hr = get_named_curve(params, m_algorithm);
    if (hr.failed())
        return hr;

    return check_asymmetric_usage("ECDSA");
}

result_t CryptoKey::get_ed25519_param(v8::Local<v8::Object> params)
{
    m_key_type = kKeyNameEd25519;
    m_algorithm->add("name", "Ed25519");

    return check_asymmetric_usage("Ed25519");
}

result_t CryptoKey::get_x25519_param(v8::Local<v8::Object> params)
{
    m_key_type = kKeyNameX25519;
    m_algorithm->add("name", "X25519");

    return check_key_agreement_usage("X25519");
}

result_t CryptoKey::get_ecdh_param(v8::Local<v8::Object> params)
{
    m_key_type = kKeyNameECDH;
    m_algorithm->add("name", "ECDH");

    result_t hr = get_named_curve(params, m_algorithm);
    if (hr.failed())
        return hr;

    return check_key_agreement_usage("ECDH");
}

result_t CryptoKey::check_key_agreement_usage(const char* algorithm)
{
    for (auto& it : m_usageMap) {
        if (qstrcmp(it.first.c_str(), "deriveKey")
            && qstrcmp(it.first.c_str(), "deriveBits"))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: usage " + it.first + " is not allowed for " + algorithm + " key");
    }

    return result_t();
}

result_t CryptoKey::get_hmac_param(v8::Local<v8::Object> params)
{
    Isolate* isolate = holder();
    result_t hr;
    exlib::string hash;

    m_key_type = kKeyNameHMAC;
    m_algorithm->add("name", "HMAC");

    // Get hash parameter; the key algorithm reports the normalized name
    hr = get_hash_param(isolate, params, "HMAC", hash);
    if (hr.failed())
        return hr;

    // Create hash object with name property
    obj_ptr<NObject> hashObj = new NObject();
    hashObj->add("name", hash);
    m_algorithm->add("hash", hashObj);

    // optional key length in bits, used by generateKey; read here so the async
    // phase never needs the JS parameters object. HmacKeyGenParams.length is a
    // bit count, so non-byte lengths (9, 130, ...) are legal.
    int32_t length = 0;
    if (GetConfigValue(params, "length", length, true).ok()) {
        if (length <= 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: HMAC key length must be positive");

        m_algorithm->add("length", length);
    }

    // Check HMAC specific usages
    for (auto& it : m_usageMap) {
        if (qstrcmp(it.first.c_str(), "sign")
            && qstrcmp(it.first.c_str(), "verify"))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: usage " + it.first + " is not allowed for HMAC key");
    }

    return result_t();
}

result_t CryptoKey::get_aes_param(v8::Local<v8::Object> params)
{
    result_t hr;
    exlib::string name;

    hr = GetConfigValue(params, "name", name, true);
    if (hr.failed())
        return hr;

    const char* canonical;
    if (qstricmp(name.c_str(), "AES-CTR") == 0)
        canonical = "AES-CTR";
    else if (qstricmp(name.c_str(), "AES-CBC") == 0)
        canonical = "AES-CBC";
    else if (qstricmp(name.c_str(), "AES-GCM") == 0)
        canonical = "AES-GCM";
    else if (qstricmp(name.c_str(), "AES-KW") == 0)
        canonical = "AES-KW";
    else
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: unknown key name: " + name);

    m_key_type = kKeyNameAES;
    m_algorithm->add("name", canonical);

    // generateKey requires the length; importKey derives it from the material
    // in check_aes_import_param(), so an explicit length is only validated here.
    int32_t length = 0;
    hr = GetConfigValue(params, "length", length, true);
    if (hr.ok()) {
        if (length != 128 && length != 192 && length != 256)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: AES key length must be 128, 192 or 256 bits");

        m_algorithm->add("length", length);
    } else if (!hr.is_param_missing())
        return hr;

    bool kw = qstricmp(canonical, "AES-KW") == 0;
    for (auto& it : m_usageMap) {
        bool allowed;
        if (kw)
            allowed = qstrcmp(it.first.c_str(), "wrapKey") == 0
                || qstrcmp(it.first.c_str(), "unwrapKey") == 0;
        else
            allowed = qstrcmp(it.first.c_str(), "encrypt") == 0
                || qstrcmp(it.first.c_str(), "decrypt") == 0
                || qstrcmp(it.first.c_str(), "wrapKey") == 0
                || qstrcmp(it.first.c_str(), "unwrapKey") == 0;

        if (!allowed)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: usage " + it.first + " is not allowed for " + canonical + " key");
    }

    return result_t();
}

result_t CryptoKey::get_rsa_param(v8::Local<v8::Object> params)
{
    Isolate* isolate = holder();
    result_t hr;
    exlib::string name;

    hr = GetConfigValue(params, "name", name, true);
    if (hr.failed())
        return hr;

    bool signing = true;
    const char* canonical;

    if (qstricmp(name.c_str(), "RSASSA-PKCS1-v1_5") == 0)
        canonical = "RSASSA-PKCS1-v1_5";
    else if (qstricmp(name.c_str(), "RSA-PSS") == 0)
        canonical = "RSA-PSS";
    else if (qstricmp(name.c_str(), "RSA-OAEP") == 0) {
        canonical = "RSA-OAEP";
        signing = false;
    } else
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: unknown key name: " + name);

    m_key_type = kKeyNameRSA;
    m_algorithm->add("name", canonical);

    // RsaHashedKeyGenParams/RsaHashedImportParams require the hash
    exlib::string hash;
    hr = get_hash_param(isolate, params, canonical, hash);
    if (hr.failed())
        return hr;

    obj_ptr<NObject> hashObj = new NObject();
    hashObj->add("name", hash);
    m_algorithm->add("hash", hashObj);

    // generateKey requires modulusLength; importKey derives it from the key
    int32_t modulusLength = 0;
    hr = GetConfigValue(params, "modulusLength", modulusLength, true);
    if (hr.ok()) {
        if (modulusLength <= 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: modulusLength must be a positive number");

        m_algorithm->add("modulusLength", modulusLength);
    } else if (!hr.is_param_missing())
        return hr;

    // generateKey requires publicExponent; importKey derives it from the key
    obj_ptr<Buffer_base> publicExponent;
    v8::Local<v8::Value> _publicExponent = params->Get(isolate->context(), isolate->NewString("publicExponent"))
                                               .FromMaybe(v8::Local<v8::Value>());
    if (!_publicExponent.IsEmpty() && !_publicExponent->IsUndefined() && !_publicExponent->IsNull()) {
        hr = GetArgumentValue(isolate, _publicExponent, publicExponent);
        if (hr.failed())
            return hr;

        Buffer* e = Buffer::Cast(publicExponent);

        // Big-endian leading zeros are legal padding (Node accepts them) and
        // are dropped from the reported algorithm record, matching Node 27.
        size_t start = 0;
        while (start + 1 < e->length() && e->data()[start] == 0)
            start++;

        size_t expLength = e->length() - start;
        if (expLength == 0 || expLength > 4)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: publicExponent must be a 1-4 byte big-endian number");

        uint32_t value = 0;
        for (size_t i = start; i < e->length(); i++)
            value = (value << 8) | e->data()[i];

        if (value < 3 || (value & 1) == 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: publicExponent must be an odd number greater than 1");

        m_algorithm->add("publicExponent", new Buffer(e->data() + start, expLength));
    }

    for (auto& it : m_usageMap) {
        bool allowed;
        if (signing)
            allowed = qstrcmp(it.first.c_str(), "sign") == 0
                || qstrcmp(it.first.c_str(), "verify") == 0;
        else
            allowed = qstrcmp(it.first.c_str(), "encrypt") == 0
                || qstrcmp(it.first.c_str(), "decrypt") == 0
                || qstrcmp(it.first.c_str(), "wrapKey") == 0
                || qstrcmp(it.first.c_str(), "unwrapKey") == 0;

        if (!allowed)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: usage " + it.first + " is not allowed for " + canonical + " key");
    }

    return result_t();
}

result_t CryptoKey::get_kdf_param(v8::Local<v8::Object> params)
{
    result_t hr;
    exlib::string name;

    hr = GetConfigValue(params, "name", name, true);
    if (hr.failed())
        return hr;

    const char* canonical;
    if (qstricmp(name.c_str(), "PBKDF2") == 0) {
        canonical = "PBKDF2";
        m_key_type = kKeyNamePBKDF2;
    } else if (qstricmp(name.c_str(), "HKDF") == 0) {
        canonical = "HKDF";
        m_key_type = kKeyNameHKDF;
    } else
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: unknown key name: " + name);

    m_algorithm->add("name", canonical);

    // KDF base keys are never extractable (Node and the specification agree)
    if (m_extractable)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("WebCrypto: %s keys are not extractable", canonical);

    for (auto& it : m_usageMap) {
        if (qstrcmp(it.first.c_str(), "deriveKey")
            && qstrcmp(it.first.c_str(), "deriveBits"))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: usage " + it.first + " is not allowed for " + canonical + " key");
    }

    return result_t();
}

result_t CryptoKey::check_asymmetric_import_usage()
{
    if (m_key->type() == KeyObject::kKeyTypePrivate) {
        if (m_usageMap.find("sign") == m_usageMap.end())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: private key must have 'sign' usage");
        if (m_usageMap.find("verify") != m_usageMap.end())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: private key must not have 'verify' usage");
    } else {
        if (m_usageMap.find("verify") == m_usageMap.end())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: public key must have 'verify' usage");
        if (m_usageMap.find("sign") != m_usageMap.end())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: public key must not have 'sign' usage");
    }

    return result_t();
}

result_t CryptoKey::check_ec_curve()
{
    const char* namedCurve = m_key->namedCurve();
    exlib::string expected = m_algorithm->get("namedCurve").string();

    if (!namedCurve || qstricmp(namedCurve, expected.c_str()) != 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("WebCrypto: invalid key algorithm, key curve '%s' does not match '%s'.", namedCurve ? namedCurve : "(null)", expected.c_str());

    return result_t();
}

result_t CryptoKey::check_ecdsa_import_param()
{
    result_t hr = check_ec_curve();
    if (hr.failed())
        return hr;

    return check_asymmetric_import_usage();
}

result_t CryptoKey::check_ed25519_import_param()
{
    // Ed25519 keys don't have namedCurve parameter to check like ECDSA
    // For Ed25519, we just need to verify the key type matches
    return check_asymmetric_import_usage();
}

result_t CryptoKey::check_x25519_import_param()
{
    EVP_PKEY* pkey = m_key ? m_key->pkey() : nullptr;
    if (pkey == nullptr || !EVP_PKEY_is_a(pkey, "X25519"))
        return errhelp::dom_error("DataError", "Invalid key type");

    return check_key_agreement_import_usage("X25519");
}

result_t CryptoKey::check_ecdh_import_param()
{
    result_t hr = check_ec_curve();
    if (hr.failed())
        return hr;

    return check_key_agreement_import_usage("ECDH");
}

result_t CryptoKey::check_key_agreement_import_usage(const char* algorithm)
{
    if (m_key->type() == KeyObject::kKeyTypePrivate) {
        if (m_usageMap.find("deriveKey") == m_usageMap.end()
            && m_usageMap.find("deriveBits") == m_usageMap.end())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message(exlib::string("WebCrypto: ") + algorithm + " private key must have 'deriveKey' or 'deriveBits' usage");
    } else if (!m_usageMap.empty()) {
        // Public key agreement keys carry no usages
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message(exlib::string("WebCrypto: ") + algorithm + " public key must not have any usages");
    }

    return result_t();
}

result_t CryptoKey::check_ml_dsa_import_param()
{
    const PqcKeyInfo* info = m_key->pkey() ? pqc_key_info(m_key->pkey()) : nullptr;
    if (info == nullptr || info->kind != PqcKind::kMlDsa
        || qstricmp(info->ossl_name, m_algorithm->get("name").string().c_str()))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("WebCrypto: invalid ML-DSA key type, expected '%s'.", m_algorithm->get("name").string().c_str());

    // ML-DSA follows the same sign/verify split as ECDSA and Ed25519.
    return check_asymmetric_import_usage();
}

result_t CryptoKey::check_ml_kem_import_param()
{
    const PqcKeyInfo* info = m_key->pkey() ? pqc_key_info(m_key->pkey()) : nullptr;
    if (info == nullptr || info->kind != PqcKind::kMlKem
        || qstricmp(info->ossl_name, m_algorithm->get("name").string().c_str()))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("WebCrypto: invalid ML-KEM key type, expected '%s'.", m_algorithm->get("name").string().c_str());

    bool is_private = m_key->type() == KeyObject::kKeyTypePrivate;
    bool has_encapsulate = m_usageMap.find("encapsulateBits") != m_usageMap.end()
        || m_usageMap.find("encapsulateKey") != m_usageMap.end();
    bool has_decapsulate = m_usageMap.find("decapsulateBits") != m_usageMap.end()
        || m_usageMap.find("decapsulateKey") != m_usageMap.end();

    if (is_private) {
        if (!has_decapsulate)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: ML-KEM private key must have 'decapsulateBits' or 'decapsulateKey' usage");
        if (has_encapsulate)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: ML-KEM private key must not have encapsulation usages");
    } else {
        if (!has_encapsulate)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: ML-KEM public key must have 'encapsulateBits' or 'encapsulateKey' usage");
        if (has_decapsulate)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: ML-KEM public key must not have decapsulation usages");
    }

    return check_ml_kem_usage();
}

result_t CryptoKey::check_hybrid_kem_import_param()
{
    if (m_key == nullptr || m_secondaryKey == nullptr)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: invalid hybrid KEM key");

    const PqcKeyInfo* pq = m_key->pkey() ? pqc_key_info(m_key->pkey()) : nullptr;
    if (pq == nullptr || pq->kind != PqcKind::kMlKem)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: invalid hybrid KEM PQ component");

    bool is_private = m_key->type() == KeyObject::kKeyTypePrivate;
    if (m_secondaryKey->type() != (is_private ? KeyObject::kKeyTypePrivate : KeyObject::kKeyTypePublic))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: hybrid KEM components have inconsistent key types");

    bool has_encapsulate = m_usageMap.find("encapsulateBits") != m_usageMap.end()
        || m_usageMap.find("encapsulateKey") != m_usageMap.end();
    bool has_decapsulate = m_usageMap.find("decapsulateBits") != m_usageMap.end()
        || m_usageMap.find("decapsulateKey") != m_usageMap.end();

    if (is_private) {
        if (!has_decapsulate)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: hybrid KEM private key must have 'decapsulateBits' or 'decapsulateKey' usage");
        if (has_encapsulate)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: hybrid KEM private key must not have encapsulation usages");
    } else {
        if (!has_encapsulate)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: hybrid KEM public key must have 'encapsulateBits' or 'encapsulateKey' usage");
        if (has_decapsulate)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: hybrid KEM public key must not have decapsulation usages");
    }

    return check_ml_kem_usage();
}

result_t CryptoKey::check_import_param()
{
    if (m_key_type == kKeyNameECDSA)
        return check_ecdsa_import_param();

    if (m_key_type == kKeyNameEd25519)
        return check_ed25519_import_param();

    if (m_key_type == kKeyNameX25519)
        return check_x25519_import_param();

    if (m_key_type == kKeyNameECDH)
        return check_ecdh_import_param();

    if (m_key_type == kKeyNameHMAC)
        return check_hmac_import_param();

    if (m_key_type == kKeyNameAES)
        return check_aes_import_param();

    if (m_key_type == kKeyNameRSA)
        return check_rsa_import_param();

    if (m_key_type == kKeyNamePBKDF2 || m_key_type == kKeyNameHKDF)
        return check_kdf_import_param();

    if (m_key_type == kKeyNameMLDsa)
        return check_ml_dsa_import_param();

    if (m_key_type == kKeyNameMLKem)
        return check_ml_kem_import_param();

    if (m_key_type == kKeyNameHybridKem)
        return check_hybrid_kem_import_param();

    return check_asymmetric_import_usage();
}

result_t CryptoKey::check_hmac_import_param()
{
    // HMAC keys are secret keys, not public/private
    // Check for valid usages
    bool hasSign = m_usageMap.find("sign") != m_usageMap.end();
    bool hasVerify = m_usageMap.find("verify") != m_usageMap.end();

    if (!hasSign && !hasVerify)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: HMAC key must have at least 'sign' or 'verify' usage");

    // Check for invalid usages
    for (auto& it : m_usageMap) {
        if (qstrcmp(it.first.c_str(), "sign")
            && qstrcmp(it.first.c_str(), "verify"))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: HMAC key must not have '" + it.first + "' usage");
    }

    // HmacImportParams.length is a bit count: it cannot exceed the imported
    // material, and a smaller value truncates the material (masking the bits
    // after the requested length), the same way Node imports HMAC keys.
    int32_t actual = (int32_t)m_key->length() * 8;
    Variant v;

    if (m_algorithm->get("length", v).has_value()) {
        int32_t declared = v.intVal();

        if (declared > actual)
            return errhelp::dom_error("DataError", "Invalid key length");

        if (declared < actual) {
            int32_t bytes = (declared - 1) / 8 + 1;
            const uint8_t* data = (const uint8_t*)((KeyObject*)m_key.get())->data();
            std::vector<uint8_t> material(data, data + bytes);

            if (declared % 8)
                material[bytes - 1] &= (uint8_t)(0xff << (8 - declared % 8));

            obj_ptr<KeyObject> truncated = new KeyObject();
            result_t hr = truncated->createSecretKey(material.data(), material.size());
            if (hr.failed())
                return hr;

            m_key = truncated;
        }

        m_algorithm->add("length", declared);
    } else
        m_algorithm->add("length", actual);

    return result_t();
}

result_t CryptoKey::check_aes_import_param()
{
    if (!m_key || m_key->type() != KeyObject::kKeyTypeSecret)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: AES key must be a secret key");

    int32_t length = (int32_t)m_key->length() * 8;
    if (length != 128 && length != 192 && length != 256)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: AES key data must be 16, 24 or 32 bytes");

    // The material is the source of truth for importKey: Node derives the
    // length from the bytes even when the algorithm object names another one.
    m_algorithm->add("length", length);

    return result_t();
}

result_t CryptoKey::check_rsa_import_param()
{
    if (!m_key)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: RSA key material was not imported");

    EVP_PKEY* pkey = m_key->pkey();
    if (pkey == NULL)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: invalid RSA key");

    int type = EVP_PKEY_base_id(pkey);
    if (type != EVP_PKEY_RSA && type != EVP_PKEY_RSA_PSS)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: key is not an RSA key");

    exlib::string name = m_algorithm->get("name").string();
    bool signing = name != "RSA-OAEP";
    bool isPrivate = m_key->type() == KeyObject::kKeyTypePrivate;
    bool hasPrivateUsage = false;

    for (auto& it : m_usageMap) {
        bool allowed;
        if (signing)
            allowed = isPrivate ? qstrcmp(it.first.c_str(), "sign") == 0
                                : qstrcmp(it.first.c_str(), "verify") == 0;
        else
            allowed = isPrivate
                ? (qstrcmp(it.first.c_str(), "decrypt") == 0
                      || qstrcmp(it.first.c_str(), "unwrapKey") == 0)
                : (qstrcmp(it.first.c_str(), "encrypt") == 0
                      || qstrcmp(it.first.c_str(), "wrapKey") == 0);

        if (!allowed)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: usage " + it.first + " is not supported for this " + name + " key");

        if (isPrivate)
            hasPrivateUsage = true;
    }

    if (isPrivate && !hasPrivateUsage) {
        if (signing)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: RSA private key must have 'sign' usage");
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: RSA-OAEP private key must have 'decrypt' or 'unwrapKey' usage");
    }

    // RsaHashedKeyAlgorithm carries the modulus and the public exponent; the
    // import parameters only provide the hash, so the two numbers come from the
    // key itself (Node reports the same shape).
    int32_t modulusLength = EVP_PKEY_get_bits(pkey);
    if (modulusLength <= 0)
        return openssl_error();

    BIGNUM* raw = NULL;
    if (EVP_PKEY_get_bn_param(pkey, OSSL_PKEY_PARAM_RSA_E, &raw) <= 0)
        return openssl_error();

    BignumPointer e(raw);
    int32_t len = BN_num_bytes(e);
    obj_ptr<Buffer> publicExponent = new Buffer(NULL, len);
    BN_bn2bin(e, publicExponent->data());

    m_algorithm->add("modulusLength", modulusLength);
    obj_ptr<Buffer_base> exponent = publicExponent;
    m_algorithm->add("publicExponent", exponent);

    return result_t();
}

result_t CryptoKey::check_kdf_import_param()
{
    if (!m_key || m_key->type() != KeyObject::kKeyTypeSecret)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: KDF key must be a secret key");

    return result_t();
}

result_t CryptoKey::check_name(exlib::string name)
{
    if (m_key_type == kKeyNameAES || m_key_type == kKeyNameRSA
        || m_key_type == kKeyNamePBKDF2 || m_key_type == kKeyNameHKDF) {
        exlib::string keyName = m_algorithm->get("name").string();
        if (qstricmp(name.c_str(), keyName.c_str()))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("CryptoKey: invalid key algorithm, expected '%s' but got '%s'.", keyName.c_str(), name.c_str());
    }

    if (m_key_type == kKeyNameECDSA && qstricmp(name.c_str(), "ecdsa"))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("CryptoKey: invalid key algorithm, expected 'ECDSA' but got '%s'.", name.c_str());

    if (m_key_type == kKeyNameEd25519 && qstricmp(name.c_str(), "ed25519"))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("CryptoKey: invalid key algorithm, expected 'Ed25519' but got '%s'.", name.c_str());

    if (m_key_type == kKeyNameX25519 && qstricmp(name.c_str(), "x25519"))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("CryptoKey: invalid key algorithm, expected 'X25519' but got '%s'.", name.c_str());

    if (m_key_type == kKeyNameECDH && qstricmp(name.c_str(), "ecdh"))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("CryptoKey: invalid key algorithm, expected 'ECDH' but got '%s'.", name.c_str());

    if (m_key_type == kKeyNameHMAC && qstricmp(name.c_str(), "hmac"))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("CryptoKey: invalid key algorithm, expected 'HMAC' but got '%s'.", name.c_str());

    return result_t();
}

}
