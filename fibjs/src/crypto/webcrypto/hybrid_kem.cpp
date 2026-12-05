/*
 * hybrid_kem.cpp
 *
 * WebCrypto PQ/T hybrid KEMs (MLKEM768-P256, MLKEM768-X25519,
 * MLKEM1024-P384). The construction follows Node.js's kem_hybrids.js:
 *
 *   seed = random 32 bytes
 *   seed_PQ || seed_T = SHAKE256(seed, 64 + |seed_T|)
 *   shared = SHA3-256(ss_PQ || ss_T || ct_T || ek_T || label)
 *
 * The PQ component is an ML-KEM key; the traditional component is X25519 or
 * ECDH over P-256/P-384. A hybrid private key keeps the original 32-byte seed
 * so raw-seed and JWK exports are exact.
 */

#include "object.h"
#include "ifs/crypto.h"
#include "Buffer.h"
#include "CryptoKey.h"
#include "crypto_util.h"
#include <openssl/bn.h>
#include <openssl/core_names.h>
#include <openssl/evp.h>
#include <string>
#include <vector>

namespace fibjs {

struct HybridKemInfo {
    const char* name;
    const char* pq_name;
    const char* group_type; // "x25519" or "ec"
    const char* named_curve; // OpenSSL curve name, empty for X25519
    const char* order_hex; // EC group order, nullptr for X25519
    size_t pq_public_len;
    size_t pq_ct_len;
    size_t group_element_len;
    size_t group_seed_len;
    size_t group_scalar_len;
    size_t public_len;
    size_t ciphertext_len;
    const char* label;
};

static const HybridKemInfo kHybridKems[] = {
    { "MLKEM768-P256", "ML-KEM-768", "ec", "prime256v1",
        "ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551",
        1184, 1088, 65, 128, 32, 1249, 1153, "MLKEM768-P256" },
    { "MLKEM768-X25519", "ML-KEM-768", "x25519", "", nullptr,
        1184, 1088, 32, 32, 32, 1216, 1120, "\\.//^\\" },
    { "MLKEM1024-P384", "ML-KEM-1024", "ec", "secp384r1",
        "ffffffffffffffffffffffffffffffffffffffffffffffffc7634d81f4372ddf581a0db248b0a77aecec196accc52973",
        1568, 1568, 97, 48, 48, 1665, 1665, "MLKEM1024-P384" },
};

static const HybridKemInfo* hybrid_kem_info(const char* name)
{
    for (const HybridKemInfo& info : kHybridKems)
        if (!qstricmp(name, info.name))
            return &info;
    return nullptr;
}

bool hybrid_kem_lookup(const exlib::string& name, exlib::string& canonical)
{
    const HybridKemInfo* info = hybrid_kem_info(name.c_str());
    if (info == nullptr)
        return false;

    canonical = info->name;
    return true;
}

static result_t hybrid_error(const char* code, const char* message)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(errtype::kTypeError)
        .with_code(code)
        .with_message(message);
}

static result_t operation_failed(const char* message)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(errtype::kError)
        .with_code("ERR_CRYPTO_OPERATION_FAILED")
        .with_message(message);
}

static const HybridKemInfo* current_info(CryptoKey* key)
{
    exlib::string name;
    Variant v;
    if (key->m_algorithm->get("name", v).failed())
        return nullptr;

    return hybrid_kem_info(v.string().c_str());
}

static result_t make_buffer(const std::vector<uint8_t>& data, obj_ptr<Buffer>& buf)
{
    buf = new Buffer(nullptr, data.size());
    if (!data.empty())
        memcpy(buf->data(), data.data(), data.size());
    return result_t();
}

static result_t parse_key(const char* format, const char* type, const char* curve,
    const std::vector<uint8_t>& data, KeyObject::KeyType key_type, obj_ptr<KeyObject>& key)
{
    obj_ptr<Buffer> buf;
    result_t hr = make_buffer(data, buf);
    if (hr.failed())
        return hr;

    key = new KeyObject();
    return key->ParseRawKey(format, type, curve, buf, key_type);
}

