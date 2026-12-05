/*
 * kem.cpp
 *
 * Key encapsulation: ML-KEM and the classic RSA/EC/X25519/X448 KEMs exposed
 * by Node.js.
 */

#include "object.h"
#include "crypto_util.h"
#include "ifs/crypto.h"
#include "Buffer.h"
#include "KeyObject.h"
#include <openssl/core_names.h>
#include <string>

namespace fibjs {

static result_t kem_failed(const char* message)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(errtype::kError)
        .with_code("ERR_CRYPTO_OPERATION_FAILED")
        .with_message(message);
}

static result_t kem_invalid_key(const char* message)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(errtype::kTypeError)
        .with_code("ERR_INVALID_ARG_TYPE")
        .with_message(message);
}

static bool is_kem_ec_curve(const EVP_PKEY* pkey)
{
    char group[80];
    size_t len = 0;

    if (!EVP_PKEY_get_utf8_string_param(pkey, OSSL_PKEY_PARAM_GROUP_NAME,
            group, sizeof(group), &len))
        return false;

    int nid = OBJ_txt2nid(group);
    return nid == NID_X9_62_prime256v1 || nid == NID_secp384r1
        || nid == NID_secp521r1;
}

static bool kem_supported(const EVP_PKEY* pkey)
{
    const PqcKeyInfo* info = pqc_key_info(pkey);
    if (info != nullptr)
        return info->kind == PqcKind::kMlKem;

    if (pkey_is_rsa(pkey))
        return true;

    if (pkey_is_ec(pkey))
        return is_kem_ec_curve(pkey);

    return EVP_PKEY_is_a(pkey, "X25519") || EVP_PKEY_is_a(pkey, "X448");
}

static result_t set_kem_operation(EVP_PKEY_CTX* ctx, const EVP_PKEY* pkey)
{
    const char* operation = nullptr;

    if (pkey_is_rsa(pkey))
        operation = "RSASVE";
    else if (pkey_is_ec(pkey) || EVP_PKEY_is_a(pkey, "X25519")
        || EVP_PKEY_is_a(pkey, "X448"))
        operation = "DHKEM";

    // ML-KEM does not take an operation parameter.
    if (operation == nullptr)
        return result_t();

    // Mirror ncrypto: only set the parameter when the provider declares it.
    const OSSL_PARAM* settable = EVP_PKEY_CTX_settable_params(ctx);
    if (settable == nullptr
        || OSSL_PARAM_locate_const(settable, "operation") == nullptr)
        return result_t();

    OSSL_PARAM params[] = {
        OSSL_PARAM_utf8_string("operation", const_cast<char*>(operation), 0),
        OSSL_PARAM_construct_end()
    };

    if (EVP_PKEY_CTX_set_params(ctx, params) <= 0)
        return openssl_error();

    return result_t();
}

static result_t load_kem_key(KeyObject::KeyType type, obj_ptr<KeyObject_base>& retVal,
    KeyOptions* options, crypto_base::Union_encapsulate_key* key)
{
    if (options != nullptr)
        return create_key_object(nullptr, *options, type, retVal);

    crypto_base::Union_encapsulate_key& k = *key;
    if (std::holds_alternative<obj_ptr<KeyObject_base>>(k)) {
        retVal = std::get<obj_ptr<KeyObject_base>>(k);
        return retVal ? result_t() : result_t::type_mismatch();
    }

    if (std::holds_alternative<obj_ptr<Buffer_base>>(k))
        return type == KeyObject::kKeyTypePublic
            ? crypto_base::createPublicKey(std::get<obj_ptr<Buffer_base>>(k), retVal)
            : crypto_base::createPrivateKey(std::get<obj_ptr<Buffer_base>>(k), retVal);

    return type == KeyObject::kKeyTypePublic
        ? crypto_base::createPublicKey(std::get<exlib::string>(k), retVal)
        : crypto_base::createPrivateKey(std::get<exlib::string>(k), retVal);
}

