/*
 * Cipher.cpp
 *
 *  Created on: Apr 8, 2014
 *      Author: lion
 */

#define MBEDTLS_ALLOW_PRIVATE_ACCESS

#include "object.h"
#include "ifs/crypto.h"
#include "crypto_util.h"
#include "StringBuffer.h"
#include "Cipher.h"
#include "Buffer.h"
#include "KeyObject.h"
#include "encoding.h"
#include <string.h>
#include <algorithm>

namespace fibjs {

static result_t cipher_too_large(const char* message)
{
    return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message(message);
}

std::vector<exlib::string> g_ciphers;
class cipher_initer {
public:
    cipher_initer()
    {
        EVP_CIPHER_do_all_sorted([](const EVP_CIPHER* ciph, const char* from,
                                     const char* to, void* x) {
            if (from)
                g_ciphers.push_back(from);
        },
            NULL);
    }
} s_cipher_initer;

result_t crypto_base::getCiphers(std::vector<exlib::string>& retVal)
{
    retVal = g_ciphers;
    return result_t();
}

// Helper function to get mode name from mode constant
static const char* GetCipherMode(int mode)
{
    switch (mode) {
    case EVP_CIPH_STREAM_CIPHER:
        return "stream";
    case EVP_CIPH_ECB_MODE:
        return "ecb";
    case EVP_CIPH_CBC_MODE:
        return "cbc";
    case EVP_CIPH_CFB_MODE:
        return "cfb";
    case EVP_CIPH_OFB_MODE:
        return "ofb";
    case EVP_CIPH_CTR_MODE:
        return "ctr";
    case EVP_CIPH_GCM_MODE:
        return "gcm";
    case EVP_CIPH_CCM_MODE:
        return "ccm";
    case EVP_CIPH_XTS_MODE:
        return "xts";
    case EVP_CIPH_WRAP_MODE:
        return "wrap";
    case EVP_CIPH_OCB_MODE:
        return "ocb";
    case EVP_CIPH_SIV_MODE:
        return "siv";
    default:
        return "unknown";
    }
}

// Helper function to create cipher info object
static result_t CreateCipherInfo(const EVP_CIPHER* cipher,
    Options_crypto_getCipherInfo_options* options, obj_ptr<crypto_base::GetCipherInfoType>& retVal)
{
    if (!cipher)
        return result_t::return_undefined();

    // Get cipher properties
    int nid = EVP_CIPHER_nid(cipher);
    const char* name = EVP_CIPHER_name(cipher);
    int block_size = EVP_CIPHER_block_size(cipher);
    int key_length = EVP_CIPHER_key_length(cipher);
    int iv_length = EVP_CIPHER_iv_length(cipher);
    int mode = EVP_CIPHER_mode(cipher);

    // Convert name to lowercase to match Node.js behavior
    exlib::string lowercase_name = name;
    std::transform(lowercase_name.begin(), lowercase_name.end(), lowercase_name.begin(), ::tolower);

    // Check optional filters
    // Check keyLength filter
    if (options->keyLength.has_value()) {
        if (key_length != options->keyLength.value())
            return result_t::return_undefined();
    }

    // Check ivLength filter
    if (options->ivLength.has_value()) {
        int32_t expected_iv_length = options->ivLength.value();

        // Special handling for CCM and OCB modes which support variable IV lengths
        if (mode == EVP_CIPH_CCM_MODE) {
            // CCM mode supports IV length from 7 to 13 bytes
            if (expected_iv_length < 7 || expected_iv_length > 13)
                return result_t::return_undefined();
        } else if (mode == EVP_CIPH_OCB_MODE) {
            // OCB mode supports IV length from 1 to 15 bytes
            if (expected_iv_length < 1 || expected_iv_length > 15)
                return result_t::return_undefined();
        } else {
            // For other modes, IV length must match exactly
            if (iv_length != expected_iv_length)
                return result_t::return_undefined();
        }
    }

    retVal = new crypto_base::GetCipherInfoType();
    retVal->name = lowercase_name;
    retVal->nid = nid;
    retVal->blockSize = block_size;
    retVal->ivLength = iv_length;
    retVal->keyLength = key_length;
    retVal->mode = GetCipherMode(mode);
    return result_t();
}

result_t crypto_base::getCipherInfo(Union_getCipherInfo_nameOrNid nameOrNid, Options_crypto_getCipherInfo_options* options,
    obj_ptr<GetCipherInfoType>& retVal)
{
    const EVP_CIPHER* cipher = std::holds_alternative<exlib::string>(nameOrNid)
        ? EVP_get_cipherbyname(std::get<exlib::string>(nameOrNid).c_str())
        : EVP_get_cipherbynid(std::get<int32_t>(nameOrNid));

    return CreateCipherInfo(cipher, options, retVal);
}

// a string alternative of the cipher family is decoded as utf8
template <typename T>
static result_t cipher_string_arg(T& v, obj_ptr<Buffer_base>& buf)
{
    if (std::holds_alternative<exlib::string>(v))
        return Buffer_base::from(std::get<exlib::string>(v), "utf8", buf);

    buf = std::get<obj_ptr<Buffer_base>>(v);
    return result_t();
}

// a string key or iv of the cipher family is decoded as utf8; a KeyObject key
// is checked and used through its secret bytes
static result_t cipher_key_args(crypto_base::Union_createCipheriv_key& key, obj_ptr<Buffer_base>& buf, KeyObject*& ko)
{
    if (std::holds_alternative<obj_ptr<KeyObject_base>>(key)) {
        ko = (KeyObject*)std::get<obj_ptr<KeyObject_base>>(key).get();
        if (ko->type() != KeyObject::kKeyTypeSecret)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("Cipher: Invalid key type");

        return result_t();
    }

    ko = NULL;
    return cipher_string_arg(key, buf);
}

result_t crypto_base::createCipher(exlib::string algorithm, Union_createCipher_key key,
    Options_crypto_createCipher_options* options, obj_ptr<Cipher_base>& retVal)
{
    obj_ptr<Cipher> ci = new Cipher(Cipher::kCipher);
    int32_t auth_tag_len = options->authTagLength.value_or(static_cast<int32_t>(Cipher::kNoAuthTagLength));

    obj_ptr<Buffer_base> keyBuf;
    result_t hr = cipher_string_arg(key, keyBuf);
    if (hr.failed())
        return hr;

    hr = ci->init(algorithm, keyBuf, auth_tag_len);
    if (hr.failed())
        return hr;

    retVal = ci;

    return result_t();
}

result_t crypto_base::createCipheriv(exlib::string algorithm, Union_createCipheriv_key key,
    Union_createCipheriv_iv iv, Options_crypto_createCipheriv_options* options, obj_ptr<Cipher_base>& retVal)
{
    obj_ptr<Cipher> ci = new Cipher(Cipher::kCipher);
    KeyObject* ko = NULL;
    int32_t auth_tag_len = options->authTagLength.value_or(static_cast<int32_t>(Cipher::kNoAuthTagLength));

    obj_ptr<Buffer_base> keyBuf;
    result_t hr = cipher_key_args(key, keyBuf, ko);
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> ivBuf;
    hr = cipher_string_arg(iv, ivBuf);
    if (hr.failed())
        return hr;

    hr = ko ? ci->initiv(algorithm, ko->data(), ko->length(), ivBuf, auth_tag_len)
            : ci->initiv(algorithm, keyBuf, ivBuf, auth_tag_len);
    if (hr.failed())
        return hr;

    retVal = ci;

    return result_t();
}

result_t crypto_base::createDecipher(exlib::string algorithm, Union_createDecipher_key key,
    Options_crypto_createDecipher_options* options, obj_ptr<Cipher_base>& retVal)
{
    obj_ptr<Cipher> ci = new Cipher(Cipher::kDecipher);
    int32_t auth_tag_len = options->authTagLength.value_or(static_cast<int32_t>(Cipher::kNoAuthTagLength));

    obj_ptr<Buffer_base> keyBuf;
    result_t hr = cipher_string_arg(key, keyBuf);
    if (hr.failed())
        return hr;

    hr = ci->init(algorithm, keyBuf, auth_tag_len);
    if (hr.failed())
        return hr;

    retVal = ci;

    return result_t();
}

result_t crypto_base::createDecipheriv(exlib::string algorithm, Union_createDecipheriv_key key,
    Union_createDecipheriv_iv iv, Options_crypto_createDecipheriv_options* options, obj_ptr<Cipher_base>& retVal)
{
    obj_ptr<Cipher> ci = new Cipher(Cipher::kDecipher);
    KeyObject* ko = NULL;
    int32_t auth_tag_len = options->authTagLength.value_or(static_cast<int32_t>(Cipher::kNoAuthTagLength));

    obj_ptr<Buffer_base> keyBuf;
    result_t hr = cipher_key_args(key, keyBuf, ko);
    if (hr.failed())
        return hr;

    obj_ptr<Buffer_base> ivBuf;
    hr = cipher_string_arg(iv, ivBuf);
    if (hr.failed())
        return hr;

    hr = ko ? ci->initiv(algorithm, ko->data(), ko->length(), ivBuf, auth_tag_len)
            : ci->initiv(algorithm, keyBuf, ivBuf, auth_tag_len);
    if (hr.failed())
        return hr;

    retVal = ci;

    return result_t();
}

static bool IsSupportedAuthenticatedMode(const EVP_CIPHER* cipher)
{
    switch (EVP_CIPHER_mode(cipher)) {
    case EVP_CIPH_CCM_MODE:
    case EVP_CIPH_GCM_MODE:
    case EVP_CIPH_OCB_MODE:
        return true;
    case EVP_CIPH_STREAM_CIPHER:
        return EVP_CIPHER_nid(cipher) == NID_chacha20_poly1305;
    default:
        return false;
    }
}

static bool IsSupportedAuthenticatedMode(const EVP_CIPHER_CTX* ctx)
{
    const EVP_CIPHER* cipher = EVP_CIPHER_CTX_cipher(ctx);
    return IsSupportedAuthenticatedMode(cipher);
}

static bool IsValidGCMTagLength(unsigned int tag_len)
{
    return tag_len == 4 || tag_len == 8 || (tag_len >= 12 && tag_len <= 16);
}

bool Cipher::IsAuthenticatedMode() const
{
    return IsSupportedAuthenticatedMode(m_ctx);
}

bool Cipher::CheckCCMMessageLength(size_t message_len)
{
    return message_len <= (size_t)max_message_size_;
}

bool Cipher::MaybePassAuthTagToOpenSSL()
{
    if (auth_tag_state_ == kAuthTagKnown) {
        if (!EVP_CIPHER_CTX_ctrl(m_ctx, EVP_CTRL_AEAD_SET_TAG, auth_tag_len_, (unsigned char*)auth_tag_))
            return false;
        auth_tag_state_ = kAuthTagPassedToOpenSSL;
    }
    return true;
}

result_t Cipher::InitAuthenticated(int iv_len, unsigned int auth_tag_len)
{
    if (!EVP_CIPHER_CTX_ctrl(m_ctx, EVP_CTRL_AEAD_SET_IVLEN, iv_len, nullptr))
        return openssl_error();

    const int mode = EVP_CIPHER_CTX_mode(m_ctx);

    if (mode == EVP_CIPH_GCM_MODE) {
        if (auth_tag_len != kNoAuthTagLength) {
            if (!IsValidGCMTagLength(auth_tag_len))
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_AUTH_TAG").with_message("Cipher: Invalid authTagLength");

            auth_tag_len_ = auth_tag_len;
        }
    } else {
        if (auth_tag_len == kNoAuthTagLength) {
            if (EVP_CIPHER_CTX_nid(m_ctx) == NID_chacha20_poly1305) {
                auth_tag_len = 16;
            } else
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_AUTH_TAG").with_message("Cipher: authTagLength is required");
        }

        if (mode == EVP_CIPH_CCM_MODE && kind_ == kDecipher && EVP_default_properties_is_fips_enabled(nullptr))
            return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_message("Cipher: CCM decryption not supported in FIPS mode");

        if (!EVP_CIPHER_CTX_ctrl(m_ctx, EVP_CTRL_AEAD_SET_TAG, auth_tag_len, nullptr))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_AUTH_TAG").with_message("Cipher: Invalid authTagLength");

        auth_tag_len_ = auth_tag_len;

        if (mode == EVP_CIPH_CCM_MODE) {
            max_message_size_ = INT_MAX;
            if (iv_len == 12)
                max_message_size_ = 16777215;
            if (iv_len == 13)
                max_message_size_ = 65535;
        }
    }

    return result_t();
}

result_t Cipher::init(const exlib::string& name, Buffer_base* key, int32_t auth_tag_len)
{
    const EVP_CIPHER* cipher = EVP_get_cipherbyname(name.c_str());
    if (cipher == NULL)
        return result_t::make(CALL_E_INVALID_DATA)
            .with_code("ERR_CRYPTO_UNKNOWN_CIPHER")
            .with_format("Cipher: Unknown cipher: '%s'.", name.c_str());

    unsigned char key1[EVP_MAX_KEY_LENGTH];
    unsigned char iv1[EVP_MAX_IV_LENGTH];

    Buffer* key_buf = Buffer::Cast(key);
    if (key_buf->length() > (size_t)INT_MAX)
        return cipher_too_large("Cipher: key is too large.");

    int key_len = EVP_BytesToKey(cipher, EVP_md5(), nullptr, key_buf->data(),
        (int)key_buf->length(), 1, key1, iv1);
    if (key_len <= 0)
        return openssl_error();

    return CommonInit(cipher, key1, key_len, iv1, EVP_CIPHER_iv_length(cipher), auth_tag_len);
}

result_t Cipher::initiv(const exlib::string& name, const unsigned char* key, size_t size, Buffer_base* iv, int32_t auth_tag_len)
{
    const EVP_CIPHER* cipher = EVP_get_cipherbyname(name.c_str());
    if (cipher == NULL)
        return result_t::make(CALL_E_INVALID_DATA)
            .with_code("ERR_CRYPTO_UNKNOWN_CIPHER")
            .with_format("Cipher: Unknown cipher: '%s'.", name.c_str());

    result_t hr;
    const int expected_iv_len = EVP_CIPHER_iv_length(cipher);
    const bool is_authenticated_mode = IsSupportedAuthenticatedMode(cipher);

    Buffer* iv_buf = Buffer::Cast(iv);
    size_t iv_len = iv_buf ? iv_buf->length() : 0;
    const bool has_iv = iv_len > 0;

    if (iv_len > (size_t)INT_MAX)
        return cipher_too_large("Cipher: IV is too large.");

    if (!has_iv && expected_iv_len != 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_IV").with_message("Cipher: IV is required");

    if (!is_authenticated_mode && has_iv && iv_len != (size_t)expected_iv_len)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_IV").with_message("Cipher: Invalid iv size");

    if (EVP_CIPHER_nid(cipher) == NID_chacha20_poly1305) {
        if (!has_iv)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_IV").with_message("Cipher: IV is required");
        if (iv_len > 12)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_IV").with_message("Cipher: Invalid iv size");
    }

    if (size > (size_t)INT_MAX)
        return cipher_too_large("Cipher: key is too large.");

    return CommonInit(cipher, key, (unsigned int)size, (const unsigned char*)iv_buf->data(), (unsigned int)iv_len, auth_tag_len);
}

result_t Cipher::initiv(const exlib::string& name, Buffer_base* key, Buffer_base* iv, int32_t auth_tag_len)
{
    Buffer* key_buf = Buffer::Cast(key);
    return initiv(name, (const unsigned char*)key_buf->data(), key_buf->length(), iv, auth_tag_len);
}

result_t Cipher::CommonInit(const EVP_CIPHER* cipher, const unsigned char* key, unsigned int key_len,
    const unsigned char* iv, unsigned int iv_len, int32_t auth_tag_len)
{
    result_t hr;

    m_ctx = EVP_CIPHER_CTX_new();
    if (m_ctx == NULL)
        return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_message("Cipher: Out of memory");

    const int mode = EVP_CIPHER_mode(cipher);
    if (mode == EVP_CIPH_WRAP_MODE)
        EVP_CIPHER_CTX_set_flags(m_ctx, EVP_CIPHER_CTX_FLAG_WRAP_ALLOW);

    const bool encrypt = (kind_ == kCipher);
    if (EVP_CipherInit_ex(m_ctx, cipher, nullptr, nullptr, nullptr, encrypt) != 1)
        return openssl_error();

    if (key_len > (unsigned int)INT_MAX || iv_len > (unsigned int)INT_MAX)
        return cipher_too_large("Cipher: key or IV is too large.");

    if (IsSupportedAuthenticatedMode(cipher)) {
        hr = InitAuthenticated((int)iv_len, auth_tag_len);
        if (hr.failed())
            return hr;
    }

    if (!EVP_CIPHER_CTX_set_key_length(m_ctx, (int)key_len))
        return openssl_error();

    if (EVP_CipherInit_ex(m_ctx, nullptr, nullptr, key, iv, encrypt) != 1)
        return openssl_error();

    return result_t();
}

result_t Cipher::setAuthTag(const char* tag, size_t tag_len)
{
    if (!IsAuthenticatedMode() || kind_ != kDecipher || auth_tag_state_ != kAuthTagUnknown)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_AUTH_TAG").with_message("Cipher: Invalid setAuthTag");

    if (tag_len > sizeof(auth_tag_))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_AUTH_TAG").with_message("Cipher: Invalid authTagLength");

    const unsigned int len = (unsigned int)tag_len;
    const int mode = EVP_CIPHER_CTX_mode(m_ctx);
    bool is_valid;
    if (mode == EVP_CIPH_GCM_MODE)
        is_valid = (auth_tag_len_ == kNoAuthTagLength || auth_tag_len_ == len) && IsValidGCMTagLength(len);
    else
        is_valid = auth_tag_len_ == len;

    if (!is_valid)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_AUTH_TAG").with_message("Cipher: Invalid authTagLength");

    auth_tag_len_ = len;
    auth_tag_state_ = kAuthTagKnown;

    memset(auth_tag_, 0, sizeof(auth_tag_));
    memcpy(auth_tag_, tag, tag_len);

    return result_t();
}

result_t Cipher::setAuthTag(Union_setAuthTag_buffer buffer, exlib::string encoding, obj_ptr<Cipher_base>& retVal)
{
    result_t hr;

    if (std::holds_alternative<exlib::string>(buffer)) {
        exlib::string _buffer = std::get<exlib::string>(buffer);

        hr = commonDecode(encoding, _buffer, _buffer);
        if (hr.failed())
            return hr;

        hr = setAuthTag(_buffer.c_str(), _buffer.length());
    } else {
        // the buffer form takes the bytes as they are, as it did before the
        // merge (it had no encoding parameter)
        Buffer* buf = Buffer::Cast(std::get<obj_ptr<Buffer_base>>(buffer));

        hr = setAuthTag((const char*)buf->data(), buf->length());
    }

    if (hr.failed())
        return hr;

    retVal = this;
    return result_t();
}

result_t Cipher::getAuthTag(obj_ptr<Buffer_base>& retVal)
{
    if (auth_tag_state_ != kAuthTagFinalized || kind_ != kCipher || auth_tag_len_ == kNoAuthTagLength)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_AUTH_TAG").with_message("Cipher: Invalid authTag");

    retVal = new Buffer(auth_tag_, auth_tag_len_);

    return result_t();
}

result_t Cipher::setAAD(const char* data, size_t data_len, int32_t plaintext_len)
{
    if (auth_tag_state_ == kAuthTagFinalized || !IsAuthenticatedMode())
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Cipher: Invalid setAAD");

    if (data_len > (size_t)INT_MAX)
        return cipher_too_large("Cipher: AAD is too large.");

    int outlen;
    const int mode = EVP_CIPHER_CTX_mode(m_ctx);

    if (mode == EVP_CIPH_CCM_MODE) {
        if (plaintext_len < 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Cipher: Invalid plaintextLength");

        if (!CheckCCMMessageLength(plaintext_len))
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_MESSAGELEN").with_message("Cipher: Invalid message length");

        if (kind_ == kDecipher) {
            if (!MaybePassAuthTagToOpenSSL())
                return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_AUTH_TAG").with_message("Cipher: Invalid authTag");
        }

        if (!EVP_CipherUpdate(m_ctx, nullptr, &outlen, nullptr, plaintext_len))
            return openssl_error();
    }

    if (EVP_CipherUpdate(m_ctx, nullptr, &outlen, (const unsigned char*)data, (int)data_len) != 1)
        return openssl_error();

    return result_t();
}

result_t Cipher::setAAD(Union_setAAD_buffer buffer, Options_Cipher_setAAD_options* options, obj_ptr<Cipher_base>& retVal)
{
    result_t hr;
    int32_t plaintext_len = options->plaintextLength.value();

    if (std::holds_alternative<exlib::string>(buffer)) {
        exlib::string _buffer = std::get<exlib::string>(buffer);
        exlib::string encoding = options->encoding.value();

        hr = commonDecode(encoding, _buffer, _buffer);
        if (hr.failed())
            return hr;

        hr = setAAD(_buffer.c_str(), _buffer.length(), plaintext_len);
    } else {
        // the buffer form takes the bytes as they are, as it did before the
        // merge (it had no encoding option)
        Buffer* buf = Buffer::Cast(std::get<obj_ptr<Buffer_base>>(buffer));

        hr = setAAD((const char*)buf->data(), buf->length(), plaintext_len);
    }

    if (hr.failed())
        return hr;

    retVal = this;
    return result_t();
}

result_t Cipher::setAutoPadding(bool autoPadding, obj_ptr<Cipher_base>& retVal)
{
    if (auth_tag_state_ == kAuthTagFinalized)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Cipher: Invalid setAutoPadding");

    if (EVP_CIPHER_CTX_set_padding(m_ctx, autoPadding) != 1)
        return openssl_error();

    retVal = this;
    return result_t();
}

result_t Cipher::get_result(Buffer* out, exlib::string outputEncoding, Union_update_ret& retVal, bool final)
{
    if (outputEncoding == "buffer") {
        if (m_decoder)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Cipher: Inconsistent encoding");

        retVal = obj_ptr<Buffer_base>(out);
        return result_t();
    }

    result_t hr;
    exlib::string new_encoding = normalizeEncoding(outputEncoding);
    if (m_decoder) {
        exlib::string last_encoding;
        m_decoder->get_encoding(last_encoding);
        if (new_encoding != last_encoding)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Cipher: Inconsistent encoding");
    } else {
        bool isValid = false;
        Buffer_base::isEncoding(new_encoding, isValid);
        if (!isValid)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_UNKNOWN_ENCODING").with_message("Cipher: Unknown encoding: " + outputEncoding);
        m_decoder = new StringDecoder(new_encoding);
    }

    exlib::string str;
    if (final)
        hr = m_decoder->end(out, str);
    else
        hr = m_decoder->write(out, str);

    if (hr.failed())
        return hr;

    retVal = str;

    return result_t();
}

result_t Cipher::update(const unsigned char* data, size_t len, exlib::string outputEncoding, Union_update_ret& retVal)
{
    const int mode = EVP_CIPHER_CTX_mode(m_ctx);
    if (mode == EVP_CIPH_CCM_MODE && !CheckCCMMessageLength(len))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_MESSAGELEN").with_message("Cipher: Invalid message length");

    if (kind_ == kDecipher && IsAuthenticatedMode())
        if (!MaybePassAuthTagToOpenSSL())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_CRYPTO_INVALID_AUTH_TAG").with_message("Cipher: Invalid authTag");

    const int block_size = EVP_CIPHER_CTX_block_size(m_ctx);

    if (len > (size_t)v8::ArrayBuffer::kMaxByteLength - (size_t)block_size)
        return cipher_too_large("Cipher: input is too large.");

    size_t max_out = len + (size_t)block_size;

    if (kind_ == kCipher && mode == EVP_CIPH_WRAP_MODE) {
        if (len > (size_t)(INT_MAX - block_size))
            return cipher_too_large("Cipher: input is too large.");

        int wrap_len = (int)len + block_size;
        if (EVP_CipherUpdate(m_ctx, nullptr, &wrap_len, reinterpret_cast<const unsigned char*>(data), (int)len) != 1)
            return openssl_error();

        if (wrap_len < 0 || (size_t)wrap_len > (size_t)v8::ArrayBuffer::kMaxByteLength)
            return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_message("Cipher: Invalid wrapped length");
        if ((size_t)wrap_len > max_out)
            max_out = (size_t)wrap_len;
    }

    obj_ptr<Buffer> out = new Buffer(NULL, max_out);
    size_t in_pos = 0;
    size_t out_pos = 0;
    bool first = true;

    while (first || in_pos < len) {
        first = false;
        size_t chunk = len - in_pos;
        if (chunk > (size_t)INT_MAX)
            chunk = (size_t)INT_MAX;

        int produced = 0;
        const unsigned char* in_ptr = (chunk > 0) ? (data + in_pos) : data;
        if (EVP_CipherUpdate(m_ctx, out->data() + out_pos, &produced, in_ptr, (int)chunk) != 1) {
            if (kind_ != kDecipher || mode != EVP_CIPH_CCM_MODE)
                return openssl_error();
            pending_auth_failed_ = true;
            break;
        }

        if (produced < 0 || (size_t)produced > max_out - out_pos)
            return result_t::make(CALL_E_INTERNAL).with_type_name(errtype::kError).with_message("Cipher: Invalid output length");

        out_pos += (size_t)produced;
        in_pos += chunk;
    }

    out->resize(out_pos);
    return get_result(out, outputEncoding, retVal, false);
}

result_t Cipher::update(Union_update_data data, exlib::string inputEncoding, exlib::string outputEncoding, Union_update_ret& retVal)
{
    if (std::holds_alternative<exlib::string>(data)) {
        exlib::string _data = std::get<exlib::string>(data);

        result_t hr = commonDecode(inputEncoding, _data, _data);
        if (hr.failed())
            return hr;

        return update((const unsigned char*)_data.c_str(), _data.length(), outputEncoding, retVal);
    }

    // the buffer form takes the bytes as they are, as it did before the merge
    // (its inputEncoding was ignored)
    Buffer* buf = Buffer::Cast(std::get<obj_ptr<Buffer_base>>(data));

    return update(buf->data(), buf->length(), outputEncoding, retVal);
}

result_t Cipher::final(exlib::string outputEncoding, Union_final_ret& retVal)
{
    const int mode = EVP_CIPHER_CTX_mode(m_ctx);

    if (kind_ == kDecipher && IsSupportedAuthenticatedMode(m_ctx))
        MaybePassAuthTagToOpenSSL();

    bool ok;
    obj_ptr<Buffer> out;
    if (kind_ == kDecipher && mode == EVP_CIPH_CCM_MODE) {
        ok = !pending_auth_failed_;
        out = new Buffer(NULL, 0);
    } else {
        int out_len = EVP_CIPHER_CTX_block_size(m_ctx);
        out = new Buffer(NULL, out_len);
        ok = EVP_CipherFinal_ex(m_ctx, out->data(), &out_len) == 1;
        if (out_len > 0)
            out->resize(out_len);
        else
            out = new Buffer(NULL, 0);

        if (ok && kind_ == kCipher && IsAuthenticatedMode()) {
            if (auth_tag_len_ == kNoAuthTagLength)
                auth_tag_len_ = sizeof(auth_tag_);

            ok = (1 == EVP_CIPHER_CTX_ctrl(m_ctx, EVP_CTRL_AEAD_GET_TAG, auth_tag_len_, (unsigned char*)auth_tag_));
        }
    }

    if (!ok)
        return openssl_error();

    auth_tag_state_ = kAuthTagFinalized;

    return get_result(out, outputEncoding, retVal, true);
}

}
