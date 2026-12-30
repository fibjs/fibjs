/*
 * KeyObject_priv.cpp
 *
 *  Created on: Feb 19, 2024
 *      Author: lion
 */

#include "object.h"
#include "ifs/crypto.h"
#include "KeyObject.h"
#include "Buffer.h"
#include "encoding.h"

namespace fibjs {

result_t crypto_base::createPrivateKey(KeyOptions* key, obj_ptr<KeyObject_base>& retVal)
{
    if (!key)
        return result_t(CALL_E_PARAMNOTOPTIONAL);

    return create_key_object(nullptr, *key, KeyObject::kKeyTypePrivate, retVal);
}

result_t crypto_base::createPrivateKey(Union_createPrivateKey_key key, obj_ptr<KeyObject_base>& retVal)
{
    obj_ptr<KeyObject> keyObj = new KeyObject();
    result_t hr;

    if (std::holds_alternative<exlib::string>(key)) {
        // the PEM text itself
        exlib::string strKey = std::get<exlib::string>(key);

        hr = keyObj->ParsePrivateKeyPEM(strKey.c_str(), strKey.length(), NULL);
    } else {
        Buffer* key_buf = Buffer::Cast(std::get<obj_ptr<Buffer_base>>(key));

        hr = keyObj->ParsePrivateKeyPEM((const char*)key_buf->data(), key_buf->length(), NULL);
    }

    if (hr.failed())
        return hr;

    retVal = keyObj;
    return result_t();
}

result_t KeyObject::toX25519_privateKey(v8::Local<v8::Object> options)
{
    bool toX25519 = false;
    result_t hr = GetConfigValue(options, "toX25519", toX25519, true);
    if (hr.failed_other_than(CALL_E_PARAMNOTOPTIONAL))
        return hr;

    return toX25519_privateKey(toX25519);
}

result_t KeyObject::toX25519_privateKey(bool toX25519)
{
    if (toX25519 && EVP_PKEY_is_a(m_pkey, "ED25519")) {
        unsigned char sk[32];
        size_t sz = 32;

        EVP_PKEY_get_raw_private_key(m_pkey, sk, &sz);
        ossl_x25519_private_from_ed25519(sk, sk);
        m_pkey = EVP_PKEY_new_raw_private_key(EVP_PKEY_X25519, nullptr, sk, sizeof(sk));
        if (m_pkey == nullptr)
            return openssl_error();
    }

    return result_t();
}

static int PasswordCallback(char* buf, int size, int rwflag, void* u)
{
    Buffer* passphrase = (Buffer*)u;

    if (passphrase != nullptr) {
        size_t buflen = static_cast<size_t>(size);
        size_t len = passphrase->length();
        if (buflen < len)
            return -1;
        memcpy(buf, passphrase->data(), len);
        return len;
    }

    return -1;
}

result_t KeyObject::ParsePrivateKeyPEM(const char* key_pem, size_t key_pem_len, Buffer* passphrase)
{
    if (key_pem_len > (size_t)INT_MAX)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("KeyObject: key is too large.");

    BIOPointer bio(BIO_new_mem_buf(key_pem, (int)key_pem_len));
    if (bio == nullptr)
        return openssl_error();
    m_pkey = PEM_read_bio_PrivateKey(bio, nullptr, PasswordCallback, passphrase);
    if (m_pkey == nullptr)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Private key not recognized");

    m_keyType = kKeyTypePrivate;

    return result_t();
}

static bool IsASN1Sequence(const unsigned char* data, size_t size,
    size_t* data_offset, size_t* data_size)
{
    if (size < 2 || data[0] != 0x30)
        return false;

    if (data[1] & 0x80) {
        size_t n_bytes = data[1] & ~0x80;
        if (n_bytes + 2 > size || n_bytes > sizeof(size_t))
            return false;
        size_t length = 0;
        for (size_t i = 0; i < n_bytes; i++)
            length = (length << 8) | data[i + 2];
        *data_offset = 2 + n_bytes;
        *data_size = std::min(size - 2 - n_bytes, length);
    } else {
        *data_offset = 2;
        *data_size = std::min<size_t>(size - 2, data[1]);
    }

    return true;
}

static bool IsEncryptedPrivateKeyInfo(const unsigned char* data, size_t size)
{
    size_t offset, len;
    if (!IsASN1Sequence(data, size, &offset, &len))
        return false;
    return len >= 1 && data[offset] != 2;
}

result_t KeyObject::ParsePrivateKey(exlib::string format, exlib::string type, exlib::string namedCurve, Buffer_base* passphrase, Buffer_base* key)
{
    Buffer* _passphrase = (Buffer*)passphrase;
    Buffer* _key = (Buffer*)key;

    if (format == "pem") {
        return ParsePrivateKeyPEM((const char*)_key->data(), _key->length(), _passphrase);
    } else if (format == "der") {
        if (_key->length() > (size_t)INT_MAX)
            return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("KeyObject: key is too large.");

        const unsigned char* p = (unsigned char*)_key->data();
        if (type == "pkcs1")
            m_pkey = d2i_PrivateKey(EVP_PKEY_RSA, nullptr, &p, (long)_key->length());
        else if (type == "pkcs8") {
            BIOPointer bio = BIO_new_mem_buf(p, (int)_key->length());

            if (IsEncryptedPrivateKeyInfo(p, _key->length()))
                m_pkey = d2i_PKCS8PrivateKey_bio(bio, nullptr, PasswordCallback, _passphrase);
            else {
                PKCS8Pointer p8inf = d2i_PKCS8_PRIV_KEY_INFO_bio(bio, nullptr);
                if (p8inf)
                    m_pkey = EVP_PKCS82PKEY(p8inf);
            }
        } else if (type == "sec1")
            m_pkey = d2i_PrivateKey(EVP_PKEY_EC, nullptr, &p, (long)_key->length());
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
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Invalid namedCurve: " + namedCurve);

            if (_key->length() > (size_t)INT_MAX)
                return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("KeyObject: key is too large.");

            BignumPointer d = BN_bin2bn(_key->data(), (int)_key->length(), nullptr);
            const EC_GROUP* group = EC_KEY_get0_group(ec);
            ECPointPointer point = EC_POINT_new(group);

            if (!d || !point)
                return openssl_error();

            if (EC_POINT_mul(group, point, d, nullptr, nullptr, nullptr) != 1)
                return openssl_error();

            if (EC_KEY_set_public_key(ec, point) != 1)
                return openssl_error();

            if (EC_KEY_set_private_key(ec, d) != 1)
                return openssl_error();

            d.release();

            m_pkey = EVP_PKEY_new();
            EVP_PKEY_set1_EC_KEY(m_pkey, ec);
        } else {
            const char* curve_name = okp_curve_name(key_type);
            if (curve_name == nullptr)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Invalid curve name: " + namedCurve);

            m_pkey = EVP_PKEY_new_raw_private_key_ex(nullptr, curve_name, nullptr, _key->data(), _key->length());
            if (m_pkey == nullptr)
                return openssl_error();
        }
    } else
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Invalid format: " + format);

