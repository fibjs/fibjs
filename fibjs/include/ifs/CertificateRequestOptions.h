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
#include "ifs/KeyObject.h"
#include "ifs/Buffer.h"
#include "ifs/JwkOtherPrime.h"
#include "ifs/SubjectAttribute.h"

namespace fibjs {

class CertificateRequestOptions : public obj_base {
public:
    LOAD_OPTIONS(CertificateRequestOptions, (key)(format)(type)(passphrase)(encoding)(namedCurve)(asymmetricKeyType)(toX25519)(subject)(hashAlgorithm));

public:
    std::variant<obj_ptr<KeyObject_base>, obj_ptr<Buffer_base>, exlib::string, Jwk> key{};
    std::optional<exlib::string> format;
    std::optional<exlib::string> type;
    std::optional<std::variant<exlib::string, obj_ptr<Buffer_base>>> passphrase;
    std::optional<exlib::string> encoding = "utf8";
    std::optional<exlib::string> namedCurve;
    std::optional<exlib::string> asymmetricKeyType;
    std::optional<bool> toX25519 = false;
    std::optional<std::variant<StringMap, std::vector<obj_ptr<SubjectAttribute>>>> subject;
    std::optional<exlib::string> hashAlgorithm;
};
}
