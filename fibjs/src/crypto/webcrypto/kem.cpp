/*
 * kem.cpp
 *
 * WebCrypto ML-KEM encapsulation and public-key derivation.
 */

#include "object.h"
#include "ifs/subtle.h"
#include "ifs/crypto.h"
#include "ifs/EncapsulatedBits.h"
#include "ifs/EncapsulatedKey.h"
#include "ifs/SupportedAlgorithm.h"
#include "Buffer.h"
#include "CryptoKey.h"
#include "crypto_util.h"

namespace fibjs {

static result_t webcrypto_error(const char* code, const char* message)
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

static bool has_usage(CryptoKey* key, const char* usage)
{
    return key->m_usageMap.find(usage) != key->m_usageMap.end();
}

// Builds the CryptoKey that receives the KEM shared secret. The key material is
// installed later, after encapsulation/decapsulation; get_param resolves the
// algorithm record and validates the usages up front.
static result_t make_shared_key(Isolate* isolate, const subtle_base::Union_decapsulateKey_sharedKeyAlgorithm& sharedKeyAlgorithm,
    bool extractable, std::vector<exlib::string>& usages, obj_ptr<CryptoKey>& shared)
{
    v8::Local<v8::Context> context = isolate->context();
    v8::Local<v8::Object> algObj = v8::Object::New(isolate->m_isolate);

    if (std::holds_alternative<exlib::string>(sharedKeyAlgorithm)) {
        algObj->Set(context, isolate->NewString("name"), isolate->NewString(std::get<exlib::string>(sharedKeyAlgorithm))).Check();
    } else {
        obj_ptr<SharedKeyParams> params = std::get<obj_ptr<SharedKeyParams>>(sharedKeyAlgorithm);
        if (params == nullptr)
            return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: shared-key algorithm is required");

        algObj->Set(context, isolate->NewString("name"), isolate->NewString(params->name)).Check();
        if (params->hash.has_value())
            algObj->Set(context, isolate->NewString("hash"), isolate->NewString(*params->hash)).Check();
        if (params->length.has_value())
            algObj->Set(context, isolate->NewString("length"), v8::Integer::New(isolate->m_isolate, *params->length)).Check();
    }

    shared = new CryptoKey();
    result_t hr = shared->get_param(algObj, extractable, usages);
    if (hr.failed())
        return hr;

    if (shared->m_key_type != kKeyNameHMAC && shared->m_key_type != kKeyNameAES
        && shared->m_key_type != kKeyNamePBKDF2 && shared->m_key_type != kKeyNameHKDF)
        return webcrypto_error("ERR_NOT_SUPPORTED", "WebCrypto: unsupported shared-key algorithm");

    return result_t();
}

static result_t set_shared_key_material(CryptoKey* shared, const std::shared_ptr<v8::BackingStore>& sharedKey)
{
    shared->m_key = new KeyObject();
    result_t hr = shared->m_key->createSecretKey((const unsigned char*)sharedKey->Data(), sharedKey->ByteLength());
    if (hr.failed())
        return hr;

    return shared->check_import_param();
}

static result_t ml_kem_name(std::variant<obj_ptr<MlKemParams>, exlib::string>& algorithm, exlib::string& name)
{
    if (std::holds_alternative<exlib::string>(algorithm)) {
        name = std::get<exlib::string>(algorithm);
    } else {
        obj_ptr<MlKemParams> params = std::get<obj_ptr<MlKemParams>>(algorithm);
        if (params == nullptr)
            return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: ML-KEM parameters are required");
        name = params->name;
    }

    return result_t();
}

static result_t check_ml_kem_key(CryptoKey* key, const exlib::string& name, bool private_key, const char* usage)
{
    if (key->m_key_type != kKeyNameMLKem || !key->m_key)
        return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: key is not an ML-KEM key");

    result_t hr = key->check_name(name);
    if (hr.failed())
        return hr;

    if (key->type() != (private_key ? KeyObject::kKeyTypePrivate : KeyObject::kKeyTypePublic))
        return webcrypto_error("ERR_INVALID_ACCESS", private_key ? "WebCrypto: decapsulation requires an ML-KEM private key" : "WebCrypto: encapsulation requires an ML-KEM public key");

    if (!has_usage(key, usage))
        return webcrypto_error("ERR_INVALID_ACCESS", "WebCrypto: key does not have the required encapsulation usage");

    return result_t();
}

static result_t check_kem_key(CryptoKey* key, const exlib::string& name, bool private_key, const char* usage)
{
    if (key->m_key_type != kKeyNameHybridKem)
        return check_ml_kem_key(key, name, private_key, usage);

    if (!key->m_key || !key->m_secondaryKey)
        return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: invalid hybrid KEM key");

    result_t hr = key->check_name(name);
    if (hr.failed())
        return hr;

    if (key->type() != (private_key ? KeyObject::kKeyTypePrivate : KeyObject::kKeyTypePublic)
        || key->m_secondaryKey->type() != key->type())
        return webcrypto_error("ERR_INVALID_ACCESS", private_key ? "WebCrypto: decapsulation requires a hybrid private key" : "WebCrypto: encapsulation requires a hybrid public key");

    if (!has_usage(key, usage))
        return webcrypto_error("ERR_INVALID_ACCESS", "WebCrypto: key does not have the required encapsulation usage");

    return result_t();
}

static result_t encapsulate_ml_kem(CryptoKey* key, std::shared_ptr<v8::BackingStore>& sharedKey,
    std::shared_ptr<v8::BackingStore>& ciphertext)
{
    EVP_PKEY* pkey = key->m_key->pkey();
    if (pkey == nullptr)
        return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: encapsulation requires an asymmetric key");

    EVPKeyCtxPointer ctx = EVP_PKEY_CTX_new_from_pkey(nullptr, pkey, nullptr);
    if (!ctx || EVP_PKEY_encapsulate_init(ctx, nullptr) <= 0)
        return operation_failed("ENCAPSULATION_FAILED");

    size_t ciphertext_len = 0;
    size_t shared_key_len = 0;
    if (EVP_PKEY_encapsulate(ctx, nullptr, &ciphertext_len, nullptr, &shared_key_len) <= 0)
        return operation_failed("ENCAPSULATION_FAILED");

    std::shared_ptr<v8::BackingStore> ct_store = NewBackingStore(ciphertext_len);
    std::shared_ptr<v8::BackingStore> ss_store = NewBackingStore(shared_key_len);
    if (EVP_PKEY_encapsulate(ctx, (unsigned char*)ct_store->Data(), &ciphertext_len,
            (unsigned char*)ss_store->Data(), &shared_key_len)
        <= 0)
        return operation_failed("ENCAPSULATION_FAILED");

    ciphertext = ct_store;
    sharedKey = ss_store;
    return result_t();
}

static result_t decapsulate_ml_kem(CryptoKey* key, Buffer_base* ciphertext,
    std::shared_ptr<v8::BackingStore>& sharedKey)
{
    EVP_PKEY* pkey = key->m_key->pkey();
    if (pkey == nullptr)
        return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: decapsulation requires an asymmetric key");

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
        return operation_failed("DECAPSULATION_FAILED");

    size_t shared_key_len = 0;
    if (EVP_PKEY_decapsulate(ctx, nullptr, &shared_key_len, ct->data(), ct->length()) <= 0)
        return operation_failed("DECAPSULATION_FAILED");

    std::shared_ptr<v8::BackingStore> ss_store = NewBackingStore(shared_key_len);
    if (EVP_PKEY_decapsulate(ctx, (unsigned char*)ss_store->Data(), &shared_key_len,
            ct->data(), ct->length())
        <= 0)
        return operation_failed("DECAPSULATION_FAILED");

    sharedKey = ss_store;
    return result_t();
}

result_t subtle_base::encapsulateBits(Union_encapsulateBits_algorithm algorithm, CryptoKey_base* key,
    obj_ptr<EncapsulatedBits>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        result_t hr;

        exlib::string name;
        hr = ml_kem_name(algorithm, name);
        if (hr.failed())
            return hr;

        hr = check_kem_key((CryptoKey*)key, name, false, "encapsulateBits");
        if (hr.failed())
            return hr;

        ac.ctxv().resize(1);
        ac.ctxv()[0] = name;

        return result_t::nosync();
    }

