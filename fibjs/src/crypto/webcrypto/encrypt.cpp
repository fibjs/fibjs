/*
 * encrypt.cpp
 *
 *  Created on: Dec 5, 2026
 *      Author: lion
 */

#include "object.h"
#include "ifs/subtle.h"
#include "ifs/crypto.h"
#include "ifs/EncryptOptions.h"
#include "CryptoKey.h"
#include "Cipher.h"
#include "Buffer.h"
#include "errhelp.h"
#include "webcrypto_util.h"

#include <openssl/rsa.h>
#include <cstring>
#include <string>

namespace fibjs {

// The parameters the AES modes need, resolved from the JS algorithm object in
// the sync phase so the async phase never touches a v8 value.
class AesAlg : public obj_base {
public:
    exlib::string name;
    obj_ptr<Buffer_base> iv;
    obj_ptr<Buffer_base> counter;
    obj_ptr<Buffer_base> aad;
    int32_t tagLength = 128;
    int32_t counterLength = 64;

    bool rsaOaep = false;
    exlib::string hash;
    obj_ptr<Buffer_base> label;
};

static exlib::string canonical_aes_name(const exlib::string& name)
{
    if (qstricmp(name.c_str(), "AES-CTR") == 0)
        return "AES-CTR";
    if (qstricmp(name.c_str(), "AES-CBC") == 0)
        return "AES-CBC";
    if (qstricmp(name.c_str(), "AES-GCM") == 0)
        return "AES-GCM";
    if (qstricmp(name.c_str(), "AES-KW") == 0)
        return "AES-KW";
    return "";
}

static result_t parse_aes_algorithm(Isolate* isolate, exlib::string name,
    v8::Local<v8::Object> algObj, bool hasObj, obj_ptr<AesAlg>& retVal)
{
    exlib::string canonical = canonical_aes_name(name);
    if (canonical.empty() && qstricmp(name.c_str(), "RSA-OAEP") == 0) {
        obj_ptr<AesAlg> alg = new AesAlg();
        alg->name = "RSA-OAEP";
        alg->rsaOaep = true;

        if (hasObj) {
            result_t hr = get_alg_buffer(isolate, algObj, "label", false, alg->label);
            if (hr.failed())
                return hr;
        }

        retVal = alg;
        return result_t();
    }

    if (canonical.empty())
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("WebCrypto: unsupported algorithm: " + name);

    obj_ptr<AesAlg> alg = new AesAlg();
    alg->name = canonical;

    if (canonical == "AES-KW") {
        // AES-KW has no parameters
        retVal = alg;
        return result_t();
    }

    if (!hasObj) {
        const char* member = canonical == "AES-CTR" ? "counter" : "iv";
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_MISSING_OPTION")
            .with_format("WebCrypto: %s requires an algorithm object with a '%s' property", canonical.c_str(), member);
    }

    result_t hr;

    if (canonical == "AES-CTR") {
        hr = get_alg_buffer(isolate, algObj, "counter", true, alg->counter);
        if (hr.failed())
            return hr;

        hr = GetConfigValue(algObj, "length", alg->counterLength, true);
        if (hr.is_param_missing())
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_MISSING_OPTION")
                .with_message("WebCrypto: AES-CTR requires a 'length' property");
        if (hr.failed())
            return hr;

        if (alg->counterLength < 1 || alg->counterLength > 128)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("WebCrypto: AES-CTR length must be between 1 and 128");

        Buffer* counter = Buffer::Cast(alg->counter);
        if (counter->length() != 16)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("WebCrypto: AES-CTR counter must be 16 bytes");
    } else {
        hr = get_alg_buffer(isolate, algObj, "iv", true, alg->iv);
        if (hr.failed())
            return hr;

        Buffer* iv = Buffer::Cast(alg->iv);
        if (iv->length() == 0)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_MISSING_OPTION")
                .with_message("WebCrypto: algorithm must have a non-empty 'iv' property");

        if (canonical == "AES-CBC" && iv->length() != 16)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("WebCrypto: AES-CBC iv must be 16 bytes");
    }

    if (canonical == "AES-GCM") {
        hr = get_alg_buffer(isolate, algObj, "additionalData", false, alg->aad);
        if (hr.failed())
            return hr;

        hr = GetConfigValue(algObj, "tagLength", alg->tagLength, true);
        if (hr.failed() && !hr.is_param_missing())
            return hr;

        switch (alg->tagLength) {
        case 32:
        case 64:
        case 96:
        case 104:
        case 112:
        case 120:
        case 128:
            break;
        default:
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("WebCrypto: invalid AES-GCM tagLength");
        }
    }

    retVal = alg;
    return result_t();
}

static result_t check_algorithm_key(CryptoKey_base* keyBase, AesAlg* alg, const char* usage)
{
    CryptoKey* key = (CryptoKey*)keyBase;

    if (alg->rsaOaep) {
        if (key == NULL || key->m_key_type != kKeyNameRSA || !key->m_key)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("WebCrypto: RSA-OAEP requires an RSA key");

        result_t hr = key->check_name(alg->name);
        if (hr.failed())
            return hr;

        if (key->m_usageMap.find(usage) == key->m_usageMap.end())
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_format("WebCrypto: key does not have '%s' usage", usage);

        bool wantPrivate = qstrcmp(usage, "decrypt") == 0 || qstrcmp(usage, "unwrapKey") == 0;
        if (wantPrivate != (key->type() == KeyObject::kKeyTypePrivate))
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("WebCrypto: RSA-OAEP key type does not match the operation");

        Variant v;
        obj_ptr<NObject> hashObj;
        if (key->m_algorithm->get("hash", v).failed()
            || v.type() != Variant::VT_Object
            || (hashObj = (NObject*)v.object()) == NULL
            || hashObj->get("name", v).failed())
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("WebCrypto: RSA-OAEP requires hash parameter");

        alg->hash = v.string();
        return result_t();
    }

    if (key == NULL || key->m_key_type != kKeyNameAES || !key->m_key)
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_format("WebCrypto: '%s' requires an AES key", alg->name.c_str());

    result_t hr = key->check_name(alg->name);
    if (hr.failed())
        return hr;

    if (key->m_usageMap.find(usage) == key->m_usageMap.end())
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_format("WebCrypto: key does not have '%s' usage", usage);

    return result_t();
}

template <typename T>
static result_t union_to_buffer(T& data, obj_ptr<Buffer_base>& retVal)
{
    if (std::holds_alternative<obj_ptr<Buffer_base>>(data)) {
        retVal = std::get<obj_ptr<Buffer_base>>(data);
        return result_t();
    }

    return Buffer_base::from(std::get<exlib::string>(data), "utf8", retVal);
}

static result_t concat_buffers(Buffer_base* a, Buffer_base* b, obj_ptr<Buffer_base>& retVal)
{
    Buffer* ab = Buffer::Cast(a);
    Buffer* bb = Buffer::Cast(b);

    obj_ptr<Buffer> buf = new Buffer(NULL, ab->length() + bb->length());
    if (ab->length() > 0)
        memcpy(buf->data(), ab->data(), ab->length());
    if (bb->length() > 0)
        memcpy(buf->data() + ab->length(), bb->data(), bb->length());

    retVal = buf;
    return result_t();
}

static void buffer_to_store(Buffer_base* buf, std::shared_ptr<v8::BackingStore>& retVal)
{
    Buffer* b = Buffer::Cast(buf);
    std::shared_ptr<v8::BackingStore> store = NewBackingStore(b->length());

    if (b->length() > 0)
        memcpy(store->Data(), b->data(), b->length());

    retVal = store;
}

// The AES core, shared by encrypt/decrypt and wrapKey/unwrapKey. `input` is the
// plaintext for encryption and the ciphertext for decryption; AES-GCM carries
// the tag appended to the ciphertext, as the Web Crypto API specifies.
static result_t aes_operation(bool encrypt, CryptoKey* key, AesAlg* alg,
    Buffer_base* input, obj_ptr<Buffer_base>& retVal)
{
    if (alg->rsaOaep) {
        obj_ptr<EncryptOptions> options = new EncryptOptions();
        options->padding = RSA_PKCS1_OAEP_PADDING;
        options->oaepHash = alg->hash;
        if (alg->label)
            options->oaepLabel = obj_ptr<Buffer_base>(alg->label);
        options->key = obj_ptr<KeyObject_base>(key->m_key);

        if (encrypt) {
            crypto_base::Union_publicEncrypt_buffer buffer = obj_ptr<Buffer_base>(input);
            return crypto_base::publicEncrypt(options, buffer, retVal);
        }

        crypto_base::Union_privateDecrypt_buffer buffer = obj_ptr<Buffer_base>(input);
        return crypto_base::privateDecrypt(options, buffer, retVal);
    }

    if (alg->name == "AES-KW") {
        // RFC 3394 needs n >= 2 semi-blocks: the plaintext is at least 16
        // bytes and a multiple of 8, the ciphertext carries 8 more bytes of
        // initial value. Reject short input before OpenSSL sees it.
        Buffer* in = Buffer::Cast(input);
        int32_t minimum = encrypt ? 16 : 24;

        if (in->length() < (size_t)minimum || in->length() % 8 != 0)
            return errhelp::dom_error("OperationError",
                encrypt ? "AES-KW plaintext must be at least 16 bytes and a multiple of 8 bytes"
                        : "AES-KW ciphertext must be at least 24 bytes and a multiple of 8 bytes");
    }

    Variant v;
    int32_t bits = 0;

    if (key->m_algorithm->get("length", v).has_value())
        bits = v.intVal();
    if (bits == 0)
        bits = (int32_t)key->m_key->length() * 8;

    if (bits != 128 && bits != 192 && bits != 256)
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("WebCrypto: AES key length must be 128, 192 or 256 bits");

    KeyObject* keyObj = (KeyObject*)key->m_key.get();

    exlib::string cipherName;
    if (alg->name == "AES-KW")
        cipherName = "id-aes" + std::to_string(bits) + "-wrap";
    else {
        exlib::string mode;
        if (alg->name == "AES-CTR")
            mode = "ctr";
        else if (alg->name == "AES-CBC")
            mode = "cbc";
        else
            mode = "gcm";
        cipherName = "aes-" + std::to_string(bits) + "-" + mode;
    }

    obj_ptr<Buffer_base> iv = alg->iv;

    if (alg->name == "AES-CTR")
        iv = alg->counter;

    if (alg->name == "AES-KW") {
        // RFC 3394 default IV; the wrap mode of OpenSSL requires the 8 bytes
        static const unsigned char defaultIv[8] = { 0xA6, 0xA6, 0xA6, 0xA6, 0xA6, 0xA6, 0xA6, 0xA6 };
        iv = new Buffer(defaultIv, sizeof(defaultIv));
    }

    int32_t tagLen = -1;
    if (alg->name == "AES-GCM")
        tagLen = alg->tagLength / 8;

    obj_ptr<Cipher> cipher = new Cipher(encrypt ? Cipher::kCipher : Cipher::kDecipher);
    result_t hr = cipher->initiv(cipherName, keyObj->data(), keyObj->length(), iv, tagLen);
    if (hr.failed())
        return hr;

    obj_ptr<Cipher_base> dummy;

    if (alg->name == "AES-GCM" && alg->aad) {
        obj_ptr<Options_Cipher_setAAD_options> options = new Options_Cipher_setAAD_options();
        Cipher::Union_setAAD_buffer aad = obj_ptr<Buffer_base>(alg->aad);
        hr = cipher->setAAD(aad, options, dummy);
        if (hr.failed())
            return hr;
    }

    obj_ptr<Buffer_base> body = input;

    if (!encrypt && alg->name == "AES-GCM") {
        Buffer* in = Buffer::Cast(input);
        if (in->length() < (size_t)tagLen)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("WebCrypto: AES-GCM ciphertext is shorter than the tag");

        obj_ptr<Buffer> tag = new Buffer(in->data() + in->length() - tagLen, tagLen);
        Cipher::Union_setAuthTag_buffer u = obj_ptr<Buffer_base>(tag);
        hr = cipher->setAuthTag(u, "utf8", dummy);
        if (hr.failed())
            return hr;

        body = new Buffer(in->data(), in->length() - tagLen);
    }

    Cipher::Union_update_data data = obj_ptr<Buffer_base>(body);
    Cipher::Union_update_ret updated;
    hr = cipher->update(data, "utf8", "buffer", updated);
    if (hr.failed())
        return hr;

    Cipher::Union_final_ret finalized;
    hr = cipher->final("buffer", finalized);
    if (hr.failed())
        return hr;

    hr = concat_buffers(std::get<obj_ptr<Buffer_base>>(updated).get(),
        std::get<obj_ptr<Buffer_base>>(finalized).get(), retVal);
    if (hr.failed())
        return hr;

    if (encrypt && alg->name == "AES-GCM") {
        obj_ptr<Buffer_base> tag;
        hr = cipher->getAuthTag(tag);
        if (hr.failed())
            return hr;

        obj_ptr<Buffer_base> joined;
        hr = concat_buffers(retVal.get(), tag.get(), joined);
        if (hr.failed())
            return hr;

        retVal = joined;
    }

    return result_t();
}

result_t subtle_base::encrypt(Union_encrypt_algorithm algorithm, CryptoKey_base* key,
    Union_encrypt_data data, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        Isolate* isolate = ac.isolate();
        ac.ctxv().resize(1);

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

        obj_ptr<AesAlg> alg;
        result_t hr = parse_aes_algorithm(isolate, name, algObj, hasObj, alg);
        if (hr.failed())
            return hr;

        hr = check_algorithm_key(key, alg, "encrypt");
        if (hr.failed())
            return hr;

        ac.ctxv()[0] = alg;

        return result_t::nosync();
    }