static result_t encapsulate_impl(KeyObject_base* key_base, obj_ptr<crypto_base::EncapsulateType>& retVal)
{
    KeyObject* key_obj = (KeyObject*)key_base;
    EVP_PKEY* pkey = key_obj->pkey();
    if (pkey == nullptr)
        return kem_invalid_key("encapsulate requires an asymmetric key.");

    if (!kem_supported(pkey))
        return kem_invalid_key("key type does not support key encapsulation.");

    EVPKeyCtxPointer ctx = EVP_PKEY_CTX_new_from_pkey(nullptr, pkey, nullptr);
    if (!ctx || EVP_PKEY_encapsulate_init(ctx, nullptr) <= 0)
        return kem_failed("ENCAPSULATION_FAILED");

    result_t hr = set_kem_operation(ctx, pkey);
    if (hr.failed())
        return hr;

    size_t ciphertext_len = 0;
    size_t shared_key_len = 0;
    if (EVP_PKEY_encapsulate(ctx, nullptr, &ciphertext_len, nullptr, &shared_key_len) <= 0)
        return kem_failed("ENCAPSULATION_FAILED");

    obj_ptr<Buffer> ciphertext = new Buffer(nullptr, ciphertext_len);
    obj_ptr<Buffer> shared_key = new Buffer(nullptr, shared_key_len);
    if (EVP_PKEY_encapsulate(ctx, ciphertext->data(), &ciphertext_len,
            shared_key->data(), &shared_key_len)
        <= 0)
        return kem_failed("ENCAPSULATION_FAILED");

    ciphertext->resize(ciphertext_len);
    shared_key->resize(shared_key_len);

    retVal = new crypto_base::EncapsulateType();
    retVal->sharedKey = shared_key;
    retVal->ciphertext = ciphertext;
    return result_t();
}

result_t crypto_base::encapsulate(KeyOptions* key, obj_ptr<EncapsulateType>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<KeyObject_base> key_;
    result_t hr = load_kem_key(KeyObject::kKeyTypePublic, key_, key, nullptr);
    if (hr.failed())
        return hr;

    return encapsulate_impl(key_, retVal);
}

result_t crypto_base::encapsulate(crypto_base::Union_encapsulate_key key, obj_ptr<EncapsulateType>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<KeyObject_base> key_;
    result_t hr = load_kem_key(KeyObject::kKeyTypePublic, key_, nullptr, &key);
    if (hr.failed())
        return hr;

    return encapsulate_impl(key_, retVal);
}

static result_t decapsulate_impl(KeyObject_base* key_base, Buffer_base* ciphertext,
    obj_ptr<Buffer_base>& retVal)
{
    KeyObject* key_obj = (KeyObject*)key_base;
    if (key_obj->type() != KeyObject::kKeyTypePrivate)
        return kem_invalid_key("decapsulate requires a private key.");

    EVP_PKEY* pkey = key_obj->pkey();
    if (pkey == nullptr)
        return kem_invalid_key("decapsulate requires an asymmetric private key.");

    if (!kem_supported(pkey))
        return kem_invalid_key("key type does not support key encapsulation.");

    const PqcKeyInfo* info = pqc_key_info(pkey);
    Buffer* ct = Buffer::Cast(ciphertext);

    if (info != nullptr && ct->length() != info->ct_len)
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message(exlib::string("Invalid ciphertext length: expected ")
                + std::to_string(info->ct_len) + " bytes, got "
                + std::to_string(ct->length()) + ".");

    EVPKeyCtxPointer ctx = EVP_PKEY_CTX_new_from_pkey(nullptr, pkey, nullptr);
    if (!ctx || EVP_PKEY_decapsulate_init(ctx, nullptr) <= 0)
        return kem_failed("DECAPSULATION_FAILED");

    result_t hr = set_kem_operation(ctx, pkey);
    if (hr.failed())
        return hr;

    size_t shared_key_len = 0;
    if (EVP_PKEY_decapsulate(ctx, nullptr, &shared_key_len, ct->data(), ct->length()) <= 0)
        return kem_failed("DECAPSULATION_FAILED");

    obj_ptr<Buffer> shared_key = new Buffer(nullptr, shared_key_len);
    if (EVP_PKEY_decapsulate(ctx, shared_key->data(), &shared_key_len,
            ct->data(), ct->length())
        <= 0)
        return kem_failed("DECAPSULATION_FAILED");

    shared_key->resize(shared_key_len);
    retVal = shared_key;
    return result_t();
}

result_t crypto_base::decapsulate(KeyOptions* key, Buffer_base* ciphertext,
    obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<KeyObject_base> key_;
    result_t hr = load_kem_key(KeyObject::kKeyTypePrivate, key_, key, nullptr);
    if (hr.failed())
        return hr;

    return decapsulate_impl(key_, ciphertext, retVal);
}

result_t crypto_base::decapsulate(crypto_base::Union_decapsulate_key key, Buffer_base* ciphertext,
    obj_ptr<Buffer_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    obj_ptr<KeyObject_base> key_;
    result_t hr = load_kem_key(KeyObject::kKeyTypePrivate, key_, nullptr, &key);
    if (hr.failed())
        return hr;

    return decapsulate_impl(key_, ciphertext, retVal);
}

}
