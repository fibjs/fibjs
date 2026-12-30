/*
 * CryptoKey.h
 *
 *  Created on: Aug 25, 2024
 *      Author: lion
 */

#pragma once

#include "ifs/CryptoKey.h"
#include "KeyObject.h"
#include "SimpleObject.h"

namespace fibjs {

class Buffer_base;
class Isolate;

enum KeyName {
    kKeyNameNone,
    kKeyNameAES,
    kKeyNameHMAC,
    kKeyNameRSA,
    kKeyNameECDSA,
    kKeyNameEd25519,
    kKeyNameX25519,
    kKeyNameECDH,
    kKeyNamePBKDF2,
    kKeyNameHKDF,
    kKeyNameMLDsa,
    kKeyNameMLKem,
    kKeyNameHybridKem
};

class CryptoKey : public CryptoKey_base {
public:
    // CryptoKey_base
    virtual result_t get_type(exlib::string& retVal);
    virtual result_t get_algorithm(obj_ptr<AlgorithmType>& retVal);
    virtual result_t get_extractable(bool& retVal);
    virtual result_t get_usages(std::vector<exlib::string>& retVal);

public:
    result_t get_param(v8::Local<v8::Object> params, bool extractable, std::vector<exlib::string>& usages);
    result_t get_ecdsa_param(v8::Local<v8::Object> params);
    result_t get_ed25519_param(v8::Local<v8::Object> params);
    result_t get_x25519_param(v8::Local<v8::Object> params);
    result_t get_ecdh_param(v8::Local<v8::Object> params);
    result_t get_hmac_param(v8::Local<v8::Object> params);
    result_t get_aes_param(v8::Local<v8::Object> params);
    result_t get_rsa_param(v8::Local<v8::Object> params);
    result_t get_kdf_param(v8::Local<v8::Object> params);
    result_t get_ml_dsa_param(exlib::string name, v8::Local<v8::Object> params);
    result_t get_ml_kem_param(exlib::string name, v8::Local<v8::Object> params);
    result_t get_hybrid_kem_param(exlib::string name);
    result_t check_asymmetric_usage(const char* algorithm);
    result_t check_key_agreement_usage(const char* algorithm);
    result_t check_key_agreement_import_usage(const char* algorithm);
    result_t check_ml_kem_usage();

public:
    result_t check_import_param();
    result_t check_ec_curve();
    result_t check_ecdsa_import_param();
    result_t check_ed25519_import_param();
    result_t check_x25519_import_param();
    result_t check_ecdh_import_param();
    result_t check_hmac_import_param();
    result_t check_aes_import_param();
    result_t check_rsa_import_param();
    result_t check_kdf_import_param();
    result_t check_ml_dsa_import_param();
    result_t check_ml_kem_import_param();
    result_t check_hybrid_kem_import_param();
    result_t check_asymmetric_import_usage();

    result_t check_name(exlib::string name);

public:
    result_t generate();
    result_t generate_ecdsa();
    result_t generate_ed25519();
    result_t generate_x25519();
    result_t generate_ecdh();
    result_t generate_hmac();
    result_t generate_aes();
    result_t generate_rsa();
    result_t generate_ml_dsa();
    result_t generate_ml_kem();
    result_t generate_hybrid_kem();

public:
    result_t createPublicKey();

    // Hybrid KEM: the PQ component lives in m_key, the traditional group
    // component in m_secondaryKey. A private key also keeps the 32-byte
    // hybrid seed so raw-seed/JWK export and getPublicKey stay exact.
    result_t import_hybrid_raw(exlib::string format, Buffer_base* data);
    result_t import_hybrid_jwk(const Jwk& jwk);
    result_t export_hybrid_raw(exlib::string format, Variant& retVal);
    result_t export_hybrid_jwk(Jwk& jwk);
    result_t encapsulate_hybrid(std::shared_ptr<v8::BackingStore>& sharedKey,
        std::shared_ptr<v8::BackingStore>& ciphertext);
    result_t decapsulate_hybrid(Buffer_base* ciphertext,
        std::shared_ptr<v8::BackingStore>& sharedKey);
    result_t get_hybrid_public_key(obj_ptr<CryptoKey>& publicKey);

public:
    // Key material helpers shared by importKey/exportKey and wrapKey/unwrapKey.
    result_t export_bytes(exlib::string format, Isolate* isolate, obj_ptr<Buffer_base>& retVal);
    result_t import_bytes(exlib::string format, Buffer_base* buf, Jwk* jwk);
    result_t check_jwk_metadata(Jwk& jwk);
    result_t check_jwk_alg(Jwk& jwk);

public:
    KeyObject::KeyType type()
    {
        // an HMAC (secret) key keeps its material in the KeyObject as well, but
        // a key that never got one reports itself as a secret key instead of
        // dereferencing a null pointer
        return m_key ? m_key->type() : KeyObject::kKeyTypeSecret;
    }

public:
    KeyName m_key_type = kKeyNameNone;
    obj_ptr<KeyObject> m_key;
    obj_ptr<KeyObject> m_secondaryKey;
    std::vector<uint8_t> m_hybridSeed;
    obj_ptr<NObject> m_algorithm = new NObject();
    std::unordered_map<exlib::string, bool> m_usageMap;
    bool m_extractable = false;

    void add_usage(const exlib::string& usage)
    {
        m_usageMap.emplace(usage, true);
    }

    void remove_usage(const exlib::string& usage)
    {
        exlib::string name = usage;
        m_usageMap.erase(name);
    }

public:
    obj_ptr<CryptoKey> m_publicKey;
};

// True for MLKEM768-P256, MLKEM768-X25519 and MLKEM1024-P384; canonical
// receives the Node.js WebCrypto spelling.
bool hybrid_kem_lookup(const exlib::string& name, exlib::string& canonical);

}
