/*
 * KeyObject_pub.cpp
 *
 *  Created on: Feb 19, 2024
 *      Author: lion
 */

#include "encoding.h"
#include "ifs/crypto.h"
#include "KeyObject.h"
#include "Buffer.h"

namespace fibjs {

result_t crypto_base::createPublicKey(KeyOptions* key, obj_ptr<KeyObject_base>& retVal)
{
    if (!key)
        return result_t(CALL_E_PARAMNOTOPTIONAL);

    return create_key_object(nullptr, *key, KeyObject::kKeyTypePublic, retVal);
}

result_t crypto_base::createPublicKey(Union_createPublicKey_key key, obj_ptr<KeyObject_base>& retVal)
{
    obj_ptr<KeyObject> keyObj = new KeyObject();
    result_t hr;

    if (std::holds_alternative<obj_ptr<KeyObject_base>>(key)) {
        hr = keyObj->createPublicKeyFromKeyObject(std::get<obj_ptr<KeyObject_base>>(key));
    } else if (std::holds_alternative<exlib::string>(key)) {
        // the PEM text itself
        exlib::string strKey = std::get<exlib::string>(key);

        hr = keyObj->ParsePublicKeyPEM(strKey.c_str(), strKey.length());
        if (hr.failed())
            return hr;

        if (hr.is(1))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_OSSL_UNSUPPORTED").with_message("Public key not recognized");

        hr = keyObj->fixSM2PublicKey();
    } else {
        Buffer* key_buf = Buffer::Cast(std::get<obj_ptr<Buffer_base>>(key));

        hr = keyObj->ParsePublicKeyPEM((const char*)key_buf->data(), key_buf->length());
        if (hr.failed())
            return hr;

        if (hr.is(1))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_OSSL_UNSUPPORTED").with_message("Public key not recognized");

        hr = keyObj->fixSM2PublicKey();
    }

    if (hr.failed())
        return hr;

    retVal = keyObj;
    return result_t();
}

result_t KeyObject::fixSM2PublicKey()
{
    if (EVP_PKEY_id(m_pkey) == -1 && EVP_PKEY_is_a(m_pkey, "sm2")) {
        EC_KEY* ec_key = EC_KEY_new_by_curve_name(NID_sm2);

        int32_t success = evp_keymgmt_util_export(m_pkey, EVP_PKEY_PUBLIC_KEY, [](const OSSL_PARAM params[], void* arg) {
            EC_KEY* ec_key = reinterpret_cast<EC_KEY*>(arg);
            return ossl_ec_key_fromdata(ec_key, params, 0); }, ec_key);

        if (success)
            EVP_PKEY_set1_EC_KEY(m_pkey, ec_key);

        EC_KEY_free(ec_key);

        if (!success)
            return openssl_error();
    }

    return result_t();
}

result_t KeyObject::toX25519_publicKey(v8::Local<v8::Object> options)
{
    bool toX25519 = false;
    result_t hr = GetConfigValue(options, "toX25519", toX25519, true);
    if (hr.failed_other_than(CALL_E_PARAMNOTOPTIONAL))
        return hr;

    return toX25519_publicKey(toX25519);
}

result_t KeyObject::toX25519_publicKey(bool toX25519)
{
    if (toX25519 && EVP_PKEY_is_a(m_pkey, "ED25519")) {
        unsigned char pk[32];
        size_t sz = sizeof(pk);

        EVP_PKEY_get_raw_public_key(m_pkey, pk, &sz);
        ossl_x25519_public_from_ed25519(pk, pk);
        m_pkey = EVP_PKEY_new_raw_public_key(EVP_PKEY_X25519, nullptr, pk, sizeof(pk));
        if (m_pkey == nullptr)
            return openssl_error();
    }

    return result_t();
}

result_t KeyObject::createPublicKeyFromKeyObject(KeyObject_base* key)
{
    KeyObject* keyObj = (KeyObject*)key;
    if (keyObj->type() == kKeyTypeSecret)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("cannot create public key from a secret key.");

    return createPublicKeyFromPKey(keyObj->pkey());
}

result_t KeyObject::createPublicKeyFromPKey(EVP_PKEY* key)
{
    m_pkey = EVP_PKEY_new();

    if (pkey_is_sm2(key)) {
        const EC_KEY* ec = EVP_PKEY_get0_EC_KEY(key);
        if (ec != nullptr) {
            ECKeyPointer ec1 = EC_KEY_new_by_curve_name(NID_sm2);
            EC_KEY_set_public_key(ec1, EC_KEY_get0_public_key(ec));

            EVP_PKEY_set1_EC_KEY(m_pkey, ec1);
            m_keyType = kKeyTypePublic;
            return result_t();
        }
    }

    if (evp_keymgmt_util_copy(m_pkey, key, OSSL_KEYMGMT_SELECT_PUBLIC_KEY | OSSL_KEYMGMT_SELECT_ALL_PARAMETERS) <= 0) {
        m_pkey = EVP_PKEY_dup(key);
        if (m_pkey == nullptr)
            return openssl_error();
    }

    m_keyType = kKeyTypePublic;

    return result_t();
}

result_t KeyObject::TryParsePublicKey(const BIOPointer& bp, const char* name, const std::function<EVP_PKEY*(const unsigned char** p, long l)>& parse)
{
    unsigned char* der_data;
    long der_len;

    if (PEM_bytes_read_bio(&der_data, &der_len, nullptr, name, bp, nullptr, nullptr) != 1)
        return result_t(1);

    const unsigned char* p = der_data;
    m_pkey = parse(&p, der_len);
    OPENSSL_clear_free(der_data, der_len);

    if (m_pkey == nullptr)
        return openssl_error();

    m_keyType = kKeyTypePublic;

    return result_t();
}

result_t KeyObject::ParsePublicKeyPEM(const char* key_pem, size_t key_pem_len)
{
    if (key_pem_len > (size_t)INT_MAX)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("KeyObject: key is too large.");

    BIOPointer bp(BIO_new_mem_buf(const_cast<char*>(key_pem), (int)key_pem_len));
    if (bp == nullptr)
        return openssl_error();
    result_t hr;

    hr = TryParsePublicKey(bp, "PUBLIC KEY", [](const unsigned char** p, long l) {
        return d2i_PUBKEY(nullptr, p, l);
    });
    if (!hr.is(1))
        return hr;

    BIO_reset(bp);
    hr = TryParsePublicKey(bp, "RSA PUBLIC KEY", [](const unsigned char** p, long l) {
        return d2i_PublicKey(EVP_PKEY_RSA, nullptr, p, l);
    });
    if (!hr.is(1))
        return hr;

    BIO_reset(bp);
    hr = TryParsePublicKey(bp, "CERTIFICATE", [](const unsigned char** p, long l) {
        X509Pointer x509(d2i_X509(nullptr, p, l));
        return x509 ? X509_get_pubkey(x509) : nullptr;
    });
    if (!hr.is(1))
        return hr;

    BIO_reset(bp);
    m_pkey = PEM_read_bio_PrivateKey(
        bp, nullptr, [](char*, int, int, void*) {
            return 0;
        },
        nullptr);
    if (!m_pkey)
        return result_t(1);

    m_keyType = kKeyTypePublic;

    return result_t();
}

result_t KeyObject::ParsePublicKey(exlib::string format, exlib::string type, exlib::string namedCurve, Buffer_base* passphrase, Buffer_base* key)
{
    Buffer* _passphrase = (Buffer*)passphrase;
    Buffer* _key = (Buffer*)key;
    result_t hr;

    if (format == "pem") {
        hr = ParsePublicKeyPEM((const char*)_key->data(), _key->length());
        // has_value() = a public key was parsed (0); failed() = a real error.
        // The 1 sentinel means "not recognized" and falls through to the
        // private-key parse below.
        if (hr.has_value() || hr.failed())
            return hr;

        hr = ParsePrivateKey(format, type, namedCurve, _passphrase, key);
        if (hr.failed())
            return hr;

        m_keyType = kKeyTypePublic;
        return result_t();
    } else if (format == "der") {
        if (_key->length() > (size_t)INT_MAX)
            return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("KeyObject: key is too large.");

        const unsigned char* p = (unsigned char*)_key->data();
        if (type == "pkcs1")
            m_pkey = d2i_PublicKey(EVP_PKEY_RSA, nullptr, &p, (long)_key->length());
        else if (type == "spki")
            m_pkey = d2i_PUBKEY(nullptr, &p, (long)_key->length());
        else
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("Invalid type: " + type);
    } else if (format == "raw") {
        int32_t key_type = okp_curve_nid(namedCurve.c_str());

        if (key_type == NID_undef) {
            int32_t cid = GetCurveFromName(namedCurve.c_str());
            if (cid == NID_undef)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Invalid curve name: " + namedCurve);

            ECPointer ec = EC_KEY_new_by_curve_name(cid);
            if (ec == nullptr)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Invalid curve name: " + namedCurve);

            const EC_GROUP* group = EC_KEY_get0_group(ec);
            ECPointPointer point = EC_POINT_new(group);
            if (EC_POINT_oct2point(group, point, _key->data(), _key->length(), nullptr) != 1)
                return openssl_error();

            if (EC_KEY_set_public_key(ec, point) != 1)
                return openssl_error();

            m_pkey = EVP_PKEY_new();
            EVP_PKEY_set1_EC_KEY(m_pkey, ec);
        } else {
            const char* curve_name = okp_curve_name(key_type);
            if (curve_name == nullptr)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Invalid curve name: " + namedCurve);

            m_pkey = EVP_PKEY_new_raw_public_key_ex(nullptr, curve_name, nullptr, _key->data(), _key->length());
            if (m_pkey == nullptr)
                return openssl_error();
        }
    } else
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Invalid format: " + format);

    if (m_pkey == nullptr)
        return openssl_error();

    m_keyType = kKeyTypePublic;

    return result_t();
}

result_t KeyObject::ParsePublicKey(v8::Local<v8::Object> key)
{
    result_t hr;
    Isolate* isolate = holder();
    v8::Local<v8::Context> context = isolate->context();

    exlib::string format = "pem";
    exlib::string type;
    exlib::string namedCurve;

    hr = GetConfigValue(key, "format", format, true);
    if (hr.failed_other_than(CALL_E_PARAMNOTOPTIONAL))
        return hr;

    obj_ptr<Buffer_base> _key;
    hr = GetKeyBuffer(isolate, key, _key);
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> _passphrase;
    hr = GetConfigValue(key, "passphrase", _passphrase);
    if (hr.failed_other_than(CALL_E_PARAMNOTOPTIONAL))
        return hr;

    if (format == "der") {
        hr = GetConfigValue(key, "type", type, true);
        if (hr.failed_other_than(CALL_E_PARAMNOTOPTIONAL))
            return hr;
    } else if (format == "raw") {
        hr = GetConfigValue(key, "namedCurve", namedCurve, true);
        if (hr.failed_other_than(CALL_E_PARAMNOTOPTIONAL))
            return hr;
    }

    return ParsePublicKey(format, type, namedCurve, _passphrase, _key);
}

result_t KeyObject::ExportPublicKey(exlib::string format, exlib::string type, Variant& retVal, bool useBackingStore)
{
    if ((format.empty() || format == "pem" || format == "der") && is_bls_pkey(m_pkey))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("BLS keys support only raw and jwk formats");

    BIOPointer bio(BIO_new(BIO_s_mem()));
    int ret;

    if (format.empty() || format == "pem") {
        if (type == "pkcs1") {
            if (EVP_PKEY_id(m_pkey) != EVP_PKEY_RSA)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("pkcs1 only support RSA key");

            RsaPointer rsa = EVP_PKEY_get1_RSA(m_pkey);
            ret = PEM_write_bio_RSAPublicKey(bio, rsa);
        } else if (type == "spki" || type == "") {
            ret = PEM_write_bio_PUBKEY(bio, m_pkey);
        } else
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("Invalid type: " + type);

        if (ret != 1)
            return openssl_error();

        BUF_MEM* bptr;
        BIO_get_mem_ptr(bio, &bptr);

        retVal = exlib::string(bptr->data, bptr->length);
    } else if (format == "der") {
        if (type == "pkcs1") {
            if (EVP_PKEY_id(m_pkey) != EVP_PKEY_RSA)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("pkcs1 only support RSA key");

            RsaPointer rsa = EVP_PKEY_get1_RSA(m_pkey);
            ret = i2d_RSAPublicKey_bio(bio, rsa);
        } else if (type == "spki" || type == "") {
            ret = i2d_PUBKEY_bio(bio, m_pkey);
        } else
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("Invalid type: " + type);

        if (ret != 1)
            return openssl_error();

        BUF_MEM* bptr;
        BIO_get_mem_ptr(bio, &bptr);

        if (useBackingStore) {
            // Use BackingStore for webcrypto compatibility
            std::shared_ptr<v8::BackingStore> store = NewBackingStore(bptr->length);
            if (bptr->length > 0 && store->Data() && bptr->data) {
                memcpy(store->Data(), bptr->data, bptr->length);
            }
            retVal = store;
        } else {
            // Use Buffer for crypto module compatibility
            obj_ptr<Buffer_base> buf = new Buffer((const unsigned char*)bptr->data, bptr->length);
            retVal = buf;
        }
    } else if (format == "raw") {
        if (pkey_is_ec_or_sm2(m_pkey)) {
            point_conversion_form_t form = POINT_CONVERSION_UNCOMPRESSED;
            if (type == "compressed")
                form = POINT_CONVERSION_COMPRESSED;
            else if (type == "uncompressed" || type == "")
                form = POINT_CONVERSION_UNCOMPRESSED;
            else if (type == "hybrid")
                form = POINT_CONVERSION_HYBRID;
            else
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("Invalid type: " + type);

            const EC_KEY* ec = EVP_PKEY_get0_EC_KEY(m_pkey);
            if (ec != nullptr) {
                const EC_POINT* point = EC_KEY_get0_public_key(ec);
                if (point == nullptr)
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("only support EC key");

                size_t len = EC_POINT_point2oct(EC_KEY_get0_group(ec), point, form, nullptr, 0, nullptr);
                if (len == 0)
                    return openssl_error();

                if (useBackingStore) {
                    // Use BackingStore for webcrypto compatibility
                    std::shared_ptr<v8::BackingStore> store = NewBackingStore(len);
                    EC_POINT_point2oct(EC_KEY_get0_group(ec), point, form, (unsigned char*)store->Data(), len, nullptr);
                    retVal = store;
                } else {
                    // Use Buffer for crypto module compatibility
                    obj_ptr<Buffer> buf = new Buffer(nullptr, len);
                    EC_POINT_point2oct(EC_KEY_get0_group(ec), point, form, (unsigned char*)buf->data(), len, nullptr);
                    retVal = buf;
                }
            } else {
                // Provider EC/SM2 keys do not expose an EC_KEY.  The default
                // encoded public key is the uncompressed point.
                if (form != POINT_CONVERSION_UNCOMPRESSED)
                    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("compressed/hybrid public keys are not supported for provider EC keys");

                size_t len = 0;
                if (!EVP_PKEY_get_octet_string_param(m_pkey, OSSL_PKEY_PARAM_PUB_KEY,
                        nullptr, 0, &len))
                    return openssl_error();

                if (useBackingStore) {
                    std::shared_ptr<v8::BackingStore> store = NewBackingStore(len);
                    if (!EVP_PKEY_get_octet_string_param(m_pkey, OSSL_PKEY_PARAM_PUB_KEY,
                            (unsigned char*)store->Data(), len, &len))
                        return openssl_error();
                    retVal = store;
                } else {
                    obj_ptr<Buffer> buf = new Buffer(nullptr, len);
                    if (!EVP_PKEY_get_octet_string_param(m_pkey, OSSL_PKEY_PARAM_PUB_KEY,
                            buf->data(), len, &len))
                        return openssl_error();
                    retVal = buf;
                }
            }
        } else if (is_okp_pkey(m_pkey)) {
            size_t len = 0;
            EVP_PKEY_get_raw_public_key(m_pkey, nullptr, &len);

            if (useBackingStore) {
                // Use BackingStore for webcrypto compatibility
                std::shared_ptr<v8::BackingStore> store = NewBackingStore(len);
                EVP_PKEY_get_raw_public_key(m_pkey, (unsigned char*)store->Data(), &len);
                retVal = store;
            } else {
                // Use Buffer for crypto module compatibility
                obj_ptr<Buffer> buf = new Buffer(nullptr, len);
                EVP_PKEY_get_raw_public_key(m_pkey, buf->data(), &len);
                retVal = buf;
            }
        } else
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("only support EC, SM2, ED25519, ED448, X25519, X448, Bls12381G1, Bls12381G2 key");
    } else
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Invalid format: " + format);

    return result_t();
}

result_t KeyObject::ExportPublicKey(keyEncodingParam* param, Variant& retVal, bool useBackingStore)
{
    return ExportPublicKey(param->format, param->type, retVal, useBackingStore);
}

result_t KeyObject::ExportPublicKey(keyEncodingParam* param, v8::Local<v8::Value>& retVal)
{
    result_t hr;
    Variant _retVal;

    hr = ExportPublicKey(param, _retVal);
    if (hr.failed())
        return hr;

    retVal = _retVal;

    return result_t();
}

}
