/*
 * generateKeyPair.cpp
 *
 *  Created on: feb 24, 2024
 *      Author: lion
 */

#include "object.h"
#include "crypto_util.h"
#include "ifs/crypto.h"
#include "Buffer.h"
#include "KeyObject.h"

namespace fibjs {

static EVP_PKEY_CTX* init_param_ctx(int nid)
{
    EVP_PKEY_CTX* ctx = EVP_PKEY_CTX_new_id(nid, nullptr);
    if (!ctx)
        return nullptr;

    if (EVP_PKEY_paramgen_init(ctx) <= 0) {
        EVP_PKEY_CTX_free(ctx);
        return nullptr;
    }

    return ctx;
}

static EVP_PKEY* genkey_from_param(EVP_PKEY_CTX* param_ctx)
{
    EVP_PKEY* raw_params = nullptr;
    if (EVP_PKEY_paramgen(param_ctx, &raw_params) <= 0)
        return nullptr;

    EVPKeyPointer key_param = raw_params;
    EVPKeyCtxPointer key_ctx = EVP_PKEY_CTX_new(raw_params, nullptr);
    if (!key_ctx)
        return nullptr;

    if (EVP_PKEY_keygen_init(key_ctx) <= 0)
        return nullptr;

    EVP_PKEY* pkey = nullptr;
    if (EVP_PKEY_keygen(key_ctx, &pkey) <= 0)
        return nullptr;

    return pkey;
}

result_t KeyObject::generateRsaKey(int nid, generateKeyPairParam* param)
{
    EVPKeyCtxPointer key_ctx = EVP_PKEY_CTX_new_id(nid, nullptr);

    if (EVP_PKEY_keygen_init(key_ctx) <= 0)
        return openssl_error();

    if (EVP_PKEY_CTX_set_rsa_keygen_bits(key_ctx, param->modulusLength) <= 0)
        return openssl_error();

    if (param->publicExponent != 0x10001) {
        BignumPointer e = BN_new();

        if (BN_set_word(e, param->publicExponent) != 1)
            return openssl_error();

        if (EVP_PKEY_CTX_set_rsa_keygen_pubexp(key_ctx, e) <= 0)
            return openssl_error();

        e.release();
    }

    if (nid == EVP_PKEY_RSA_PSS) {
        const EVP_MD* md = nullptr;

        if (!param->hashAlgorithm.empty()) {
            md = _evp_md_type(param->hashAlgorithm.c_str());
            if (!md)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("Invalid hashAlgorithm: '%s'.", param->hashAlgorithm.c_str());

            if (EVP_PKEY_CTX_set_rsa_pss_keygen_md(key_ctx, md) <= 0)
                return openssl_error();
        }

        if (!param->mgf1Algorithm.empty()) {
            const EVP_MD* md = _evp_md_type(param->mgf1Algorithm.c_str());
            if (!md)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("Invalid mgf1Algorithm: '%s'.", param->mgf1Algorithm.c_str());

            if (EVP_PKEY_CTX_set_rsa_pss_keygen_mgf1_md(key_ctx, md) <= 0)
                return openssl_error();
        }

        if (param->saltLength <= 0 && md)
            param->saltLength = EVP_MD_size(md);

        if (param->saltLength > 0) {
            if (EVP_PKEY_CTX_set_rsa_pss_keygen_saltlen(key_ctx, param->saltLength) <= 0)
                return openssl_error();
        }
    }

    EVP_PKEY* pkey = nullptr;
    if (EVP_PKEY_keygen(key_ctx, &pkey) <= 0)
        return openssl_error();
    m_pkey = pkey;

    m_keyType = kKeyTypePrivate;

    return result_t();
}

result_t KeyObject::generateDsaKey(int nid, generateKeyPairParam* param)
{
    EVPKeyCtxPointer param_ctx = init_param_ctx(nid);
    if (!param_ctx)
        return openssl_error();

    if (EVP_PKEY_CTX_set_dsa_paramgen_bits(param_ctx, param->modulusLength) <= 0)
        return openssl_error();

    if (param->divisorLength > 0) {
        if (EVP_PKEY_CTX_set_dsa_paramgen_q_bits(param_ctx, param->divisorLength) <= 0)
            return openssl_error();
    }

    m_pkey = genkey_from_param(param_ctx);
    if (!m_pkey)
        return openssl_error();

    m_keyType = kKeyTypePrivate;

    return result_t();
}

result_t KeyObject::generateEcKey(int nid, generateKeyPairParam* param)
{
    EVPKeyCtxPointer param_ctx = init_param_ctx(nid);
    if (!param_ctx)
        return openssl_error();

    int cid;
    if (nid == EVP_PKEY_EC) {
        cid = GetCurveFromName(param->namedCurve.c_str());
        if (cid == NID_undef)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("Invalid curve name: '%s'.", param->namedCurve.c_str());
    } else
        cid = NID_sm2;

    if (EVP_PKEY_CTX_set_ec_paramgen_curve_nid(param_ctx, cid) <= 0)
        return openssl_error();

    if (param->paramEncoding.empty() || param->paramEncoding == "named") {
        if (EVP_PKEY_CTX_set_ec_param_enc(param_ctx, OPENSSL_EC_NAMED_CURVE) <= 0)
            return openssl_error();
    } else if (param->paramEncoding == "explicit") {
        if (EVP_PKEY_CTX_set_ec_param_enc(param_ctx, OPENSSL_EC_EXPLICIT_CURVE) <= 0)
            return openssl_error();
    } else {
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("Invalid paramEncoding: '%s'.", param->paramEncoding.c_str());
    }

    m_pkey = genkey_from_param(param_ctx);
    if (!m_pkey)
        return openssl_error();

    m_keyType = kKeyTypePrivate;

    return result_t();
}

result_t KeyObject::generateOKPKey(int nid, generateKeyPairParam* param)
{
    // Provider key types (the BLS curves) have no legacy NID that
    // EVP_PKEY_CTX_new_id() could resolve, so all OKP key types are created
    // by name.
    const char* curve_name = okp_curve_name(nid);
    if (curve_name == nullptr)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Invalid OKP curve");

    EVPKeyCtxPointer key_ctx = EVP_PKEY_CTX_new_from_name(nullptr, curve_name, nullptr);
    if (!key_ctx)
        return openssl_error();

    if (EVP_PKEY_keygen_init(key_ctx) <= 0)
        return openssl_error();

    EVP_PKEY* pkey = nullptr;
    if (EVP_PKEY_keygen(key_ctx, &pkey) <= 0)
        return openssl_error();
    m_pkey = pkey;

    m_keyType = kKeyTypePrivate;

    return result_t();
}

result_t KeyObject::generatePqcKey(const PqcKeyInfo* info, generateKeyPairParam* param)
{
    EVPKeyCtxPointer key_ctx = EVP_PKEY_CTX_new_from_name(nullptr, info->ossl_name, nullptr);
    if (!key_ctx)
        return openssl_error();

    if (EVP_PKEY_keygen_init(key_ctx) <= 0)
        return openssl_error();

    if (info->retain_param != nullptr) {
        int one = 1;
        OSSL_PARAM params[] = {
            OSSL_PARAM_construct_int(info->retain_param, &one),
            OSSL_PARAM_construct_end()
        };

        if (EVP_PKEY_CTX_set_params(key_ctx, params) <= 0)
            return openssl_error();
    }

    EVP_PKEY* pkey = nullptr;
    if (EVP_PKEY_keygen(key_ctx, &pkey) <= 0)
        return openssl_error();

    m_pkey = pkey;
    m_keyType = kKeyTypePrivate;

    return result_t();
}

result_t KeyObject::generateKey(exlib::string type, generateKeyPairParam* param)
{
    if (!qstricmp(type.c_str(), "rsa"))
        return generateRsaKey(EVP_PKEY_RSA, param);
    else if (!qstricmp(type.c_str(), "rsa-pss"))
        return generateRsaKey(EVP_PKEY_RSA_PSS, param);
    else if (!qstricmp(type.c_str(), "dsa"))
        return generateDsaKey(EVP_PKEY_DSA, param);
    else if (!qstricmp(type.c_str(), "ec"))
        return generateEcKey(EVP_PKEY_EC, param);
    else if (!qstricmp(type.c_str(), "sm2"))
        return generateEcKey(EVP_PKEY_SM2, param);

    if (const PqcKeyInfo* info = pqc_key_info_by_type(type.c_str()))
        return generatePqcKey(info, param);

    int nid = okp_curve_nid(type.c_str());
    if (nid == NID_undef)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("Invalid key type: '%s'.", type.c_str());

    return generateOKPKey(nid, param);
}

static result_t load_key_encoding(KeyEncodingOptions* options, obj_ptr<keyEncodingParam>& retVal)
{
    if (!options)
        return result_t();

    obj_ptr<keyEncodingParam> param = new keyEncodingParam();
    param->format = options->format.value_or("");
    param->type = options->type.value_or("");
    param->cipher = options->cipher.value_or("");

    if (options->passphrase.has_value()) {
        auto& passphrase = options->passphrase.value();
        if (std::holds_alternative<obj_ptr<Buffer_base>>(passphrase))
            param->passphrase = std::get<obj_ptr<Buffer_base>>(passphrase);
        else {
            result_t hr = Buffer_base::from(std::get<exlib::string>(passphrase), "utf8", param->passphrase);
            if (hr.failed())
                return hr;
        }
    }

    retVal = param;
    return result_t();
}

// The export path returns a Variant because KeyObject.export() must hand a JS
// value back. generateKeyPair() runs in the async phase, where touching V8 is
// not allowed, so map the native object without converting it to a JS value.
template <typename T>
static result_t variant_to_key_output(const Variant& v, T& out)
{
    switch (v.type()) {
    case Variant::VT_String:
        out = v.string();
        return result_t();
    case Variant::VT_Object: {
        obj_ptr<Buffer_base> buf = Buffer_base::getInstance(v.object());
        if (buf) {
            out = buf;
            return result_t();
        }

        obj_ptr<NObject> obj = NObject::getInstance(v.object());
        if (obj) {
            // ExportKey's JWK object has only string members.
            out = jwk_object_to_string_map(obj);
            return result_t();
        }

        obj_ptr<KeyObject_base> key = KeyObject_base::getInstance(v.object());
        if (key) {
            out = key;
            return result_t();
        }
        break;
    }
    default:
        break;
    }

    return result_t::type_mismatch();
}

result_t crypto_base::generateKeyPair(exlib::string type, GenerateKeyPairOptions* options,
    obj_ptr<GenerateKeyPairType>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    if (!options)
        return result_t(CALL_E_PARAMNOTOPTIONAL);

    result_t hr;

    obj_ptr<generateKeyPairParam> param = new generateKeyPairParam();
    if (options->modulusLength.has_value())
        param->modulusLength = options->modulusLength.value();
    if (options->publicExponent.has_value())
        param->publicExponent = options->publicExponent.value();
    if (options->hashAlgorithm.has_value())
        param->hashAlgorithm = options->hashAlgorithm.value();
    if (options->mgf1Algorithm.has_value())
        param->mgf1Algorithm = options->mgf1Algorithm.value();
    if (options->saltLength.has_value())
        param->saltLength = options->saltLength.value();
    if (options->divisorLength.has_value())
        param->divisorLength = options->divisorLength.value();
    if (options->namedCurve.has_value())
        param->namedCurve = options->namedCurve.value();
    if (options->paramEncoding.has_value())
        param->paramEncoding = options->paramEncoding.value();

    obj_ptr<keyEncodingParam> publicKeyEncodingParam;
    hr = load_key_encoding(options->publicKeyEncoding.has_value()
            ? options->publicKeyEncoding.value().get()
            : nullptr,
        publicKeyEncodingParam);
    if (hr.failed())
        return hr;

    obj_ptr<keyEncodingParam> privateKeyEncodingParam;
    hr = load_key_encoding(options->privateKeyEncoding.has_value()
            ? options->privateKeyEncoding.value().get()
            : nullptr,
        privateKeyEncodingParam);
    if (hr.failed())
        return hr;

    retVal = new GenerateKeyPairType();

    obj_ptr<KeyObject> privaterKey = new KeyObject();
    hr = privaterKey->generateKey(type, param);
    if (hr.failed())
        return hr;

    obj_ptr<KeyObject_base> publicKey;
    obj_ptr<KeyObject_base> privateKeyBase = privaterKey;
    hr = createPublicKey(Union_createPublicKey_key(privateKeyBase), publicKey);
    if (hr.failed())
        return hr;

    if (publicKeyEncodingParam) {
        Variant v;
        hr = publicKey.As<KeyObject>()->ExportKey(publicKeyEncodingParam, v);
        if (hr.failed())
            return hr;

        hr = variant_to_key_output(v, retVal->publicKey);
        if (hr.failed())
            return hr;
    } else
        retVal->publicKey = publicKey;

    if (privateKeyEncodingParam) {
        Variant v;
        hr = privaterKey->ExportKey(privateKeyEncodingParam, v);
        if (hr.failed())
            return hr;

        hr = variant_to_key_output(v, retVal->privateKey);
        if (hr.failed())
            return hr;
    } else
        retVal->privateKey = privateKeyBase;

    return result_t();
}

}
