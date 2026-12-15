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

namespace fibjs {

class ErrorEventInit : public obj_base {
public:
    LOAD_OPTIONS(ErrorEventInit, (bubbles)(cancelable)(composed)(message)(filename)(lineno)(colno)(error));

public:
    std::optional<bool> bubbles;
    std::optional<bool> cancelable;
    std::optional<bool> composed;
    std::optional<exlib::string> message;
    std::optional<exlib::string> filename;
    std::optional<int32_t> lineno;
    std::optional<int32_t> colno;
    std::optional<std::optional<v8::Local<v8::Value>>> error;
};
}
