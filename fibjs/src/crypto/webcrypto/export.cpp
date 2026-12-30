/*
 * export.cpp
 *
 *  Created on: Aug 25, 2014
 *      Author: lion
 */

#include "object.h"
#include "ifs/subtle.h"
#include "ifs/JwkOtherPrime.h"
#include "errhelp.h"
#include "encoding.h"
#include "CryptoKey.h"

#include <unordered_set>

namespace fibjs {

// A JWK is a native map; this holder lets it cross the async boundary through
// the Variant-based ctxv without rebuilding an NObject.
class JwkHolder : public obj_base {
public:
    Jwk jwk;
};

// The JWA 'alg' member for the JWK export: HMAC maps its hash, AES its mode
// and length, RSA its scheme and hash; EC and OKP keys have no registered JWA
// value here and omit the member.
static exlib::string jwk_alg(CryptoKey* ckey)
{
    exlib::string name, alg;
    Variant v;

    if (!ckey->m_algorithm->get("name", v).has_value())
        return alg;

    name = v.string();

    if (ckey->m_key_type == kKeyNameHMAC) {
        Variant hashValue;
        exlib::string hash;

        if (ckey->m_algorithm->get("hash", hashValue).has_value()
            && hashValue.type() == Variant::VT_Object) {
            obj_ptr<NObject> hashObj = (NObject*)hashValue.object();
            if (hashObj) {
                Variant nameValue;
                if (hashObj->get("name", nameValue).has_value()
                    && nameValue.type() == Variant::VT_String)
                    hash = nameValue.string();
            }
        } else if (hashValue.type() == Variant::VT_String)
            hash = hashValue.string();

        if (qstricmp(hash.c_str(), "SHA-256") == 0)
            alg = "HS256";
        else if (qstricmp(hash.c_str(), "SHA-384") == 0)
            alg = "HS384";
        else if (qstricmp(hash.c_str(), "SHA-512") == 0)
            alg = "HS512";
    } else if (ckey->m_key_type == kKeyNameAES) {
        int32_t length = 0;
        if (ckey->m_algorithm->get("length", v).has_value())
            length = v.intVal();

        const char* bits = NULL;
        if (length == 128)
            bits = "128";
        else if (length == 192)
            bits = "192";
        else if (length == 256)
            bits = "256";

        if (bits) {
            const char* mode = NULL;
            if (qstricmp(name.c_str(), "AES-CTR") == 0)
                mode = "CTR";
            else if (qstricmp(name.c_str(), "AES-CBC") == 0)
                mode = "CBC";
            else if (qstricmp(name.c_str(), "AES-GCM") == 0)
                mode = "GCM";
            else if (qstricmp(name.c_str(), "AES-KW") == 0)
                mode = "KW";

            if (mode) {
                alg = "A";
                alg += bits;
                alg += mode;
            }
        }
    } else if (ckey->m_key_type == kKeyNameRSA) {
        exlib::string hash;
        Variant hashValue;
        obj_ptr<NObject> hashObj;
        if (ckey->m_algorithm->get("hash", hashValue).has_value()
            && (hashObj = (NObject*)hashValue.object()) != NULL) {
            Variant nameValue;
            if (hashObj->get("name", nameValue).has_value())
                hash = nameValue.string();
        }

        const char* suffix = NULL;
        if (qstricmp(hash.c_str(), "SHA-1") == 0)
            suffix = "";
        else if (qstricmp(hash.c_str(), "SHA-256") == 0)
            suffix = "256";
        else if (qstricmp(hash.c_str(), "SHA-384") == 0)
            suffix = "384";
        else if (qstricmp(hash.c_str(), "SHA-512") == 0)
            suffix = "512";

        if (suffix) {
            if (qstricmp(name.c_str(), "RSASSA-PKCS1-v1_5") == 0 && suffix[0])
                alg = exlib::string("RS") + suffix;
            else if (qstricmp(name.c_str(), "RSA-PSS") == 0 && suffix[0])
                alg = exlib::string("PS") + suffix;
            else if (qstricmp(name.c_str(), "RSA-OAEP") == 0) {
                alg = "RSA-OAEP";
                if (suffix[0]) {
                    alg += "-";
                    alg += suffix;
                }
            }
        }
    }

    return alg;
}

// The export itself, in the shape the key material naturally has: an NObject
// (jwk) or a BackingStore (raw/pkcs8/spki). exportKey() maps it to the two
// forms the IDL declares.
static result_t export_key_variant(exlib::string format, CryptoKey* ckey, Variant& retVal)
{
    KeyObject::KeyType keyType = ckey->type();

    if (!ckey->m_extractable)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_CRYPTO_INVALID_STATE").with_message("Key is not extractable");

    if (ckey->m_key_type == kKeyNameHybridKem) {
        if (format == "jwk")
            return result_t::type_mismatch(); // handled by exportKey with a typed Jwk
        if (format == "raw-public" || format == "raw-seed")
            return ckey->export_hybrid_raw(format, retVal);
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("WebCrypto: hybrid KEM does not support the '%s' export format", format.c_str());
    }

    // raw is the public/secret key material only: a private key must be
    // serialized as pkcs8 or jwk (Node reports NotSupportedError here too)
    if (format == "raw" && keyType == KeyObject::kKeyTypePrivate)
        return errhelp::dom_error("NotSupportedError", "Unable to export a private key using raw format");

    if (format == "jwk") {
        result_t hr = ckey->m_key->export_json(retVal);
        if (hr.failed())
            return hr;

        exlib::string alg = jwk_alg(ckey);
        if (!alg.empty() && retVal.type() == Variant::VT_Object) {
            obj_ptr<NObject> jwk = (NObject*)retVal.object();
            if (jwk)
                jwk->add("alg", alg);
        }

        return result_t();
    }

    exlib::string type;
    if (format != "raw" && format != "raw-public" && format != "raw-seed") {
        type = format;
        format = "der";
    }

    if (format == "raw-public") {
        if (keyType != KeyObject::kKeyTypePublic)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: only public keys support the 'raw-public' format");
        return ckey->m_key->ExportRawPublicKey(retVal, true);
    }

    if (format == "raw-seed") {
        if (keyType != KeyObject::kKeyTypePrivate)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: only private keys support the 'raw-seed' format");
        return ckey->m_key->ExportRawSeedKey(retVal, true);
    }

    switch (keyType) {
    case KeyObject::kKeyTypePublic:
        return ckey->m_key->ExportPublicKey(format, type, retVal, true); // Use BackingStore for webcrypto
    case KeyObject::kKeyTypePrivate:
        return ckey->m_key->ExportPrivateKey(format, type, "", nullptr, retVal, true); // Use BackingStore for webcrypto
    case KeyObject::kKeyTypeSecret:
        if (format == "raw") {
            // Export secret key as raw bytes
            KeyObject* key_obj = (KeyObject*)ckey->m_key.get();
            std::shared_ptr<v8::BackingStore> store = NewBackingStore(key_obj->length());
            if (key_obj->length() > 0 && store->Data() && key_obj->data()) {
                memcpy(store->Data(), key_obj->data(), key_obj->length());
            }
            retVal = store;
            return result_t();
        }
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("WebCrypto: secret keys only support 'raw' and 'jwk' export formats, got '%s'.", format.c_str());
    }

    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("Invalid key type: %d.", keyType);
}

// wrapKey needs the exported material as bytes: raw/pkcs8/spki back a
// BackingStore already, while a jwk is serialized as JSON (the format the
// matching unwrapKey parses back).
result_t CryptoKey::export_bytes(exlib::string format, Isolate* isolate, obj_ptr<Buffer_base>& retVal)
{
    Variant v;
    result_t hr = export_key_variant(format, this, v);
    if (hr.failed())
        return hr;

    if (v.type() == Variant::VT_Object) {
        NObject* jwk = (NObject*)v.object();
        v8::Local<v8::Object> obj;

        jwk->valueOf(obj);

        v8::Local<v8::String> str = v8::JSON::Stringify(isolate->context(), obj).FromMaybe(v8::Local<v8::String>());
        if (str.IsEmpty())
            return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("WebCrypto: unable to serialize the key");

        exlib::string text;
        hr = GetArgumentValue(isolate, str, text);
        if (hr.failed())
            return hr;

        return Buffer_base::from(text, "utf8", retVal);
    }

    if (v.type() == Variant::VT_ArrayBuffer) {
        auto store = v.arrayBuffer();
        retVal = new Buffer((const unsigned char*)store->Data(), store->ByteLength());
        return result_t();
    }

    return result_t::type_mismatch();
}

// JWK metadata (RFC 7517) is validated on import, matching Node's WebCrypto:
// key_ops must not repeat and must cover the requested usages, ext cannot
// grant extractability, and use must fit the key family.
result_t CryptoKey::check_jwk_metadata(Jwk& jwk)
{
    // An X25519 JWK is an OKP key with crv "X25519"
    if (m_key_type == kKeyNameX25519) {
        JwkValue* value = jwk.find("kty");
        if (value == NULL)
            return errhelp::dom_error("DataError", "Invalid keyData");

        exlib::string* kty = std::get_if<exlib::string>(value);
        if (kty == NULL || *kty != "OKP")
            return errhelp::dom_error("DataError", "Invalid JWK \"kty\" Parameter");

        value = jwk.find("crv");
        exlib::string* crv = value ? std::get_if<exlib::string>(value) : NULL;
        if (crv == NULL || *crv != "X25519")
            return errhelp::dom_error("DataError", "JWK \"crv\" Parameter and algorithm name mismatch");

        // a private JWK must carry the public point as well
        if (jwk.find("d") != NULL && jwk.find("x") == NULL)
            return errhelp::dom_error("DataError", "Invalid JWK");
    }

    if (JwkValue* value = jwk.find("key_ops")) {
        std::vector<exlib::string>* ops = std::get_if<std::vector<exlib::string>>(value);
        if (ops == NULL)
            return errhelp::dom_error("DataError", "JWK \"key_ops\" must be an array of strings");

        std::unordered_set<exlib::string> seen;
        for (auto& op : *ops) {
            if (!seen.insert(op).second)
                return errhelp::dom_error("DataError", "Duplicate key operation");
        }

        for (auto& usage : m_usageMap) {
            if (seen.find(usage.first) == seen.end())
                return errhelp::dom_error("DataError", "Key operations and usage mismatch");
        }
    }

    if (JwkValue* value = jwk.find("ext")) {
        bool* ext = std::get_if<bool>(value);
        if (ext == NULL)
            return errhelp::dom_error("DataError", "JWK \"ext\" must be a boolean");

        // ext can only further restrict extractability, never widen it
        if (!*ext && m_extractable)
            return errhelp::dom_error("DataError", "JWK \"ext\" Parameter and extractable mismatch");
    }

    if (JwkValue* value = jwk.find("use")) {
        exlib::string* use = std::get_if<exlib::string>(value);
        if (use == NULL)
            return errhelp::dom_error("DataError", "Invalid JWK \"use\" Parameter");

        bool signature;
        if (m_key_type == kKeyNameHMAC || m_key_type == kKeyNameECDSA
            || m_key_type == kKeyNameEd25519 || m_key_type == kKeyNameMLDsa)
            signature = true;
        else if (m_key_type == kKeyNameRSA) {
            Variant name;
            signature = !(m_algorithm->get("name", name).has_value()
                && name.string() == "RSA-OAEP");
        } else
            signature = false; // AES, ECDH, ML-KEM and hybrid KEM are the "enc" families

        if (*use != (signature ? "sig" : "enc"))
            return errhelp::dom_error("DataError", "Invalid JWK \"use\" Parameter");
    }

    return result_t();
}

// The JWA alg member is optional, but when present it must name the algorithm
// the caller asked for (Node reports DataError otherwise). The expected value is
// computed after the import has resolved the AES length.
result_t CryptoKey::check_jwk_alg(Jwk& jwk)
{
    JwkValue* value = jwk.find("alg");
    if (value == NULL)
        return result_t();

    exlib::string* alg = std::get_if<exlib::string>(value);
    if (alg == NULL)
        return errhelp::dom_error("DataError", "JWK \"alg\" must be a string");

    exlib::string expected = jwk_alg(this);
    if (expected.empty()
        && (m_key_type == kKeyNameMLDsa || m_key_type == kKeyNameMLKem))
        expected = m_algorithm->get("name").string();
    if (!expected.empty() && *alg != expected)
        return errhelp::dom_error("DataError", "JWK \"alg\" does not match the requested algorithm");

    return result_t();
}

// The import side shared by importKey and unwrapKey. `jwk` is used for the jwk
// format and `buf` for every other one; on success the key holds its material
// and its algorithm record is normalized (AES length from the bytes,
// check_import_param).
result_t CryptoKey::import_bytes(exlib::string format, Buffer_base* buf, Jwk* jwk)
{
    m_key = new KeyObject();

    result_t hr;

    if (jwk) {
        if (m_key_type == kKeyNamePBKDF2 || m_key_type == kKeyNameHKDF)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: PBKDF2 and HKDF keys can only be imported from raw bytes");

        hr = check_jwk_metadata(*jwk);
        if (hr.failed())
            return hr;

        hr = m_key->ImportJWKKey(*jwk, KeyObject::kKeyTypeUnknown);
        if (hr.failed())
            return m_key_type == kKeyNameX25519
                ? errhelp::dom_error("DataError", "Invalid keyData")
                : hr;

        if (m_key_type == kKeyNameX25519 && jwk->find("d") != NULL) {
            // the public point x must match the private scalar d
            JwkValue* xv = jwk->find("x");
            exlib::string* xs = xv ? std::get_if<exlib::string>(xv) : NULL;
            if (xs == NULL)
                return errhelp::dom_error("DataError", "Invalid keyData");

            exlib::string xraw;
            base64Decode(xs->c_str(), xs->length(), xraw);

            unsigned char pub[32];
            size_t pub_len = sizeof(pub);
            if (m_key->pkey() == nullptr
                || EVP_PKEY_get_raw_public_key(m_key->pkey(), pub, &pub_len) != 1
                || pub_len != xraw.length()
                || memcmp(pub, xraw.c_str(), pub_len) != 0)
                return errhelp::dom_error("DataError", "Invalid keyData");
        }

        hr = check_import_param();
        if (hr.failed())
            return hr;

        return check_jwk_alg(*jwk);
    }

    if (format == "pkcs8")
        hr = m_key->ParsePrivateKey("der", format, "", nullptr, buf);
    else if (format == "spki")
        hr = m_key->ParsePublicKey("der", format, "", nullptr, buf);
    else if (m_key_type == kKeyNameECDSA && format == "raw")
        hr = m_key->ParsePublicKey(format, "", m_algorithm->get("namedCurve").string(), nullptr, buf);
    else if (m_key_type == kKeyNameECDH && format == "raw")
        hr = m_key->ParsePublicKey(format, "", m_algorithm->get("namedCurve").string(), nullptr, buf);
    else if (m_key_type == kKeyNameEd25519 && format == "raw")
        hr = m_key->ParsePublicKey(format, "", "Ed25519", nullptr, buf);
    else if (m_key_type == kKeyNameX25519 && format == "raw") {
        Buffer* b = Buffer::Cast(buf);
        if (b->length() != 32)
            return errhelp::dom_error("DataError", "X25519 raw keys must be exactly 32-bytes");

        hr = m_key->ParsePublicKey(format, "", "X25519", nullptr, buf);
    } else if ((m_key_type == kKeyNameMLDsa || m_key_type == kKeyNameMLKem) && format == "raw-public")
        hr = m_key->ParseRawKey(format, m_algorithm->get("name").string(), "", buf, KeyObject::kKeyTypePublic);
    else if ((m_key_type == kKeyNameMLDsa || m_key_type == kKeyNameMLKem) && format == "raw-seed")
        hr = m_key->ParseRawKey(format, m_algorithm->get("name").string(), "", buf, KeyObject::kKeyTypePrivate);
    else if (m_key_type == kKeyNameHMAC && format == "raw") {
        Buffer* b = Buffer::Cast(buf);
        hr = ((KeyObject*)m_key.get())->createSecretKey(b->data(), b->length());
    } else if (m_key_type == kKeyNameAES && format == "raw") {
        Buffer* b = Buffer::Cast(buf);
        if (b->length() != 16 && b->length() != 24 && b->length() != 32)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: AES key data must be 16, 24 or 32 bytes");

        hr = ((KeyObject*)m_key.get())->createSecretKey(b->data(), b->length());
    } else if ((m_key_type == kKeyNamePBKDF2 || m_key_type == kKeyNameHKDF) && format == "raw") {
        Buffer* b = Buffer::Cast(buf);
        hr = ((KeyObject*)m_key.get())->createSecretKey(b->data(), b->length());
    } else
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: unknown key format: " + format);

    if (hr.failed()) {
        if (m_key_type == kKeyNameX25519 && (format == "pkcs8" || format == "spki"))
            return errhelp::dom_error("DataError", "Invalid keyData");
        return hr;
    }

    if ((m_key_type == kKeyNameMLDsa || m_key_type == kKeyNameMLKem)
        && format == "pkcs8"
        && (m_key->pkey() == nullptr || !pkey_has_seed(m_key->pkey())))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_NOT_SUPPORTED").with_message("WebCrypto: PKCS#8 keys without a seed are not supported");

    return check_import_param();
}

result_t subtle_base::exportKey(exlib::string format, CryptoKey_base* key, Union_exportKey_ret& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    CryptoKey* ckey = (CryptoKey*)key;
    Jwk jwk_out;

    if (ckey->m_key_type == kKeyNameHybridKem && format == "jwk") {
        if (!ckey->m_extractable)
            return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_CRYPTO_INVALID_STATE").with_message("Key is not extractable");

        result_t hr = ckey->export_hybrid_jwk(jwk_out);
        if (hr.failed())
            return hr;
    } else {
        Variant v;
        result_t hr = export_key_variant(format, ckey, v);
        if (hr.failed())
            return hr;

        if (v.type() == Variant::VT_Object) {
            // format:'jwk' is the only object shape the export produces: a
            // dictionary whose parameters are strings (kty, crv, x, y, d, k,
            // alg), which is the Map shape of the declaration.
            NObject* jwk = (NObject*)v.object();

            for (auto& item : jwk->m_values) {
                exlib::string value;
                item.m_val.toString(value);
                jwk_out.set(item.m_pos->first, value);
            }
        } else if (v.type() == Variant::VT_ArrayBuffer) {
            // raw, pkcs8 and spki are the key bytes as an ArrayBuffer
            retVal = v.arrayBuffer();
            return result_t();
        } else
            return result_t::type_mismatch();
    }

    if (ckey->m_key_type == kKeyNameHybridKem
        || ckey->m_key_type == kKeyNameMLDsa
        || ckey->m_key_type == kKeyNameMLKem) {
        std::vector<exlib::string> usages;
        ckey->get_usages(usages);
        jwk_out.set("key_ops", usages);
        jwk_out.set("ext", ckey->m_extractable);
    }

    retVal = std::move(jwk_out);
    return result_t();
}

result_t subtle_base::importKey(exlib::string format, v8::Local<v8::Value> keyData, Union_importKey_algorithm algorithm,
    bool extractable, std::vector<exlib::string>& usages, obj_ptr<CryptoKey_base>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        Isolate* isolate = ac.isolate();
        result_t hr;

        ac.ctxv().resize(3);

        v8::Local<v8::Object> algObj;

        if (std::holds_alternative<v8::Local<v8::Object>>(algorithm))
            algObj = std::get<v8::Local<v8::Object>>(algorithm);
        else {
            v8::Local<v8::Context> context = isolate->context();
            algObj = v8::Object::New(isolate->m_isolate);
            algObj->Set(context, isolate->NewString("name"), isolate->NewString(std::get<exlib::string>(algorithm))).IsJust();
        }

        obj_ptr<CryptoKey> key = new CryptoKey();
        hr = key->get_param(algObj, extractable, usages);
        if (hr.failed())
            return hr;

        ac.ctxv()[0] = key;

        if (format == "jwk") {
            Jwk jwk;
            hr = GetArgumentValue(isolate, keyData, jwk);
            if (hr.failed())
                return hr;

            obj_ptr<JwkHolder> holder = new JwkHolder();
            holder->jwk = std::move(jwk);
            ac.ctxv()[1] = holder;
        } else {
            obj_ptr<Buffer_base> buf;
            hr = GetArgumentValue(isolate, keyData, buf);
            if (hr.failed())
                return hr;
            ac.ctxv()[2] = buf;
        }

        return result_t::nosync();
    }

