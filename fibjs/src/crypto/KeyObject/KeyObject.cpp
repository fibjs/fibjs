/*
 * KeyObject.cpp
 *
 *  Created on: Feb 19, 2024
 *      Author: lion
 */

#include "encoding.h"
#include "ifs/crypto.h"
#include "KeyObject.h"
#include "Buffer.h"

namespace fibjs {

result_t crypto_base::getCurves(std::vector<exlib::string>& retVal)
{
    const size_t num_curves = EC_get_builtin_curves(nullptr, 0);
    std::vector<EC_builtin_curve> curves(num_curves);
    EC_get_builtin_curves(curves.data(), num_curves);

    std::sort(curves.begin(), curves.end(), [](const EC_builtin_curve& a, const EC_builtin_curve& b) {
        return a.nid < b.nid;
    });

    std::vector<const char*> curve_names(num_curves);
    for (size_t i = 0; i < num_curves; i++)
        curve_names[i] = OBJ_nid2sn(curves[i].nid);

    std::sort(curve_names.begin(), curve_names.end(), [](const char* a, const char* b) {
        return strcmp(a, b) < 0;
    });

    for (size_t i = 0; i < num_curves; i++)
        retVal.push_back(curve_names[i]);

    return result_t();
}

result_t crypto_base::getKeyTypes(std::vector<exlib::string>& retVal)
{
    static const char* kClassicKeyTypes[] = {
        "rsa", "rsa-pss", "dsa", "dh", "ec", "sm2",
        "ed25519", "ed448", "x25519", "x448"
    };

    for (const char* name : kClassicKeyTypes) {
        EVPKeyCtxPointer ctx = EVP_PKEY_CTX_new_from_name(nullptr, name, nullptr);
        if (ctx)
            retVal.push_back(name);
    }

    for (size_t i = 0; i < pqc_key_count(); i++) {
        const PqcKeyInfo* info = pqc_key_info_at(i);
        EVPKeyCtxPointer ctx = EVP_PKEY_CTX_new_from_name(nullptr, info->ossl_name, nullptr);
        if (ctx)
            retVal.push_back(info->node_name);
    }

    return result_t();
}

static result_t _createSecretKey(const unsigned char* key, size_t size, obj_ptr<KeyObject_base>& retVal)
{
    obj_ptr<KeyObject> keyObj = new KeyObject();
    result_t hr = keyObj->createSecretKey(key, size);
    if (hr.failed())
        return hr;

    retVal = keyObj;
    return result_t();
}

result_t crypto_base::createSecretKey(Union_createSecretKey_key key, exlib::string encoding, obj_ptr<KeyObject_base>& retVal)
{
    if (std::holds_alternative<exlib::string>(key)) {
        exlib::string _key = std::get<exlib::string>(key);

        result_t hr = commonDecode(encoding, _key, _key);
        if (hr.failed())
            return hr;

        return _createSecretKey((const unsigned char*)_key.c_str(), _key.length(), retVal);
    }

    // the buffer form takes the bytes as they are, as it did before the merge
    // (its encoding was ignored)
    Buffer* key_buf = Buffer::Cast(std::get<obj_ptr<Buffer_base>>(key));

    return _createSecretKey((const unsigned char*)key_buf->data(), key_buf->length(), retVal);
}

result_t crypto_base::diffieHellman(DiffieHellmanOptions* options, obj_ptr<Buffer_base>& retVal)
{
    if (!options)
        return result_t(CALL_E_PARAMNOTOPTIONAL);

    result_t hr;

    obj_ptr<KeyObject_base> privateKey = options->privateKey;
    KeyObject* privateKey_ = privateKey.As<KeyObject>();
    if (privateKey_->type() != KeyObject::kKeyTypePrivate)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("property 'privateKey' must be a private key");
    obj_ptr<KeyObject_base> publicKey = options->publicKey;
    KeyObject* publicKey_ = publicKey.As<KeyObject>();
    if (publicKey_->type() != KeyObject::kKeyTypePublic)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("property 'publicKey' must be a public key");

    if (!pkey_same_type(privateKey_->pkey(), publicKey_->pkey()))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("privateKey and publicKey must have the same type");

    if (pkey_is_sm2(privateKey_->pkey())
        && EVP_PKEY_get0_EC_KEY(privateKey_->pkey()) != nullptr) {
        const EC_POINT* pub_key = EC_KEY_get0_public_key(EVP_PKEY_get0_EC_KEY(publicKey_->pkey()));
        const EC_KEY* eckey = EVP_PKEY_get0_EC_KEY(privateKey_->pkey());

        size_t len = (EC_GROUP_get_degree(EC_KEY_get0_group(eckey)) + 7) / 8;
        obj_ptr<Buffer> buf = new Buffer(nullptr, len);
        if (ECDH_compute_key(buf->data(), len, pub_key, eckey, nullptr) != len)
            return openssl_error();

        retVal = buf;
    } else {
        EVPKeyCtxPointer ctx = EVP_PKEY_CTX_new(privateKey_->pkey(), nullptr);
        if (!ctx)
            return openssl_error();

        if (EVP_PKEY_derive_init(ctx) <= 0)
            return openssl_error();

        if (EVP_PKEY_derive_set_peer(ctx, publicKey_->pkey()) <= 0)
            return openssl_error();

        size_t len;
        if (EVP_PKEY_derive(ctx, nullptr, &len) <= 0)
            return openssl_error();

        obj_ptr<Buffer> buf = new Buffer(nullptr, len);
        if (EVP_PKEY_derive(ctx, buf->data(), &len) <= 0)
            return openssl_error();

        retVal = buf;
    }

    return result_t();
}

result_t KeyObject::createSecretKey(const unsigned char* key, size_t size)
{
    m_keyType = kKeyTypeSecret;
    m_key.assign(key, key + size);

    return result_t();
}

result_t KeyObject::get_asymmetricKeyType(Union_get_asymmetricKeyType_ret& retVal)
{
    if (m_keyType == kKeyTypeSecret)
        return result_t::return_undefined();

    if (const PqcKeyInfo* info = pqc_key_info(m_pkey)) {
        retVal = info->node_name;
        return result_t();
    }

    // BLS keys come from the fibjs provider and therefore have no legacy NID.
    if (EVP_PKEY_is_a(m_pkey, BLS12_381_G1_NAME)) {
        retVal = BLS12_381_G1_NAME;
        return result_t();
    }
    if (EVP_PKEY_is_a(m_pkey, BLS12_381_G2_NAME)) {
        retVal = BLS12_381_G2_NAME;
        return result_t();
    }

    switch (EVP_PKEY_id(m_pkey)) {
    case EVP_PKEY_RSA:
        retVal = "rsa";
        break;
    case EVP_PKEY_RSA_PSS:
        retVal = "rsa-pss";
        break;
    case EVP_PKEY_DSA:
        retVal = "dsa";
        break;
    case EVP_PKEY_DH:
        retVal = "dh";
        break;
    case EVP_PKEY_EC:
        retVal = "ec";
        break;
    case EVP_PKEY_SM2:
        retVal = "sm2";
        break;
    case EVP_PKEY_ED25519:
        retVal = "ed25519";
        break;
    case EVP_PKEY_ED448:
        retVal = "ed448";
        break;
    case EVP_PKEY_X25519:
        retVal = "x25519";
        break;
    case EVP_PKEY_X448:
        retVal = "x448";
        break;
    default:
        // Provider keys may have no legacy NID; map the key manager type name.
        {
            static const char* kTypeNames[] = {
                "RSA", "RSA-PSS", "DSA", "DH", "EC", "SM2",
                "ED25519", "ED448", "X25519", "X448"
            };
            const char* name = EVP_PKEY_get0_type_name(m_pkey);

            if (name == nullptr)
                return result_t::return_undefined();

            for (const char* known : kTypeNames) {
                if (strcmp(name, known) != 0)
                    continue;

                retVal = exlib::string(known);
                exlib::string& name_lower = std::get<exlib::string>(retVal);
                for (size_t i = 0; i < name_lower.length(); i++)
                    name_lower[i] = (char)tolower((unsigned char)name_lower[i]);
                return result_t();
            }

            return result_t::return_undefined();
        }
    }

    return result_t();
}

result_t KeyObject::get_symmetricKeySize(Union_get_symmetricKeySize_ret& retVal)
{
    if (m_keyType != kKeyTypeSecret)
        return result_t::return_undefined();

    retVal = (int32_t)m_key.size();
    return result_t();
}

result_t KeyObject::get_type(exlib::string& retVal)
{
    switch (m_keyType) {
    case kKeyTypeSecret:
        retVal = "secret";
        break;
    case kKeyTypePublic:
        retVal = "public";
        break;
    case kKeyTypePrivate:
        retVal = "private";
        break;
    case kKeyTypeUnknown:
        retVal = "unknown";
        break;
    }

    return result_t();
}

result_t KeyObject::ExportKey(keyEncodingParam* param, Variant& retVal)
{
    result_t hr;

    if (param->format == "jwk") {
        if (param->passphrase)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("The property 'options.passphrase' is not supported for 'jwk' format.");

        Variant _json;
        hr = export_json(_json);
        if (hr.failed())
            return hr;

        retVal = _json;
        return result_t();
    }

    switch (m_keyType) {
    case kKeyTypeSecret:
        if (param->format.empty() || param->format == "buffer") {
            obj_ptr<Buffer_base> buf = new Buffer(m_key.data(), m_key.size());
            retVal = buf->wrap(holder());
            return result_t();
        }

        puts(param->format.c_str());
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("The property 'options.format' must be one of: undefined, 'buffer', 'jwk'.");
    case kKeyTypePublic:
        if (param->format == "raw-public")
            return ExportRawPublicKey(retVal, false);
        return ExportPublicKey(param, retVal, false); // Use Buffer for crypto module compatibility
    case kKeyTypePrivate:
        if (param->format == "raw-private")
            return ExportRawPrivateKey(retVal, false);
        if (param->format == "raw-seed")
            return ExportRawSeedKey(retVal, false);
        return ExportPrivateKey(param, retVal, false); // Use Buffer for crypto module compatibility
    }

    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("Invalid key type: %d.", m_keyType);
}

result_t KeyObject::_export(KeyEncodingOptions* options, Union_export_ret& retVal)
{
    result_t hr;

    obj_ptr<keyEncodingParam> param = new keyEncodingParam();
    if (options) {
        param->format = options->format.value_or("");
        param->type = options->type.value_or("");
        param->cipher = options->cipher.value_or("");

        if (options->passphrase.has_value()) {
            auto& passphrase = options->passphrase.value();
            if (std::holds_alternative<obj_ptr<Buffer_base>>(passphrase))
                param->passphrase = std::get<obj_ptr<Buffer_base>>(passphrase);
            else {
                hr = Buffer_base::from(std::get<exlib::string>(passphrase), "utf8", param->passphrase);
                if (hr.failed())
                    return hr;
            }
        }
    }

    Variant v;
    hr = ExportKey(param, v);
    if (hr.failed())
        return hr;

    if (v.type() == Variant::VT_String) {
        retVal = v.string();
        return result_t();
    }

    if (v.type() == Variant::VT_Object) {
        object_base* obj = v.object();
        obj_ptr<Buffer_base> buf = Buffer_base::getInstance(obj);

        if (buf) {
            retVal = buf;
            return result_t();
        }

        // format:'jwk' is the only object shape ExportKey produces: a
        // dictionary whose parameters are all strings.
        retVal = jwk_object_to_string_map(static_cast<NObject*>(obj));
        return result_t();
    }

    return result_t::type_mismatch();
}

// A legacy SM2 key is duplicated through a fresh EC_KEY; provider keys are
// duplicated directly.
static EVP_PKEY* dupPrivateKey(EVP_PKEY* key)
{
    if (EVP_PKEY_id(key) == EVP_PKEY_SM2) {
        const EC_KEY* ec = EVP_PKEY_get0_EC_KEY(key);

        if (ec != nullptr) {
            ECKeyPointer ec1 = EC_KEY_new_by_curve_name(NID_sm2);
            if (ec1 == nullptr)
                return nullptr;

            EC_KEY_set_public_key(ec1, EC_KEY_get0_public_key(ec));
            EC_KEY_set_private_key(ec1, EC_KEY_get0_private_key(ec));

            EVP_PKEY* ret = EVP_PKEY_new();
            if (ret == nullptr)
                return nullptr;

            EVP_PKEY_set1_EC_KEY(ret, ec1);
            return ret;
        }
    }

    return EVP_PKEY_dup(key);
}

result_t KeyObject::createAsymmetricKey(v8::Local<v8::Object> key, KeyType type)
{
    result_t hr;

    exlib::string format = "pem";
    hr = GetConfigValue(key, "format", format, true);
    if (hr.is_param_missing()) {
        v8::Local<v8::Value> k;

        hr = GetConfigValue(key, "key", k);
        if (hr.failed())
            return hr;

        if (IsJSObject(k))
            return ImportJWKKey(k.As<v8::Object>(), type);

        obj_ptr<KeyObject_base> key_ = KeyObject_base::getInstance(k);
        if (key_) {
            KeyObject* key__ = key_.As<KeyObject>();

            if (type == kKeyTypePublic)
                return createPublicKeyFromKeyObject(key__);

            if (key__->m_keyType == kKeyTypeSecret)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("cannot create private key from a secret key.");

            if (key__->m_keyType == kKeyTypePublic)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("cannot create private key from a public key.");

            m_pkey = dupPrivateKey(key__->m_pkey);
            m_keyType = type;

            return result_t();
        }
    } else if (hr.failed())
        return hr;

    if (format == "jwk") {
        v8::Local<v8::Object> jwk;

        hr = GetConfigValue(key, "key", jwk, true);
        if (hr.failed())
            return hr;

        return ImportJWKKey(jwk, type);
    }

    if (type == kKeyTypePublic)
        return ParsePublicKey(key);

    if (type == kKeyTypePrivate)
        return ParsePrivateKey(key);

    return result_t::invalid_call();
}

// ---------------------------------------------------------------------------
// Native key construction: the same record shapes, without a V8 object.
// ---------------------------------------------------------------------------

static Buffer_base* variant_buffer(const Variant& v)
{
    if (v.type() != Variant::VT_Object)
        return nullptr;
    return Buffer_base::getInstance(v.object());
}

static result_t variant_to_buffer(const Variant& v, obj_ptr<Buffer_base>& retVal)
{
    if (v.type() == Variant::VT_String)
        return Buffer_base::from(v.string(), "utf8", retVal);

    Buffer_base* buf = variant_buffer(v);
    if (!buf)
        return result_t::type_mismatch();

    retVal = buf;
    return result_t();
}

result_t KeyObject::createAsymmetricKey(const KeyObjectOptions& options, KeyType type)
{
    if (!options.key.has_value())
        return result_t(CALL_E_PARAMNOTOPTIONAL);

    const KeyInput& k = options.key.value();
    result_t hr;

    if (!options.format.has_value()) {
        // No format: an object is either a JWK or an existing key, while a
        // string or Buffer is PEM text.
        if (auto* jwk = std::get_if<Jwk>(&k))
            return ImportJWKKey(*jwk, type);

        if (auto* key_base = std::get_if<obj_ptr<KeyObject_base>>(&k)) {
            if (!*key_base)
                return result_t::type_mismatch();

            KeyObject* key = (*key_base).As<KeyObject>();

            if (type == kKeyTypePublic)
                return createPublicKeyFromKeyObject(key);

            if (key->m_keyType == kKeyTypeSecret)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("cannot create private key from a secret key.");

            if (key->m_keyType == kKeyTypePublic)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("cannot create private key from a public key.");

            m_pkey = dupPrivateKey(key->m_pkey);
            m_keyType = type;

            return result_t();
        }
    } else if (options.format.value() == "jwk") {
        auto* jwk = std::get_if<Jwk>(&k);
        if (!jwk)
            return result_t::type_mismatch();
        return ImportJWKKey(*jwk, type);
    }

    obj_ptr<Buffer_base> key_buf;
    if (auto* str = std::get_if<exlib::string>(&k)) {
        exlib::string data;
        hr = commonDecode(options.encoding.value_or("utf8"), *str, data);
        if (hr.failed())
            return hr;
        key_buf = new Buffer((const unsigned char*)data.c_str(), data.length());
    } else if (auto* buf = std::get_if<obj_ptr<Buffer_base>>(&k)) {
        key_buf = *buf;
        if (!key_buf)
            return result_t::type_mismatch();
    } else {
        return result_t::type_mismatch();
    }

    obj_ptr<Buffer_base> passphrase;
    if (options.passphrase.has_value()) {
        hr = variant_to_buffer(options.passphrase.value(), passphrase);
        if (hr.failed())
            return hr;
    }

    exlib::string format = options.format.value_or("pem");
    exlib::string key_type;
    exlib::string namedCurve;
    exlib::string asymmetricKeyType = options.asymmetricKeyType.value_or("");

    if (format == "der")
        key_type = options.type.value_or("");
    else if (format == "raw-public" || format == "raw-private" || format == "raw-seed")
        return ParseRawKey(format, asymmetricKeyType, options.namedCurve.value_or(""), key_buf, type);
    else if (format == "raw") {
        if (pqc_key_info_by_type(asymmetricKeyType.c_str()))
            return ParseRawKey(format, asymmetricKeyType, "", key_buf, type);
        namedCurve = options.namedCurve.value_or("");
    }

    if (type == kKeyTypePublic)
        return ParsePublicKey(format, key_type, namedCurve, passphrase, key_buf);

    if (type == kKeyTypePrivate)
        return ParsePrivateKey(format, key_type, namedCurve, passphrase, key_buf);

    return result_t::invalid_call();
}

result_t KeyObject::equals(KeyObject_base* otherKey, bool& retVal)
{
    KeyObject* other = (KeyObject*)otherKey;

    if (this == other)
        retVal = true;
    else if (m_keyType != other->m_keyType)
        retVal = false;
    else if (m_key.size() != other->m_key.size())
        retVal = false;
    else if (m_keyType == kKeyTypeSecret)
        retVal = memcmp(m_key.data(), other->m_key.data(), m_key.size()) == 0;
    else
        retVal = EVP_PKEY_eq(m_pkey, other->m_pkey) == 1;

    return result_t();
}

result_t KeyObject::toJSON(exlib::string key, v8::Local<v8::Value>& retVal)
{
    Variant _json;
    result_t hr = export_json(_json);
    if (hr.failed())
        return hr;

    retVal = _json;
    return result_t();
}

}
