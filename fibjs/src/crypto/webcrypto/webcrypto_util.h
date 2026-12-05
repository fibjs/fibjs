/*
 * webcrypto_util.h
 *
 * Parameter helpers shared by the WebCrypto implementation files. The sync
 * phase of every method reads the algorithm dictionary here, so the async phase
 * never touches a v8 value.
 */

#pragma once

#include "object.h"
#include "Buffer.h"

namespace fibjs {

// Reads algorithm.<name> as bytes. `required` separates the members the
// dictionaries require (iv, counter, salt, ...) from the optional ones
// (additionalData, info, label, ...).
inline result_t get_alg_buffer(Isolate* isolate, v8::Local<v8::Object> alg,
    const char* name, bool required, obj_ptr<Buffer_base>& retVal)
{
    v8::Local<v8::Value> v = alg->Get(isolate->context(), isolate->NewString(name))
                                 .FromMaybe(v8::Local<v8::Value>());

    if (v.IsEmpty() || v->IsUndefined() || v->IsNull()) {
        if (required)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_MISSING_OPTION")
                .with_format("WebCrypto: algorithm must have a '%s' property", name);
        return result_t();
    }

    return GetArgumentValue(isolate, v, retVal);
}

// Canonicalizes a digest name so algorithm records report SHA-256, not the
// caller's spelling, and rejects the digests WebCrypto does not support.
inline result_t normalize_hash_name(exlib::string& hash)
{
    if (qstricmp(hash.c_str(), "SHA-1") == 0)
        hash = "SHA-1";
    else if (qstricmp(hash.c_str(), "SHA-256") == 0)
        hash = "SHA-256";
    else if (qstricmp(hash.c_str(), "SHA-384") == 0)
        hash = "SHA-384";
    else if (qstricmp(hash.c_str(), "SHA-512") == 0)
        hash = "SHA-512";
    else
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_CRYPTO_INVALID_DIGEST")
            .with_message("WebCrypto: unknown hash algorithm: " + hash);

    return result_t();
}

// Reads the hash member of HmacImportParams/HmacKeyGenParams/
// RsaHashedImportParams/KdfParams: a string or an object with `name`. `what`
// names the dictionary in the missing-option error.
inline result_t get_hash_param(Isolate* isolate, v8::Local<v8::Object> alg,
    const char* what, exlib::string& hash)
{
    v8::Local<v8::Value> value = alg->Get(isolate->context(), isolate->NewString("hash"))
                                     .FromMaybe(v8::Local<v8::Value>());

    if (value.IsEmpty() || value->IsUndefined() || value->IsNull())
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_MISSING_OPTION")
            .with_format("WebCrypto: %s requires hash parameter", what);

    if (value->IsString() || value->IsStringObject()) {
        hash = *v8::String::Utf8Value(isolate->m_isolate, value);
    } else {
        v8::Local<v8::Object> hashObj;
        result_t hr = GetArgumentValue(isolate, value, hashObj, true);
        if (hr.failed())
            return hr;

        hr = GetConfigValue(hashObj, "name", hash, true);
        if (hr.failed())
            return hr;
    }

    return normalize_hash_name(hash);
}

}