    // the algorithm object and the key data were read in the sync phase
    result_t ctx_hr = ac.ctx(format == "jwk" ? 1 : 2);
    if (ctx_hr.failed())
        return ctx_hr;

    result_t hr;
    obj_ptr<CryptoKey> key = (CryptoKey*)ac.ctxv()[0].object();
    if (key == NULL)
        return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("WebCrypto: the key parameters were not read");

    if (key->m_key_type == kKeyNameHybridKem) {
        if (format == "jwk") {
            obj_ptr<JwkHolder> jwk = (JwkHolder*)ac.ctxv()[1].object();
            if (jwk == NULL)
                return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("WebCrypto: the key data was not read");
            hr = key->import_hybrid_jwk(jwk->jwk);
        } else if (format == "raw-public" || format == "raw-seed") {
            obj_ptr<Buffer_base> buf = (Buffer_base*)ac.ctxv()[2].object();
            if (buf == NULL)
                return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("WebCrypto: the key data was not read");
            hr = key->import_hybrid_raw(format, buf);
        } else
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("WebCrypto: hybrid KEM does not support the '%s' import format", format.c_str());

        if (hr.failed())
            return hr;

        retVal = key;
        return key->check_import_param();
    }

    if (format == "jwk") {
        obj_ptr<JwkHolder> jwk = (JwkHolder*)ac.ctxv()[1].object();
        if (jwk == NULL)
            return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("WebCrypto: the key data was not read");

        hr = key->import_bytes(format, NULL, &jwk->jwk);
        if (hr.failed())
            return hr;
    } else {
        obj_ptr<Buffer_base> buf = (Buffer_base*)ac.ctxv()[2].object();
        if (buf == NULL)
            return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("WebCrypto: the key data was not read");

        hr = key->import_bytes(format, buf, NULL);
        if (hr.failed())
            return hr;
    }

    retVal = key;
    return result_t();
}


}
