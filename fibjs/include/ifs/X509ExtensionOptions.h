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
#include "ifs/Buffer.h"

namespace fibjs {

class X509ExtensionOptions_names : public obj_base {
public:
    LOAD_OPTIONS(X509ExtensionOptions_names, (type)(value));

public:
    std::optional<exlib::string> type;
    std::optional<exlib::string> value;
};

class X509ExtensionOptions : public obj_base {
public:
    LOAD_OPTIONS(X509ExtensionOptions, (type)(critical)(ca)(pathLength)(usages)(names)(oid)(value));

public:
    exlib::string type{};
    std::optional<bool> critical = false;
    std::optional<bool> ca;
    std::optional<int32_t> pathLength = -1;
    std::optional<std::vector<exlib::string>> usages;
    std::optional<std::vector<obj_ptr<X509ExtensionOptions_names>>> names;
    std::optional<exlib::string> oid;
    std::optional<std::variant<exlib::string, obj_ptr<Buffer_base>>> value;
};
}
