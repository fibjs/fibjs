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
#include "ifs/SecureContext.h"
#include "ifs/Buffer.h"
#include "ifs/X509Certificate.h"
#include "ifs/KeyObject.h"
#include "ifs/JwkOtherPrime.h"

namespace fibjs {

class HttpClientOptions : public obj_base {
public:
    LOAD_OPTIONS(HttpClientOptions, (secureContext)(ca)(cert)(key)(format)(type)(passphrase)(encoding)(namedCurve)(asymmetricKeyType)(toX25519)(requestCert)(rejectUnverified)(rejectUnauthorized)(allowUnexpectedEOF)(minVersion)(maxVersion)(secureProtocol)(ecdhCurve)(sessionTimeout)(alpnProtocols)(SNICallback)(SNICache)(SNICacheSize)(SNICacheTimeout)(SNICacheIdleTimeout)(servername)(keepAlive)(timeout)(enableCookie)(autoRedirect)(enableEncoding)(enableH2)(maxHeadersCount)(maxHeaderSize)(maxBodySize)(userAgent)(poolTimeout)(maxFreeSockets)(proxyEnv));

public:
    std::optional<obj_ptr<SecureContext_base>> secureContext;
    std::optional<std::variant<std::vector<obj_ptr<Buffer_base>>, std::vector<exlib::string>, std::vector<obj_ptr<X509Certificate_base>>, obj_ptr<Buffer_base>, exlib::string, obj_ptr<X509Certificate_base>>> ca;
    std::optional<std::variant<std::vector<obj_ptr<Buffer_base>>, std::vector<exlib::string>, std::vector<obj_ptr<X509Certificate_base>>, obj_ptr<Buffer_base>, exlib::string, obj_ptr<X509Certificate_base>>> cert;
    std::optional<std::variant<obj_ptr<KeyObject_base>, obj_ptr<Buffer_base>, exlib::string, Jwk>> key;
    std::optional<exlib::string> format;
    std::optional<exlib::string> type;
    std::optional<std::variant<exlib::string, obj_ptr<Buffer_base>>> passphrase;
    std::optional<exlib::string> encoding;
    std::optional<exlib::string> namedCurve;
    std::optional<exlib::string> asymmetricKeyType;
    std::optional<bool> toX25519;
    std::optional<bool> requestCert;
    std::optional<bool> rejectUnverified;
    std::optional<bool> rejectUnauthorized;
    std::optional<bool> allowUnexpectedEOF;
    std::optional<exlib::string> minVersion;
    std::optional<exlib::string> maxVersion;
    std::optional<exlib::string> secureProtocol;
    std::optional<exlib::string> ecdhCurve;
    std::optional<int32_t> sessionTimeout;
    std::optional<std::vector<exlib::string>> alpnProtocols;
    std::optional<v8::Local<v8::Function>> SNICallback;
    std::optional<bool> SNICache;
    std::optional<int32_t> SNICacheSize;
    std::optional<int32_t> SNICacheTimeout;
    std::optional<int32_t> SNICacheIdleTimeout;
    std::optional<exlib::string> servername;
    std::optional<bool> keepAlive;
    std::optional<int32_t> timeout;
    std::optional<bool> enableCookie;
    std::optional<bool> autoRedirect;
    std::optional<bool> enableEncoding;
    std::optional<bool> enableH2;
    std::optional<int32_t> maxHeadersCount;
    std::optional<int32_t> maxHeaderSize;
    std::optional<int32_t> maxBodySize;
    std::optional<exlib::string> userAgent;
    std::optional<int32_t> poolTimeout;
    std::optional<int32_t> maxFreeSockets;
    std::optional<StringMap> proxyEnv;
};
}
