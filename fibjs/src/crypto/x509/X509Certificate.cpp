/*
 * X509Certificate.cpp
 *
 *  Created on: Fec 26, 2024
 *      Author: lion
 */

#include "ifs/crypto.h"
#include "X509Certificate.h"
#include "X509Util.h"
#include "Buffer.h"
#include "openssl/asn1.h"
#include "openssl/core_names.h"
#include "openssl/ec.h"
#include "openssl/err.h"
#include "openssl/x509.h"
#include "openssl/x509v3.h"

namespace fibjs {

static inline bool IsSafeAltName(const char* name, size_t length, bool utf8)
{
    for (size_t i = 0; i < length; i++) {
        char c = name[i];
        switch (c) {
        case '"':
        case '\\':
        case ',':
        case '\'':
            return false;
        default:
            if (utf8) {
                if (static_cast<unsigned char>(c) < ' ' || c == '\x7f') {
                    return false;
                }
            } else {
                if (c < ' ' || c > '~') {
                    return false;
                }
            }
        }
    }
    return true;
}

static inline void PrintAltName(const BIOPointer& out, const char* name,
    size_t length, bool utf8,
    const char* safe_prefix)
{
    if (IsSafeAltName(name, length, utf8)) {
        if (safe_prefix != nullptr) {
            BIO_printf(out, "%s:", safe_prefix);
        }
        BIO_write(out, name, length);
    } else {
        BIO_write(out, "\"", 1);
        if (safe_prefix != nullptr) {
            BIO_printf(out, "%s:", safe_prefix);
        }
        for (size_t j = 0; j < length; j++) {
            char c = static_cast<char>(name[j]);
            if (c == '\\') {
                BIO_write(out, "\\\\", 2);
            } else if (c == '"') {
                BIO_write(out, "\\\"", 2);
            } else if ((c >= ' ' && c != ',' && c <= '~') || (utf8 && (c & 0x80))) {
                BIO_write(out, &c, 1);
            } else {
                const char hex[] = "0123456789abcdef";
                char u[] = { '\\', 'u', '0', '0', hex[(c & 0xf0) >> 4], hex[c & 0x0f] };
                BIO_write(out, u, sizeof(u));
            }
        }
        BIO_write(out, "\"", 1);
    }
}

static inline void PrintLatin1AltName(const BIOPointer& out,
    const ASN1_IA5STRING* name,
    const char* safe_prefix = nullptr)
{
    const ASN1_STRING* str = reinterpret_cast<const ASN1_STRING*>(name);
    PrintAltName(out, reinterpret_cast<const char*>(ASN1_STRING_get0_data(str)),
        ASN1_STRING_length(str), false, safe_prefix);
}

static inline void PrintUtf8AltName(const BIOPointer& out,
    const ASN1_UTF8STRING* name,
    const char* safe_prefix = nullptr)
{
    const ASN1_STRING* str = reinterpret_cast<const ASN1_STRING*>(name);
    PrintAltName(out, reinterpret_cast<const char*>(ASN1_STRING_get0_data(str)),
        ASN1_STRING_length(str), true, safe_prefix);
}

static bool PrintGeneralName(const BIOPointer& out, const GENERAL_NAME* gen)
{
    if (gen->type == GEN_DNS) {
        ASN1_IA5STRING* name = gen->d.dNSName;
        BIO_write(out, "DNS:", 4);
        PrintLatin1AltName(out, name);
    } else if (gen->type == GEN_EMAIL) {
        ASN1_IA5STRING* name = gen->d.rfc822Name;
        BIO_write(out, "email:", 6);
        PrintLatin1AltName(out, name);
    } else if (gen->type == GEN_URI) {
        ASN1_IA5STRING* name = gen->d.uniformResourceIdentifier;
        BIO_write(out, "URI:", 4);
        PrintLatin1AltName(out, name);
    } else if (gen->type == GEN_DIRNAME) {
        BIO_printf(out, "DirName:");
        BIOPointer tmp(BIO_new(BIO_s_mem()));
        if (X509_NAME_print_ex(tmp, gen->d.dirn, 0,
                kX509NameFlagsRFC2253WithinUtf8JSON)
            < 0) {
            return false;
        }
        char* oline = nullptr;
        long n_bytes = BIO_get_mem_data(tmp, &oline);
        PrintAltName(out, oline, static_cast<size_t>(n_bytes), true, nullptr);
    } else if (gen->type == GEN_IPADD) {
        BIO_printf(out, "IP Address:");
        const ASN1_OCTET_STRING* ip = gen->d.ip;
        const ASN1_STRING* ip_str = reinterpret_cast<const ASN1_STRING*>(ip);
        const unsigned char* b = ASN1_STRING_get0_data(ip_str);
        int ip_len = ASN1_STRING_length(ip_str);
        if (ip_len == 4) {
            BIO_printf(out, "%d.%d.%d.%d", b[0], b[1], b[2], b[3]);
        } else if (ip_len == 16) {
            for (unsigned int j = 0; j < 8; j++) {
                uint16_t pair = (b[2 * j] << 8) | b[2 * j + 1];
                BIO_printf(out, (j == 0) ? "%X" : ":%X", pair);
            }
        } else {
            BIO_printf(out, "<invalid length=%d>", ip_len);
        }
    } else if (gen->type == GEN_RID) {
        char oline[256];
        OBJ_obj2txt(oline, sizeof(oline), gen->d.rid, true);
        BIO_printf(out, "Registered ID:%s", oline);
    } else if (gen->type == GEN_OTHERNAME) {
        bool unicode = true;
        const char* prefix = nullptr;
        int nid = OBJ_obj2nid(gen->d.otherName->type_id);
        switch (nid) {
        case NID_id_on_SmtpUTF8Mailbox:
            prefix = "SmtpUTF8Mailbox";
            break;
        case NID_XmppAddr:
            prefix = "XmppAddr";
            break;
        case NID_SRVName:
            prefix = "SRVName";
            unicode = false;
            break;
        case NID_ms_upn:
            prefix = "UPN";
            break;
        case NID_NAIRealm:
            prefix = "NAIRealm";
            break;
        }
        int val_type = gen->d.otherName->value->type;
        if (prefix == nullptr || (unicode && val_type != V_ASN1_UTF8STRING) || (!unicode && val_type != V_ASN1_IA5STRING)) {
            BIO_printf(out, "othername:<unsupported>");
        } else {
            BIO_printf(out, "othername:");
            if (unicode) {
                PrintUtf8AltName(out, gen->d.otherName->value->value.utf8string,
                    prefix);
            } else {
                PrintLatin1AltName(out, gen->d.otherName->value->value.ia5string,
                    prefix);
            }
        }
    } else if (gen->type == GEN_X400) {
        BIO_printf(out, "X400Name:<unsupported>");
    } else if (gen->type == GEN_EDIPARTY) {
        BIO_printf(out, "EdiPartyName:<unsupported>");
    }

    return true;
}

bool SafeX509SubjectAltNamePrint(const BIOPointer& out, const X509_EXTENSION* ext)
{
    const X509V3_EXT_METHOD* method = X509V3_EXT_get(ext);

    GENERAL_NAMES* names = static_cast<GENERAL_NAMES*>(X509V3_EXT_d2i(ext));
    if (names == nullptr)
        return false;

    bool ok = true;

    for (int i = 0; i < sk_GENERAL_NAME_num(names); i++) {
        GENERAL_NAME* gen = sk_GENERAL_NAME_value(names, i);

        if (i != 0)
            BIO_write(out, ", ", 2);

        if (!(ok = PrintGeneralName(out, gen))) {
            break;
        }
    }
    sk_GENERAL_NAME_pop_free(names, GENERAL_NAME_free);

    return ok;
}

bool SafeX509InfoAccessPrint(const BIOPointer& out, const X509_EXTENSION* ext)
{
    const X509V3_EXT_METHOD* method = X509V3_EXT_get(ext);

    AUTHORITY_INFO_ACCESS* descs = static_cast<AUTHORITY_INFO_ACCESS*>(X509V3_EXT_d2i(ext));
    if (descs == nullptr)
        return false;

    bool ok = true;

    for (int i = 0; i < sk_ACCESS_DESCRIPTION_num(descs); i++) {
        ACCESS_DESCRIPTION* desc = sk_ACCESS_DESCRIPTION_value(descs, i);

        if (i != 0)
            BIO_write(out, "\n", 1);

        char objtmp[80];
        i2t_ASN1_OBJECT(objtmp, sizeof(objtmp), desc->method);
        BIO_printf(out, "%s - ", objtmp);
        if (!(ok = PrintGeneralName(out, desc->location))) {
            break;
        }
    }
    sk_ACCESS_DESCRIPTION_pop_free(descs, ACCESS_DESCRIPTION_free);

    return ok;
}

void AddFingerprintDigest(const unsigned char* md, unsigned int md_size,
    char fingerprint[3 * EVP_MAX_MD_SIZE])
{
    unsigned int i;
    const char hex[] = "0123456789ABCDEF";

    for (i = 0; i < md_size; i++) {
        fingerprint[3 * i] = hex[(md[i] & 0xf0) >> 4];
        fingerprint[(3 * i) + 1] = hex[(md[i] & 0x0f)];
        fingerprint[(3 * i) + 2] = ':';
    }

    fingerprint[(3 * (md_size - 1)) + 2] = '\0';
}

result_t GetFingerprintDigest(const EVP_MD* method, X509* cert, exlib::string& retVal)
{
    unsigned char md[EVP_MAX_MD_SIZE];
    unsigned int md_len;
    char fingerprint[EVP_MAX_MD_SIZE * 3];

    if (!X509_digest(cert, method, md, &md_len))
        return openssl_error();

    AddFingerprintDigest(md, md_len, fingerprint);

    char* hex = OPENSSL_buf2hexstr(md, md_len);
    if (hex == nullptr)
        return openssl_error();

    retVal = hex;
    OPENSSL_free(hex);
    return result_t();
}

static void name_to_legacy_map(const X509_NAME* name, StringMap& retVal)
{
    if (name == nullptr)
        return;

    int count = X509_NAME_entry_count(name);

    for (int i = 0; i < count; i++) {
        const X509_NAME_ENTRY* entry = X509_NAME_get_entry(name, i);
        const ASN1_OBJECT* obj = X509_NAME_ENTRY_get_object(entry);

        int nid = OBJ_obj2nid(obj);
        const char* short_name = nid == NID_undef ? nullptr : OBJ_nid2sn(nid);
        exlib::string key;

        if (short_name != nullptr)
            key = short_name;
        else if (obj_to_oid(obj, key).failed())
            continue;

        unsigned char* utf8 = nullptr;
        int utf8_len = ASN1_STRING_to_UTF8(&utf8, X509_NAME_ENTRY_get_data(entry));
        if (utf8_len >= 0) {
            retVal.set(key, exlib::string((const char*)utf8, utf8_len));
            OPENSSL_free(utf8);
        }
    }
}

static exlib::string bn_to_hex(const BIGNUM* bn, bool prefix)
{
    char* hex = BN_bn2hex(bn);
    if (hex == nullptr)
        return exlib::string();

    const char* p = hex;
    while (p[0] == '0' && p[1] != '\0')
        p++;

    exlib::string ret;

    if (prefix) {
        ret = "0x";
        for (const char* q = p; *q; q++)
            ret += (char)((*q >= 'A' && *q <= 'F') ? *q - 'A' + 'a' : *q);
    } else
        ret = p;

    OPENSSL_free(hex);
    return ret;
}

static result_t fill_legacy_key(EVP_PKEY* pkey, obj_ptr<X509Certificate_base::ToLegacyObjectType>& retVal)
{
    int base_id = EVP_PKEY_get_base_id(pkey);

    if (base_id == EVP_PKEY_RSA) {
        BIGNUM* n = nullptr;
        BIGNUM* e = nullptr;

        if (EVP_PKEY_get_bn_param(pkey, OSSL_PKEY_PARAM_RSA_N, &n) != 1)
            return openssl_error();
        if (EVP_PKEY_get_bn_param(pkey, OSSL_PKEY_PARAM_RSA_E, &e) != 1) {
            BN_free(n);
            return openssl_error();
        }

        retVal->modulus = bn_to_hex(n, false);
        retVal->exponent = bn_to_hex(e, true);
        BN_free(n);
        BN_free(e);

        BIOPointer bio(BIO_new(BIO_s_mem()));
        if (i2d_PUBKEY_bio(bio, pkey) != 1)
            return openssl_error();

        char* data = nullptr;
        long len = BIO_get_mem_data(bio, &data);
        if (len < 0)
            return openssl_error();

        retVal->pubkey = new Buffer(data, (size_t)len);
        retVal->bits = EVP_PKEY_get_bits(pkey);
    } else if (base_id == EVP_PKEY_EC) {
        size_t len = 0;

        if (EVP_PKEY_get_octet_string_param(pkey, OSSL_PKEY_PARAM_PUB_KEY,
                nullptr, 0, &len)
            != 1)
            return openssl_error();

        obj_ptr<Buffer> pubkey = new Buffer(NULL, len);
        size_t out_len = len;
        if (EVP_PKEY_get_octet_string_param(pkey, OSSL_PKEY_PARAM_PUB_KEY,
                pubkey->data(), len, &out_len)
            != 1)
            return openssl_error();

        char group[80];
        size_t group_len = 0;
        if (EVP_PKEY_get_utf8_string_param(pkey, OSSL_PKEY_PARAM_GROUP_NAME,
                group, sizeof(group), &group_len)
            == 1) {
            retVal->asn1Curve = group;

            int nid = OBJ_sn2nid(group);
            if (nid != NID_undef) {
                const char* nist = EC_curve_nid2nist(nid);
                if (nist != nullptr)
                    retVal->nistCurve = nist;
            }
        }

        retVal->pubkey = pubkey;
        retVal->bits = EVP_PKEY_get_bits(pkey);
    }

    return result_t();
}

result_t X509Certificate_base::_new(Union_X509Certificate_cert cert, obj_ptr<X509Certificate_base>& retVal,
    v8::Local<v8::Object> This)
{
    obj_ptr<Buffer_base> buf;

    if (std::holds_alternative<exlib::string>(cert)) {
        result_t hr = Buffer_base::from(std::get<exlib::string>(cert), "utf8", buf);
        if (hr.failed())
            return hr;
    } else
        buf = std::get<obj_ptr<Buffer_base>>(cert);

    obj_ptr<X509Certificate> cert_ = new X509Certificate();
    result_t hr = cert_->load_cert(buf);
    if (hr.failed())
        return hr;

    retVal = cert_;
    return result_t();
}

result_t X509Certificate::load_cert(Buffer_base* cert)
{
    X509Certificate* now = nullptr;

    return load_cert_buffer(cert, now);
}

result_t X509Certificate::load_cert_buffer(Buffer_base* cert, X509Certificate*& now)
{
    Buffer* buf_cert = Buffer::Cast(cert);
    BIOPointer bio = BIO_new_mem_buf(buf_cert->data(), buf_cert->length());
    bool found = false;

    while (true) {
        X509* cert_ = PEM_read_bio_X509(
            bio, nullptr, [](char*, int, int, void*) {
                return 0;
            },
            nullptr);
        if (cert_ == nullptr)
            break;

        if (now == nullptr) {
            now = this;
            m_cert = cert_;
        } else
            now = now->m_next = new X509Certificate(cert_);
        found = true;
    }

    if (found)
        return result_t();

    // Not PEM. Keep the PEM error as Node.js does, then try a single DER
    // encoded certificate. When the DER parse also fails the PEM error is
    // reported, so invalid input still throws ERR_OSSL_PEM_NO_START_LINE.
    result_t pem_error = openssl_error();
    ERR_clear_error();

    const unsigned char* p = buf_cert->data();
    X509* cert_ = d2i_X509(nullptr, &p, (long)buf_cert->length());
    if (cert_ == nullptr) {
        ERR_clear_error();
        return pem_error;
    }

    ERR_clear_error();

    if (now == nullptr) {
        now = this;
        m_cert = cert_;
    } else
        now = now->m_next = new X509Certificate(cert_);

    return result_t();
}

void X509Certificate::LoadRootCerts()
{
    X509Certificate* now = nullptr;
    EmbedCert* pca = g_root_ca;

    while (pca->size) {
        const unsigned char* der = (const unsigned char*)pca->data;
        X509* cert_ = d2i_X509(nullptr, &der, pca->size);

        if (now == nullptr) {
            now = this;
            m_cert = cert_;
        } else
            now = now->m_next = new X509Certificate(cert_);

        pca++;
    }
}

result_t X509Certificate::get_ca(bool& retVal)
{
    retVal = X509_check_ca(m_cert) != 0;
    return result_t();
}

result_t X509Certificate::get_pathlen(int32_t& retVal)
{
    retVal = X509_get_pathlen(m_cert);
    return result_t();
}

result_t X509Certificate::get_x509_array(int32_t nid, const char** names, std::vector<exlib::string>& retVal)
{
    ASN1_BIT_STRING* usage = (ASN1_BIT_STRING*)X509_get_ext_d2i(m_cert, nid, nullptr, nullptr);
    if (!usage)
        return result_t::return_undefined();

    const ASN1_STRING* usage_str = reinterpret_cast<const ASN1_STRING*>(usage);
    if (ASN1_STRING_length(usage_str) == 0)
        return result_t::return_undefined();

    unsigned char keyUsage = ASN1_STRING_get0_data(usage_str)[0];

    for (int32_t i = 0; i < 8; i++)
        if (keyUsage & (0x80 >> i))
            retVal.push_back(names[i]);

    return result_t();
}

result_t X509Certificate::get_keyUsage(Union_get_keyUsage_ret& retVal)
{
    EXTENDED_KEY_USAGE* usage = (EXTENDED_KEY_USAGE*)X509_get_ext_d2i(
        m_cert, NID_ext_key_usage, nullptr, nullptr);
    if (usage == nullptr)
        return result_t::return_undefined();

    int count = sk_ASN1_OBJECT_num(usage);
    std::vector<exlib::string> usages;
    usages.reserve(count);

    for (int i = 0; i < count; i++) {
        exlib::string oid;
        result_t hr = obj_to_oid(sk_ASN1_OBJECT_value(usage, i), oid);
        if (hr.failed()) {
            EXTENDED_KEY_USAGE_free(usage);
            return hr;
        }
        usages.push_back(oid);
    }

    EXTENDED_KEY_USAGE_free(usage);
    retVal = usages;
    return result_t();
}

result_t X509Certificate::get_keyUsageBits(Union_get_keyUsageBits_ret& retVal)
{
    std::vector<exlib::string> names;
    result_t hr = get_x509_array(NID_key_usage, xfKeyUsages, names);
    if (hr.failed() || hr.is_return_undefined())
        return hr;

    retVal = names;
    return result_t();
}

result_t X509Certificate::get_type(Union_get_type_ret& retVal)
{
    std::vector<exlib::string> names;
    result_t hr = get_x509_array(NID_netscape_cert_type, xfCertTypes, names);
    if (hr.failed() || hr.is_return_undefined())
        return hr;

    retVal = names;
    return result_t();
}

result_t X509Certificate::get_fingerprint(exlib::string& retVal)
{
    return GetFingerprintDigest(EVP_sha1(), m_cert, retVal);
}

result_t X509Certificate::get_fingerprint256(exlib::string& retVal)
{
    return GetFingerprintDigest(EVP_sha256(), m_cert, retVal);
}

result_t X509Certificate::get_fingerprint512(exlib::string& retVal)
{
    return GetFingerprintDigest(EVP_sha512(), m_cert, retVal);
}

result_t X509Certificate::get_infoAccess(Union_get_infoAccess_ret& retVal)
{
    int index = X509_get_ext_by_NID(m_cert, NID_info_access, -1);
    if (index < 0)
        return result_t::return_undefined();

    const X509_EXTENSION* ext = X509_get_ext(m_cert, index);
    if (ext == nullptr)
        return openssl_error();

    BIOPointer bio(BIO_new(BIO_s_mem()));
    if (!SafeX509InfoAccessPrint(bio, ext))
        return openssl_error();

    exlib::string str;
    result_t hr = return_bio(bio, str);
    if (hr.failed())
        return hr;

    retVal = str;
    return result_t();
}

result_t X509Certificate::get_issuer(exlib::string& retVal)
{
    const X509_NAME* issuer_name = X509_get_issuer_name(m_cert);
    if (issuer_name == nullptr || X509_NAME_entry_count(issuer_name) == 0) {
        retVal.clear();
        return result_t();
    }

    BIOPointer bio(BIO_new(BIO_s_mem()));
    if (X509_NAME_print_ex(bio, issuer_name, 0, kX509NameFlagsMultiline) <= 0)
        return openssl_error();

    return return_bio(bio, retVal);
}

result_t X509Certificate::get_publicKey(obj_ptr<KeyObject_base>& retVal)
{
    if (m_publicKey) {
        retVal = m_publicKey;
        return result_t();
    }

    EVP_PKEY* pkey = X509_get_pubkey(m_cert);
    if (pkey == nullptr)
        return openssl_error();

    obj_ptr<KeyObject> key = new KeyObject();
    result_t hr = key->createPublicKeyFromPKey(pkey);
    if (hr.failed())
        return hr;

    retVal = m_publicKey = key;
    return result_t();
}

result_t X509Certificate::get_raw(obj_ptr<Buffer_base>& retVal)
{
    if (m_raw) {
        retVal = m_raw;
        return result_t();
    }

    int size = i2d_X509(m_cert, nullptr);
    if (size < 0)
        return openssl_error();

    // Keep one JS Buffer object for repeated accesses, as Node.js does. A
    // plain Buffer is re-wrapped on every return, so valueOf caches the first
    // wrapper here instead.
    class RawBuffer : public Buffer {
    public:
        RawBuffer(const void* data, size_t length)
            : Buffer(data, length)
        {
        }

        virtual result_t valueOf(v8::Local<v8::Value>& retVal)
        {
            if (!m_holder) {
                v8::Local<v8::Object> obj = wrap(holder());
                m_holder = new ValueHolder(obj);
            }

            retVal = m_holder->value();
            return result_t();
        }

    private:
        obj_ptr<ValueHolder> m_holder;
    };

    obj_ptr<RawBuffer> buf = new RawBuffer(NULL, size);
    unsigned char* p = buf->data();
    if (i2d_X509(m_cert, &p) < 0)
        return openssl_error();

    m_raw = buf;
    retVal = m_raw;

    return result_t();
}

result_t X509Certificate::get_subjectName(obj_ptr<SubjectNameType>& retVal)
{
    const X509_NAME* name = X509_get_subject_name(m_cert);
    if (name == nullptr)
        return result_t::return_undefined();

    return name_to_struct<SubjectNameType, SubjectNameType_rdns>(name, retVal);
}

result_t X509Certificate::get_issuerName(obj_ptr<IssuerNameType>& retVal)
{
    const X509_NAME* name = X509_get_issuer_name(m_cert);
    if (name == nullptr)
        return result_t::return_undefined();

    return name_to_struct<IssuerNameType, IssuerNameType_rdns>(name, retVal);
}

result_t X509Certificate::get_version(int32_t& retVal)
{
    retVal = X509_get_version(m_cert) + 1;
    return result_t();
}

result_t X509Certificate::get_validFromDate(date_t& retVal)
{
    tm t = {};

    if (ASN1_TIME_to_tm(X509_get0_notBefore(m_cert), &t) == 1)
        retVal.create(t.tm_year + 1900, t.tm_mon + 1, t.tm_mday,
            t.tm_hour, t.tm_min, t.tm_sec, 0);

    return result_t();
}

result_t X509Certificate::get_validToDate(date_t& retVal)
{
    tm t = {};

    if (ASN1_TIME_to_tm(X509_get0_notAfter(m_cert), &t) == 1)
        retVal.create(t.tm_year + 1900, t.tm_mon + 1, t.tm_mday,
            t.tm_hour, t.tm_min, t.tm_sec, 0);

    return result_t();
}

result_t X509Certificate::get_signature(obj_ptr<SignatureType>& retVal)
{
    const ASN1_BIT_STRING* sig = nullptr;
    const X509_ALGOR* alg = nullptr;

    X509_get0_signature(&sig, &alg, m_cert);
    if (sig == nullptr || alg == nullptr)
        return openssl_error();

    const ASN1_OBJECT* obj = nullptr;
    int ptype = V_ASN1_UNDEF;
    const void* pval = nullptr;
    X509_ALGOR_get0(&obj, &ptype, &pval, alg);

    obj_ptr<SignatureType> ret = new SignatureType();
    obj_ptr<SignatureType_algorithm> alg_obj = new SignatureType_algorithm();

    result_t hr = obj_to_oid(obj, alg_obj->oid);
    if (hr.failed())
        return hr;

    if (ptype != V_ASN1_UNDEF) {
        ASN1_TYPE* at = ASN1_TYPE_new();
        if (at == nullptr)
            return openssl_error();

        if (!ASN1_TYPE_set1(at, ptype, pval)) {
            ASN1_TYPE_free(at);
            return openssl_error();
        }

        int len = i2d_ASN1_TYPE(at, nullptr);
        if (len < 0) {
            ASN1_TYPE_free(at);
            return openssl_error();
        }

        obj_ptr<Buffer> param = new Buffer(NULL, len);
        unsigned char* p = param->data();
        if (i2d_ASN1_TYPE(at, &p) < 0) {
            ASN1_TYPE_free(at);
            return openssl_error();
        }
        ASN1_TYPE_free(at);

        alg_obj->parameters = param;
    }

    ret->algorithm = alg_obj;
    ret->value = new Buffer(ASN1_STRING_get0_data((const ASN1_STRING*)sig),
        ASN1_STRING_length((const ASN1_STRING*)sig));

    retVal = ret;
    return result_t();
}

result_t X509Certificate::get_signatureAlgorithm(Union_get_signatureAlgorithm_ret& retVal)
{
    const ASN1_BIT_STRING* sig = nullptr;
    const X509_ALGOR* alg = nullptr;

    X509_get0_signature(&sig, &alg, m_cert);
    if (alg == nullptr)
        return result_t::return_undefined();

    const ASN1_OBJECT* obj = nullptr;
    int ptype = V_ASN1_UNDEF;
    const void* pval = nullptr;
    X509_ALGOR_get0(&obj, &ptype, &pval, alg);

    int nid = OBJ_obj2nid(obj);
    if (nid == NID_undef)
        return result_t::return_undefined();

    const char* name = OBJ_nid2ln(nid);
    if (name == nullptr)
        return result_t::return_undefined();

    retVal = name;
    return result_t();
}

result_t X509Certificate::get_signatureAlgorithmOid(Union_get_signatureAlgorithmOid_ret& retVal)
{
    const ASN1_BIT_STRING* sig = nullptr;
    const X509_ALGOR* alg = nullptr;

    X509_get0_signature(&sig, &alg, m_cert);
    if (alg == nullptr)
        return result_t::return_undefined();

    const ASN1_OBJECT* obj = nullptr;
    int ptype = V_ASN1_UNDEF;
    const void* pval = nullptr;
    X509_ALGOR_get0(&obj, &ptype, &pval, alg);

    exlib::string oid;
    result_t hr = obj_to_oid(obj, oid);
    if (hr.failed())
        return hr;

    retVal = oid;
    return result_t();
}

result_t X509Certificate::get_extensions(std::vector<obj_ptr<ExtensionsType>>& retVal)
{
    int count = X509_get_ext_count(m_cert);
    std::vector<obj_ptr<ExtensionsType>> exts;
    exts.reserve(count);

    for (int i = 0; i < count; i++) {
        const X509_EXTENSION* ext = X509_get_ext(m_cert, i);
        if (ext == nullptr)
            return openssl_error();

        obj_ptr<ExtensionsType> item = new ExtensionsType();

        result_t hr = obj_to_oid(X509_EXTENSION_get_object(ext), item->oid);
        if (hr.failed())
            return hr;

        const ASN1_OCTET_STRING* value = X509_EXTENSION_get_data(ext);
        if (value == nullptr)
            return openssl_error();

        item->critical = X509_EXTENSION_get_critical(ext) != 0;
        item->value = new Buffer(ASN1_STRING_get0_data(value), ASN1_STRING_length(value));

        exts.push_back(item);
    }

    retVal = std::move(exts);
    return result_t();
}

result_t X509Certificate::get_tbs(obj_ptr<Buffer_base>& retVal)
{
    obj_ptr<Buffer_base> raw;
    result_t hr = get_raw(raw);
    if (hr.failed())
        return hr;

    Buffer* buf = raw.As<Buffer>();
    const unsigned char* data = buf->data();
    long total = (long)buf->length();
    const unsigned char* p = data;

    long len = 0;
    int tag = 0;
    int xclass = 0;
    int ret = ASN1_get_object(&p, &len, &tag, &xclass, total);
    if ((ret & 0x80) || tag != V_ASN1_SEQUENCE || xclass != V_ASN1_UNIVERSAL)
        return openssl_error();

    const unsigned char* end = p + len;
    const unsigned char* q = p;

    long tbs_len = 0;
    ret = ASN1_get_object(&q, &tbs_len, &tag, &xclass, (long)(end - p));
    if ((ret & 0x80) || tag != V_ASN1_SEQUENCE || xclass != V_ASN1_UNIVERSAL)
        return openssl_error();

    size_t tbs_total = (size_t)(q - data) + (size_t)tbs_len;
    if (tbs_total > (size_t)total)
        return openssl_error();

    retVal = new Buffer(data, tbs_total);
    return result_t();
}

result_t X509Certificate::get_issuerCertificate(Union_get_issuerCertificate_ret& retVal)
{
    if (!m_chain || !m_next)
        return result_t::return_undefined();

    obj_ptr<X509Certificate_base> cert = m_next;
    retVal = cert;
    return result_t();
}

result_t X509Certificate::get_serialNumber(Union_get_serialNumber_ret& retVal)
{
    ASN1_INTEGER* serial_number = X509_get_serialNumber(m_cert);
    if (serial_number == nullptr)
        return result_t::return_undefined();

    BignumPointer bn = ASN1_INTEGER_to_BN(serial_number, nullptr);
    if (bn == nullptr)
        return openssl_error();

    char* hex = BN_bn2hex(bn);
    if (hex == nullptr)
        return openssl_error();

    retVal = hex;
    OPENSSL_free(hex);

    return result_t();
}

result_t X509Certificate::get_subject(exlib::string& retVal)
{
    const X509_NAME* name = X509_get_subject_name(m_cert);
    if (name == nullptr || X509_NAME_entry_count(name) == 0) {
        retVal.clear();
        return result_t();
    }

    BIOPointer bio(BIO_new(BIO_s_mem()));
    if (X509_NAME_print_ex(bio, name, 0, kX509NameFlagsMultiline) <= 0)
        return openssl_error();

    return return_bio(bio, retVal);
}

result_t X509Certificate::get_subjectAltName(Union_get_subjectAltName_ret& retVal)
{
    int index = X509_get_ext_by_NID(m_cert, NID_subject_alt_name, -1);
    if (index < 0)
        return result_t::return_undefined();

    const X509_EXTENSION* ext = X509_get_ext(m_cert, index);
    if (ext == nullptr)
        return openssl_error();

    BIOPointer bio(BIO_new(BIO_s_mem()));
    if (!SafeX509SubjectAltNamePrint(bio, ext))
        return openssl_error();

    exlib::string str;
    result_t hr = return_bio(bio, str);
    if (hr.failed())
        return hr;

    retVal = str;
    return result_t();
}

result_t X509Certificate::get_validFrom(exlib::string& retVal)
{
    BIOPointer bio(BIO_new(BIO_s_mem()));
    ASN1_TIME_print(bio, X509_get0_notBefore(m_cert));
    return return_bio(bio, retVal);
}

result_t X509Certificate::get_validTo(exlib::string& retVal)
{
    BIOPointer bio(BIO_new(BIO_s_mem()));
    ASN1_TIME_print(bio, X509_get0_notAfter(m_cert));
    return return_bio(bio, retVal);
}

result_t X509Certificate::checkEmail(exlib::string email, X509CheckEmailOptions* options, Union_checkEmail_ret& retVal)
{
    int flags = 0;
    exlib::string subject = options ? options->subject.value_or("default") : "default";

    if (subject == "always")
        flags = X509_CHECK_FLAG_ALWAYS_CHECK_SUBJECT;
    else if (subject == "never")
        flags = X509_CHECK_FLAG_NEVER_CHECK_SUBJECT;
    else if (subject != "default")
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("The property 'options.subject' is invalid. Received '%s'", subject.c_str());

    switch (X509_check_email(m_cert, email.c_str(), email.length(), flags)) {
    case 1:
        retVal = email;
        break;
    case 0:
        return result_t::return_undefined();
    case -2:
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Invalid name");
    default:
        return openssl_error();
    }

    return result_t();
}

result_t X509Certificate::checkHost(exlib::string name, X509CheckHostOptions* options, Union_checkHost_ret& retVal)
{
    int flags = 0;
    exlib::string subject = options ? options->subject.value_or("default") : "default";

    if (subject == "always")
        flags = X509_CHECK_FLAG_ALWAYS_CHECK_SUBJECT;
    else if (subject == "never")
        flags = X509_CHECK_FLAG_NEVER_CHECK_SUBJECT;
    else if (subject != "default")
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("The property 'options.subject' is invalid. Received '%s'", subject.c_str());

    if (!(options ? options->wildcards.value_or(true) : true))
        flags |= X509_CHECK_FLAG_NO_WILDCARDS;

    if (!(options ? options->partialWildcards.value_or(true) : true))
        flags |= X509_CHECK_FLAG_NO_PARTIAL_WILDCARDS;

    if (options ? options->multiLabelWildcards.value_or(false) : false)
        flags |= X509_CHECK_FLAG_MULTI_LABEL_WILDCARDS;

    if (options ? options->singleLabelSubdomains.value_or(false) : false)
        flags |= X509_CHECK_FLAG_SINGLE_LABEL_SUBDOMAINS;

    char* peername;
    switch (X509_check_host(m_cert, name.c_str(), name.length(), flags, &peername)) {
    case 1:
        if (peername != nullptr) {
            retVal = exlib::string(peername);
            OPENSSL_free(peername);
        }
        break;
    case 0:
        return result_t::return_undefined();
    case -2:
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Invalid name");
    default:
        return openssl_error();
    }

    return result_t();
}

result_t X509Certificate::checkIP(exlib::string ip, Union_checkIP_ret& retVal)
{
    switch (X509_check_ip_asc(m_cert, ip.c_str(), 0)) {
    case 1:
        retVal = ip;
        break;
    case 0:
        return result_t::return_undefined();
    case -2:
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("Invalid name");
    default:
        return openssl_error();
    }

    return result_t();
}

result_t X509Certificate::checkIssued(Union_checkIssued_issuer issuer, bool& retVal)
{
    // a PEM string or a DER Buffer is parsed into a certificate first, exactly
    // the conversion X509Certificate::load() makes
    obj_ptr<X509Certificate_base> issuer_;

    if (std::holds_alternative<obj_ptr<X509Certificate_base>>(issuer))
        issuer_ = std::get<obj_ptr<X509Certificate_base>>(issuer);
    else {
        Union_X509Certificate_cert cert = std::holds_alternative<obj_ptr<Buffer_base>>(issuer)
            ? Union_X509Certificate_cert(std::get<obj_ptr<Buffer_base>>(issuer))
            : Union_X509Certificate_cert(std::get<exlib::string>(issuer));

        result_t hr = X509Certificate_base::_new(cert, issuer_);
        if (hr.failed())
            return hr;
    }

    X509Certificate* issuer_cert = (X509Certificate*)issuer_.get();
    retVal = X509_check_issued(issuer_cert->m_cert, m_cert) == X509_V_OK;
    return result_t();
}

result_t X509Certificate::checkPrivateKey(KeyObject_base* privateKey, bool& retVal)
{
    KeyObject* key = (KeyObject*)privateKey;
    if (key->type() != KeyObject::kKeyTypePrivate)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("The argument 'pkey' is invalid. Received %s [KeyObject] {}", key_object_name(key)).with_result(result_t::invalid_arg());

    retVal = X509_check_private_key(m_cert, key->pkey()) != 0;
    return result_t();
}

result_t X509Certificate::verify(KeyObject_base* publicKey, bool& retVal)
{
    KeyObject* key = (KeyObject*)publicKey;
    if (key->type() != KeyObject::kKeyTypePublic)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("The argument 'pkey' is invalid. Received %s [KeyObject] {}", key_object_name(key)).with_result(result_t::invalid_arg());

    retVal = X509_verify(m_cert, key->pkey()) == 1;
    return result_t();
}

result_t X509Certificate::toLegacyObject(obj_ptr<ToLegacyObjectType>& retVal)
{
    obj_ptr<ToLegacyObjectType> ret = new ToLegacyObjectType();

    name_to_legacy_map(X509_get_subject_name(m_cert), ret->subject);
    name_to_legacy_map(X509_get_issuer_name(m_cert), ret->issuer);

    Union_get_subjectAltName_ret subjectAltName;    result_t hr = get_subjectAltName(subjectAltName);
    if (!hr.is_return_undefined()) {
        if (hr.failed())
            return hr;
        ret->subjectaltname = std::get<exlib::string>(subjectAltName);
    }

    Union_get_infoAccess_ret infoAccess;
    hr = get_infoAccess(infoAccess);
    if (!hr.is_return_undefined()) {
        if (hr.failed())
            return hr;
        ret->infoAccess = std::get<exlib::string>(infoAccess);
    }

    hr = get_ca(ret->ca);
    if (hr.failed())
        return hr;

    EVPKeyPointer pkey = X509_get_pubkey(m_cert);
    if (pkey == nullptr)
        return openssl_error();

    hr = fill_legacy_key(pkey, ret);
    if (hr.failed())
        return hr;

    hr = get_validFrom(ret->valid_from);
    if (hr.failed())
        return hr;

    hr = get_validTo(ret->valid_to);
    if (hr.failed())
        return hr;

    hr = get_fingerprint(ret->fingerprint);
    if (hr.failed())
        return hr;

    hr = get_fingerprint256(ret->fingerprint256);
    if (hr.failed())
        return hr;

    hr = get_fingerprint512(ret->fingerprint512);
    if (hr.failed())
        return hr;

    Union_get_keyUsage_ret eku;
    hr = get_keyUsage(eku);
    if (!hr.is_return_undefined()) {
        if (hr.failed())
            return hr;

        obj_ptr<NArray> list = new NArray();
        for (const exlib::string& oid : std::get<std::vector<exlib::string>>(eku))
            list->append(oid);
        ret->ext_key_usage = list;
    }

    Union_get_serialNumber_ret serialNumber;
    hr = get_serialNumber(serialNumber);
    if (hr.failed())
        return hr;
    if (!hr.is_return_undefined())
        ret->serialNumber = std::get<exlib::string>(serialNumber);

    hr = get_raw(ret->raw);
    if (hr.failed())
        return hr;

    retVal = ret;
    return result_t();
}

result_t X509Certificate::toString(exlib::string& retVal)
{
    BIOPointer bio(BIO_new(BIO_s_mem()));

    if (PEM_write_bio_X509(bio, m_cert) <= 0)
        return openssl_error();

    return return_bio(bio, retVal);
}

result_t X509Certificate::toJSON(exlib::string key, v8::Local<v8::Value>& retVal)
{
    exlib::string str;

    result_t hr = toString(str);
    if (hr.failed())
        return hr;

    retVal = holder()->NewString(str);

    return result_t();
}


}
