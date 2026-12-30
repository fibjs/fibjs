/*
 * deriveBits.cpp
 *
 *  Created on: Oct 11, 2025
 *      Author: lion
 */

#include "object.h"
#include "ifs/subtle.h"
#include "ifs/crypto.h"
#include "CryptoKey.h"
#include "crypto_util.h"
#include "Buffer.h"
#include "v8_api.h"
#include "webcrypto_util.h"
#include "errhelp.h"
#include <openssl/kdf.h>
#include <cstring>

namespace fibjs {

// The key agreement algorithms: ECDH over the named curves and X25519.
static bool is_key_agreement(const exlib::string& name, const char*& canonical)
{
    if (qstricmp(name.c_str(), "ecdh") == 0) {
        canonical = "ECDH";
        return true;
    }

    if (qstricmp(name.c_str(), "x25519") == 0) {
        canonical = "X25519";
        return true;
    }

    return false;
}

// The KDF parameters are resolved in the sync phase; the password itself is
// the key material of baseKey.
class KdfAlg : public obj_base {
public:
    exlib::string name;
    exlib::string hash;
    obj_ptr<Buffer_base> salt;
    obj_ptr<Buffer_base> info;
    int32_t iterations = 0;
};

// The deriveKey parameters resolved in the sync phase; the async phase only
// reads this object and the base key's native material.
class DeriveCtx : public obj_base {
public:
    obj_ptr<CryptoKey_base> publicKey;
    obj_ptr<KdfAlg> kdf;
    int32_t bits = 0;
    bool isHmac = false;
};

static result_t parse_kdf_object(Isolate* isolate, v8::Local<v8::Object> algorithm, obj_ptr<KdfAlg>& retVal)
{
    result_t hr;

    exlib::string name;
    hr = GetConfigValue(algorithm, "name", name, true);
    if (hr.failed())
        return hr;

    obj_ptr<KdfAlg> alg = new KdfAlg();
    alg->name = qstricmp(name.c_str(), "pbkdf2") == 0 ? "PBKDF2"
        : qstricmp(name.c_str(), "hkdf") == 0        ? "HKDF"
                                                     : "";

    if (alg->name.empty())
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("WebCrypto: unsupported derive algorithm: " + name);

    hr = get_hash_param(isolate, algorithm, "KDF algorithm", alg->hash);
    if (hr.failed())
        return hr;

    if (alg->name == "PBKDF2") {
        hr = get_alg_buffer(isolate, algorithm, "salt", true, alg->salt);
        if (hr.failed())
            return hr;

        hr = GetConfigValue(algorithm, "iterations", alg->iterations, true);
        if (hr.failed())
            return hr;

        if (alg->iterations < 1)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("WebCrypto: PBKDF2 iterations must be positive");
    } else {
        hr = get_alg_buffer(isolate, algorithm, "salt", false, alg->salt);
        if (hr.failed())
            return hr;

        hr = get_alg_buffer(isolate, algorithm, "info", false, alg->info);
        if (hr.failed())
            return hr;
    }

    retVal = alg;
    return result_t();
}

static result_t get_derive_options(v8::Local<v8::Object> algorithm, CryptoKey* baseKey, AsyncHandle& ac)
{
    result_t hr;
    Isolate* isolate = ac.isolate();
    v8::Local<v8::Context> context = isolate->context();

    ac.ctxv().resize(2);

    exlib::string name;
    hr = GetConfigValue(algorithm, "name", name, true);
    if (hr.failed())
        return hr;

    ac.ctxv()[0] = name;

    hr = baseKey->check_name(name);
    if (hr.failed())
        return hr;

    const char* canonical = nullptr;
    if (is_key_agreement(name, canonical)) {
        // Get the public key for ECDH/X25519
        v8::Local<v8::Value> _public = algorithm->Get(context, isolate->NewString("public")).FromMaybe(v8::Local<v8::Value>());
        if (_public.IsEmpty() || !_public->IsObject())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_MISSING_OPTION").with_format("WebCrypto: %s algorithm must have 'public' property", canonical);

        obj_ptr<CryptoKey_base> publicKey;
        hr = GetArgumentValue(isolate, _public, publicKey);
        if (hr.failed())
            return hr;

        ac.ctxv()[1] = publicKey;
    } else if (qstricmp(name.c_str(), "pbkdf2") == 0 || qstricmp(name.c_str(), "hkdf") == 0) {
        obj_ptr<KdfAlg> alg;
        hr = parse_kdf_object(isolate, algorithm, alg);
        if (hr.failed())
            return hr;

        ac.ctxv()[1] = alg;
    } else
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("WebCrypto: unsupported derive algorithm: " + name);

    return result_t();
}

static result_t ecdh_derive(CryptoKey* baseKey, CryptoKey* publicKey, obj_ptr<Buffer_base>& retVal);

static result_t kdf_bits(KdfAlg* alg, CryptoKey* baseKey, int32_t length, obj_ptr<Buffer_base>& retVal)
{
    if (length < 0)
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("WebCrypto: KDF length cannot be null");

    if (length % 8 != 0)
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("WebCrypto: KDF length must be a multiple of 8");

    int32_t size = length / 8;
    if (size == 0) {
        retVal = new Buffer(NULL, 0);
        return result_t();
    }

    KeyObject* keyObj = (KeyObject*)baseKey->m_key.get();
    Buffer* password = new Buffer(keyObj->data(), keyObj->length());

    const EVP_MD* md = _evp_md_type(alg->hash.c_str());
    if (!md)
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_CRYPTO_INVALID_DIGEST")
            .with_message("WebCrypto: unknown hash algorithm: " + alg->hash);

    obj_ptr<Buffer> out = new Buffer(NULL, size);

    if (alg->name == "PBKDF2") {
        Buffer* salt = Buffer::Cast(alg->salt);

        if (PKCS5_PBKDF2_HMAC((const char*)password->data(), password->length(),
                (const unsigned char*)salt->data(), salt->length(),
                alg->iterations, md, size, out->data())
            != 1)
            return openssl_error();
    } else {
        Buffer* salt = alg->salt ? Buffer::Cast(alg->salt) : NULL;
        Buffer* info = alg->info ? Buffer::Cast(alg->info) : NULL;
        const unsigned char* saltData = salt ? salt->data() : (const unsigned char*)"";
        size_t saltLen = salt ? salt->length() : 0;
        const unsigned char* infoData = info ? info->data() : (const unsigned char*)"";
        size_t infoLen = info ? info->length() : 0;

        EVPKeyCtxPointer pctx = EVP_PKEY_CTX_new_id(EVP_PKEY_HKDF, NULL);
        size_t keylen = size;

        if (EVP_PKEY_derive_init(pctx) <= 0
            || EVP_PKEY_CTX_set_hkdf_md(pctx, md) <= 0
            || EVP_PKEY_CTX_set1_hkdf_salt(pctx, saltData, saltLen) <= 0
            || EVP_PKEY_CTX_set1_hkdf_key(pctx, password->data(), password->length()) <= 0
            || EVP_PKEY_CTX_add1_hkdf_info(pctx, infoData, infoLen) <= 0
            || EVP_PKEY_derive(pctx, out->data(), &keylen) <= 0)
            return openssl_error();
    }

    retVal = out;
    return result_t();
}


result_t subtle_base::deriveBits(Union_deriveBits_algorithm algorithm, CryptoKey_base* baseKey, int32_t length,
    std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        // only the object alternative reads JS values; the string form is
        // C++-only and is resolved in the async phase, so a cc_ caller can use
        // it (plans/async-phase-discipline-audit-2026-10-05.md §3-F9)
        if (!std::holds_alternative<exlib::string>(algorithm)) {
            result_t hr = get_derive_options(std::get<v8::Local<v8::Object>>(algorithm), (CryptoKey*)baseKey, ac);
            if (hr.failed())
                return hr;
        }

        return result_t::nosync();
    }