    result_t hr = ac.ctx(0);
    if (hr.failed())
        return hr;

    obj_ptr<AesAlg> alg = (AesAlg*)ac.ctxv()[0].object();
    if (alg == NULL)
        return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("WebCrypto: the algorithm parameters were not read");

    obj_ptr<Buffer_base> input;
    hr = union_to_buffer(data, input);
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> output;
    hr = aes_operation(true, (CryptoKey*)key, alg, input, output);
    if (hr.failed())
        return hr;

    buffer_to_store(output, retVal);
    return result_t();
}

result_t subtle_base::decrypt(Union_decrypt_algorithm algorithm, CryptoKey_base* key,
    Union_decrypt_data data, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac)
{
    if (ac.isSync()) {
        Isolate* isolate = ac.isolate();
        ac.ctxv().resize(1);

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

        obj_ptr<AesAlg> alg;
        result_t hr = parse_aes_algorithm(isolate, name, algObj, hasObj, alg);
        if (hr.failed())
            return hr;

        hr = check_algorithm_key(key, alg, "decrypt");
        if (hr.failed())
            return hr;

        ac.ctxv()[0] = alg;

        return result_t::nosync();
    }

    result_t hr = ac.ctx(0);
    if (hr.failed())
        return hr;

    obj_ptr<AesAlg> alg = (AesAlg*)ac.ctxv()[0].object();
    if (alg == NULL)
        return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_code("ERR_INVALID_STATE").with_message("WebCrypto: the algorithm parameters were not read");

    obj_ptr<Buffer_base> input;
    hr = union_to_buffer(data, input);
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> output;
    hr = aes_operation(false, (CryptoKey*)key, alg, input, output);
    if (hr.failed())
        return hr;

    buffer_to_store(output, retVal);
    return result_t();
}

