/*
 * name_list.cpp
 *
 *  Created on: Fec 29, 2024
 *      Author: lion
 */

#include "crypto_util.h"
#include <openssl/x509.h>

namespace fibjs {

namespace {

result_t invalid_subject(const char* message)
{
    return result_t::make(CALL_E_INVALID_DATA)
        .with_type_name(errtype::kTypeError)
        .with_code("ERR_INVALID_ARG_VALUE")
        .with_message(message)
        .with_result(result_t::invalid_arg());
}

// One DN entry: the type is a short name or a numeric OID, the value is UTF-8.
result_t add_subject_entry(X509_NAME* name, const exlib::string& type, const exlib::string& value)
{
    ASN1_OBJECT* obj = OBJ_txt2obj(type.c_str(), 0);
    if (obj == nullptr)
        return invalid_subject("Invalid subject attribute name");

    if (value.length() > (size_t)INT_MAX) {
        ASN1_OBJECT_free(obj);
        return invalid_subject("Subject attribute value is too large");
    }

    int ok = X509_NAME_add_entry_by_OBJ(name, obj, MBSTRING_UTF8,
        (const unsigned char*)value.c_str(), (int)value.length(), -1, 0);
    ASN1_OBJECT_free(obj);
    if (ok != 1)
        return openssl_error();

    return result_t();
}

} // namespace

result_t build_subject_name(const SubjectNameInput& subject, X509NamePointer& retVal)
{
    X509NamePointer name(X509_NAME_new());
    if (name == nullptr)
        return openssl_error();

    if (std::holds_alternative<StringMap>(subject)) {
        // OrderedMap keeps the property order of the JS dictionary, which is
        // the order the entries are written in
        for (auto& item : std::get<StringMap>(subject)) {
            result_t hr = add_subject_entry(name, item.first, item.second);
            if (hr.failed())
                return hr;
        }
    } else {
        for (auto& item : std::get<std::vector<obj_ptr<SubjectAttribute>>>(subject)) {
            if (!item)
                return invalid_subject("Invalid subject distinguished name");

            result_t hr = add_subject_entry(name, item->name, item->value);
            if (hr.failed())
                return hr;
        }
    }

    retVal = name.release();
    return result_t();
}

const char* xfKeyUsages[8] = {
    "digitalSignature",
    "nonRepudiation",
    "keyEncipherment",
    "dataEncipherment",
    "keyAgreement",
    "keyCertSign",
    "cRLSign",
    "encipherOnly"
};

const char* xfCertTypes[8] = {
    "client",
    "server",
    "email",
    "objsign",
    "reserved",
    "sslCA",
    "emailCA",
    "objCA"
};

}