    CryptoKey* _baseKey = (CryptoKey*)baseKey;
    exlib::string name;

    if (std::holds_alternative<exlib::string>(algorithm))
        name = std::get<exlib::string>(algorithm);
    else {
        // the algorithm (and, for ECDH, the public key) was prepared by the
        // sync phase
        result_t ctx_hr = ac.ctx(0);
        if (ctx_hr.failed())
            return ctx_hr;

        name = ac.ctxv()[0].string();
    }

    // Check if the baseKey has 'deriveBits' usage
    if (_baseKey->m_usageMap.find("deriveBits") == _baseKey->m_usageMap.end())
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: baseKey does not have deriveBits usage");

    if (qstricmp(name.c_str(), "pbkdf2") == 0 || qstricmp(name.c_str(), "hkdf") == 0) {
        // the parameters (salt/iterations/info/hash) were prepared by the sync
        // phase; the string form cannot carry them
        if (std::holds_alternative<exlib::string>(algorithm))
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_MISSING_OPTION")
                .with_message("WebCrypto: KDF algorithms must be objects with salt/iterations/info");

        result_t ctx_hr = ac.ctx(1);
        if (ctx_hr.failed())
            return ctx_hr;

        obj_ptr<KdfAlg> alg = (KdfAlg*)ac.ctxv()[1].object();
        if (alg == NULL)
            return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("WebCrypto: the KDF parameters were not read");

        if (_baseKey->m_key_type != kKeyNamePBKDF2 && _baseKey->m_key_type != kKeyNameHKDF)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("WebCrypto: KDF deriveBits requires a PBKDF2 or HKDF key");

        obj_ptr<Buffer_base> out;
        result_t hr = kdf_bits(alg, _baseKey, length, out);
        if (hr.failed())
            return hr;

        Buffer* buf = Buffer::Cast(out);
        std::shared_ptr<v8::BackingStore> store = NewBackingStore(buf->length());
        if (buf->length() > 0)
            memcpy(store->Data(), buf->data(), buf->length());
        retVal = store;
        return result_t();
    }

