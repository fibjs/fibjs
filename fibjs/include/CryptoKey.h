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
    kKeyNameECDH,
    kKeyNamePBKDF2,
    kKeyNameHKDF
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
    result_t get_ecdh_param(v8::Local<v8::Object> params);
    result_t get_hmac_param(v8::Local<v8::Object> params);
    result_t get_aes_param(v8::Local<v8::Object> params);
    result_t get_rsa_param(v8::Local<v8::Object> params);
    result_t get_kdf_param(v8::Local<v8::Object> params);
    result_t check_asymmetric_usage(const char* algorithm);

public:
    result_t check_import_param();
    result_t check_ec_curve();
    result_t check_ecdsa_import_param();
    result_t check_ed25519_import_param();
    result_t check_ecdh_import_param();
    result_t check_hmac_import_param();
    result_t check_aes_import_param();
    result_t check_rsa_import_param();
    result_t check_kdf_import_param();
    result_t check_asymmetric_import_usage();

    result_t check_name(exlib::string name);

public:
    result_t generate();
    result_t generate_ecdsa();
    result_t generate_ed25519();
    result_t generate_ecdh();
    result_t generate_hmac();
    result_t generate_aes();
    result_t generate_rsa();

public:
    result_t createPublicKey();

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
    obj_ptr<NObject> m_algorithm = new NObject();
    std::unordered_map<exlib::string, bool> m_usageMap;
    bool m_extractable = false;

public:
    obj_ptr<CryptoKey> m_publicKey;
};

}
