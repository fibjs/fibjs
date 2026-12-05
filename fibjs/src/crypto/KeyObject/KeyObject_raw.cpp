/*
 * KeyObject_raw.cpp
 *
 * Raw key formats: raw-public, raw-private and raw-seed.
 */

#include "encoding.h"
#include "ifs/crypto.h"
#include "KeyObject.h"
#include "Buffer.h"
#include <openssl/core_names.h>
#include <string>

namespace fibjs {

static result_t raw_invalid(const char* message)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(errtype::kTypeError)
        .with_code("ERR_INVALID_ARG_VALUE")
        .with_message(message);
}

static result_t raw_length_error(size_t expected, size_t actual)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(errtype::kTypeError)
        .with_code("ERR_INVALID_ARG_VALUE")
        .with_message(exlib::string("Invalid raw key length: expected ")
            + std::to_string(expected) + " bytes, got " + std::to_string(actual) + ".");
}

static result_t raw_export_error(const char* message)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(errtype::kTypeError)
        .with_code("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE")
        .with_message(message);
}

static EVP_PKEY* import_raw_public(const PqcKeyInfo* info, const unsigned char* data, size_t len)
{
    return EVP_PKEY_new_raw_public_key_ex(nullptr, info->ossl_name, nullptr, data, len);
}

static EVP_PKEY* import_raw_private(const PqcKeyInfo* info, const unsigned char* data, size_t len)
{
    return EVP_PKEY_new_raw_private_key_ex(nullptr, info->ossl_name, nullptr, data, len);
}

static EVP_PKEY* import_seed(const PqcKeyInfo* info, const unsigned char* data, size_t len)
{
    EVPKeyCtxPointer ctx = EVP_PKEY_CTX_new_from_name(nullptr, info->ossl_name, nullptr);
    if (!ctx)
        return nullptr;

    if (EVP_PKEY_fromdata_init(ctx) <= 0)
        return nullptr;

    int one = 1;
    OSSL_PARAM params[] = {
        OSSL_PARAM_construct_octet_string(info->seed_param, (void*)data, len),
        OSSL_PARAM_construct_int(info->retain_param, &one),
        OSSL_PARAM_construct_end()
    };

    EVP_PKEY* pkey = nullptr;
    if (EVP_PKEY_fromdata(ctx, &pkey, EVP_PKEY_KEYPAIR, params) <= 0)
        return nullptr;

    return pkey;
}

static result_t parse_legacy_raw(KeyObject* self, exlib::string namedCurve,
    Buffer_base* key, KeyObject::KeyType type)
{
    // ParsePublicKey/ParsePrivateKey keep the pre-existing 'raw' EC/OKP path.
    if (type == KeyObject::kKeyTypePublic)
        return self->ParsePublicKey("raw", "", namedCurve, nullptr, key);

    return self->ParsePrivateKey("raw", "", namedCurve, nullptr, key);
}

result_t KeyObject::ParseRawKey(exlib::string format, exlib::string asymmetricKeyType,
    exlib::string namedCurve, Buffer_base* key, KeyType type)
{
    Buffer* raw_key = Buffer::Cast(key);

    if (format == "raw") {
        if (const PqcKeyInfo* info = pqc_key_info_by_type(asymmetricKeyType.c_str()))
            return raw_invalid("format 'raw' does not support PQC keys; use 'raw-public', 'raw-private' or 'raw-seed'.");

        return parse_legacy_raw(this, namedCurve, key, type);
    }

    const PqcKeyInfo* info = pqc_key_info_by_type(asymmetricKeyType.c_str());

    if (info == nullptr) {
        if (asymmetricKeyType.empty())
            return raw_invalid("asymmetricKeyType is required for raw key formats.");

        if (format == "raw-seed")
            return raw_invalid("raw-seed is only supported for ML-DSA and ML-KEM keys.");

        if (!qstricmp(asymmetricKeyType.c_str(), "ec")
            || !qstricmp(asymmetricKeyType.c_str(), "sm2")) {
            if (namedCurve.empty())
                return raw_invalid("namedCurve is required for raw EC keys.");
            return parse_legacy_raw(this, namedCurve, key, type);
        }

        if (!qstricmp(asymmetricKeyType.c_str(), "x25519")
            || !qstricmp(asymmetricKeyType.c_str(), "x448")
            || !qstricmp(asymmetricKeyType.c_str(), "ed25519")
            || !qstricmp(asymmetricKeyType.c_str(), "ed448")) {
            return parse_legacy_raw(this, asymmetricKeyType, key, type);
        }

        return raw_invalid("unsupported asymmetricKeyType for raw key formats.");
    }

    if (format == "raw-public" && type != kKeyTypePublic)
        return raw_invalid("raw-public can only create a public key.");

    if ((format == "raw-private" || format == "raw-seed") && type != kKeyTypePrivate)
        return raw_invalid("raw-private/raw-seed can only create a private key.");

    if (format == "raw-public") {
        if (raw_key->length() != info->pub_len)
            return raw_length_error(info->pub_len, raw_key->length());

        m_pkey = import_raw_public(info, (const unsigned char*)raw_key->data(), raw_key->length());
    } else if (format == "raw-private") {
        if (info->priv_len == 0)
            return raw_invalid("raw-private is not supported for this key type; use raw-seed.");

        if (raw_key->length() != info->priv_len)
            return raw_length_error(info->priv_len, raw_key->length());

        m_pkey = import_raw_private(info, (const unsigned char*)raw_key->data(), raw_key->length());
    } else if (format == "raw-seed") {
        if (info->seed_len == 0)
            return raw_invalid("raw-seed is not supported for this key type; use raw-private.");

        if (raw_key->length() != info->seed_len)
            return raw_length_error(info->seed_len, raw_key->length());

        m_pkey = import_seed(info, (const unsigned char*)raw_key->data(), raw_key->length());
    } else {
        return raw_invalid("Invalid raw key format.");
    }

    if (m_pkey == nullptr)
        return openssl_error();

    m_keyType = type;
    return result_t();
}