    result_t ctx_hr = ac.ctx(0);
    if (ctx_hr.failed())
        return ctx_hr;

    CryptoKey* ckey = (CryptoKey*)key;
    if (ckey == nullptr)
        return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: ML-KEM key is required");

    std::shared_ptr<v8::BackingStore> sharedKey;
    std::shared_ptr<v8::BackingStore> ciphertext;
    result_t hr = ckey->m_key_type == kKeyNameHybridKem
        ? ckey->encapsulate_hybrid(sharedKey, ciphertext)
        : encapsulate_ml_kem(ckey, sharedKey, ciphertext);
    if (hr.failed())
        return hr;

    retVal = new EncapsulatedBits();
    retVal->sharedKey = sharedKey;
    retVal->ciphertext = ciphertext;
    return result_t();
}

result_t subtle_base::decapsulateBits(Union_decapsulateBits_algorithm algorithm, CryptoKey_base* key,
    Union_decapsulateBits_ciphertext ciphertext, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac)
{
    obj_ptr<Buffer_base> ciphertext_buffer;

    if (std::holds_alternative<obj_ptr<Buffer_base>>(ciphertext))
        ciphertext_buffer = std::get<obj_ptr<Buffer_base>>(ciphertext);
    else {
        std::shared_ptr<v8::BackingStore> store = std::get<std::shared_ptr<v8::BackingStore>>(ciphertext);
        ciphertext_buffer = new Buffer(store, 0, store->ByteLength());
    }

    if (ac.isSync()) {
        result_t hr;

        if (ciphertext_buffer == nullptr)
            return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: ciphertext is required");

        exlib::string name;
        hr = ml_kem_name(algorithm, name);
        if (hr.failed())
            return hr;

        hr = check_kem_key((CryptoKey*)key, name, true, "decapsulateBits");
        if (hr.failed())
            return hr;

        ac.ctxv().resize(1);
        ac.ctxv()[0] = name;

        return result_t::nosync();
    }

    result_t ctx_hr = ac.ctx(0);
    if (ctx_hr.failed())
        return ctx_hr;

    CryptoKey* ckey = (CryptoKey*)key;
    if (ckey == nullptr)
        return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: ML-KEM key is required");

    if (ciphertext_buffer == nullptr)
        return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: ciphertext is required");

    std::shared_ptr<v8::BackingStore> sharedKey;
    result_t hr = ckey->m_key_type == kKeyNameHybridKem
        ? ckey->decapsulate_hybrid(ciphertext_buffer, sharedKey)
        : decapsulate_ml_kem(ckey, ciphertext_buffer, sharedKey);
    if (hr.failed())
        return hr;

    retVal = sharedKey;
    return result_t();
}

