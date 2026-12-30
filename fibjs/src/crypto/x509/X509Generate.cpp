/*
 * X509Generate.cpp
 *
 * crypto.generateX509Certificate: build a certificate from a public key or
 * sign an existing PKCS#10 request. The IDL declaration is `async`, so this
 * implementation runs on a worker fiber; it never touches V8 values.
 */

#include "ifs/crypto.h"
#include "X509Certificate.h"
#include "X509CertificateRequest.h"
#include "KeyObject.h"
#include "crypto_util.h"
#include "openssl/x509v3.h"

namespace fibjs {

namespace {

result_t invalid_arg(const char* message)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(errtype::kTypeError)
        .with_code("ERR_INVALID_ARG_VALUE")
        .with_message(message)
        .with_result(result_t::invalid_arg());
}

result_t parse_csr(Buffer_base* buf, X509ReqPointer& retVal)
{
    Buffer* b = Buffer::Cast(buf);
    if (b->length() == 0)
        return invalid_arg("The \"options.csr\" argument is not a valid X.509 request");

    if (b->length() > (size_t)INT_MAX)
        return invalid_arg("The \"options.csr\" argument is too large");

    BIOPointer bio(BIO_new_mem_buf(b->data(), (int)b->length()));
    if (bio == nullptr)
        return openssl_error();

    // PEM first, then DER, matching Node's parseX509CertificateRequest().
    retVal = PEM_read_bio_X509_REQ(
        bio, nullptr, [](char*, int, int, void*) {
            return 0;
        },
        nullptr);
    if (retVal == nullptr) {
        ERR_clear_error();
        const unsigned char* p = b->data();
        retVal = d2i_X509_REQ(nullptr, &p, (long)b->length());
    }

    if (retVal == nullptr)
        return invalid_arg("The \"options.csr\" argument is not a valid X.509 request");

    return result_t();
}

result_t load_csr(const GenerateX509CertificateOptions* options,
    X509ReqPointer& owned, X509_REQ*& retVal)
{
    if (!options->csr.has_value())
        return invalid_arg("options.csr is required");

    const auto& csr = options->csr.value();

    if (std::holds_alternative<obj_ptr<X509CertificateRequest_base>>(csr)) {
        obj_ptr<X509CertificateRequest_base> obj = std::get<obj_ptr<X509CertificateRequest_base>>(csr);
        if (!obj)
            return invalid_arg("The \"options.csr\" argument is not a valid X.509 request");

        retVal = static_cast<X509CertificateRequest*>(obj.get())->csr();
        if (retVal == nullptr)
            return invalid_arg("The \"options.csr\" argument is not a valid X.509 request");
        return result_t();
    }

    Buffer_base* buf;
    if (std::holds_alternative<exlib::string>(csr)) {
        obj_ptr<Buffer_base> tmp;
        result_t hr = Buffer_base::from(std::get<exlib::string>(csr), "utf8", tmp);
        if (hr.failed())
            return hr;
        buf = tmp;
        hr = parse_csr(buf, owned);
        if (hr.failed())
            return hr;
    } else {
        buf = std::get<obj_ptr<Buffer_base>>(csr);
        result_t hr = parse_csr(buf, owned);
        if (hr.failed())
            return hr;
    }

    retVal = static_cast<X509_REQ*>(owned);
    return result_t();
}

result_t load_key(const KeyInput& value,
    KeyObject::KeyType type, obj_ptr<KeyObject_base>& retVal,
    const std::optional<exlib::string>& asymmetricKeyType = std::nullopt)
{
    KeyObjectOptions key_options;
    key_options.key = value;
    key_options.asymmetricKeyType = asymmetricKeyType;
    key_options.toX25519 = false;

    if (asymmetricKeyType.has_value()
        && std::holds_alternative<obj_ptr<Buffer_base>>(value)) {
        const PqcKeyInfo* info = pqc_key_info_by_type(asymmetricKeyType->c_str());
        if (info != nullptr) {
            if (type == KeyObject::kKeyTypePublic)
                key_options.format = "raw-public";
            else if (info->seed_len > 0)
                key_options.format = "raw-seed";
            else
                key_options.format = "raw-private";
        }
    }

    return create_key_object(nullptr, key_options, type, retVal);
}

exlib::string join_critical(bool critical, const exlib::string& value)
{
    return critical ? exlib::string("critical,") + value : value;
}

const char* key_usage_name(const exlib::string& name)
{
    if (name == "digitalSignature")
        return "digitalSignature";
    if (name == "contentCommitment" || name == "nonRepudiation")
        return "nonRepudiation";
    if (name == "keyEncipherment")
        return "keyEncipherment";
    if (name == "dataEncipherment")
        return "dataEncipherment";
    if (name == "keyAgreement")
        return "keyAgreement";
    if (name == "keyCertSign")
        return "keyCertSign";
    if (name == "crlSign" || name == "cRLSign")
        return "cRLSign";
    if (name == "encipherOnly")
        return "encipherOnly";
    if (name == "decipherOnly")
        return "decipherOnly";
    return nullptr;
}

const char* general_name_prefix(const exlib::string& type)
{
    if (type == "dns")
        return "DNS";
    if (type == "ip")
        return "IP";
    if (type == "email")
        return "email";
    if (type == "uri")
        return "URI";
    return nullptr;
}

result_t add_raw_extension(X509* cert, const X509ExtensionOptions* ext)
{
    if (!ext->oid.has_value())
        return invalid_arg("raw extension requires oid");
    if (!ext->value.has_value())
        return invalid_arg("raw extension requires value");

    ASN1_OBJECT* obj = OBJ_txt2obj(ext->oid->c_str(), 1);
    if (obj == nullptr)
        return invalid_arg("Invalid extension OID");

    ASN1_OCTET_STRING* octets = ASN1_OCTET_STRING_new();
    if (octets == nullptr) {
        ASN1_OBJECT_free(obj);
        return openssl_error();
    }

    result_t hr;
    if (std::holds_alternative<exlib::string>(ext->value.value())) {
        const exlib::string& s = std::get<exlib::string>(ext->value.value());
        if (s.length() > (size_t)INT_MAX)
            hr = invalid_arg("raw extension value is too large");
        else if (ASN1_OCTET_STRING_set(octets, (const unsigned char*)s.c_str(), (int)s.length()) != 1)
            hr = openssl_error();
    } else {
        obj_ptr<Buffer_base> b = std::get<obj_ptr<Buffer_base>>(ext->value.value());
        Buffer* buf = b ? Buffer::Cast(b) : nullptr;
        if (!buf) {
            ASN1_OBJECT_free(obj);
            ASN1_OCTET_STRING_free(octets);
            return invalid_arg("raw extension value is invalid");
        }
        if (buf->length() > (size_t)INT_MAX)
            hr = invalid_arg("raw extension value is too large");
        else if (ASN1_OCTET_STRING_set(octets, buf->data(), (int)buf->length()) != 1)
            hr = openssl_error();
    }

    if (hr.failed()) {
        ASN1_OBJECT_free(obj);
        ASN1_OCTET_STRING_free(octets);
        return hr;
    }

    X509_EXTENSION* raw = X509_EXTENSION_create_by_OBJ(nullptr, obj,
        ext->critical.value_or(false), octets);
    ASN1_OBJECT_free(obj);
    ASN1_OCTET_STRING_free(octets);

    if (raw == nullptr)
        return openssl_error();

    X509ExtPointer extension(raw);
    if (X509_add_ext(cert, extension, -1) != 1)
        return openssl_error();

    return result_t();
}

result_t add_extension(X509* cert, X509V3_CTX& ctx, int nid,
    bool critical, const exlib::string& value)
{
    exlib::string conf = join_critical(critical, value);
    X509ExtPointer ext = X509V3_EXT_conf_nid(nullptr, &ctx, nid, conf.c_str());
    if (ext == nullptr)
        return openssl_error();

    if (X509_add_ext(cert, ext, -1) != 1)
        return openssl_error();

    return result_t();
}

result_t add_extensions(X509* cert, X509* issuer,
    const std::vector<obj_ptr<X509ExtensionOptions>>* extensions)
{
    if (extensions == nullptr || extensions->empty())
        return result_t();

    X509V3_CTX ctx;
    X509V3_set_ctx(&ctx, issuer ? issuer : cert, cert, nullptr, nullptr, 0);

    for (auto& item : *extensions) {
        if (!item)
            return invalid_arg("Invalid X.509 extension");
        if (item->type.empty())
            return invalid_arg("X.509 extension requires type");

        const char* type = item->type.c_str();
        bool critical = item->critical.value_or(false);

        if (!qstricmp(type, "raw")) {
            result_t hr = add_raw_extension(cert, item);
            if (hr.failed())
                return hr;
            continue;
        }

        if (!qstricmp(type, "basicConstraints")) {
            exlib::string value = item->ca.value_or(false) ? "CA:TRUE" : "CA:FALSE";
            if (item->pathLength.value_or(-1) >= 0) {
                char buf[32];
                snprintf(buf, sizeof(buf), ",pathlen:%d", item->pathLength.value());
                value += buf;
            }
            result_t hr = add_extension(cert, ctx, NID_basic_constraints, critical, value);
            if (hr.failed())
                return hr;
            continue;
        }

        if (!qstricmp(type, "keyUsage")) {
            if (!item->usages.has_value())
                return invalid_arg("keyUsage requires usages");
            exlib::string value;
            for (auto& usage : item->usages.value()) {
                const char* name = key_usage_name(usage);
                if (name == nullptr)
                    return invalid_arg("Invalid keyUsage entry");
                if (!value.empty())
                    value += ",";
                value += name;
            }
            result_t hr = add_extension(cert, ctx, NID_key_usage, critical, value);
            if (hr.failed())
                return hr;
            continue;
        }

        if (!qstricmp(type, "extendedKeyUsage")) {
            if (!item->usages.has_value())
                return invalid_arg("extendedKeyUsage requires usages");
            exlib::string value;
            for (auto& usage : item->usages.value()) {
                if (!value.empty())
                    value += ",";
                value += usage;
            }
            result_t hr = add_extension(cert, ctx, NID_ext_key_usage, critical, value);
            if (hr.failed())
                return hr;
            continue;
        }

        if (!qstricmp(type, "subjectAltName")) {
            if (!item->names.has_value())
                return invalid_arg("subjectAltName requires names");
            exlib::string value;
            for (auto& name : item->names.value()) {
                if (!name || !name->type.has_value() || !name->value.has_value())
                    return invalid_arg("Invalid subjectAltName entry");
                const char* prefix = general_name_prefix(name->type.value());
                if (prefix == nullptr)
                    return invalid_arg("Invalid subjectAltName type");
                if (!value.empty())
                    value += ",";
                value += prefix;
                value += ":";
                value += name->value.value();
            }
            result_t hr = add_extension(cert, ctx, NID_subject_alt_name, critical, value);
            if (hr.failed())
                return hr;
            continue;
        }

        if (!qstricmp(type, "subjectKeyIdentifier")) {
            bool automatic = true;
            obj_ptr<Buffer_base> explicit_id;
            if (item->value.has_value()) {
                if (std::holds_alternative<exlib::string>(item->value.value())) {
                    if (std::get<exlib::string>(item->value.value()) != "auto")
                        return invalid_arg("subjectKeyIdentifier value must be 'auto' or a Buffer");
                } else {
                    automatic = false;
                    explicit_id = std::get<obj_ptr<Buffer_base>>(item->value.value());
                    if (!explicit_id || Buffer::Cast(explicit_id)->length() == 0)
                        return invalid_arg("subjectKeyIdentifier value must not be empty");
                }
            }

            if (automatic) {
                result_t hr = add_extension(cert, ctx, NID_subject_key_identifier, critical, "hash");
                if (hr.failed())
                    return hr;
            } else {
                Buffer* b = Buffer::Cast(explicit_id);
                if (b->length() > (size_t)INT_MAX)
                    return invalid_arg("subjectKeyIdentifier value is too large");
                ASN1_OCTET_STRING* id = ASN1_OCTET_STRING_new();
                if (id == nullptr)
                    return openssl_error();
                if (ASN1_OCTET_STRING_set(id, b->data(), (int)b->length()) != 1) {
                    ASN1_OCTET_STRING_free(id);
                    return openssl_error();
                }
                X509_EXTENSION* raw = X509V3_EXT_i2d(NID_subject_key_identifier, critical ? 1 : 0, id);
                ASN1_OCTET_STRING_free(id);
                if (raw == nullptr)
                    return openssl_error();
                X509ExtPointer extension(raw);
                if (X509_add_ext(cert, extension, -1) != 1)
                    return openssl_error();
            }
            continue;
        }

        if (!qstricmp(type, "netscapeCertType")) {
            if (!item->usages.has_value())
                return invalid_arg("netscapeCertType requires usages");
            exlib::string value;
            for (auto& usage : item->usages.value()) {
                if (usage != "client" && usage != "server" && usage != "email"
                    && usage != "objsign" && usage != "reserved"
                    && usage != "sslCA" && usage != "emailCA" && usage != "objCA")
                    return invalid_arg("Invalid netscapeCertType entry");
                if (!value.empty())
                    value += ",";
                value += usage;
            }
            result_t hr = add_extension(cert, ctx, NID_netscape_cert_type, critical, value);
            if (hr.failed())
                return hr;
            continue;
        }

        if (!qstricmp(type, "authorityKeyIdentifier")) {
            bool automatic = true;
            obj_ptr<Buffer_base> explicit_id;
            if (item->value.has_value()) {
                if (std::holds_alternative<exlib::string>(item->value.value())) {
                    if (std::get<exlib::string>(item->value.value()) != "auto")
                        return invalid_arg("authorityKeyIdentifier value must be 'auto' or a Buffer");
                } else {
                    automatic = false;
                    explicit_id = std::get<obj_ptr<Buffer_base>>(item->value.value());
                    if (!explicit_id || Buffer::Cast(explicit_id)->length() == 0)
                        return invalid_arg("authorityKeyIdentifier value must not be empty");
                }
            }

            if (automatic) {
                result_t hr = add_extension(cert, ctx, NID_authority_key_identifier, critical, "keyid");
                if (hr.failed())
                    return hr;
            } else {
                Buffer* b = Buffer::Cast(explicit_id);
                if (b->length() > (size_t)INT_MAX)
                    return invalid_arg("authorityKeyIdentifier value is too large");
                AUTHORITY_KEYID* aki = AUTHORITY_KEYID_new();
                if (aki == nullptr)
                    return openssl_error();
                aki->keyid = ASN1_OCTET_STRING_new();
                if (aki->keyid == nullptr
                    || ASN1_OCTET_STRING_set(aki->keyid, b->data(), (int)b->length()) != 1) {
                    AUTHORITY_KEYID_free(aki);
                    return openssl_error();
                }
                X509_EXTENSION* raw = X509V3_EXT_i2d(NID_authority_key_identifier, critical ? 1 : 0, aki);
                AUTHORITY_KEYID_free(aki);
                if (raw == nullptr)
                    return openssl_error();
                X509ExtPointer extension(raw);
                if (X509_add_ext(cert, extension, -1) != 1)
                    return openssl_error();
            }
            continue;
        }

        return invalid_arg("Invalid X.509 extension type");
    }

    return result_t();
}

result_t load_serial(const std::variant<Int64, obj_ptr<Buffer_base>>& value,
    BignumPointer& retVal)
{
    if (std::holds_alternative<Int64>(value)) {
        int64_t n = std::get<Int64>(value);
        if (n <= 0)
            return invalid_arg("serialNumber must be a positive integer");

        unsigned char bytes[8];
        uint64_t u = (uint64_t)n;
        int length = 8;
        for (int i = 7; i >= 0; i--) {
            bytes[i] = (unsigned char)(u & 0xff);
            u >>= 8;
        }
        while (length > 1 && bytes[8 - length] == 0)
            length--;

        retVal = BN_bin2bn(bytes + 8 - length, length, nullptr);
    } else {
        obj_ptr<Buffer_base> b = std::get<obj_ptr<Buffer_base>>(value);
        Buffer* buf = b ? Buffer::Cast(b) : nullptr;
        if (!buf || buf->length() == 0 || buf->length() > 20)
            return invalid_arg("serialNumber must be 1 to 20 bytes");

        retVal = BN_bin2bn(buf->data(), (int)buf->length(), nullptr);
    }

    if (retVal == nullptr)
        return openssl_error();

    if (BN_is_negative(retVal) || BN_is_zero(retVal))
        return invalid_arg("serialNumber must be positive");

    return result_t();
}

} // namespace