static result_t export_raw_public(EVP_PKEY* pkey, Variant& retVal, bool useBackingStore)
{
    size_t len = 0;
    if (EVP_PKEY_get_raw_public_key(pkey, nullptr, &len) != 1)
        return openssl_error();

    if (useBackingStore) {
        std::shared_ptr<v8::BackingStore> store = NewBackingStore(len);
        if (EVP_PKEY_get_raw_public_key(pkey, (unsigned char*)store->Data(), &len) != 1)
            return openssl_error();
        retVal = store;
    } else {
        obj_ptr<Buffer> buf = new Buffer(nullptr, len);
        if (EVP_PKEY_get_raw_public_key(pkey, buf->data(), &len) != 1)
            return openssl_error();
        buf->resize(len);
        retVal = buf;
    }

    return result_t();
}

result_t KeyObject::ExportRawPublicKey(Variant& retVal, bool useBackingStore)
{
    if (const PqcKeyInfo* info = pqc_key_info(m_pkey)) {
        if (info->pub_len == 0)
            return raw_export_error("raw-public is not supported for this key type.");
        return export_raw_public(m_pkey, retVal, useBackingStore);
    }

    keyEncodingParam param;
    param.format = "raw";
    return ExportPublicKey(&param, retVal, useBackingStore);
}

result_t KeyObject::ExportRawPrivateKey(Variant& retVal, bool useBackingStore)
{
    if (const PqcKeyInfo* info = pqc_key_info(m_pkey)) {
        if (info->priv_len == 0)
            return raw_export_error("raw-private is not supported for this key type; use raw-seed.");

        size_t len = 0;
        if (EVP_PKEY_get_raw_private_key(m_pkey, nullptr, &len) != 1)
            return openssl_error();

        if (useBackingStore) {
            std::shared_ptr<v8::BackingStore> store = NewBackingStore(len);
            if (EVP_PKEY_get_raw_private_key(m_pkey, (unsigned char*)store->Data(), &len) != 1)
                return openssl_error();
            retVal = store;
        } else {
            obj_ptr<Buffer> buf = new Buffer(nullptr, len);
            if (EVP_PKEY_get_raw_private_key(m_pkey, buf->data(), &len) != 1)
                return openssl_error();
            buf->resize(len);
            retVal = buf;
        }

        return result_t();
    }

    keyEncodingParam param;
    param.format = "raw";
    return ExportPrivateKey(&param, retVal, useBackingStore);
}

result_t KeyObject::ExportRawSeedKey(Variant& retVal, bool useBackingStore)
{
    const PqcKeyInfo* info = pqc_key_info(m_pkey);
    if (info == nullptr || info->seed_len == 0)
        return raw_export_error("raw-seed is only supported for ML-DSA and ML-KEM keys.");

    size_t len = 0;
    if (EVP_PKEY_get_octet_string_param(m_pkey, info->seed_param, nullptr, 0, &len) != 1
        || len != info->seed_len)
        return raw_export_error("This key has no retained seed; raw-seed export is unavailable.");

    if (useBackingStore) {
        std::shared_ptr<v8::BackingStore> store = NewBackingStore(len);
        if (EVP_PKEY_get_octet_string_param(m_pkey, info->seed_param,
                (unsigned char*)store->Data(), len, &len)
            != 1)
            return openssl_error();
        retVal = store;
    } else {
        obj_ptr<Buffer> buf = new Buffer(nullptr, len);
        if (EVP_PKEY_get_octet_string_param(m_pkey, info->seed_param,
                buf->data(), len, &len)
            != 1)
            return openssl_error();
        buf->resize(len);
        retVal = buf;
    }

    return result_t();
}

}