static result_t public_from_private(KeyObject* private_key, obj_ptr<KeyObject>& public_key)
{
    obj_ptr<KeyObject_base> result;
    result_t hr = crypto_base::createPublicKey(
        crypto_base::Union_createPublicKey_key(obj_ptr<KeyObject_base>(private_key)), result);
    if (hr.failed())
        return hr;

    public_key = result.As<KeyObject>();
    return result_t();
}

static result_t raw_public(const KeyObject* key, std::vector<uint8_t>& out)
{
    Variant v;
    result_t hr = const_cast<KeyObject*>(key)->ExportRawPublicKey(v, false);
    if (hr.failed())
        return hr;

    Buffer* buf = Buffer::Cast((Buffer_base*)v.object());
    out.assign((const uint8_t*)buf->data(), (const uint8_t*)buf->data() + buf->length());
    return result_t();
}

static result_t make_pq_private(const HybridKemInfo* info, const std::vector<uint8_t>& seed,
    obj_ptr<KeyObject>& key)
{
    return parse_key("raw-seed", info->pq_name, "", seed, KeyObject::kKeyTypePrivate, key);
}

static result_t make_pq_public(const HybridKemInfo* info, const std::vector<uint8_t>& raw,
    obj_ptr<KeyObject>& key)
{
    if (raw.size() != info->pq_public_len)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: invalid hybrid PQ public key length");
    return parse_key("raw-public", info->pq_name, "", raw, KeyObject::kKeyTypePublic, key);
}

static result_t make_group_private(const HybridKemInfo* info, const std::vector<uint8_t>& seed,
    obj_ptr<KeyObject>& key)
{
    return parse_key("raw-private", info->group_type, info->named_curve, seed,
        KeyObject::kKeyTypePrivate, key);
}

static result_t make_group_public(const HybridKemInfo* info, const std::vector<uint8_t>& raw,
    obj_ptr<KeyObject>& key)
{
    if (raw.size() != info->group_element_len)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: invalid hybrid group public key length");
    if (!qstricmp(info->group_type, "ec") && raw[0] != 0x04)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: hybrid EC public key must use the uncompressed point format");
    return parse_key("raw-public", info->group_type, info->named_curve, raw,
        KeyObject::kKeyTypePublic, key);
}

static result_t derive_group_secret(KeyObject* private_key, KeyObject* public_key,
    std::vector<uint8_t>& secret)
{
    EVPKeyCtxPointer ctx = EVP_PKEY_CTX_new(private_key->pkey(), nullptr);
    if (!ctx || EVP_PKEY_derive_init(ctx) <= 0
        || EVP_PKEY_derive_set_peer(ctx, public_key->pkey()) <= 0)
        return operation_failed("HYBRID_KEM_DERIVE_FAILED");

    size_t len = 0;
    if (EVP_PKEY_derive(ctx, nullptr, &len) <= 0 || len == 0)
        return operation_failed("HYBRID_KEM_DERIVE_FAILED");

    secret.resize(len);
    if (EVP_PKEY_derive(ctx, secret.data(), &len) <= 0)
        return operation_failed("HYBRID_KEM_DERIVE_FAILED");

    secret.resize(len);
    return result_t();
}

static result_t expand_seed(const HybridKemInfo* info, const std::vector<uint8_t>& seed,
    std::vector<uint8_t>& pq_seed, std::vector<uint8_t>& group_seed)
{
    if (seed.size() != 32)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: hybrid KEM seed must be 32 bytes");

    std::vector<uint8_t> expanded(64 + info->group_seed_len);
    EVPMDPointer ctx = EVP_MD_CTX_new();
    if (!ctx || EVP_DigestInit_ex(ctx, EVP_shake256(), nullptr) <= 0
        || EVP_DigestUpdate(ctx, seed.data(), seed.size()) <= 0
        || EVP_DigestFinalXOF(ctx, expanded.data(), expanded.size()) <= 0)
        return operation_failed("HYBRID_KEM_EXPAND_FAILED");

    pq_seed.assign(expanded.begin(), expanded.begin() + 64);

    if (!qstricmp(info->group_type, "x25519")) {
        group_seed.assign(expanded.begin() + 64, expanded.end());
        return result_t();
    }

    BIGNUM* order = nullptr;
    if (!BN_hex2bn(&order, info->order_hex))
        return operation_failed("HYBRID_KEM_EXPAND_FAILED");

    result_t hr = operation_failed("HYBRID_KEM_EXPAND_FAILED");
    for (size_t offset = 0; offset + info->group_scalar_len <= info->group_seed_len;
         offset += info->group_scalar_len) {
        BIGNUM* value = BN_bin2bn(expanded.data() + 64 + offset, info->group_scalar_len, nullptr);
        if (value == nullptr)
            break;

        if (!BN_is_zero(value) && BN_cmp(value, order) < 0) {
            group_seed.assign(expanded.begin() + 64 + offset,
                expanded.begin() + 64 + offset + info->group_scalar_len);
            hr = result_t();
            BN_free(value);
            break;
        }
        BN_free(value);
    }

    BN_free(order);
    return hr;
}

