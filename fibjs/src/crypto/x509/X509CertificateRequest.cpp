/*
 * X509CertificateRequest.cpp
 *
 *  Created on: Fec 27, 2024
 *      Author: lion
 */

#include "ifs/crypto.h"
#include "X509CertificateRequest.h"
#include "X509Util.h"
#include "KeyObject.h"
#include "crypto/x509.h"
#include "openssl/x509v3.h"

namespace fibjs {

// X509_REQ_get_extensions() returns a newly allocated stack; free it on every
// path, including the early returns while building each extension.
class X509ExtStack {
public:
    explicit X509ExtStack(STACK_OF(X509_EXTENSION) * exts)
        : m_exts(exts)
    {
    }

    ~X509ExtStack()
    {
        if (m_exts)
            sk_X509_EXTENSION_pop_free(m_exts, X509_EXTENSION_free);
    }

    X509ExtStack(const X509ExtStack&) = delete;
    X509ExtStack& operator=(const X509ExtStack&) = delete;

private:
    STACK_OF(X509_EXTENSION) * m_exts;
};

result_t crypto_base::createCertificateRequest(CertificateRequestOptions* csr,
    obj_ptr<X509CertificateRequest_base>& retVal)
{
    if (!csr)
        return result_t(CALL_E_PARAMNOTOPTIONAL);

    obj_ptr<X509CertificateRequest> csr_ = new X509CertificateRequest();
    result_t hr = csr_->create(csr);
    if (hr.failed())
        return hr;

    retVal = csr_;
    return result_t();
}

result_t crypto_base::createCertificateRequest(Union_createCertificateRequest_csr csr,
    obj_ptr<X509CertificateRequest_base>& retVal)
{
    obj_ptr<X509CertificateRequest> csr_ = new X509CertificateRequest();
    result_t hr;

    if (std::holds_alternative<exlib::string>(csr)) {
        // the PEM text itself
        obj_ptr<Buffer_base> buf;

        hr = Buffer_base::from(std::get<exlib::string>(csr), "utf8", buf);
        if (hr.failed())
            return hr;

        hr = csr_->load_csr(buf);
    } else
        hr = csr_->load_csr(std::get<obj_ptr<Buffer_base>>(csr));

    if (hr.failed())
        return hr;

    retVal = csr_;
    return result_t();
}

result_t X509CertificateRequest::load_csr(Buffer_base* csr)
{
    Buffer* buf_csr = Buffer::Cast(csr);
    if (buf_csr->length() > (size_t)INT_MAX)
        return result_t::make(CALL_E_OVERFLOW).with_type_name(errtype::kRangeError).with_code("ERR_OUT_OF_RANGE").with_message("X509CertificateRequest: certificate request is too large.");

    BIOPointer bio = BIO_new_mem_buf(buf_csr->data(), (int)buf_csr->length());
    if (bio == nullptr)
        return openssl_error();

    m_csr = PEM_read_bio_X509_REQ(
        bio, nullptr, [](char*, int, int, void*) {
            return 0;
        },
        nullptr);
    if (m_csr == nullptr) {
        // Preserve the PEM diagnosis for invalid input, but accept DER too.
        result_t pem_error = openssl_error();
        ERR_clear_error();

        const unsigned char* p = buf_csr->data();
        m_csr = d2i_X509_REQ(nullptr, &p, (long)buf_csr->length());
        if (m_csr == nullptr)
            return pem_error;
    }

    return result_t();
}

static result_t get_opt(const CertificateRequestOptions& options, const SubjectNameInput* subject,
    obj_ptr<KeyObject>& key, X509NamePointer& name, const EVP_MD*& md_)
{
    result_t hr;

    obj_ptr<KeyObject_base> key_;
    // CertificateRequestOptions shares the key-import fields, but `type` is
    // not consumed when building a CSR, so it must not reach the key parser.
    hr = create_key_object(nullptr, options, KeyObject::kKeyTypePrivate, key_, false);
    if (hr.failed())
        return hr;
    key = key_.As<KeyObject>();

    // a request without subject entries still carries an empty distinguished
    // name, so the two ways of building one share the same call
    SubjectNameInput empty_subject;
    result_t hr_name = build_subject_name(subject ? *subject : empty_subject, name);
    if (hr_name.failed())
        return hr_name;

    if (pkey_is_ml_kem(key->pkey()))
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_TYPE").with_message("ML-KEM keys cannot sign certificate requests");

    bool intrinsic = pkey_has_intrinsic_digest(key->pkey());
    md_ = nullptr;

    if (options.hashAlgorithm.has_value()) {
        if (intrinsic)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_message("this key type has an intrinsic digest; omit hashAlgorithm");

        exlib::string hashAlgorithm = options.hashAlgorithm.value();
        md_ = _evp_md_type(hashAlgorithm.c_str());
        if (md_ == nullptr)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("unknown digest algorithm: '%s'.", hashAlgorithm.c_str());
    } else if (!intrinsic) {
        exlib::string hashAlgorithm = pkey_is_sm2(key->pkey()) ? "sm3" : "sha256";
        md_ = _evp_md_type(hashAlgorithm.c_str());
        if (md_ == nullptr)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("unknown digest algorithm: '%s'.", hashAlgorithm.c_str());
    }

    return result_t();
}

result_t X509CertificateRequest::create(CertificateRequestOptions* options)
{
    if (!options)
        return result_t(CALL_E_PARAMNOTOPTIONAL);

    obj_ptr<KeyObject> key;
    X509NamePointer name;
    const EVP_MD* md;
    result_t hr = get_opt(*options,
        options->subject.has_value() ? &options->subject.value() : nullptr,
        key, name, md);
    if (hr.failed())
        return hr;

    X509ReqPointer csr = X509_REQ_new();
    if (csr == nullptr)
        return openssl_error();

    X509_REQ_set_version(csr, 0);

    if (X509_REQ_set_pubkey(csr, key->pkey()) != 1)
        return openssl_error();

    if (X509_REQ_set_subject_name(csr, name) != 1)
        return openssl_error();

    if (X509_REQ_sign(csr, key->pkey(), md) <= 0)
        return openssl_error();

    m_csr = csr.release();

    return result_t();
}

result_t X509CertificateRequest::get_subject(exlib::string& retVal)
{
    const X509_NAME* name = X509_REQ_get_subject_name(m_csr);
    if (name == nullptr)
        return openssl_error();

    if (X509_NAME_entry_count(name) == 0) {
        retVal = exlib::string();
        return result_t();
    }

    BIOPointer bio(BIO_new(BIO_s_mem()));
    if (X509_NAME_print_ex(bio, name, 0, kX509NameFlagsMultiline) <= 0)
        return openssl_error();

    exlib::string str;
    result_t hr = return_bio(bio, str);
    if (hr.failed())
        return hr;

    retVal = str;
    return result_t();
}

result_t X509CertificateRequest::get_subjectName(obj_ptr<SubjectNameType>& retVal)
{
    const X509_NAME* name = X509_REQ_get_subject_name(m_csr);
    if (name == nullptr)
        return openssl_error();

    return name_to_struct<SubjectNameType, SubjectNameType_rdns>(name, retVal);
}

result_t X509CertificateRequest::get_version(int32_t& retVal)
{
    retVal = X509_REQ_get_version(m_csr) + 1;
    return result_t();
}

result_t X509CertificateRequest::get_publicKey(obj_ptr<KeyObject_base>& retVal)
{
    if (m_publicKey) {
        retVal = m_publicKey;
        return result_t();
    }

    EVP_PKEY* pkey = X509_REQ_get_pubkey(m_csr);
    if (pkey == nullptr)
        return openssl_error();

    obj_ptr<KeyObject> key = new KeyObject();
    result_t hr = key->createPublicKeyFromPKey(pkey);
    if (hr.failed())
        return hr;

    retVal = m_publicKey = key;
    return result_t();
}

result_t X509CertificateRequest::get_subjectAltName(exlib::string& retVal)
{
    STACK_OF(X509_EXTENSION)* exts = X509_REQ_get_extensions(m_csr);
    if (exts == nullptr)
        return result_t::return_undefined();

    X509ExtStack ext_stack(exts);

    int index = X509v3_get_ext_by_NID(exts, NID_subject_alt_name, -1);
    if (index < 0)
        return result_t::return_undefined();

    const X509_EXTENSION* ext = X509v3_get_ext(exts, index);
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

result_t X509CertificateRequest::get_infoAccess(exlib::string& retVal)
{
    STACK_OF(X509_EXTENSION)* exts = X509_REQ_get_extensions(m_csr);
    if (exts == nullptr)
        return result_t::return_undefined();

    X509ExtStack ext_stack(exts);

    int index = X509v3_get_ext_by_NID(exts, NID_info_access, -1);
    if (index < 0)
        return result_t::return_undefined();

    const X509_EXTENSION* ext = X509v3_get_ext(exts, index);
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

result_t X509CertificateRequest::get_raw(obj_ptr<Buffer_base>& retVal)
{
    if (m_raw) {
        retVal = m_raw;
        return result_t();
    }

    int size = i2d_X509_REQ(m_csr, nullptr);
    if (size < 0)
        return openssl_error();

    // Keep one JS Buffer object for repeated accesses, matching
    // X509Certificate#raw and Node's identity semantics.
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
    if (i2d_X509_REQ(m_csr, &p) < 0)
        return openssl_error();

    m_raw = buf;
    retVal = m_raw;

    return result_t();
}

result_t X509CertificateRequest::get_tbs(obj_ptr<Buffer_base>& retVal)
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

result_t X509CertificateRequest::get_signature(obj_ptr<SignatureType>& retVal)
{
    const ASN1_BIT_STRING* sig = nullptr;
    const X509_ALGOR* alg = nullptr;

    X509_REQ_get0_signature(m_csr, &sig, &alg);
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

result_t X509CertificateRequest::get_signatureAlgorithm(exlib::string& retVal)
{
    const ASN1_BIT_STRING* sig = nullptr;
    const X509_ALGOR* alg = nullptr;

    X509_REQ_get0_signature(m_csr, &sig, &alg);
    if (alg == nullptr)
        return openssl_error();

    const ASN1_OBJECT* obj = nullptr;
    int ptype = V_ASN1_UNDEF;
    const void* pval = nullptr;
    X509_ALGOR_get0(&obj, &ptype, &pval, alg);

    int nid = OBJ_obj2nid(obj);
    if (nid == NID_undef)
        return openssl_error();

    const char* name = OBJ_nid2ln(nid);
    if (name == nullptr)
        return openssl_error();

    retVal = name;
    return result_t();
}

result_t X509CertificateRequest::get_signatureAlgorithmOid(exlib::string& retVal)
{
    const ASN1_BIT_STRING* sig = nullptr;
    const X509_ALGOR* alg = nullptr;

    X509_REQ_get0_signature(m_csr, &sig, &alg);
    if (alg == nullptr)
        return openssl_error();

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

result_t X509CertificateRequest::get_extensions(std::vector<obj_ptr<ExtensionsType>>& retVal)
{
    STACK_OF(X509_EXTENSION)* exts = X509_REQ_get_extensions(m_csr);
    if (exts == nullptr)
        return result_t();

    X509ExtStack ext_stack(exts);

    int count = sk_X509_EXTENSION_num(exts);
    std::vector<obj_ptr<ExtensionsType>> result;
    result.reserve(count);

    for (int i = 0; i < count; i++) {
        const X509_EXTENSION* ext = sk_X509_EXTENSION_value(exts, i);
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
        result.push_back(item);
    }

    retVal = std::move(result);
    return result_t();
}

result_t X509CertificateRequest::toString(exlib::string& retVal)
{
    BIOPointer bio(BIO_new(BIO_s_mem()));

    if (PEM_write_bio_X509_REQ(bio, m_csr) <= 0)
        return openssl_error();

    return return_bio(bio, retVal);
}

result_t X509CertificateRequest::toJSON(exlib::string key, v8::Local<v8::Value>& retVal)
{
    exlib::string str;

    result_t hr = toString(str);
    if (hr.failed())
        return hr;

    retVal = holder()->NewString(str);

    return result_t();
}

result_t X509CertificateRequest::checkPrivateKey(KeyObject_base* privateKey, bool& retVal)
{
    KeyObject* key = (KeyObject*)privateKey;
    if (key->type() != KeyObject::kKeyTypePrivate)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kTypeError).with_code("ERR_INVALID_ARG_VALUE").with_format("The argument 'pkey' is invalid. Received %s [KeyObject] {}", key_object_name(key)).with_result(result_t::invalid_arg());

    retVal = X509_REQ_check_private_key(m_csr, key->pkey()) != 0;
    return result_t();
}

} // namespace fibjs
