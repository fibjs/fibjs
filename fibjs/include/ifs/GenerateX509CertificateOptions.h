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
#include <boost/preprocessor.hpp>
#include "ifs/X509CertificateRequest.h"
#include "ifs/Buffer.h"
#include "ifs/KeyObject.h"
#include "ifs/X509Certificate.h"
#include "ifs/X509ExtensionOptions.h"

namespace fibjs {

class GenerateX509CertificateOptions_subject : public obj_base {
public:
    LOAD_OPTIONS(GenerateX509CertificateOptions_subject, (name)(value));

public:
    std::optional<exlib::string> name;
    std::optional<exlib::string> value;
};

class GenerateX509CertificateOptions_signature : public obj_base {
public:
    LOAD_OPTIONS(GenerateX509CertificateOptions_signature, (digest)(key));

public:
    std::optional<exlib::string> digest;
    std::optional<std::variant<obj_ptr<KeyObject_base>, obj_ptr<Buffer_base>, exlib::string, obj_ptr<NObject>>> key;
};

class GenerateX509CertificateOptions : public obj_base {
public:
    LOAD_OPTIONS(GenerateX509CertificateOptions, (csr)(subject)(publicKey)(serialNumber)(notBefore)(notAfter)(signature)(issuer)(extensions));

public:
    std::optional<std::variant<obj_ptr<X509CertificateRequest_base>, obj_ptr<Buffer_base>, exlib::string>> csr;
    std::optional<std::vector<obj_ptr<GenerateX509CertificateOptions_subject>>> subject;
    std::optional<std::variant<obj_ptr<KeyObject_base>, obj_ptr<Buffer_base>, exlib::string, obj_ptr<NObject>>> publicKey;
    std::variant<Int64, obj_ptr<Buffer_base>> serialNumber{};
    date_t notBefore{};
    date_t notAfter{};
    obj_ptr<GenerateX509CertificateOptions_signature> signature{};
    std::optional<obj_ptr<X509Certificate_base>> issuer;
    std::optional<std::vector<obj_ptr<X509ExtensionOptions>>> extensions;
};
}