result_t crypto_base::generateX509Certificate(GenerateX509CertificateOptions* options,
    obj_ptr<X509Certificate_base>& retVal, AsyncHandle ac)
{
    if (!options)
        return result_t(CALL_E_PARAMNOTOPTIONAL);

    if (!options->signature || !options->signature->key.has_value())
        return invalid_arg("options.signature.key is required");

    obj_ptr<KeyObject_base> signing_key_base;
    result_t hr = load_key(options->signature->key.value(), KeyObject::kKeyTypePrivate, signing_key_base,
        options->signature->asymmetricKeyType);
    if (hr.failed())
        return hr;

    KeyObject* signing_key = signing_key_base.As<KeyObject>();
    if (signing_key->type() != KeyObject::kKeyTypePrivate)
        return invalid_arg("options.signature.key must be a private key");

    X509NamePointer subject;
    EVPKeyPointer subject_public_key;
    X509ReqPointer csr_owned;
    X509_REQ* csr = nullptr;
    bool from_csr = options->csr.has_value();

    if (from_csr) {
        if (options->subject.has_value() || options->publicKey.has_value())
            return invalid_arg("options.csr cannot be combined with subject or publicKey");

        hr = load_csr(options, csr_owned, csr);
        if (hr.failed())
            return hr;

        if (X509_REQ_get_version(csr) != 0)
            return invalid_arg("The \"options.csr\" argument is not a valid X.509 request");

        const X509_NAME* csr_subject = X509_REQ_get_subject_name(csr);
        if (csr_subject == nullptr)
            return invalid_arg("The \"options.csr\" argument is not a valid X.509 request");

        EVP_PKEY* csr_pkey = X509_REQ_get0_pubkey(csr);
        if (csr_pkey == nullptr || X509_REQ_verify(csr, csr_pkey) != 1)
            return result_t::make(CALL_E_INVALID_DATA)
                .with_type_name(errtype::kTypeError)
                .with_code("ERR_CRYPTO_OPERATION_FAILED")
                .with_message("Failed to verify the X.509 certificate request");

        subject = X509_NAME_dup(csr_subject);
        if (subject == nullptr)
            return openssl_error();

        subject_public_key = csr_pkey;
        if (subject_public_key == nullptr)
            return openssl_error();
        EVP_PKEY_up_ref(subject_public_key);
    } else {
        if (!options->subject.has_value() || !options->publicKey.has_value())
            return invalid_arg("options.subject and options.publicKey are required");

        hr = build_subject_name(options->subject.value(), subject);
        if (hr.failed())
            return hr;

        obj_ptr<KeyObject_base> public_key_base;
        hr = load_key(options->publicKey.value(), KeyObject::kKeyTypePublic,
            public_key_base, options->asymmetricKeyType);
        if (hr.failed())
            return hr;

        subject_public_key = public_key_base.As<KeyObject>()->pkey();
        if (subject_public_key == nullptr)
            return openssl_error();
        EVP_PKEY_up_ref(subject_public_key);
    }

    BignumPointer serial;
    hr = load_serial(options->serialNumber, serial);
    if (hr.failed())
        return hr;

    if (options->notAfter.date() <= options->notBefore.date())
        return invalid_arg("options.notAfter must be after options.notBefore");

    X509Pointer cert = X509_new();
    if (cert == nullptr)
        return openssl_error();

    if (X509_set_version(cert, 2) != 1)
        return openssl_error();
    if (X509_set_subject_name(cert, subject) != 1)
        return openssl_error();
    if (X509_set_pubkey(cert, subject_public_key) != 1)
        return openssl_error();

    X509* issuer_cert = nullptr;
    if (options->issuer.has_value()) {
        if (!options->issuer.value())
            return invalid_arg("options.issuer is invalid");

        X509Certificate* issuer = static_cast<X509Certificate*>(options->issuer.value().get());
        issuer_cert = issuer->cert();
        const X509_NAME* issuer_name = X509_get_subject_name(issuer_cert);
        if (issuer_name == nullptr || X509_NAME_entry_count(issuer_name) == 0)
            return invalid_arg("options.issuer must have a non-empty subject");
        if (X509_set_issuer_name(cert, issuer_name) != 1)
            return openssl_error();
    } else {
        if (X509_NAME_entry_count(subject) == 0)
            return invalid_arg("A self-signed X.509 certificate must have a non-empty subject");
        if (X509_set_issuer_name(cert, subject) != 1)
            return openssl_error();
    }

    ASN1_INTEGER* serial_number = BN_to_ASN1_INTEGER(serial, nullptr);
    if (serial_number == nullptr)
        return openssl_error();
    if (X509_set_serialNumber(cert, serial_number) != 1) {
        ASN1_INTEGER_free(serial_number);
        return openssl_error();
    }
    ASN1_INTEGER_free(serial_number);

    time_t tm = options->notBefore.date() / 1000;
    if (X509_time_adj(X509_getm_notBefore(cert), 0, &tm) == nullptr)
        return openssl_error();

    tm = options->notAfter.date() / 1000;
    if (X509_time_adj(X509_getm_notAfter(cert), 0, &tm) == nullptr)
        return openssl_error();

    hr = add_extensions(cert, issuer_cert,
        options->extensions.has_value() ? &options->extensions.value() : nullptr);
    if (hr.failed())
        return hr;

    if (issuer_cert) {
        if (X509_check_private_key(issuer_cert, signing_key->pkey()) != 1)
            return invalid_arg("options.signature.key does not match options.issuer");
    } else {
        if (X509_check_private_key(cert, signing_key->pkey()) != 1)
            return invalid_arg("options.signature.key does not match the certificate public key");
    }

    const EVP_MD* md = nullptr;
    if (pkey_is_ml_kem(signing_key->pkey()))
        return invalid_arg("ML-KEM keys cannot sign certificates");

    if (options->signature->digest.has_value()) {
        if (pkey_has_intrinsic_digest(signing_key->pkey()))
            return invalid_arg("this key type has an intrinsic digest; omit options.signature.digest");

        md = _evp_md_type(options->signature->digest->c_str());
        if (md == nullptr)
            return invalid_arg("Invalid signature digest");
    } else if (!pkey_has_intrinsic_digest(signing_key->pkey())) {
        md = pkey_is_sm2(signing_key->pkey()) ? EVP_sm3() : EVP_sha256();
    }

    if (X509_sign(cert, signing_key->pkey(), md) <= 0)
        return openssl_error();

    retVal = new X509Certificate(cert.release());

    return result_t();
}

} // namespace fibjs
