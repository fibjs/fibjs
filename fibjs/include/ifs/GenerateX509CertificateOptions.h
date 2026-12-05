/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

/**
 @author Leo Hoo <lion@9465.net>
 */

#include "../object.h"
#include "../OrderedMap.h"
#include "ifs/MapTypes.h"
#include <boost/preprocessor.hpp>
#include "ifs/X509CertificateRequest.h"
#include "ifs/Buffer.h"
#include "ifs/SubjectAttribute.h"
#include "ifs/KeyObject.h"
#include "ifs/JwkOtherPrime.h"
#include "ifs/X509Certificate.h"
#include "ifs/X509ExtensionOptions.h"

namespace fibjs {

class GenerateX509CertificateOptions_signature : public obj_base {
public:
    LOAD_OPTIONS(GenerateX509CertificateOptions_signature, (digest)(key)(asymmetricKeyType));

public:
    std::optional<exlib::string> digest;
    std::optional<std::variant<obj_ptr<KeyObject_base>, obj_ptr<Buffer_base>, exlib::string, Jwk>> key;
    std::optional<exlib::string> asymmetricKeyType;
};

class GenerateX509CertificateOptions : public obj_base {
public:
    LOAD_OPTIONS(GenerateX509CertificateOptions, (csr)(subject)(publicKey)(asymmetricKeyType)(serialNumber)(notBefore)(notAfter)(signature)(issuer)(extensions));

public:
    std::optional<std::variant<obj_ptr<X509CertificateRequest_base>, obj_ptr<Buffer_base>, exlib::string>> csr;
    std::optional<std::variant<StringMap, std::vector<obj_ptr<SubjectAttribute>>>> subject;
    std::optional<std::variant<obj_ptr<KeyObject_base>, obj_ptr<Buffer_base>, exlib::string, Jwk>> publicKey;
    std::optional<exlib::string> asymmetricKeyType;
    std::variant<Int64, obj_ptr<Buffer_base>> serialNumber{};
    date_t notBefore{};
    date_t notAfter{};
    obj_ptr<GenerateX509CertificateOptions_signature> signature{};
    std::optional<obj_ptr<X509Certificate_base>> issuer;
    std::optional<std::vector<obj_ptr<X509ExtensionOptions>>> extensions;
};
}