    if (m_pkey == nullptr)
        return openssl_error();

    m_keyType = kKeyTypePrivate;

    return result_t();
}

result_t KeyObject::ParsePrivateKey(v8::Local<v8::Object> key)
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

    return ParsePrivateKey(format, type, namedCurve, _passphrase, _key);
}

result_t KeyObject::ExportPrivateKey(exlib::string format, exlib::string type, exlib::string cipher_name,
    Buffer_base* passphrase, Variant& retVal, bool useBackingStore)
{
    result_t hr;

    if ((format.empty() || format == "pem" || format == "der") && is_bls_pkey(m_pkey))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("BLS keys support only raw and jwk formats");

    const EVP_CIPHER* cipher = nullptr;
    if (!cipher_name.empty()) {
        cipher = EVP_get_cipherbyname(cipher_name.c_str());
        if (cipher == nullptr)
            return openssl_error();
    }

    Buffer* pass_buf = NULL;
    if (passphrase != nullptr) {
        if (cipher == nullptr)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("cipher is required when passphrase is set");
        pass_buf = Buffer::Cast(passphrase);
        if (pass_buf->length() > (size_t)INT_MAX)
            return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("KeyObject: passphrase is too large.");
    }

    BIOPointer bio(BIO_new(BIO_s_mem()));
    int ret;

    if (format.empty() || format == "pem") {
        if (type == "pkcs1") {
            if (EVP_PKEY_id(m_pkey) != EVP_PKEY_RSA)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("pkcs1 only support RSA key");

            RsaPointer rsa = EVP_PKEY_get1_RSA(m_pkey);
            ret = PEM_write_bio_RSAPrivateKey(bio, rsa, cipher,
                cipher ? (unsigned char*)pass_buf->data() : nullptr,
                cipher ? pass_buf->length() : 0, nullptr, nullptr);
        } else if (type.empty() || type == "pkcs8") {
            ret = PEM_write_bio_PKCS8PrivateKey(bio, m_pkey, cipher,
                cipher ? (char*)pass_buf->data() : nullptr,
                cipher ? pass_buf->length() : 0, nullptr, nullptr);
        } else if (type == "sec1") {
            if (!pkey_is_ec_or_sm2(m_pkey))
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("spki only support EC and SM2 key");

            ECKeyPointer ec = EVP_PKEY_get1_EC_KEY(m_pkey);
            if (ec == nullptr)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_OSSL_UNSUPPORTED").with_message("sec1 export is not supported for provider keys");
            ret = PEM_write_bio_ECPrivateKey(bio, ec, cipher,
                cipher ? (unsigned char*)pass_buf->data() : nullptr,
                cipher ? pass_buf->length() : 0, nullptr, nullptr);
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
            ret = i2d_RSAPrivateKey_bio(bio, rsa);
        } else if (type.empty() || type == "pkcs8") {
            ret = i2d_PKCS8PrivateKey_bio(bio, m_pkey, cipher,
                cipher ? (char*)pass_buf->data() : nullptr,
                cipher ? pass_buf->length() : 0, nullptr, nullptr);
        } else if (type == "sec1") {
            if (!pkey_is_ec_or_sm2(m_pkey))
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("spki only support EC and SM2 key");

            ECKeyPointer ec = EVP_PKEY_get1_EC_KEY(m_pkey);
            if (ec == nullptr)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_OSSL_UNSUPPORTED").with_message("sec1 export is not supported for provider keys");
            ret = i2d_ECPrivateKey_bio(bio, ec);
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
            int degree_bits = EVP_PKEY_bits(m_pkey);
            int degree_bytes = (degree_bits / CHAR_BIT) + (7 + (degree_bits % CHAR_BIT)) / 8;

            BIGNUM* pd = nullptr;
            if (!EVP_PKEY_get_bn_param(m_pkey, OSSL_PKEY_PARAM_PRIV_KEY, &pd))
                return openssl_error();
            BignumPointer d(pd);

            if (useBackingStore) {
                // Use BackingStore for webcrypto compatibility
                std::shared_ptr<v8::BackingStore> store = NewBackingStore(degree_bytes);
                if (BN_bn2binpad(d, (unsigned char*)store->Data(), degree_bytes) < 0)
                    return openssl_error();
                retVal = store;
            } else {
                // Use Buffer for crypto module compatibility
                obj_ptr<Buffer> buf = new Buffer(nullptr, degree_bytes);
                if (BN_bn2binpad(d, buf->data(), degree_bytes) < 0)
                    return openssl_error();
                retVal = buf;
            }
        } else if (is_okp_pkey(m_pkey)) {
            size_t len = 0;
            EVP_PKEY_get_raw_private_key(m_pkey, nullptr, &len);

            if (useBackingStore) {
                // Use BackingStore for webcrypto compatibility
                std::shared_ptr<v8::BackingStore> store = NewBackingStore(len);
                EVP_PKEY_get_raw_private_key(m_pkey, (unsigned char*)store->Data(), &len);
                retVal = store;
            } else {
                // Use Buffer for crypto module compatibility
                obj_ptr<Buffer> buf = new Buffer(nullptr, len);
                EVP_PKEY_get_raw_private_key(m_pkey, buf->data(), &len);
                retVal = buf;
            }
        } else
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("only support EC, SM2, ED25519, ED448, X25519, X448, Bls12381G1, Bls12381G2 key");
    } else
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Invalid format: " + format);

    return result_t();
}

result_t KeyObject::ExportPrivateKey(keyEncodingParam* param, Variant& retVal, bool useBackingStore)
{
    return ExportPrivateKey(param->format, param->type, param->cipher, param->passphrase, retVal, useBackingStore);
}

result_t KeyObject::ExportPrivateKey(keyEncodingParam* param, v8::Local<v8::Value>& retVal)
{
    result_t hr;
    Variant _retVal;

    hr = ExportPrivateKey(param, _retVal);
    if (hr.failed())
        return hr;

    retVal = _retVal;

    return result_t();
}

}