    // For ECDH/X25519, baseKey must be a private key
    const char* ka_name = nullptr;
    bool is_ka = is_key_agreement(name, ka_name);

    if (is_ka && _baseKey->type() != KeyObject::kKeyTypePrivate)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("WebCrypto: %s baseKey must be a private key", ka_name);

    if (is_ka) {
        bool is_x25519 = _baseKey->m_key_type == kKeyNameX25519;

        // the public key is carried in ctx[1]; the string form of the algorithm
        // has no 'public' member, which is an error for key agreement
        if (std::holds_alternative<exlib::string>(algorithm))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_MISSING_OPTION").with_format("WebCrypto: %s algorithm must have 'public' property", ka_name);

        result_t ctx_hr = ac.ctx(1);
        if (ctx_hr.failed() || ac.ctxv()[1].object() == NULL)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_MISSING_OPTION").with_format("WebCrypto: %s algorithm must have 'public' property", ka_name);

        CryptoKey* publicKey = (CryptoKey*)ac.ctxv()[1].object();

        // Validate that the public key is indeed public
        if (publicKey->type() != KeyObject::kKeyTypePublic)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: algorithm.public must be a public key");

        // Validate that both keys are key agreement keys of the same kind
        if (publicKey->m_key_type != _baseKey->m_key_type)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("WebCrypto: algorithm.public must be an %s key", ka_name);

        if (!is_x25519) {
            // Validate that both keys use the same curve
            exlib::string baseCurve = _baseKey->m_algorithm->get("namedCurve").string();
            exlib::string publicCurve = publicKey->m_algorithm->get("namedCurve").string();
            if (qstricmp(baseCurve.c_str(), publicCurve.c_str()) != 0)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: key curves must match");
        }

        // Perform the key agreement, then apply the requested length
        obj_ptr<Buffer_base> derivedBits;
        result_t hr = ecdh_derive(_baseKey, publicKey, derivedBits);
        if (hr.failed()) {
            if (is_x25519)
                return errhelp::dom_error("OperationError", "The operation failed for an operation-specific reason");
            return hr;
        }

        Buffer* src = Buffer::Cast(derivedBits);

        if (length == 0) {
            retVal = NewBackingStore(0);
            return result_t();
        }

        int32_t bytesNeeded = (int32_t)src->length();

        if (length > 0) {
            bytesNeeded = (length - 1) / 8 + 1;
            if (bytesNeeded > (int32_t)src->length())
                return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("WebCrypto: requested length exceeds available bits");
        }

        std::shared_ptr<v8::BackingStore> result = NewBackingStore(bytesNeeded);
        memcpy(result->Data(), src->data(), bytesNeeded);

        if (length > 0 && length % 8)
            ((uint8_t*)result->Data())[bytesNeeded - 1] &= (uint8_t)(0xff << (8 - length % 8));

        retVal = result;
        return result_t();
    }

    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: unsupported algorithm for deriveBits: " + name);
}

static result_t ecdh_derive(CryptoKey* baseKey, CryptoKey* publicKey, obj_ptr<Buffer_base>& retVal)
{
    EVPKeyCtxPointer ctx = EVP_PKEY_CTX_new(baseKey->m_key->pkey(), nullptr);
    if (!ctx)
        return openssl_error();

    if (EVP_PKEY_derive_init(ctx) <= 0)
        return openssl_error();

    if (EVP_PKEY_derive_set_peer(ctx, publicKey->m_key->pkey()) <= 0)
        return openssl_error();

    size_t len;
    if (EVP_PKEY_derive(ctx, nullptr, &len) <= 0)
        return openssl_error();

    obj_ptr<Buffer> buf = new Buffer(nullptr, len);
    if (EVP_PKEY_derive(ctx, buf->data(), &len) <= 0)
        return openssl_error();

    buf->resize(len);
    retVal = buf;
    return result_t();
}

