/*
 * export.cpp
 *
 *  Created on: Aug 25, 2014
 *      Author: lion
 */

#include "object.h"
#include "ifs/subtle.h"
#include "ifs/JwkOtherPrime.h"
#include "CryptoKey.h"

namespace fibjs {

// A JWK is a native map; this holder lets it cross the async boundary through
// the Variant-based ctxv without rebuilding an NObject.
class JwkHolder : public obj_base {
public:
    Jwk jwk;
};

// The export itself, in the shape the key material naturally has: an NObject
// (jwk) or a BackingStore (raw/pkcs8/spki). exportKey() maps it to the two
// forms the IDL declares.
static result_t export_key_variant(exlib::string format, CryptoKey* ckey, Variant& retVal)
{
    KeyObject::KeyType keyType = ckey->type();

    if (!ckey->m_extractable)
        return result_t::make(CALL_E_INVALID_CALL).with_type_name(errtype::kError).with_code("ERR_CRYPTO_INVALID_STATE").with_message("Key is not extractable");

    if (format == "jwk") {
        result_t hr = ckey->m_key->export_json(retVal);
        if (hr.failed())
            return hr;

        // For HMAC keys, add the 'alg' field to the JWK
        if (ckey->m_key_type == kKeyNameHMAC && keyType == KeyObject::kKeyTypeSecret) {
            // Get the hash algorithm from the key's algorithm
            obj_ptr<NObject> algorithm = ckey->m_algorithm;
            if (algorithm) {
                Variant hashValue;
                hr = algorithm->get("hash", hashValue);

                exlib::string hash;
                // Extract hash string from either object {name: "SHA-256"} or direct string "SHA-256"
                if (hr.has_value() && hashValue.type() == Variant::VT_Object) {
                    obj_ptr<NObject> hashObj = (NObject*)hashValue.object();
                    if (hashObj) {
                        Variant nameValue;
                        if (hashObj->get("name", nameValue).has_value() && nameValue.type() == Variant::VT_String) {
                            hash = nameValue.string();
                        }
                    }
                } else if (hr.has_value() && hashValue.type() == Variant::VT_String) {
                    hash = hashValue.string();
                }

                // Convert hash to JWK alg field
                if (!hash.empty()) {
                    exlib::string alg;
                    if (hash == "SHA-256")
                        alg = "HS256";
                    else if (hash == "SHA-384")
                        alg = "HS384";
                    else if (hash == "SHA-512")
                        alg = "HS512";

                    if (!alg.empty() && retVal.type() == Variant::VT_Object) {
                        obj_ptr<NObject> jwk = (NObject*)retVal.object();
                        if (jwk) {
                            jwk->add("alg", alg);
                        }
                    }
                }
            }
        }
        return result_t();
    }

    exlib::string type;
    if (format != "raw") {
        type = format;
        format = "der";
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
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("WebCrypto: HMAC keys only support 'raw' and 'jwk' export formats, got '%s'.", format.c_str());
    }

    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("Invalid key type: %d.", keyType);
}

result_t subtle_base::exportKey(exlib::string format, CryptoKey_base* key, Union_exportKey_ret& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    Variant v;
    result_t hr = export_key_variant(format, (CryptoKey*)key, v);
    if (hr.failed())
        return hr;

    if (v.type() == Variant::VT_Object) {
        // format:'jwk' is the only object shape the export produces: a
        // dictionary whose parameters are all strings (kty, crv, x, y, d, k,
        // alg), which is the Map shape of the declaration.
        NObject* jwk = (NObject*)v.object();
        StringMap map;

        for (auto& item : jwk->m_values) {
            exlib::string value;
            item.m_val.toString(value);
            map.set(item.m_pos->first, value);
        }

        retVal = std::move(map);
        return result_t();
    }

    if (v.type() == Variant::VT_ArrayBuffer) {
        // raw, pkcs8 and spki are the key bytes as an ArrayBuffer
        retVal = v.arrayBuffer();
        return result_t();
    }

    return result_t::type_mismatch();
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

    key->m_key = new KeyObject();
    if (format == "jwk") {
        obj_ptr<JwkHolder> jwk = (JwkHolder*)ac.ctxv()[1].object();
        if (jwk == NULL)
            return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("WebCrypto: the key data was not read");
        hr = key->m_key->ImportJWKKey(jwk->jwk, KeyObject::kKeyTypeUnknown);
        if (hr.failed())
            return hr;

        retVal = key;

        return key->check_import_param();
    } else {
        obj_ptr<Buffer_base> buf = (Buffer_base*)ac.ctxv()[2].object();
        if (buf == NULL)
            return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("WebCrypto: the key data was not read");

        if (format == "pkcs8")
            hr = key->m_key->ParsePrivateKey("der", format, "", nullptr, buf);
        else if (format == "spki")
            hr = key->m_key->ParsePublicKey("der", format, "", nullptr, buf);
        else if (key->m_key_type == kKeyNameECDSA && format == "raw")
            hr = key->m_key->ParsePublicKey(format, "", key->m_algorithm->get("namedCurve").string(), nullptr, buf);
        else if (key->m_key_type == kKeyNameECDH && format == "raw")
            hr = key->m_key->ParsePublicKey(format, "", key->m_algorithm->get("namedCurve").string(), nullptr, buf);
        else if (key->m_key_type == kKeyNameEd25519 && format == "raw")
            hr = key->m_key->ParsePublicKey(format, "", "Ed25519", nullptr, buf);
        else if (key->m_key_type == kKeyNameHMAC && format == "raw") {
            Buffer* b = Buffer::Cast(buf);
            hr = ((KeyObject*)key->m_key.get())->createSecretKey(b->data(), b->length());
        } else
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: unknown key format: " + format);

        if (hr.failed())
            return hr;

        retVal = key;

        return key->check_import_param();
    }

    return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("WebCrypto: unknown key format: " + format);
}


}