static result_t derive_from_seed(CryptoKey* key, const HybridKemInfo* info,
    const std::vector<uint8_t>& seed)
{
    std::vector<uint8_t> pq_seed, group_seed;
    result_t hr = expand_seed(info, seed, pq_seed, group_seed);
    if (hr.failed())
        return hr;

    obj_ptr<KeyObject> pq, group;
    hr = make_pq_private(info, pq_seed, pq);
    if (hr.failed())
        return hr;
    hr = make_group_private(info, group_seed, group);
    if (hr.failed())
        return hr;

    key->m_key = pq;
    key->m_secondaryKey = group;
    key->m_hybridSeed = seed;
    return result_t();
}

static result_t random_seed(std::vector<uint8_t>& seed)
{
    seed.resize(32);
    return randomBytes(seed.data(), (int32_t)seed.size());
}

static result_t random_scalar(const HybridKemInfo* info, std::vector<uint8_t>& scalar)
{
    std::vector<uint8_t> raw(info->group_seed_len);
    for (int attempt = 0; attempt < 16; attempt++) {
        result_t hr = randomBytes(raw.data(), (int32_t)raw.size());
        if (hr.failed())
            return hr;

        std::vector<uint8_t> expanded(64 + info->group_seed_len);
        EVPMDPointer ctx = EVP_MD_CTX_new();
        if (!ctx || EVP_DigestInit_ex(ctx, EVP_shake256(), nullptr) <= 0
            || EVP_DigestUpdate(ctx, raw.data(), raw.size()) <= 0
            || EVP_DigestFinalXOF(ctx, expanded.data(), expanded.size()) <= 0)
            return operation_failed("HYBRID_KEM_EXPAND_FAILED");

        std::vector<uint8_t> local(expanded.begin() + 64, expanded.end());
        if (!qstricmp(info->group_type, "x25519")) {
            scalar = local;
            return result_t();
        }

        BIGNUM* order = nullptr;
        if (!BN_hex2bn(&order, info->order_hex))
            return operation_failed("HYBRID_KEM_EXPAND_FAILED");

        for (size_t offset = 0; offset + info->group_scalar_len <= local.size();
             offset += info->group_scalar_len) {
            BIGNUM* value = BN_bin2bn(local.data() + offset, info->group_scalar_len, nullptr);
            if (value == nullptr)
                break;
            if (!BN_is_zero(value) && BN_cmp(value, order) < 0) {
                scalar.assign(local.begin() + offset, local.begin() + offset + info->group_scalar_len);
                BN_free(value);
                BN_free(order);
                return result_t();
            }
            BN_free(value);
        }
        BN_free(order);
    }

    return operation_failed("HYBRID_KEM_KEYGEN_FAILED");
}

static result_t combine_secret(const std::vector<uint8_t>& ss_pq,
    const std::vector<uint8_t>& ss_group, const std::vector<uint8_t>& ct_group,
    const std::vector<uint8_t>& ek_group, const HybridKemInfo* info,
    std::vector<uint8_t>& out)
{
    EVPMDPointer ctx = EVP_MD_CTX_new();
    if (!ctx || EVP_DigestInit_ex(ctx, EVP_sha3_256(), nullptr) <= 0
        || EVP_DigestUpdate(ctx, ss_pq.data(), ss_pq.size()) <= 0
        || EVP_DigestUpdate(ctx, ss_group.data(), ss_group.size()) <= 0
        || EVP_DigestUpdate(ctx, ct_group.data(), ct_group.size()) <= 0
        || EVP_DigestUpdate(ctx, ek_group.data(), ek_group.size()) <= 0
        || EVP_DigestUpdate(ctx, info->label, strlen(info->label)) <= 0)
        return operation_failed("HYBRID_KEM_COMBINE_FAILED");

    out.resize(32);
    unsigned int len = 0;
    if (EVP_DigestFinal_ex(ctx, out.data(), &len) <= 0 || len != 32)
        return operation_failed("HYBRID_KEM_COMBINE_FAILED");

    return result_t();
}