result_t subtle_base::encapsulateKey(Union_encapsulateKey_algorithm algorithm, CryptoKey_base* key,
    Union_encapsulateKey_sharedKeyAlgorithm sharedKeyAlgorithm, bool extractable,
    std::vector<exlib::string>& usages, obj_ptr<EncapsulatedKey>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        result_t hr;

        exlib::string name;
        hr = ml_kem_name(algorithm, name);
        if (hr.failed())
            return hr;

        hr = check_kem_key((CryptoKey*)key, name, false, "encapsulateKey");
        if (hr.failed())
            return hr;

        obj_ptr<CryptoKey> shared;
        hr = make_shared_key(ac.isolate(), sharedKeyAlgorithm, extractable, usages, shared);
        if (hr.failed())
            return hr;

        ac.ctxv().resize(2);
        ac.ctxv()[0] = name;
        ac.ctxv()[1] = shared;

        return result_t::nosync();
    }

    result_t ctx_hr = ac.ctx(1);
    if (ctx_hr.failed())
        return ctx_hr;

    CryptoKey* ckey = (CryptoKey*)key;
    obj_ptr<CryptoKey> shared = (CryptoKey*)ac.ctxv()[1].object();
    if (ckey == nullptr || shared == nullptr)
        return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: ML-KEM key is required");

    std::shared_ptr<v8::BackingStore> sharedKey;
    std::shared_ptr<v8::BackingStore> ciphertext;
    result_t hr = ckey->m_key_type == kKeyNameHybridKem
        ? ckey->encapsulate_hybrid(sharedKey, ciphertext)
        : encapsulate_ml_kem(ckey, sharedKey, ciphertext);
    if (hr.failed())
        return hr;

    hr = set_shared_key_material(shared, sharedKey);
    if (hr.failed())
        return hr;

    retVal = new EncapsulatedKey();
    retVal->sharedKey = shared;
    retVal->ciphertext = ciphertext;
    return result_t();
}

