/*
 * pqc.h
 *
 * Post-quantum key metadata shared by the crypto and WebCrypto layers.
 */

#pragma once

#include <openssl/evp.h>
#include <cstddef>

namespace fibjs {

enum class PqcKind {
    kMlKem,
    kMlDsa,
    kSlhDsa
};

struct PqcKeyInfo {
    const char* ossl_name; // OpenSSL key type name
    const char* node_name; // Node.js asymmetricKeyType
    const char* jwk_alg; // Node.js JWK "alg"
    PqcKind kind;
    size_t pub_len; // raw-public length
    size_t priv_len; // raw-private length; 0 means unsupported
    size_t seed_len; // raw-seed length; 0 means unsupported
    size_t sig_len; // signature length; 0 for KEM
    size_t ct_len; // ciphertext length; 0 for signatures
    const char* seed_param; // OSSL_PKEY_PARAM_ML_*_SEED or nullptr
    const char* retain_param; // OSSL_PKEY_PARAM_ML_*_RETAIN_SEED or nullptr
};

const PqcKeyInfo* pqc_key_info_by_type(const char* type);
const PqcKeyInfo* pqc_key_info_by_jwk_alg(const char* alg);
const PqcKeyInfo* pqc_key_info(const EVP_PKEY* pkey);

size_t pqc_key_count();
const PqcKeyInfo* pqc_key_info_at(size_t index);

bool pkey_is_pqc(const EVP_PKEY* pkey);
bool pkey_is_ml_kem(const EVP_PKEY* pkey);
bool pkey_is_ml_dsa(const EVP_PKEY* pkey);
bool pkey_is_slh_dsa(const EVP_PKEY* pkey);

// ML-DSA/SLH-DSA (and Ed25519/Ed448) hash internally and only support
// one-shot signatures.
bool pkey_has_intrinsic_digest(const EVP_PKEY* pkey);

// True when an ML-DSA/ML-KEM key carries its 32/64-byte keygen seed.
bool pkey_has_seed(const EVP_PKEY* pkey);

const char* pkey_pqc_node_name(const EVP_PKEY* pkey);

}