static result_t pq_encapsulate(KeyObject* key, std::vector<uint8_t>& ciphertext,
    std::vector<uint8_t>& shared)
{
    EVPKeyCtxPointer ctx = EVP_PKEY_CTX_new_from_pkey(nullptr, key->pkey(), nullptr);
    if (!ctx || EVP_PKEY_encapsulate_init(ctx, nullptr) <= 0)
        return operation_failed("HYBRID_KEM_ENCAPSULATION_FAILED");

    size_t ct_len = 0, ss_len = 0;
    if (EVP_PKEY_encapsulate(ctx, nullptr, &ct_len, nullptr, &ss_len) <= 0)
        return operation_failed("HYBRID_KEM_ENCAPSULATION_FAILED");

    ciphertext.resize(ct_len);
    shared.resize(ss_len);
    if (EVP_PKEY_encapsulate(ctx, ciphertext.data(), &ct_len, shared.data(), &ss_len) <= 0)
        return operation_failed("HYBRID_KEM_ENCAPSULATION_FAILED");

    ciphertext.resize(ct_len);
    shared.resize(ss_len);
    return result_t();
}

static result_t pq_decapsulate(KeyObject* key, const uint8_t* ciphertext, size_t ciphertext_len,
    std::vector<uint8_t>& shared)
{
    EVPKeyCtxPointer ctx = EVP_PKEY_CTX_new_from_pkey(nullptr, key->pkey(), nullptr);
    if (!ctx || EVP_PKEY_decapsulate_init(ctx, nullptr) <= 0)
        return operation_failed("HYBRID_KEM_DECAPSULATION_FAILED");

    size_t ss_len = 0;
    if (EVP_PKEY_decapsulate(ctx, nullptr, &ss_len, ciphertext, ciphertext_len) <= 0)
        return operation_failed("HYBRID_KEM_DECAPSULATION_FAILED");

    shared.resize(ss_len);
    if (EVP_PKEY_decapsulate(ctx, shared.data(), &ss_len, ciphertext, ciphertext_len) <= 0)
        return operation_failed("HYBRID_KEM_DECAPSULATION_FAILED");

    shared.resize(ss_len);
    return result_t();
}

static int b64_value(char ch)
{
    if (ch >= 'A' && ch <= 'Z')
        return ch - 'A';
    if (ch >= 'a' && ch <= 'z')
        return ch - 'a' + 26;
    if (ch >= '0' && ch <= '9')
        return ch - '0' + 52;
    if (ch == '-')
        return 62;
    if (ch == '_')
        return 63;
    return -1;
}

static result_t base64url_decode(const exlib::string& input, std::vector<uint8_t>& out)
{
    std::string text = input;
    for (char& ch : text) {
        if (ch == '-')
            ch = '+';
        else if (ch == '_')
            ch = '/';
    }
    while (text.size() % 4 != 0)
        text.push_back('=');

    std::vector<unsigned char> tmp(text.size() + 1);
    int len = EVP_DecodeBlock(tmp.data(), (const unsigned char*)text.data(), (int)text.size());
    if (len < 0)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: invalid base64url key data");

    size_t padding = 0;
    while (!text.empty() && text.back() == '=') {
        padding++;
        text.pop_back();
    }
    if ((size_t)len < padding)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: invalid base64url key data");

    out.assign(tmp.begin(), tmp.begin() + len - padding);
    return result_t();
}

static result_t jwk_string(const Jwk& jwk, const char* name, exlib::string& value)
{
    const JwkValue* v = jwk.find(name);
    if (v == nullptr)
        return result_t::type_mismatch();

    const exlib::string* s = std::get_if<exlib::string>(v);
    if (s == nullptr)
        return result_t::type_mismatch();

    value = *s;
    return result_t();
}