result_t subtle_base::decapsulateKey(Union_decapsulateKey_algorithm algorithm, CryptoKey_base* key,
    Union_decapsulateKey_ciphertext ciphertext, Union_decapsulateKey_sharedKeyAlgorithm sharedKeyAlgorithm,
    bool extractable, std::vector<exlib::string>& usages, obj_ptr<CryptoKey_base>& retVal, AsyncHandle ac)
{
    obj_ptr<Buffer_base> ciphertext_buffer;

    if (std::holds_alternative<obj_ptr<Buffer_base>>(ciphertext))
        ciphertext_buffer = std::get<obj_ptr<Buffer_base>>(ciphertext);
    else {
        std::shared_ptr<v8::BackingStore> store = std::get<std::shared_ptr<v8::BackingStore>>(ciphertext);
        ciphertext_buffer = new Buffer(store, 0, store->ByteLength());
    }

    if (ac.isSync()) {
        result_t hr;

        if (ciphertext_buffer == nullptr)
            return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: ciphertext is required");

        exlib::string name;
        hr = ml_kem_name(algorithm, name);
        if (hr.failed())
            return hr;

        hr = check_kem_key((CryptoKey*)key, name, true, "decapsulateKey");
        if (hr.failed())
            return hr;

        obj_ptr<CryptoKey> shared;
        hr = make_shared_key(ac.isolate(), sharedKeyAlgorithm, extractable, usages, shared);
        if (hr.failed())
            return hr;

        ac.ctxv().resize(2);
        ac.ctxv()[0] = name;
        ac.ctxv()[1] = shared;

        return result_t::nosync();
    }

    result_t ctx_hr = ac.ctx(1);
    if (ctx_hr.failed())
        return ctx_hr;

    CryptoKey* ckey = (CryptoKey*)key;
    obj_ptr<CryptoKey> shared = (CryptoKey*)ac.ctxv()[1].object();
    if (ckey == nullptr || shared == nullptr)
        return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: ML-KEM key is required");

    if (ciphertext_buffer == nullptr)
        return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: ciphertext is required");

    std::shared_ptr<v8::BackingStore> sharedKey;
    result_t hr = ckey->m_key_type == kKeyNameHybridKem
        ? ckey->decapsulate_hybrid(ciphertext_buffer, sharedKey)
        : decapsulate_ml_kem(ckey, ciphertext_buffer, sharedKey);
    if (hr.failed())
        return hr;

    hr = set_shared_key_material(shared, sharedKey);
    if (hr.failed())
        return hr;

    retVal = shared;
    return result_t();
}

