/*
 * X509Util.h
 *
 * Shared helpers for the X509 certificate and CSR implementations.
 */

#pragma once

#include "crypto_util.h"
#include "KeyObject.h"

namespace fibjs {

bool SafeX509SubjectAltNamePrint(const BIOPointer& out, const X509_EXTENSION* ext);
bool SafeX509InfoAccessPrint(const BIOPointer& out, const X509_EXTENSION* ext);

inline result_t obj_to_oid(const ASN1_OBJECT* obj, exlib::string& retVal)
{
    int len = OBJ_obj2txt(nullptr, 0, obj, 1);
    if (len <= 0)
        return openssl_error();

    retVal.resize(len + 1);
    int n = OBJ_obj2txt(retVal.data(), len + 1, obj, 1);
    if (n < 0)
        return openssl_error();

    retVal.resize(n);
    return result_t();
}

template <typename NameType, typename RdnType>
inline result_t name_to_struct(const X509_NAME* name, obj_ptr<NameType>& retVal)
{
    obj_ptr<NameType> ret = new NameType();

    int raw_len = i2d_X509_NAME(name, nullptr);
    if (raw_len < 0)
        return openssl_error();

    obj_ptr<Buffer> raw = new Buffer(NULL, raw_len);
    if (raw_len > 0) {
        unsigned char* p = raw->data();
        if (i2d_X509_NAME(name, &p) < 0)
            return openssl_error();
    }
    ret->raw = raw;

    int count = X509_NAME_entry_count(name);

    for (int i = 0; i < count;) {
        int set = X509_NAME_ENTRY_set(X509_NAME_get_entry(name, i));
        std::vector<obj_ptr<RdnType>> rdn;

        do {
            const X509_NAME_ENTRY* entry = X509_NAME_get_entry(name, i);
            obj_ptr<RdnType> item = new RdnType();

            result_t hr = obj_to_oid(X509_NAME_ENTRY_get_object(entry), item->oid);
            if (hr.failed())
                return hr;

            unsigned char* utf8 = nullptr;
            int utf8_len = ASN1_STRING_to_UTF8(&utf8, X509_NAME_ENTRY_get_data(entry));
            if (utf8_len >= 0) {
                item->value.assign((const char*)utf8, utf8_len);
                OPENSSL_free(utf8);
            }

            rdn.push_back(item);
            i++;
        } while (i < count && X509_NAME_ENTRY_set(X509_NAME_get_entry(name, i)) == set);

        ret->rdns.push_back(std::move(rdn));
    }

    retVal = ret;
    return result_t();
}

inline const char* key_object_name(KeyObject* key)
{
    switch (key->type()) {
    case KeyObject::kKeyTypePrivate:
        return "PrivateKeyObject";
    case KeyObject::kKeyTypePublic:
        return "PublicKeyObject";
    default:
        return "SecretKeyObject";
    }
}

} // namespace fibjs