result_t CryptoKey::generate_hybrid_kem()
{
    const HybridKemInfo* info = current_info(this);
    if (info == nullptr)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: unknown hybrid KEM algorithm");

    bool has_decapsulate = m_usageMap.find("decapsulateBits") != m_usageMap.end()
        || m_usageMap.find("decapsulateKey") != m_usageMap.end();
    if (!has_decapsulate)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: hybrid KEM key must have 'decapsulateBits' or 'decapsulateKey' usage");

    for (int attempt = 0; attempt < 16; attempt++) {
        std::vector<uint8_t> seed;
        result_t hr = random_seed(seed);
        if (hr.failed())
            return hr;
        hr = derive_from_seed(this, info, seed);
        if (hr.ok())
            return createPublicKey();
    }

    return operation_failed("HYBRID_KEM_KEYGEN_FAILED");
}

result_t CryptoKey::get_hybrid_public_key(obj_ptr<CryptoKey>& publicKey)
{
    const HybridKemInfo* info = current_info(this);
    if (info == nullptr)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: unknown hybrid KEM algorithm");

    if (m_key_type != kKeyNameHybridKem || m_key == nullptr || m_secondaryKey == nullptr)
        return hybrid_error("ERR_INVALID_ARG_TYPE", "WebCrypto: invalid hybrid KEM key");

    if (m_key->type() != KeyObject::kKeyTypePrivate
        || m_secondaryKey->type() != KeyObject::kKeyTypePrivate)
        return hybrid_error("ERR_INVALID_ACCESS", "WebCrypto: hybrid getPublicKey requires a private key");

    obj_ptr<KeyObject> pq_public, group_public;
    result_t hr = public_from_private(m_key.get(), pq_public);
    if (hr.failed())
        return hr;
    hr = public_from_private(m_secondaryKey.get(), group_public);
    if (hr.failed())
        return hr;

    publicKey = new CryptoKey();
    publicKey->m_key_type = kKeyNameHybridKem;
    publicKey->m_key = pq_public;
    publicKey->m_secondaryKey = group_public;
    publicKey->m_algorithm = m_algorithm;
    publicKey->m_extractable = true;
    return result_t();
}

result_t CryptoKey::import_hybrid_raw(exlib::string format, Buffer_base* data)
{
    const HybridKemInfo* info = current_info(this);
    if (info == nullptr)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: unknown hybrid KEM algorithm");

    Buffer* raw = Buffer::Cast(data);
    std::vector<uint8_t> bytes((const uint8_t*)raw->data(),
        (const uint8_t*)raw->data() + raw->length());

    if (format == "raw-seed") {
        if (bytes.size() != 32)
            return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: hybrid KEM seed must be 32 bytes");
        return derive_from_seed(this, info, bytes);
    }

    if (format != "raw-public")
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: hybrid KEM supports raw-public, raw-seed and jwk");

    if (bytes.size() != info->public_len)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: invalid hybrid KEM public key length");

    std::vector<uint8_t> pq(bytes.begin(), bytes.begin() + info->pq_public_len);
    std::vector<uint8_t> group(bytes.begin() + info->pq_public_len, bytes.end());

    obj_ptr<KeyObject> pq_public, group_public;
    result_t hr = make_pq_public(info, pq, pq_public);
    if (hr.failed())
        return hr;
    hr = make_group_public(info, group, group_public);
    if (hr.failed())
        return hr;

    m_key = pq_public;
    m_secondaryKey = group_public;
    m_hybridSeed.clear();
    return result_t();
}