// wrapKey exports the key material and encrypts it; the whole operation runs in
// the sync phase because the jwk export needs the JS isolate to serialize its
// dictionary. unwrapKey does the reverse and parses the JSON back.
result_t subtle_base::wrapKey(exlib::string format, CryptoKey_base* key, CryptoKey_base* wrappingKey,
    Union_wrapKey_wrapAlgorithm wrapAlgorithm, std::shared_ptr<v8::BackingStore>& retVal, AsyncHandle ac)
{
    if (!ac.isSync())
        return result_t::nosync();

    Isolate* isolate = ac.isolate();

    if (format != "raw" && format != "pkcs8" && format != "spki" && format != "jwk")
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("WebCrypto: unknown key format: " + format);

    exlib::string name;
    v8::Local<v8::Object> algObj;
    bool hasObj = std::holds_alternative<v8::Local<v8::Object>>(wrapAlgorithm);

    if (hasObj) {
        algObj = std::get<v8::Local<v8::Object>>(wrapAlgorithm);
        result_t hr = GetConfigValue(algObj, "name", name, true);
        if (hr.failed())
            return hr;
    } else
        name = std::get<exlib::string>(wrapAlgorithm);

    obj_ptr<AesAlg> alg;
    result_t hr = parse_aes_algorithm(isolate, name, algObj, hasObj, alg);
    if (hr.failed())
        return hr;

    hr = check_algorithm_key(wrappingKey, alg, "wrapKey");
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> material;
    hr = ((CryptoKey*)key)->export_bytes(format, isolate, material);
    if (hr.failed())
        return hr;

    // AES-KW needs a multiple of 8 bytes. Node pads the JWK text with spaces to
    // the next boundary (and the JSON parser ignores them on unwrap); the DER
    // formats are left as they are, so a non-aligned one is rejected like Node.
    if (format == "jwk" && alg->name == "AES-KW") {
        Buffer* exported = Buffer::Cast(material);
        int32_t pad = (int32_t)((8 - exported->length() % 8) % 8);
        if (pad > 0) {
            obj_ptr<Buffer> padded = new Buffer(NULL, exported->length() + pad);
            memcpy(padded->data(), exported->data(), exported->length());
            memset(padded->data() + exported->length(), ' ', pad);
            material = padded;
        }
    }

    obj_ptr<Buffer_base> wrapped;
    hr = aes_operation(true, (CryptoKey*)wrappingKey, alg, material, wrapped);
    if (hr.failed())
        return hr;

    buffer_to_store(wrapped, retVal);
    return result_t();
}