result_t subtle_base::deriveKey(Union_deriveKey_algorithm algorithm, CryptoKey_base* baseKey,
    Union_deriveKey_derivedKeyType derivedKeyType, bool extractable,
    std::vector<exlib::string>& usages, obj_ptr<CryptoKey_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
    Isolate* isolate = ac.isolate();
    CryptoKey* base = (CryptoKey*)baseKey;

    if (base == NULL || base->m_usageMap.find("deriveKey") == base->m_usageMap.end())
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("WebCrypto: baseKey does not have deriveKey usage");

    // algorithm
    exlib::string name;
    v8::Local<v8::Object> algObj;
    bool hasObj = std::holds_alternative<v8::Local<v8::Object>>(algorithm);

    if (hasObj) {
        algObj = std::get<v8::Local<v8::Object>>(algorithm);
        result_t hr = GetConfigValue(algObj, "name", name, true);
        if (hr.failed())
            return hr;
    } else
        name = std::get<exlib::string>(algorithm);

    exlib::string canonical;
    if (qstricmp(name.c_str(), "ECDH") == 0)
        canonical = "ECDH";
    else if (qstricmp(name.c_str(), "X25519") == 0)
        canonical = "X25519";
    else if (qstricmp(name.c_str(), "PBKDF2") == 0)
        canonical = "PBKDF2";
    else if (qstricmp(name.c_str(), "HKDF") == 0)
        canonical = "HKDF";
    else
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("WebCrypto: unsupported deriveKey algorithm: " + name);

    result_t hr = base->check_name(canonical);
    if (hr.failed())
        return hr;

    // the derived key algorithm, parsed through the same path importKey uses
    v8::Local<v8::Object> derivedObj;

    if (std::holds_alternative<v8::Local<v8::Object>>(derivedKeyType))
        derivedObj = std::get<v8::Local<v8::Object>>(derivedKeyType);
    else {
        derivedObj = v8::Object::New(isolate->m_isolate);
        derivedObj->Set(isolate->context(), isolate->NewString("name"),
            isolate->NewString(std::get<exlib::string>(derivedKeyType))).IsJust();
    }

    obj_ptr<CryptoKey> key = new CryptoKey();
    hr = key->get_param(derivedObj, extractable, usages);
    if (hr.failed())
        return hr;

    Variant v;
    exlib::string derivedName = key->m_algorithm->get("name").string();
    bool isAes = qstricmp(derivedName.c_str(), "AES-CTR") == 0
        || qstricmp(derivedName.c_str(), "AES-CBC") == 0
        || qstricmp(derivedName.c_str(), "AES-GCM") == 0
        || qstricmp(derivedName.c_str(), "AES-KW") == 0;
    bool isHmac = qstricmp(derivedName.c_str(), "HMAC") == 0;

    if (!isAes && !isHmac)
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("WebCrypto: derivedKeyType must be an AES or HMAC algorithm");

    int32_t bits = 0;

    if (isAes) {
        if (!key->m_algorithm->get("length", v).has_value())
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("WebCrypto: AES derived key requires a length");
        bits = v.intVal();
    } else {
        if (key->m_algorithm->get("length", v).has_value())
            bits = v.intVal();
        else {
            Variant hashValue;
            obj_ptr<NObject> hashObj;
            if (key->m_algorithm->get("hash", hashValue).failed()
                || (hashObj = (NObject*)hashValue.object()) == NULL)
                return result_t::make(CALL_E_INVALID_DATA)
                    .with_type_name(errtype::kTypeError)
                    .with_code("ERR_INVALID_ARG_VALUE")
                    .with_message("WebCrypto: HMAC derived key requires a hash");

            Variant hashName;
            if (hashObj->get("name", hashName).failed())
                return result_t::make(CALL_E_INVALID_DATA)
                    .with_type_name(errtype::kTypeError)
                    .with_code("ERR_INVALID_ARG_VALUE")
                    .with_message("WebCrypto: HMAC derived key requires a hash");

            const EVP_MD* md = _evp_md_type(hashName.string().c_str());
            if (md == NULL)
                return result_t::make(CALL_E_INVALID_DATA)
                    .with_type_name(errtype::kTypeError)
                    .with_code("ERR_CRYPTO_INVALID_DIGEST")
                    .with_message("WebCrypto: unknown hash algorithm: " + hashName.string());

            bits = EVP_MD_block_size(md) * 8;
        }
    }

    obj_ptr<DeriveCtx> ctx = new DeriveCtx();
    ctx->bits = bits;
    ctx->isHmac = isHmac;

    if (canonical == "ECDH" || canonical == "X25519") {
        bool is_x25519 = canonical == "X25519";

        if (!hasObj)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_MISSING_OPTION")
                .with_format("WebCrypto: %s algorithm must have 'public' property", canonical.c_str());

        v8::Local<v8::Value> _public = algObj->Get(isolate->context(), isolate->NewString("public"))
                                           .FromMaybe(v8::Local<v8::Value>());
        if (_public.IsEmpty() || !_public->IsObject())
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_MISSING_OPTION")
                .with_format("WebCrypto: %s algorithm must have 'public' property", canonical.c_str());

        obj_ptr<CryptoKey_base> publicBase;
        hr = GetArgumentValue(isolate, _public, publicBase);
        if (hr.failed())
            return hr;

        CryptoKey* publicKey = (CryptoKey*)publicBase.get();
        if (publicKey == NULL
            || publicKey->m_key_type != (is_x25519 ? kKeyNameX25519 : kKeyNameECDH)
            || publicKey->type() != KeyObject::kKeyTypePublic)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_format("WebCrypto: algorithm.public must be an %s public key", canonical.c_str());

        if (base->type() != KeyObject::kKeyTypePrivate)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_format("WebCrypto: %s baseKey must be a private key", canonical.c_str());

        if (!is_x25519) {
            exlib::string baseCurve = base->m_algorithm->get("namedCurve").string();
            exlib::string publicCurve = publicKey->m_algorithm->get("namedCurve").string();
            if (qstricmp(baseCurve.c_str(), publicCurve.c_str()) != 0)
                return result_t::make(CALL_E_INVALID_DATA)
                    .with_type_name(errtype::kTypeError)
                    .with_code("ERR_INVALID_ARG_VALUE")
                    .with_message("WebCrypto: key curves must match");
        }

        if (bits % 8 != 0)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("WebCrypto: derived key length must be a multiple of 8");

        ctx->publicKey = publicBase;
    } else {
        if (!hasObj)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_MISSING_OPTION")
                .with_message("WebCrypto: KDF algorithms must be objects with salt/iterations/info");

        hr = parse_kdf_object(isolate, algObj, ctx->kdf);
        if (hr.failed())
            return hr;
    }

    ac.ctxv().resize(3);
    ac.ctxv()[0] = ctx;
    ac.ctxv()[1] = key;
    // keep the base key alive: the JS reference may be dropped while the
    // promise is pending, and the async phase still reads its native material
    obj_ptr<CryptoKey_base> keep = base;
    ac.ctxv()[2] = keep;

    return result_t::nosync();
    }

    // async phase: only native key material and OpenSSL run here
    result_t ctx_hr = ac.ctx(2);
    if (ctx_hr.failed())
        return ctx_hr;

    obj_ptr<DeriveCtx> ctx = (DeriveCtx*)ac.ctxv()[0].object();
    obj_ptr<CryptoKey> key = (CryptoKey*)ac.ctxv()[1].object();
    CryptoKey* base = (CryptoKey*)ac.ctxv()[2].object();
    if (ctx == NULL || key == NULL || base == NULL)
        return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("WebCrypto: the deriveKey parameters were not read");
    obj_ptr<Buffer_base> material;

    if (ctx->publicKey) {
        CryptoKey* peer = (CryptoKey*)ctx->publicKey.get();
        obj_ptr<Buffer_base> secret;
        result_t hr = ecdh_derive(base, peer, secret);
        if (hr.failed()) {
            if (peer->m_key_type == kKeyNameX25519)
                return errhelp::dom_error("OperationError", "The operation failed for an operation-specific reason");
            return hr;
        }

        int32_t bytes = ctx->bits / 8;
        Buffer* s = Buffer::Cast(secret);
        if (bytes > (int32_t)s->length())
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("WebCrypto: derived bit length is too small");

        material = new Buffer(s->data(), bytes);
    } else {
        result_t hr = kdf_bits(ctx->kdf.get(), base, ctx->bits, material);
        if (hr.failed())
            return hr;
    }

    result_t hr = key->import_bytes("raw", material, NULL);
    if (hr.failed())
        return hr;

    if (ctx->isHmac)
        key->m_algorithm->add("length", ctx->bits);

    retVal = key;
    return result_t();
}

}