result_t subtle_base::getPublicKey(CryptoKey_base* key, std::vector<exlib::string>& usages,
    obj_ptr<CryptoKey_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    CryptoKey* ckey = (CryptoKey*)key;
    if (ckey == nullptr || !ckey->m_key)
        return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: private key is required");

    if (ckey->type() != KeyObject::kKeyTypePrivate)
        return webcrypto_error("ERR_INVALID_ACCESS", "WebCrypto: getPublicKey requires a private key");

    if (ckey->m_key_type == kKeyNameHybridKem) {
        if (ckey->type() != KeyObject::kKeyTypePrivate || !ckey->m_secondaryKey)
            return webcrypto_error("ERR_INVALID_ACCESS", "WebCrypto: hybrid getPublicKey requires a private key");

        bool valid_usage = false;
        for (const exlib::string& usage : usages) {
            if (qstrcmp(usage.c_str(), "encapsulateBits")
                && qstrcmp(usage.c_str(), "encapsulateKey"))
                return webcrypto_error("ERR_INVALID_ARG_VALUE", "WebCrypto: hybrid public key only supports encapsulation usages");
            valid_usage = true;
        }
        if (!valid_usage)
            return webcrypto_error("ERR_INVALID_ARG_VALUE", "WebCrypto: hybrid public key requires an encapsulation usage");

        obj_ptr<CryptoKey> public_key;
        result_t hr = ckey->get_hybrid_public_key(public_key);
        if (hr.failed())
            return hr;

        for (const exlib::string& usage : usages)
            public_key->add_usage(usage);

        retVal = public_key;
        return result_t();
    }

    obj_ptr<KeyObject_base> public_key;
    result_t hr = crypto_base::createPublicKey(
        crypto_base::Union_createPublicKey_key(obj_ptr<KeyObject_base>(ckey->m_key.get())), public_key);
    if (hr.failed())
        return hr;

    bool has_valid_usage = false;
    for (const exlib::string& usage : usages) {
        if (ckey->m_key_type == kKeyNameMLKem) {
            if (qstrcmp(usage.c_str(), "encapsulateBits")
                && qstrcmp(usage.c_str(), "encapsulateKey"))
                return webcrypto_error("ERR_INVALID_ARG_VALUE", "WebCrypto: ML-KEM public key only supports encapsulation usages");
            has_valid_usage = true;
        } else if (ckey->m_key_type == kKeyNameMLDsa
            || ckey->m_key_type == kKeyNameECDSA
            || ckey->m_key_type == kKeyNameEd25519) {
            if (qstrcmp(usage.c_str(), "verify"))
                return webcrypto_error("ERR_INVALID_ARG_VALUE", "WebCrypto: public key only supports the 'verify' usage");
            has_valid_usage = true;
        } else if (ckey->m_key_type == kKeyNameECDH) {
            if (!usage.empty())
                return webcrypto_error("ERR_INVALID_ARG_VALUE", "WebCrypto: ECDH public keys do not take usages");
        } else {
            return webcrypto_error("ERR_INVALID_ARG_VALUE", "WebCrypto: this key type does not support getPublicKey");
        }
    }

    if (ckey->m_key_type == kKeyNameMLKem && !has_valid_usage)
        return webcrypto_error("ERR_INVALID_ARG_VALUE", "WebCrypto: ML-KEM public key requires an encapsulation usage");

    obj_ptr<CryptoKey> result = new CryptoKey();
    result->m_key_type = ckey->m_key_type;
    result->m_key = public_key.As<KeyObject>();
    result->m_algorithm = ckey->m_algorithm;
    result->m_extractable = true;
    for (const exlib::string& usage : usages)
        result->add_usage(usage);

    retVal = result;
    return result_t();
}