result_t subtle_base::unwrapKey(exlib::string format, Union_unwrapKey_wrappedKey wrappedKey,
    CryptoKey_base* unwrappingKey, Union_unwrapKey_unwrapAlgorithm unwrapAlgorithm,
    Union_unwrapKey_unwrappedKeyAlgorithm unwrappedKeyAlgorithm, bool extractable,
    std::vector<exlib::string>& usages, obj_ptr<CryptoKey_base>& retVal, AsyncHandle ac)
{
    if (!ac.isSync())
        return result_t::nosync();

    Isolate* isolate = ac.isolate();

    if (format != "raw" && format != "pkcs8" && format != "spki" && format != "jwk")
        return result_t::make(CALL_E_INVALID_DATA)
            .with_type_name(errtype::kTypeError)
            .with_code("ERR_INVALID_ARG_VALUE")
            .with_message("WebCrypto: unknown key format: " + format);

    obj_ptr<Buffer_base> input;
    result_t hr = union_to_buffer(wrappedKey, input);
    if (hr.failed())
        return hr;

    exlib::string name;
    v8::Local<v8::Object> algObj;
    bool hasObj = std::holds_alternative<v8::Local<v8::Object>>(unwrapAlgorithm);

    if (hasObj) {
        algObj = std::get<v8::Local<v8::Object>>(unwrapAlgorithm);
        hr = GetConfigValue(algObj, "name", name, true);
        if (hr.failed())
            return hr;
    } else
        name = std::get<exlib::string>(unwrapAlgorithm);

    obj_ptr<AesAlg> alg;
    hr = parse_aes_algorithm(isolate, name, algObj, hasObj, alg);
    if (hr.failed())
        return hr;

    hr = check_algorithm_key(unwrappingKey, alg, "unwrapKey");
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> material;
    hr = aes_operation(false, (CryptoKey*)unwrappingKey, alg, input, material);
    if (hr.failed())
        return hr;

    v8::Local<v8::Object> keyAlgObj;

    if (std::holds_alternative<v8::Local<v8::Object>>(unwrappedKeyAlgorithm))
        keyAlgObj = std::get<v8::Local<v8::Object>>(unwrappedKeyAlgorithm);
    else {
        keyAlgObj = v8::Object::New(isolate->m_isolate);
        keyAlgObj->Set(isolate->context(), isolate->NewString("name"),
            isolate->NewString(std::get<exlib::string>(unwrappedKeyAlgorithm))).IsJust();
    }

    obj_ptr<CryptoKey> key = new CryptoKey();
    hr = key->get_param(keyAlgObj, extractable, usages);
    if (hr.failed())
        return hr;

    if (format == "jwk") {
        Buffer* json = Buffer::Cast(material);
        exlib::string text((const char*)json->data(), json->length());

        v8::Local<v8::Value> value;
        if (!v8::JSON::Parse(isolate->context(), isolate->NewString(text)).ToLocal(&value))
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_INVALID_ARG_VALUE")
                .with_message("WebCrypto: wrapped jwk is not valid JSON");

        Jwk jwk;
        hr = GetArgumentValue(isolate, value, jwk);
        if (hr.failed())
            return hr;

        hr = key->import_bytes(format, NULL, &jwk);
    } else
        hr = key->import_bytes(format, material, NULL);

    if (hr.failed())
        return hr;

    retVal = key;
    return result_t();
}

}
