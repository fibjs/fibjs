/*
 * pqc.cpp
 *
 * Post-quantum key metadata and provider-key detection.
 */

#include "crypto_util.h"
#include "pqc.h"

namespace fibjs {

static const PqcKeyInfo kPqcKeys[] = {
    // ML-KEM: raw-seed is the 64-byte (d || z) seed; raw-private is not
    // supported by Node.js.
    { "ML-KEM-512", "ml-kem-512", "ML-KEM-512", PqcKind::kMlKem,
        800, 0, 64, 0, 768,
        OSSL_PKEY_PARAM_ML_KEM_SEED, OSSL_PKEY_PARAM_ML_KEM_RETAIN_SEED },
    { "ML-KEM-768", "ml-kem-768", "ML-KEM-768", PqcKind::kMlKem,
        1184, 0, 64, 0, 1088,
        OSSL_PKEY_PARAM_ML_KEM_SEED, OSSL_PKEY_PARAM_ML_KEM_RETAIN_SEED },
    { "ML-KEM-1024", "ml-kem-1024", "ML-KEM-1024", PqcKind::kMlKem,
        1568, 0, 64, 0, 1568,
        OSSL_PKEY_PARAM_ML_KEM_SEED, OSSL_PKEY_PARAM_ML_KEM_RETAIN_SEED },

    // ML-DSA: raw-seed is the 32-byte seed; raw-private is not supported by
    // Node.js.
    { "ML-DSA-44", "ml-dsa-44", "ML-DSA-44", PqcKind::kMlDsa,
        1312, 0, 32, 2420, 0,
        OSSL_PKEY_PARAM_ML_DSA_SEED, OSSL_PKEY_PARAM_ML_DSA_RETAIN_SEED },
    { "ML-DSA-65", "ml-dsa-65", "ML-DSA-65", PqcKind::kMlDsa,
        1952, 0, 32, 3309, 0,
        OSSL_PKEY_PARAM_ML_DSA_SEED, OSSL_PKEY_PARAM_ML_DSA_RETAIN_SEED },
    { "ML-DSA-87", "ml-dsa-87", "ML-DSA-87", PqcKind::kMlDsa,
        2592, 0, 32, 4627, 0,
        OSSL_PKEY_PARAM_ML_DSA_SEED, OSSL_PKEY_PARAM_ML_DSA_RETAIN_SEED },

    // SLH-DSA: no seed format; raw-private is the full 4n-byte private key.
    { "SLH-DSA-SHA2-128s", "slh-dsa-sha2-128s", "SLH-DSA-SHA2-128s", PqcKind::kSlhDsa,
        32, 64, 0, 7856, 0, nullptr, nullptr },
    { "SLH-DSA-SHA2-128f", "slh-dsa-sha2-128f", "SLH-DSA-SHA2-128f", PqcKind::kSlhDsa,
        32, 64, 0, 17088, 0, nullptr, nullptr },
    { "SLH-DSA-SHA2-192s", "slh-dsa-sha2-192s", "SLH-DSA-SHA2-192s", PqcKind::kSlhDsa,
        48, 96, 0, 16224, 0, nullptr, nullptr },
    { "SLH-DSA-SHA2-192f", "slh-dsa-sha2-192f", "SLH-DSA-SHA2-192f", PqcKind::kSlhDsa,
        48, 96, 0, 35664, 0, nullptr, nullptr },
    { "SLH-DSA-SHA2-256s", "slh-dsa-sha2-256s", "SLH-DSA-SHA2-256s", PqcKind::kSlhDsa,
        64, 128, 0, 29792, 0, nullptr, nullptr },
    { "SLH-DSA-SHA2-256f", "slh-dsa-sha2-256f", "SLH-DSA-SHA2-256f", PqcKind::kSlhDsa,
        64, 128, 0, 49856, 0, nullptr, nullptr },
    { "SLH-DSA-SHAKE-128s", "slh-dsa-shake-128s", "SLH-DSA-SHAKE-128s", PqcKind::kSlhDsa,
        32, 64, 0, 7856, 0, nullptr, nullptr },
    { "SLH-DSA-SHAKE-128f", "slh-dsa-shake-128f", "SLH-DSA-SHAKE-128f", PqcKind::kSlhDsa,
        32, 64, 0, 17088, 0, nullptr, nullptr },
    { "SLH-DSA-SHAKE-192s", "slh-dsa-shake-192s", "SLH-DSA-SHAKE-192s", PqcKind::kSlhDsa,
        48, 96, 0, 16224, 0, nullptr, nullptr },
    { "SLH-DSA-SHAKE-192f", "slh-dsa-shake-192f", "SLH-DSA-SHAKE-192f", PqcKind::kSlhDsa,
        48, 96, 0, 35664, 0, nullptr, nullptr },
    { "SLH-DSA-SHAKE-256s", "slh-dsa-shake-256s", "SLH-DSA-SHAKE-256s", PqcKind::kSlhDsa,
        64, 128, 0, 29792, 0, nullptr, nullptr },
    { "SLH-DSA-SHAKE-256f", "slh-dsa-shake-256f", "SLH-DSA-SHAKE-256f", PqcKind::kSlhDsa,
        64, 128, 0, 49856, 0, nullptr, nullptr },
};

const PqcKeyInfo* pqc_key_info_by_type(const char* type)
{
    if (type == nullptr)
        return nullptr;

    for (const auto& info : kPqcKeys) {
        if (!qstricmp(type, info.node_name) || !qstricmp(type, info.ossl_name))
            return &info;
    }

    return nullptr;
}

const PqcKeyInfo* pqc_key_info_by_jwk_alg(const char* alg)
{
    if (alg == nullptr)
        return nullptr;

    for (const auto& info : kPqcKeys) {
        if (!strcmp(alg, info.jwk_alg))
            return &info;
    }

    return nullptr;
}

const PqcKeyInfo* pqc_key_info(const EVP_PKEY* pkey)
{
    if (pkey == nullptr)
        return nullptr;

    for (const auto& info : kPqcKeys) {
        if (EVP_PKEY_is_a(pkey, info.ossl_name))
            return &info;
    }

    return nullptr;
}

size_t pqc_key_count()
{
    return sizeof(kPqcKeys) / sizeof(kPqcKeys[0]);
}

const PqcKeyInfo* pqc_key_info_at(size_t index)
{
    return index < pqc_key_count() ? &kPqcKeys[index] : nullptr;
}

bool pkey_is_pqc(const EVP_PKEY* pkey)
{
    return pqc_key_info(pkey) != nullptr;
}

bool pkey_is_ml_kem(const EVP_PKEY* pkey)
{
    const PqcKeyInfo* info = pqc_key_info(pkey);
    return info != nullptr && info->kind == PqcKind::kMlKem;
}

bool pkey_is_ml_dsa(const EVP_PKEY* pkey)
{
    const PqcKeyInfo* info = pqc_key_info(pkey);
    return info != nullptr && info->kind == PqcKind::kMlDsa;
}

bool pkey_is_slh_dsa(const EVP_PKEY* pkey)
{
    const PqcKeyInfo* info = pqc_key_info(pkey);
    return info != nullptr && info->kind == PqcKind::kSlhDsa;
}

bool pkey_has_intrinsic_digest(const EVP_PKEY* pkey)
{
    if (pkey == nullptr)
        return false;

    return pkey_is_ml_dsa(pkey) || pkey_is_slh_dsa(pkey)
        || EVP_PKEY_is_a(pkey, "ED25519") || EVP_PKEY_is_a(pkey, "ED448");
}

bool pkey_has_seed(const EVP_PKEY* pkey)
{
    const PqcKeyInfo* info = pqc_key_info(pkey);
    if (info == nullptr || info->seed_param == nullptr)
        return false;

    size_t len = 0;
    return EVP_PKEY_get_octet_string_param(pkey, info->seed_param, nullptr, 0, &len) == 1
        && len == info->seed_len;
}

const char* pkey_pqc_node_name(const EVP_PKEY* pkey)
{
    const PqcKeyInfo* info = pqc_key_info(pkey);
    return info != nullptr ? info->node_name : nullptr;
}

}