result_t subtle_base::supports(exlib::string operation, Union_supports_algorithm algorithm, bool& retVal)
{
    exlib::string name;

    if (std::holds_alternative<exlib::string>(algorithm)) {
        name = std::get<exlib::string>(algorithm);
    } else {
        obj_ptr<SupportedAlgorithm> params = std::get<obj_ptr<SupportedAlgorithm>>(algorithm);
        if (params == nullptr)
            return webcrypto_error("ERR_INVALID_ARG_TYPE", "WebCrypto: algorithm is required");
        name = params->name;
    }

    bool is_ml_dsa = qstricmp(name.c_str(), "ML-DSA-44") == 0
        || qstricmp(name.c_str(), "ML-DSA-65") == 0
        || qstricmp(name.c_str(), "ML-DSA-87") == 0;
    bool is_ml_kem = qstricmp(name.c_str(), "ML-KEM-512") == 0
        || qstricmp(name.c_str(), "ML-KEM-768") == 0
        || qstricmp(name.c_str(), "ML-KEM-1024") == 0;

    exlib::string hybrid_name;
    bool is_hybrid = hybrid_kem_lookup(name, hybrid_name);

    if (is_ml_dsa) {
        retVal = qstricmp(operation.c_str(), "generateKey") == 0
            || qstricmp(operation.c_str(), "importKey") == 0
            || qstricmp(operation.c_str(), "exportKey") == 0
            || qstricmp(operation.c_str(), "sign") == 0
            || qstricmp(operation.c_str(), "verify") == 0
            || qstricmp(operation.c_str(), "getPublicKey") == 0;
        return result_t();
    }

    if (is_ml_kem || is_hybrid) {
        retVal = qstricmp(operation.c_str(), "generateKey") == 0
            || qstricmp(operation.c_str(), "importKey") == 0
            || qstricmp(operation.c_str(), "exportKey") == 0
            || qstricmp(operation.c_str(), "encapsulateBits") == 0
            || qstricmp(operation.c_str(), "encapsulateKey") == 0
            || qstricmp(operation.c_str(), "decapsulateBits") == 0
            || qstricmp(operation.c_str(), "decapsulateKey") == 0
            || qstricmp(operation.c_str(), "getPublicKey") == 0;
        return result_t();
    }

    bool is_signature = qstricmp(name.c_str(), "ECDSA") == 0
        || qstricmp(name.c_str(), "Ed25519") == 0;
    bool is_ecdh = qstricmp(name.c_str(), "ECDH") == 0;
    bool is_hmac = qstricmp(name.c_str(), "HMAC") == 0;

    if (is_signature) {
        retVal = qstricmp(operation.c_str(), "generateKey") == 0
            || qstricmp(operation.c_str(), "importKey") == 0
            || qstricmp(operation.c_str(), "exportKey") == 0
            || qstricmp(operation.c_str(), "sign") == 0
            || qstricmp(operation.c_str(), "verify") == 0
            || qstricmp(operation.c_str(), "getPublicKey") == 0;
        return result_t();
    }

    if (is_ecdh) {
        retVal = qstricmp(operation.c_str(), "generateKey") == 0
            || qstricmp(operation.c_str(), "importKey") == 0
            || qstricmp(operation.c_str(), "exportKey") == 0
            || qstricmp(operation.c_str(), "deriveKey") == 0
            || qstricmp(operation.c_str(), "deriveBits") == 0
            || qstricmp(operation.c_str(), "getPublicKey") == 0;
        return result_t();
    }

    if (is_hmac) {
        retVal = qstricmp(operation.c_str(), "generateKey") == 0
            || qstricmp(operation.c_str(), "importKey") == 0
            || qstricmp(operation.c_str(), "exportKey") == 0
            || qstricmp(operation.c_str(), "sign") == 0
            || qstricmp(operation.c_str(), "verify") == 0;
        return result_t();
    }

    retVal = false;
    return result_t();
}

}