result_t CryptoKey::import_hybrid_jwk(const Jwk& jwk)
{
    const HybridKemInfo* info = current_info(this);
    if (info == nullptr)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: unknown hybrid KEM algorithm");

    exlib::string kty, alg, pub, priv;
    result_t hr = jwk_string(jwk, "kty", kty);
    if (hr.failed() || qstricmp(kty.c_str(), "AKP"))
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: hybrid KEM JWK must use kty 'AKP'");

    hr = jwk_string(jwk, "alg", alg);
    if (hr.failed() || qstricmp(alg.c_str(), info->name))
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: hybrid KEM JWK alg mismatch");

    hr = jwk_string(jwk, "pub", pub);
    if (hr.failed())
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: hybrid KEM JWK is missing 'pub'");

    std::vector<uint8_t> public_bytes;
    hr = base64url_decode(pub, public_bytes);
    if (hr.failed())
        return hr;
    if (public_bytes.size() != info->public_len)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: invalid hybrid KEM public key length");

    if (jwk.find("priv") == nullptr) {
        obj_ptr<Buffer> buf;
        hr = make_buffer(public_bytes, buf);
        if (hr.failed())
            return hr;
        return import_hybrid_raw("raw-public", buf);
    }

    hr = jwk_string(jwk, "priv", priv);
    if (hr.failed())
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: hybrid KEM JWK is missing 'priv'");

    std::vector<uint8_t> seed;
    hr = base64url_decode(priv, seed);
    if (hr.failed())
        return hr;
    if (seed.size() != 32)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: hybrid KEM seed must be 32 bytes");

    hr = derive_from_seed(this, info, seed);
    if (hr.failed())
        return hr;

    std::vector<uint8_t> derived_public;
    hr = raw_public(m_key.get(), derived_public);
    if (hr.failed())
        return hr;
    if (derived_public.size() != info->pq_public_len)
        return operation_failed("HYBRID_KEM_IMPORT_FAILED");
    std::vector<uint8_t> derived_group;
    hr = raw_public(m_secondaryKey.get(), derived_group);
    if (hr.failed())
        return hr;
    derived_public.insert(derived_public.end(), derived_group.begin(), derived_group.end());

    if (derived_public != public_bytes)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: hybrid KEM JWK public key does not match the seed");

    return result_t();
}

result_t CryptoKey::export_hybrid_raw(exlib::string format, Variant& retVal)
{
    const HybridKemInfo* info = current_info(this);
    if (info == nullptr)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: unknown hybrid KEM algorithm");

    if (format == "raw-seed") {
        if (m_key_type != kKeyNameHybridKem || m_hybridSeed.size() != 32)
            return hybrid_error("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE", "WebCrypto: hybrid raw-seed export requires a private key");
        retVal = NewBackingStore(32);
        memcpy(retVal.arrayBufferData(), m_hybridSeed.data(), 32);
        return result_t();
    }

    if (format != "raw-public")
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: hybrid KEM supports raw-public, raw-seed and jwk");

    std::vector<uint8_t> pq, group;
    result_t hr = raw_public(m_key.get(), pq);
    if (hr.failed())
        return hr;
    hr = raw_public(m_secondaryKey.get(), group);
    if (hr.failed())
        return hr;
    pq.insert(pq.end(), group.begin(), group.end());

    retVal = NewBackingStore(pq.size());
    memcpy(retVal.arrayBufferData(), pq.data(), pq.size());
    return result_t();
}

result_t CryptoKey::export_hybrid_jwk(Jwk& jwk)
{
    const HybridKemInfo* info = current_info(this);
    if (info == nullptr)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: unknown hybrid KEM algorithm");

    std::vector<uint8_t> pq, group;
    result_t hr = raw_public(m_key.get(), pq);
    if (hr.failed())
        return hr;
    hr = raw_public(m_secondaryKey.get(), group);
    if (hr.failed())
        return hr;
    pq.insert(pq.end(), group.begin(), group.end());

    exlib::string pub;
    base64Encode((const char*)pq.data(), pq.size(), true, pub);

    jwk.set("kty", exlib::string("AKP"));
    jwk.set("alg", exlib::string(info->name));
    jwk.set("pub", pub);

    if (m_hybridSeed.size() == 32) {
        exlib::string priv;
        base64Encode((const char*)m_hybridSeed.data(), m_hybridSeed.size(), true, priv);
        jwk.set("priv", priv);
    }

    return result_t();
}

