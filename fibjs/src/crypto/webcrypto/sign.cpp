/*
 * sign.cpp
 *
 *  Created on: Aug 26, 2014
 *      Author: lion
 */

#include "object.h"
#include "ifs/subtle.h"
#include "CryptoKey.h"

#include <openssl/rsa.h>
#include <cstring>

namespace fibjs {

// Reads the hash an HMAC or RSA key carries in its algorithm record.
static result_t hash_from_key(CryptoKey* key, const char* what, exlib::string& hash)
{
    Variant v;
    obj_ptr<NObject> hashObj;

    if (key->m_algorithm->get("hash", v).failed()
        || v.type() != Variant::VT_Object
        || (hashObj = (NObject*)v.object()) == NULL
        || hashObj->get("name", v).failed())
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("WebCrypto: %s requires hash parameter", what);

    hash = v.string();
    return result_t();
}

static result_t get_options(v8::Local<v8::Object> algorithm, CryptoKey* key, AsyncHandle& ac)
{
    result_t hr;
    Isolate* isolate = ac.isolate();
    v8::Local<v8::Context> context = isolate->context();

    ac.ctxv().resize(3);
    ac.ctxv()[2] = 0;

    exlib::string name;
    hr = GetConfigValue(algorithm, "name", name, true);
    if (hr.failed())
        return hr;

    ac.ctxv()[0] = name;

    hr = key->check_name(name);
    if (hr.failed())
        return hr;

    if (qstricmp(name.c_str(), "ML-DSA-44") == 0
        || qstricmp(name.c_str(), "ML-DSA-65") == 0
        || qstricmp(name.c_str(), "ML-DSA-87") == 0) {
        v8::Local<v8::Value> _context = algorithm->Get(context, isolate->NewString("context")).FromMaybe(v8::Local<v8::Value>());

        if (!_context.IsEmpty() && !_context->IsUndefined()) {
            obj_ptr<Buffer_base> context_buffer;
            hr = GetArgumentValue(isolate, _context, context_buffer);
            if (hr.failed())
                return hr;
            ac.ctxv()[2] = context_buffer;
        }

        ac.ctxv()[1] = exlib::string("");
    } else if (qstricmp(name.c_str(), "ecdsa") == 0) {
        exlib::string hash;

        v8::Local<v8::Value> _hash = algorithm->Get(context, isolate->NewString("hash")).FromMaybe(v8::Local<v8::Value>());
        if (!_hash.IsEmpty()) {
            if (_hash->IsString() || _hash->IsStringObject())
                hash = isolate->toString(_hash);
            else {
                v8::Local<v8::Object> _hash_obj;
                hr = GetArgumentValue(isolate, _hash, _hash_obj, true);
                if (hr.failed())
                    return hr;

                hr = GetConfigValue(_hash_obj, "name", hash, true);
                if (hr.failed())
                    return hr;
            }
        }

        ac.ctxv()[1] = hash;
    } else if (qstricmp(name.c_str(), "ed25519") == 0) {
        // Ed25519 doesn't use hash parameter - it has built-in SHA-512
        ac.ctxv()[1] = exlib::string("");
    } else if (qstricmp(name.c_str(), "hmac") == 0) {
        // HMAC uses the hash from the key algorithm
        exlib::string hash;
        result_t hr = hash_from_key(key, "HMAC", hash);
        if (hr.failed())
            return hr;

        ac.ctxv()[1] = hash;
    } else if (qstricmp(name.c_str(), "rsassa-pkcs1-v1_5") == 0
        || qstricmp(name.c_str(), "rsa-pss") == 0
        || qstricmp(name.c_str(), "rsa-oaep") == 0) {

        if (qstricmp(name.c_str(), "rsa-oaep") == 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: RSA-OAEP cannot be used for sign or verify");

        exlib::string hash;
        result_t hr = hash_from_key(key, "RSA", hash);
        if (hr.failed())
            return hr;

        ac.ctxv()[1] = hash;

        if (qstricmp(name.c_str(), "rsa-pss") == 0) {
            int32_t saltLength = 0;
            hr = GetConfigValue(algorithm, "saltLength", saltLength, true);
            if (hr.failed())
                return hr;
            if (saltLength < 0)
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: RSA-PSS saltLength must not be negative");

            ac.ctxv()[2] = saltLength;
        }
    }

    return result_t();
}

// The string form of the algorithm is pure C++: check_name and the HMAC hash
// come from the key's C++ algorithm object (m_algorithm), so the whole path
// runs in the async phase and a cc_ caller can use it
// (plans/async-phase-discipline-audit-2026-10-05.md §3-F10/§4.5).
static result_t name_hash_from_key(CryptoKey* key, const exlib::string& name, exlib::string& hash)
{
    result_t hr = key->check_name(name);
    if (hr.failed())
        return hr;

    hash.clear();

    if (qstricmp(name.c_str(), "rsa-oaep") == 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: RSA-OAEP cannot be used for sign or verify");

    if (qstricmp(name.c_str(), "hmac") == 0
        || qstricmp(name.c_str(), "rsassa-pkcs1-v1_5") == 0
        || qstricmp(name.c_str(), "rsa-pss") == 0) {
        Variant v;
        obj_ptr<NObject> hashObj;

        if (key->m_algorithm->get("hash", v).has_value() && (hashObj = (NObject*)v.object()) != NULL) {
            Variant hashName;

            if (hashObj->get("name", hashName).has_value() && hashName.type() == Variant::VT_String)
                hash = hashName.string();
        }
    }

    return result_t();
}


// RSA signatures are encoded by OpenSSL and returned as-is (the P1363
// conversion only applies to DSA/ECDSA).
static result_t sign_padding(exlib::string hash, Buffer_base* data, CryptoKey* key,
    int padding, int saltLength, std::shared_ptr<v8::BackingStore>& retVal)
{
    obj_ptr<Buffer_base> sig_buffer;
    result_t hr = _sign(hash, data, key->m_key, kSigEncDER, padding, saltLength, sig_buffer);
    if (hr.failed())
        return hr;

    Buffer* buf = Buffer::Cast(sig_buffer);
    std::shared_ptr<v8::BackingStore> sig_store = NewBackingStore(buf->length());
    if (buf->length() > 0 && sig_store->Data() && buf->data())
        memcpy(sig_store->Data(), buf->data(), buf->length());

    retVal = sig_store;
    return result_t();
}

result_t subtle_base::sign(Union_sign_algorithm algorithm, CryptoKey_base* key, Union_sign_data data, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        // only the object alternative reads JS values; the string form is
        // C++-only (check_name + the key's C++ algorithm object) and is
        // resolved in the async phase, so a cc_ caller can use it
        // (plans/async-phase-discipline-audit-2026-10-05.md §3-F10)
        if (std::holds_alternative<v8::Local<v8::Object>>(algorithm)) {
            result_t hr = get_options(std::get<v8::Local<v8::Object>>(algorithm), (CryptoKey*)key, ac);
            if (hr.failed())
                return hr;
        }

        return result_t::nosync();
    }

    obj_ptr<Buffer_base> data_buffer;

    if (std::holds_alternative<obj_ptr<Buffer_base>>(data))
        data_buffer = std::get<obj_ptr<Buffer_base>>(data);
    else {
        result_t hr = Buffer_base::from(std::get<exlib::string>(data), "utf8", data_buffer);
        if (hr.failed())
            return hr;
    }

    CryptoKey* _key = (CryptoKey*)key;
    exlib::string name, hash;
    int32_t saltLength = -1;

    if (std::holds_alternative<exlib::string>(algorithm)) {
        name = std::get<exlib::string>(algorithm);

        result_t hr = name_hash_from_key(_key, name, hash);
        if (hr.failed())
            return hr;
    } else {
        result_t ctx_hr = ac.ctx(1);
        if (ctx_hr.failed())
            return ctx_hr;

        name = ac.ctxv()[0].string();
        hash = ac.ctxv()[1].string();
        saltLength = ac.ctxv()[2].intVal();
    }

    // Check if the key has 'sign' usage
    if (_key->m_usageMap.find("sign") == _key->m_usageMap.end())
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: key does not have 'sign' usage");

    if (qstricmp(name.c_str(), "rsassa-pkcs1-v1_5") == 0)
        return sign_padding(hash, data_buffer, _key, RSA_PKCS1_PADDING, NO_SALTLEN, retVal);

    if (qstricmp(name.c_str(), "rsa-pss") == 0) {
        if (saltLength < 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: RSA-PSS requires saltLength");
        return sign_padding(hash, data_buffer, _key, RSA_PKCS1_PSS_PADDING, saltLength, retVal);
    }

    // HMAC uses the hash from the key algorithm
    if (qstricmp(name.c_str(), "hmac") == 0) {
        // HMAC requires special handling with secret key
        const EVP_MD* md = _evp_md_type(hash.c_str());
        if (!md)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_DIGEST").with_message("Invalid hash algorithm: " + hash);

        KeyObject* key_obj = (KeyObject*)_key->m_key.get();
        if (key_obj->length() > (size_t)INT_MAX)
            return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("WebCrypto: HMAC key is too large.");
        EVPMDPointer context = EVP_MD_CTX_new();
        EVP_DigestInit_ex(context, md, NULL);

        EVPKeyPointer pkey = EVP_PKEY_new_mac_key(EVP_PKEY_HMAC, NULL, key_obj->data(), (int)key_obj->length());
        if (!pkey || EVP_DigestSignInit(context, NULL, md, NULL, pkey) <= 0)
            return openssl_error();

        Buffer* buf = Buffer::Cast(data_buffer);
        if (EVP_DigestSignUpdate(context, buf->data(), buf->length()) <= 0)
            return openssl_error();

        size_t sig_len = EVP_MD_size(md);
        std::shared_ptr<v8::BackingStore> sig_store = NewBackingStore(sig_len);
        if (EVP_DigestSignFinal(context, (unsigned char*)sig_store->Data(), &sig_len) <= 0)
            return openssl_error();

        retVal = sig_store;
        return result_t();
    }

    // Ed25519 uses DER encoding and empty hash (built-in SHA-512)
    if (qstricmp(name.c_str(), "ed25519") == 0) {
        obj_ptr<Buffer_base> sig_buffer;
        result_t hr = _sign("", data_buffer, _key->m_key, kSigEncDER, DEFAULT_PADDING, NO_SALTLEN, sig_buffer);
        if (hr.failed())
            return hr;

        Buffer* buf = Buffer::Cast(sig_buffer);
        std::shared_ptr<v8::BackingStore> sig_store = NewBackingStore(buf->length());
        if (buf->length() > 0 && sig_store->Data() && buf->data()) {
            memcpy(sig_store->Data(), buf->data(), buf->length());
        }
        retVal = sig_store;
        return result_t();
    }

    // ML-DSA signs the raw message with an optional context string; the
    // algorithm has no external hash.
    if (qstricmp(name.c_str(), "ML-DSA-44") == 0
        || qstricmp(name.c_str(), "ML-DSA-65") == 0
        || qstricmp(name.c_str(), "ML-DSA-87") == 0) {
        obj_ptr<Buffer_base> context_buffer;
        if (ac.ctxv().size() > 2 && ac.ctxv()[2].type() == Variant::VT_Object)
            context_buffer = (Buffer_base*)ac.ctxv()[2].object();

        obj_ptr<Buffer_base> sig_buffer;
        result_t hr = _sign("", data_buffer, _key->m_key, kSigEncDER, DEFAULT_PADDING, NO_SALTLEN, sig_buffer, context_buffer);
        if (hr.failed())
            return hr;

        Buffer* buf = Buffer::Cast(sig_buffer);
        std::shared_ptr<v8::BackingStore> sig_store = NewBackingStore(buf->length());
        if (buf->length() > 0 && sig_store->Data() && buf->data()) {
            memcpy(sig_store->Data(), buf->data(), buf->length());
        }
        retVal = sig_store;
        return result_t();
    }

    obj_ptr<Buffer_base> sig_buffer;
    result_t hr = _sign(hash, data_buffer, _key->m_key, kSigEncP1363, DEFAULT_PADDING, NO_SALTLEN, sig_buffer);
    if (hr.failed())
        return hr;

    Buffer* buf = Buffer::Cast(sig_buffer);
    std::shared_ptr<v8::BackingStore> sig_store = NewBackingStore(buf->length());
    if (buf->length() > 0 && sig_store->Data() && buf->data()) {
        memcpy(sig_store->Data(), buf->data(), buf->length());
    }
    retVal = sig_store;
    return result_t();
}


result_t subtle_base::verify(Union_verify_algorithm algorithm, CryptoKey_base* key, Union_verify_signature signature, Union_verify_data data, bool& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        // only the object alternative reads JS values; the string form is
        // C++-only and is resolved in the async phase (see sign above)
        if (std::holds_alternative<v8::Local<v8::Object>>(algorithm)) {
            result_t hr = get_options(std::get<v8::Local<v8::Object>>(algorithm), (CryptoKey*)key, ac);
            if (hr.failed())
                return hr;
        }

        return result_t::nosync();
    }

    obj_ptr<Buffer_base> signature_buffer, data_buffer;

    if (std::holds_alternative<obj_ptr<Buffer_base>>(signature))
        signature_buffer = std::get<obj_ptr<Buffer_base>>(signature);
    else {
        result_t hr = Buffer_base::from(std::get<exlib::string>(signature), "utf8", signature_buffer);
        if (hr.failed())
            return hr;
    }

    if (std::holds_alternative<obj_ptr<Buffer_base>>(data))
        data_buffer = std::get<obj_ptr<Buffer_base>>(data);
    else {
        result_t hr = Buffer_base::from(std::get<exlib::string>(data), "utf8", data_buffer);
        if (hr.failed())
            return hr;
    }

    CryptoKey* _key = (CryptoKey*)key;
    exlib::string name, hash;
    int32_t saltLength = -1;

    if (std::holds_alternative<exlib::string>(algorithm)) {
        name = std::get<exlib::string>(algorithm);

        result_t hr = name_hash_from_key(_key, name, hash);
        if (hr.failed())
            return hr;
    } else {
        result_t ctx_hr = ac.ctx(1);
        if (ctx_hr.failed())
            return ctx_hr;

        name = ac.ctxv()[0].string();
        hash = ac.ctxv()[1].string();
        saltLength = ac.ctxv()[2].intVal();
    }

    // Check if the key has 'verify' usage
    if (_key->m_usageMap.find("verify") == _key->m_usageMap.end())
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: key does not have 'verify' usage");

    if (qstricmp(name.c_str(), "rsassa-pkcs1-v1_5") == 0)
        return _verify(hash, data_buffer, _key->m_key, signature_buffer, kSigEncDER, RSA_PKCS1_PADDING, NO_SALTLEN, retVal);

    if (qstricmp(name.c_str(), "rsa-pss") == 0) {
        if (saltLength < 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: RSA-PSS requires saltLength");
        return _verify(hash, data_buffer, _key->m_key, signature_buffer, kSigEncDER, RSA_PKCS1_PSS_PADDING, saltLength, retVal);
    }

    // HMAC uses the hash from the key algorithm
    if (qstricmp(name.c_str(), "hmac") == 0) {
        // HMAC verification: sign the data and compare with provided signature
        const EVP_MD* md = _evp_md_type(hash.c_str());
        if (!md)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_DIGEST").with_message("Invalid hash algorithm: " + hash);

        KeyObject* key_obj = (KeyObject*)_key->m_key.get();
        if (key_obj->length() > (size_t)INT_MAX)
            return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("WebCrypto: HMAC key is too large.");
        EVPMDPointer context = EVP_MD_CTX_new();
        EVP_DigestInit_ex(context, md, NULL);

        EVPKeyPointer pkey = EVP_PKEY_new_mac_key(EVP_PKEY_HMAC, NULL, key_obj->data(), (int)key_obj->length());
        if (!pkey || EVP_DigestSignInit(context, NULL, md, NULL, pkey) <= 0)
            return openssl_error();

        Buffer* buf = Buffer::Cast(data_buffer);
        if (EVP_DigestSignUpdate(context, buf->data(), buf->length()) <= 0)
            return openssl_error();

        size_t computed_sig_len = EVP_MD_size(md);
        obj_ptr<Buffer> computed_sig = new Buffer(NULL, computed_sig_len);
        if (EVP_DigestSignFinal(context, computed_sig->data(), &computed_sig_len) <= 0)
            return openssl_error();

        // Compare computed signature with provided signature
        Buffer* sig = Buffer::Cast(signature_buffer);
        retVal = (computed_sig_len == sig->length())
            && (CRYPTO_memcmp(computed_sig->data(), sig->data(), computed_sig_len) == 0);
        return result_t();
    }

    // Ed25519 uses DER encoding and empty hash (built-in SHA-512)
    if (qstricmp(name.c_str(), "ed25519") == 0) {
        return _verify("", data_buffer, _key->m_key, signature_buffer, kSigEncDER, DEFAULT_PADDING, NO_SALTLEN, retVal);
    }

    // ML-DSA verifies the raw message with an optional context string.
    if (qstricmp(name.c_str(), "ML-DSA-44") == 0
        || qstricmp(name.c_str(), "ML-DSA-65") == 0
        || qstricmp(name.c_str(), "ML-DSA-87") == 0) {
        obj_ptr<Buffer_base> context_buffer;
        if (ac.ctxv().size() > 2 && ac.ctxv()[2].type() == Variant::VT_Object)
            context_buffer = (Buffer_base*)ac.ctxv()[2].object();

        return _verify("", data_buffer, _key->m_key, signature_buffer, kSigEncDER, DEFAULT_PADDING, NO_SALTLEN, retVal, context_buffer);
    }

    return _verify(hash, data_buffer, _key->m_key, signature_buffer, kSigEncP1363, DEFAULT_PADDING, NO_SALTLEN, retVal);
}



}