result_t CryptoKey::encapsulate_hybrid(std::shared_ptr<v8::BackingStore>& sharedKey,
    std::shared_ptr<v8::BackingStore>& ciphertext)
{
    const HybridKemInfo* info = current_info(this);
    if (info == nullptr)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: unknown hybrid KEM algorithm");

    if (m_key_type != kKeyNameHybridKem || m_key == nullptr || m_secondaryKey == nullptr
        || m_key->type() != KeyObject::kKeyTypePublic
        || m_secondaryKey->type() != KeyObject::kKeyTypePublic)
        return hybrid_error("ERR_INVALID_ACCESS", "WebCrypto: hybrid encapsulation requires a public key");

    std::vector<uint8_t> pq_ct, ss_pq;
    result_t hr = pq_encapsulate(m_key.get(), pq_ct, ss_pq);
    if (hr.failed())
        return hr;

    std::vector<uint8_t> ephemeral_seed;
    hr = random_scalar(info, ephemeral_seed);
    if (hr.failed())
        return hr;

    obj_ptr<KeyObject> ephemeral_private, ephemeral_public;
    hr = make_group_private(info, ephemeral_seed, ephemeral_private);
    if (hr.failed())
        return hr;
    hr = public_from_private(ephemeral_private.get(), ephemeral_public);
    if (hr.failed())
        return hr;

    std::vector<uint8_t> ct_group;
    hr = raw_public(ephemeral_public.get(), ct_group);
    if (hr.failed())
        return hr;

    std::vector<uint8_t> ss_group;
    hr = derive_group_secret(ephemeral_private.get(), m_secondaryKey.get(), ss_group);
    if (hr.failed())
        return hr;

    std::vector<uint8_t> ek_group;
    hr = raw_public(m_secondaryKey.get(), ek_group);
    if (hr.failed())
        return hr;

    std::vector<uint8_t> combined;
    hr = combine_secret(ss_pq, ss_group, ct_group, ek_group, info, combined);
    if (hr.failed())
        return hr;

    std::vector<uint8_t> full_ct = pq_ct;
    full_ct.insert(full_ct.end(), ct_group.begin(), ct_group.end());

    sharedKey = NewBackingStore(combined.size());
    memcpy(sharedKey->Data(), combined.data(), combined.size());
    ciphertext = NewBackingStore(full_ct.size());
    memcpy(ciphertext->Data(), full_ct.data(), full_ct.size());
    return result_t();
}

result_t CryptoKey::decapsulate_hybrid(Buffer_base* ciphertext,
    std::shared_ptr<v8::BackingStore>& sharedKey)
{
    const HybridKemInfo* info = current_info(this);
    if (info == nullptr)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: unknown hybrid KEM algorithm");

    if (m_key_type != kKeyNameHybridKem || m_key == nullptr || m_secondaryKey == nullptr
        || m_key->type() != KeyObject::kKeyTypePrivate
        || m_secondaryKey->type() != KeyObject::kKeyTypePrivate)
        return hybrid_error("ERR_INVALID_ACCESS", "WebCrypto: hybrid decapsulation requires a private key");

    Buffer* full = Buffer::Cast(ciphertext);
    if (full->length() != info->ciphertext_len)
        return hybrid_error("ERR_INVALID_ARG_VALUE", "WebCrypto: invalid hybrid KEM ciphertext length");

    const uint8_t* data = (const uint8_t*)full->data();
    std::vector<uint8_t> ss_pq;
    result_t hr = pq_decapsulate(m_key.get(), data, info->pq_ct_len, ss_pq);
    if (hr.failed())
        return hr;

    std::vector<uint8_t> ct_group(data + info->pq_ct_len, data + info->ciphertext_len);
    obj_ptr<KeyObject> group_public;
    hr = make_group_public(info, ct_group, group_public);
    if (hr.failed())
        return hr;

    std::vector<uint8_t> ss_group;
    hr = derive_group_secret(m_secondaryKey.get(), group_public.get(), ss_group);
    if (hr.failed())
        return hr;

    std::vector<uint8_t> ek_group;
    obj_ptr<KeyObject> recipient_public;
    hr = public_from_private(m_secondaryKey.get(), recipient_public);
    if (hr.failed())
        return hr;
    ek_group.clear();
    hr = raw_public(recipient_public.get(), ek_group);
    if (hr.failed())
        return hr;

    std::vector<uint8_t> combined;
    hr = combine_secret(ss_pq, ss_group, ct_group, ek_group, info, combined);
    if (hr.failed())
        return hr;

    sharedKey = NewBackingStore(combined.size());
    memcpy(sharedKey->Data(), combined.data(), combined.size());
    return result_t();
}

}
